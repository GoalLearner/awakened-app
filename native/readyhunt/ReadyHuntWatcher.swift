import Foundation
import HealthKit
import UIKit
import UserNotifications

/// W1046 — THE READY HUNT, ON THE PHONE (owner 2026-10-12).
///
/// The web app only reads Apple Health while it is open, so a hunter who walks 10,000 steps
/// and never opens Awakened was told nothing. This watcher is woken by Apple Health in the
/// background (HealthKit background delivery), reads today's number the way `app.js` reads it,
/// and posts ONE local notification: "A hunt is ready".
///
/// It knows nothing about bosses. `app.js` (`_rhWatchSync`) writes the list it may announce to
/// Library/ready-hunt-watch.json with the Filesystem plugin, and this file reads it:
///
///   { "v":1, "on":true, "at":1791850000000, "pausedUntil":0,
///     "quiet":{"start":"22:00","end":"07:00"}, "hold":"", "seenDay":"2026-10-12", "seen":["the_carouser"],
///     "hunts":[ {"id":"the_steel_wolf","name":"The Steel Wolf","metric":"steps","bar":6000,
///                "beaten":"2026-10-11","until":0},
///               {"id":"the_tideless_marcher","name":"The Tideless Marcher","metric":"steps","bar":10000,
///                "beaten":"","until":0,"day":"2026-11-08","also":[{"metric":"flights","bar":5}]} ] }
///
/// W1149 — a MULTI-DAY boss rides the list too: app.js has judged that the earlier days of its run already
/// qualify, so it names the one `day` on which today's number completes the run (an entry for another day
/// is ignored), and, for a boss that needs several numbers on the same day, the other bars today must
/// reach (`also`). Such a boss is listed once per metric, so whichever number crosses last wakes this.
///
/// W1619 — when the app is shown in another language it also hands over `words` (`_rhWatchWords`): whole
/// sentences with {0} {1} {2} for the moving parts, and the boss names already in that language.
///   "words": { "title":"Hay una cacería lista", "titleMany":"{0} cacerías están listas", "comma":",",
///              "steps":["{0} pasos hoy. A tu alcance: {1}.", "...two...", "...more..."], ... }
/// Without it, or with any of it missing, the English in `ReadyHuntCopy` is used.
///
/// MAIN APP target only. Installed by scripts/prep-local-build.sh (step 8d), which also adds
/// the HealthKit background-delivery entitlement and the one call in AppDelegate. No plugin,
/// no bridge: the tap is routed by @capacitor/local-notifications because the notification
/// carries the same `cap_extra` that plugin writes ({ kind: "hunt", bossId }).
///
/// The app decides, this only announces: a tap opens the app, which checks again before it
/// offers the strike. The numbers below must stay in step with `app.js`:
///   - `ReadyHuntMath.total`      = _totalFromHealthSamples (W799 manual entries dropped, W681 sources)
///   - `ReadyHuntMath.sleepHours` = getSleepBetween (the night keyed to today, time covered)
///   - `ReadyHuntMath.workoutMinutes` = getAnyWorkoutsBetween summed (W1054: the Iron Warden,
///     any workout type, manual entries dropped, a workout under a minute ignored)
final class ReadyHuntWatcher {
    static let shared = ReadyHuntWatcher()

    static let metrics: [String] = ["steps", "flights", "sleep", "workout"]
    static let maxPerDay: Int = 3
    static let minGapSeconds: Double = 2 * 60 * 60
    static let staleSeconds: Double = 7 * 24 * 60 * 60
    static let notificationId: String = "88146"

    private let store = HKHealthStore()
    private let work = DispatchQueue(label: "com.goallearner.awakened.readyhunt")
    private var live: Set<String> = []
    private var hooked: Bool = false

    private init() {}

    /// AppDelegate calls this at launch, in the foreground or woken in the background.
    /// It runs again each time the app becomes active, so a hunter who grants Apple Health
    /// after the first launch is picked up without a restart.
    func start() {
        if !HKHealthStore.isHealthDataAvailable() { return }
        work.async {
            self.hookActive()
            for metric in ReadyHuntWatcher.metrics {
                self.observe(metric)
            }
        }
    }

    private func hookActive() {
        if hooked { return }
        hooked = true
        let center = NotificationCenter.default
        _ = center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: nil) { _ in
            ReadyHuntWatcher.shared.start()
        }
    }

    private func sampleType(_ metric: String) -> HKSampleType? {
        if metric == "steps" { return HKObjectType.quantityType(forIdentifier: .stepCount) }
        if metric == "flights" { return HKObjectType.quantityType(forIdentifier: .flightsClimbed) }
        if metric == "sleep" { return HKObjectType.categoryType(forIdentifier: .sleepAnalysis) }
        if metric == "workout" { return HKObjectType.workoutType() }
        return nil
    }

    private func observe(_ metric: String) {
        if live.contains(metric) { return }
        guard let type = sampleType(metric) else { return }
        live.insert(metric)
        let query = HKObserverQuery(sampleType: type, predicate: nil) { running, done, error in
            let me = ReadyHuntWatcher.shared
            if error != nil {
                // Not allowed yet (or Apple Health is locked): drop it and try again next time the app opens.
                me.store.stop(running)
                me.work.async { me.live.remove(metric) }
                done()
                return
            }
            me.check(metric) { done() }
        }
        store.execute(query)
        // A finished workout is one sample, written once: Apple Health may hand it over at once.
        let often: HKUpdateFrequency = metric == "workout" ? .immediate : .hourly
        store.enableBackgroundDelivery(for: type, frequency: often) { _, _ in }
    }

    // MARK: - One check

    /// Apple Health said `metric` changed. `finish` MUST be called exactly once.
    private func check(_ metric: String, _ finish: @escaping () -> Void) {
        DispatchQueue.main.async {
            // An observer fires once the moment it starts, so every launch runs a check, and a
            // launch a person makes is .inactive before it is .active. Only the background speaks.
            let onScreen: Bool = UIApplication.shared.applicationState != .background
            self.work.async {
                if onScreen {
                    finish()   // the app is open or opening: its own sheet says it
                    return
                }
                self.evaluate(metric, finish)
            }
        }
    }

    private func evaluate(_ metric: String, _ finish: @escaping () -> Void) {
        guard let watch = ReadyHuntWatch.load() else { finish(); return }
        let now = Date()
        let today = ReadyHuntClock.dayKey(now)
        let memo = ReadyHuntMemo.load(today)
        if !ReadyHuntClock.allowed(now, today, watch, memo) { finish(); return }
        // `fresh` = not said yet today: only these can cause a notification.
        // `standing` = every hunt on this metric still open, said or not: what a notification lists,
        // so a second one in the day reads "3 hunts are ready", not "A hunt is ready" for the newest.
        let fresh = ReadyHuntWatcher.candidates(metric, now, today, watch, memo, false)
        if fresh.isEmpty { finish(); return }
        let standing = ReadyHuntWatcher.candidates(metric, now, today, watch, memo, true)
        // W1149 — a hunt that needs several numbers today is judged on all of them: read every metric named.
        let needed: [String] = ReadyHuntWatcher.metricsNeeded(metric, standing)
        readValues(needed, now, [:]) { values in
            self.work.async {
                let value: Double = values[metric] ?? 0
                var news: Int = 0
                for hunt in fresh {
                    if ReadyHuntWatcher.met(hunt, values) { news += 1 }
                }
                if news == 0 { finish(); return }
                var ready: [ReadyHuntEntry] = []
                for hunt in standing {
                    if ReadyHuntWatcher.met(hunt, values) { ready.append(hunt) }
                }
                if ready.isEmpty { finish(); return }
                self.permitted { ok in
                    self.work.async {
                        if !ok { finish(); return }
                        self.post(metric, value, ready, today, watch.words, finish)
                    }
                }
            }
        }
    }

    /// The hunts on `metric` that could be announced right now. `withTold` keeps the ones this
    /// watcher has already said today (for the wording); without it, only what is still news.
    static func candidates(_ metric: String, _ now: Date, _ today: String, _ watch: ReadyHuntWatch, _ memo: ReadyHuntMemo, _ withTold: Bool) -> [ReadyHuntEntry] {
        let nowMs: Double = now.timeIntervalSince1970 * 1000
        let seenToday: Bool = watch.seenDay == today
        var out: [ReadyHuntEntry] = []
        for hunt in watch.hunts {
            if hunt.metric != metric { continue }
            if !hunt.day.isEmpty && hunt.day != today { continue }       // W1149 — a multi-day boss is ready on one day only
            if hunt.beaten == today { continue }                         // a daily boss is beaten once a day
            if hunt.until > nowMs { continue }                           // a hunt already running resolves on its own
            if seenToday && watch.seen.contains(hunt.id) { continue }    // the app already showed it today
            if !withTold && memo.told.contains(hunt.id) { continue }     // this watcher already said it today
            out.append(hunt)
        }
        return out
    }

    /// W1149 — the metrics a check on `metric` must read: itself, and every other number an all-of hunt on it names.
    static func metricsNeeded(_ metric: String, _ hunts: [ReadyHuntEntry]) -> [String] {
        var out: [String] = [metric]
        for hunt in hunts {
            for need in hunt.also {
                if !out.contains(need.metric) { out.append(need.metric) }
            }
        }
        return out
    }

    /// W1149 — today's numbers reach this hunt's bar, and every other bar it names.
    static func met(_ hunt: ReadyHuntEntry, _ values: [String: Double]) -> Bool {
        let own: Double = values[hunt.metric] ?? 0
        if own < hunt.bar { return false }
        for need in hunt.also {
            let have: Double = values[need.metric] ?? 0
            if have < need.bar { return false }
        }
        return true
    }

    /// W1149 — reads each metric in turn (one HealthKit query at a time), then hands all of them back.
    private func readValues(_ metrics: [String], _ now: Date, _ sofar: [String: Double], _ done: @escaping ([String: Double]) -> Void) {
        guard let first = metrics.first else { done(sofar); return }
        let rest: [String] = Array(metrics.dropFirst())
        readValue(first, now) { value in
            var next: [String: Double] = sofar
            next[first] = value
            self.readValues(rest, now, next, done)
        }
    }

    private func permitted(_ done: @escaping (Bool) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            done(settings.authorizationStatus == .authorized)
        }
    }

    private func readValue(_ metric: String, _ now: Date, _ done: @escaping (Double) -> Void) {
        guard let type = sampleType(metric) else { done(0); return }
        let dayStart = ReadyHuntClock.startOfDay(now)
        // app.js asks for the night from noon yesterday; steps and flights from midnight.
        let from: Date = metric == "sleep" ? dayStart.addingTimeInterval(-12 * 60 * 60) : dayStart
        let predicate = HKQuery.predicateForSamples(withStart: from, end: now, options: .strictStartDate)
        let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, samples, _ in
            let list: [HKSample] = samples ?? []
            if metric == "sleep" {
                done(ReadyHuntMath.sleepHours(list, now))
            } else if metric == "workout" {
                done(ReadyHuntMath.workoutMinutes(list))
            } else {
                done(ReadyHuntMath.total(list))
            }
        }
        store.execute(query)
    }

    private func post(_ metric: String, _ value: Double, _ ready: [ReadyHuntEntry], _ today: String, _ words: ReadyHuntWords?, _ finish: @escaping () -> Void) {
        // Two metrics can arrive together: look at the day's record again before speaking.
        var memo = ReadyHuntMemo.load(today)
        if memo.count >= ReadyHuntWatcher.maxPerDay { finish(); return }
        let nowSeconds: Double = Date().timeIntervalSince1970
        if memo.last > 0 && nowSeconds - memo.last < ReadyHuntWatcher.minGapSeconds { finish(); return }

        var lead: ReadyHuntEntry = ready[0]
        for hunt in ready {
            if hunt.bar > lead.bar { lead = hunt }
        }
        let extra: [String: Any] = ["kind": "hunt", "bossId": lead.id]
        let content = UNMutableNotificationContent()
        content.title = ReadyHuntCopy.title(ready.count, words)
        content.body = ReadyHuntCopy.body(metric, value, ready.count, lead.name, words)
        // W1679: our own sound (iOS plays its own when the file is not there) and the boss's picture.
        content.sound = UNNotificationSound(named: UNNotificationSoundName(rawValue: "note_hunt.wav"))
        if let picture: UNNotificationAttachment = ReadyHuntPicture.make(lead.id) {
            content.attachments = [picture]
        }
        content.userInfo = ["cap_extra": extra]
        let request = UNNotificationRequest(identifier: ReadyHuntWatcher.notificationId, content: content, trigger: nil)
        // Written BEFORE the notification is handed over. Everything here runs on one serial
        // queue, so a second metric arriving in the same moment reads this record and stays quiet.
        for hunt in ready {
            if !memo.told.contains(hunt.id) { memo.told.append(hunt.id) }
        }
        memo.count += 1
        memo.last = nowSeconds
        memo.save()
        UNUserNotificationCenter.current().add(request) { _ in
            finish()
        }
    }
}

// MARK: - The boss's picture

/// iOS shows no .webp in a notification, so the boss's art is saved as a JPEG first. Nothing found: no picture.
enum ReadyHuntPicture {
    static func make(_ bossId: String) -> UNNotificationAttachment? {
        let name: String = bossId.replacingOccurrences(of: "_", with: "-") + ".webp"
        guard let root: URL = Bundle.main.resourceURL else { return nil }
        let source: URL = root.appendingPathComponent("public/assets/bosses/" + name)
        guard let image: UIImage = UIImage(contentsOfFile: source.path) else { return nil }
        guard let data: Data = image.jpegData(compressionQuality: 0.9) else { return nil }
        let file: String = "hunt-" + UUID().uuidString + ".jpg"
        let target: URL = FileManager.default.temporaryDirectory.appendingPathComponent(file)
        do {
            try data.write(to: target)
            return try UNNotificationAttachment(identifier: "pic", url: target, options: nil)
        } catch {
            return nil
        }
    }
}

// MARK: - What app.js hands over

/// W1149 — another number a hunt needs today, beside its own metric (an all-of boss).
struct ReadyHuntNeed {
    let metric: String
    let bar: Double
}

struct ReadyHuntEntry {
    let id: String
    let name: String
    let metric: String
    let bar: Double
    let beaten: String
    let until: Double
    let day: String              // W1149 — the one local day this entry counts on; "" = any day
    let also: [ReadyHuntNeed]    // W1149 — the other bars today must reach; empty for a one-number boss
}

struct ReadyHuntWatch {
    var on: Bool = false
    var at: Double = 0
    var pausedUntil: Double = 0
    var quietStart: String = ""
    var quietEnd: String = ""
    var hold: String = ""
    var seenDay: String = ""
    var seen: [String] = []
    var hunts: [ReadyHuntEntry] = []
    var words: ReadyHuntWords? = nil   // W1619 — nil = English

    static let fileName: String = "ready-hunt-watch.json"

    static func fileURL() -> URL? {
        let dirs = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)
        guard let dir = dirs.first else { return nil }
        return dir.appendingPathComponent(ReadyHuntWatch.fileName)
    }

    static func number(_ raw: Any?) -> Double {
        if let n = raw as? NSNumber { return n.doubleValue }
        return 0
    }

    static func text(_ raw: Any?) -> String {
        if let s = raw as? String { return s }
        return ""
    }

    static func load() -> ReadyHuntWatch? {
        guard let url = ReadyHuntWatch.fileURL() else { return nil }
        guard let data = try? Data(contentsOf: url) else { return nil }
        return ReadyHuntWatch.parse(data)
    }

    static func parse(_ data: Data) -> ReadyHuntWatch? {
        guard let object = try? JSONSerialization.jsonObject(with: data, options: []) else { return nil }
        guard let root = object as? [String: Any] else { return nil }
        var watch = ReadyHuntWatch()
        if let flag = root["on"] as? Bool { watch.on = flag }
        watch.at = ReadyHuntWatch.number(root["at"])
        watch.pausedUntil = ReadyHuntWatch.number(root["pausedUntil"])
        if let quiet = root["quiet"] as? [String: Any] {
            watch.quietStart = ReadyHuntWatch.text(quiet["start"])
            watch.quietEnd = ReadyHuntWatch.text(quiet["end"])
        }
        watch.hold = ReadyHuntWatch.text(root["hold"])
        watch.seenDay = ReadyHuntWatch.text(root["seenDay"])
        if let seen = root["seen"] as? [String] { watch.seen = seen }
        if let raw = root["words"] as? [String: Any] { watch.words = ReadyHuntWords.parse(raw) }
        if let list = root["hunts"] as? [[String: Any]] {
            for item in list {
                let id = ReadyHuntWatch.text(item["id"])
                let metric = ReadyHuntWatch.text(item["metric"])
                let bar = ReadyHuntWatch.number(item["bar"])
                if id.isEmpty || metric.isEmpty || !(bar > 0) { continue }
                var also: [ReadyHuntNeed] = []
                if let needs = item["also"] as? [[String: Any]] {
                    for need in needs {
                        let needMetric = ReadyHuntWatch.text(need["metric"])
                        let needBar = ReadyHuntWatch.number(need["bar"])
                        if needMetric.isEmpty || !(needBar > 0) { continue }
                        also.append(ReadyHuntNeed(metric: needMetric, bar: needBar))
                    }
                }
                let entry = ReadyHuntEntry(
                    id: id,
                    name: ReadyHuntWatch.text(item["name"]),
                    metric: metric,
                    bar: bar,
                    beaten: ReadyHuntWatch.text(item["beaten"]),
                    until: ReadyHuntWatch.number(item["until"]),
                    day: ReadyHuntWatch.text(item["day"]),
                    also: also
                )
                watch.hunts.append(entry)
            }
        }
        return watch
    }
}

/// W1619 — the notification's sentences in the app's language, as app.js handed them over.
struct ReadyHuntWords {
    let title: String
    let titleMany: String
    let comma: String
    let bodies: [String: [String]]   // by kind: [one hunt, two hunts, more]

    static let kinds: [String] = ["steps", "flights", "workout", "sleep", "sleepWhole"]

    /// All of it, or nil (and the notification is in English).
    static func parse(_ raw: [String: Any]) -> ReadyHuntWords? {
        let title: String = ReadyHuntWatch.text(raw["title"])
        let titleMany: String = ReadyHuntWatch.text(raw["titleMany"])
        if title.isEmpty || titleMany.isEmpty { return nil }
        var bodies: [String: [String]] = [:]
        for kind in ReadyHuntWords.kinds {
            guard let lines = raw[kind] as? [String] else { return nil }
            if lines.count != 3 { return nil }
            bodies[kind] = lines
        }
        let comma: String = ReadyHuntWatch.text(raw["comma"])
        return ReadyHuntWords(title: title, titleMany: titleMany, comma: comma, bodies: bodies)
    }

    /// Puts `parts` into {0} {1} {2}. The boss's name goes in last, so nothing is looked for inside it.
    static func fill(_ line: String, _ parts: [String]) -> String {
        var out: String = line
        for (index, part) in parts.enumerated() {
            let slot: String = "{" + String(index) + "}"
            out = out.replacingOccurrences(of: slot, with: part)
        }
        return out
    }
}

/// What this watcher has already said today (UserDefaults, this device only).
struct ReadyHuntMemo {
    var day: String = ""
    var told: [String] = []
    var count: Int = 0
    var last: Double = 0

    static let key: String = "readyHuntMemo.v1"

    static func load(_ today: String) -> ReadyHuntMemo {
        var memo = ReadyHuntMemo()
        memo.day = today
        guard let saved = UserDefaults.standard.dictionary(forKey: ReadyHuntMemo.key) else { return memo }
        let savedDay = ReadyHuntWatch.text(saved["day"])
        if savedDay != today { return memo }
        if let told = saved["told"] as? [String] { memo.told = told }
        memo.count = Int(ReadyHuntWatch.number(saved["count"]))
        memo.last = ReadyHuntWatch.number(saved["last"])
        return memo
    }

    func save() {
        let record: [String: Any] = ["day": day, "told": told, "count": count, "last": last]
        UserDefaults.standard.set(record, forKey: ReadyHuntMemo.key)
    }
}

// MARK: - The device's own day (Gregorian, like JavaScript's Date)

enum ReadyHuntClock {
    static func calendar() -> Calendar {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone.current
        return cal
    }

    static func startOfDay(_ date: Date) -> Date {
        return calendar().startOfDay(for: date)
    }

    /// "2026-10-12", the same key app.js builds with getFullYear / getMonth / getDate.
    static func dayKey(_ date: Date) -> String {
        let parts = calendar().dateComponents([.year, .month, .day], from: date)
        let year: Int = parts.year ?? 0
        let month: Int = parts.month ?? 0
        let day: Int = parts.day ?? 0
        return String(format: "%04d-%02d-%02d", year, month, day)
    }

    static func minutes(_ hhmm: String) -> Int? {
        let parts = hhmm.split(separator: ":")
        if parts.count != 2 { return nil }
        guard let hours = Int(parts[0]), let mins = Int(parts[1]) else { return nil }
        return hours * 60 + mins
    }

    static func inQuiet(_ date: Date, _ start: String, _ end: String) -> Bool {
        guard let from = minutes(start), let to = minutes(end) else { return false }
        if from == to { return false }
        let parts = calendar().dateComponents([.hour, .minute], from: date)
        let hour: Int = parts.hour ?? 0
        let minute: Int = parts.minute ?? 0
        let now: Int = hour * 60 + minute
        if from < to { return now >= from && now < to }
        return now >= from || now < to
    }

    /// May anything be announced at all right now?
    static func allowed(_ now: Date, _ today: String, _ watch: ReadyHuntWatch, _ memo: ReadyHuntMemo) -> Bool {
        let nowSeconds: Double = now.timeIntervalSince1970
        if !watch.on { return false }
        if watch.hold == today { return false }
        if watch.at <= 0 { return false }
        if nowSeconds - watch.at / 1000 > ReadyHuntWatcher.staleSeconds { return false }   // not opened in a week: stay silent
        if watch.pausedUntil > nowSeconds * 1000 { return false }
        if !watch.quietStart.isEmpty && inQuiet(now, watch.quietStart, watch.quietEnd) { return false }
        if memo.count >= ReadyHuntWatcher.maxPerDay { return false }
        if memo.last > 0 && nowSeconds - memo.last < ReadyHuntWatcher.minGapSeconds { return false }
        return true
    }
}

// MARK: - The same arithmetic as app.js

enum ReadyHuntMath {
    /// W799 — a number typed into the Health app, or logged by a Shortcut, never counts.
    static func isManual(_ bundle: String) -> Bool {
        let lower = bundle.lowercased()
        return lower == "com.apple.health" || lower == "com.apple.shortcuts"
    }

    static func looksApple(_ name: String) -> Bool {
        let lower = name.lowercased()
        return lower.contains("iphone") || lower.contains("apple watch") || lower.contains("applewatch")
    }

    /// W1245/W1247 — a known wearable's app, judged by its BUNDLE word by word (com.garmin.connect.mobile,
    /// fi.polar.polarflow, com.ouraring.oura); an app's display name proves nothing.
    static let wearableWords: [String] = ["fitbit", "google", "oura", "ouraring", "garmin", "whoop", "withings", "polar",
                                          "suunto", "coros", "zepp", "huami", "amazfit", "xiaomi", "mifit", "huawei",
                                          "ultrahuman", "ringconn", "wahoo", "wahoofitness", "samsung",
                                          "fittrackhealth"]   // 2026-11-27: the Hume Band (com.elink.fittrackhealth)

    static func isWearableBundle(_ bundle: String) -> Bool {
        let separators: CharacterSet = CharacterSet(charactersIn: ".-_")
        let parts: [String] = bundle.lowercased().components(separatedBy: separators)
        for part in parts {
            if wearableWords.contains(part) { return true }
        }
        return false
    }

    /// W1245/W1247 — the iPhone, an Apple Watch, or a known wearable's app. Nothing else counts.
    static func isLegit(_ bundle: String, _ name: String) -> Bool {
        if bundle.isEmpty { return false }
        if bundle.lowercased().hasPrefix("com.apple.health.") { return true }
        return isWearableBundle(bundle)
    }

    /// app.js `_totalFromHealthSamples` for today (W1245/W1247): the legitimate source with the most
    /// (phone, watch, ring, band; never added together). An unknown app never counts, even alone.
    static func total(_ samples: [HKSample]) -> Double {
        var bySource: [String: Double] = [:]
        for sample in samples {
            guard let quantity = sample as? HKQuantitySample else { continue }
            let source = quantity.sourceRevision.source
            let bundle: String = source.bundleIdentifier
            if isManual(bundle) { continue }
            if !isLegit(bundle, source.name) { continue }
            let value: Double = quantity.quantity.doubleValue(for: HKUnit.count())
            if !(value > 0) { continue }
            let soFar: Double = bySource[bundle] ?? 0
            bySource[bundle] = soFar + value
        }
        var best: Double = 0
        for (_, sum) in bySource {
            if sum > best { best = sum }
        }
        return best.rounded()
    }

    /// app.js `getAnyWorkoutsBetween` summed: every workout started today, any type, its length
    /// from start to end; one typed into the Health app or logged by a Shortcut never counts,
    /// and one shorter than a minute is noise (HEALTHKIT_WORKOUT_SAMPLE_MIN_MIN).
    static func workoutMinutes(_ samples: [HKSample]) -> Double {
        var total: Double = 0
        for sample in samples {
            guard let workout = sample as? HKWorkout else { continue }
            if isManual(workout.sourceRevision.source.bundleIdentifier) { continue }
            let seconds: Double = workout.endDate.timeIntervalSince(workout.startDate)
            let minutes: Double = seconds / 60
            if minutes >= 1 { total += minutes }
        }
        return total
    }

    /// app.js `getSleepBetween`: the night keyed to today is every asleep sample whose start,
    /// moved on four hours, lands on today; its length is the time COVERED, not the sum (two
    /// trackers on one night do not double it). In-bed and awake samples are not sleep.
    static func sleepHours(_ samples: [HKSample], _ now: Date) -> Double {
        let today = ReadyHuntClock.dayKey(now)
        var starts: [Double] = []
        var ends: [Double] = []
        for sample in samples {
            guard let stage = sample as? HKCategorySample else { continue }
            if isManual(stage.sourceRevision.source.bundleIdentifier) { continue }
            if stage.value == HKCategoryValueSleepAnalysis.inBed.rawValue { continue }
            if stage.value == HKCategoryValueSleepAnalysis.awake.rawValue { continue }
            let shifted = stage.startDate.addingTimeInterval(4 * 60 * 60)
            if ReadyHuntClock.dayKey(shifted) != today { continue }
            let from: Double = stage.startDate.timeIntervalSince1970
            let to: Double = stage.endDate.timeIntervalSince1970
            if to > from {
                starts.append(from)
                ends.append(to)
            }
        }
        let order: [Int] = starts.indices.sorted { starts[$0] < starts[$1] }
        var covered: Double = 0
        var coveredEnd: Double = -Double.greatestFiniteMagnitude
        for index in order {
            let from: Double = max(starts[index], coveredEnd)
            let to: Double = ends[index]
            if to > from { covered += to - from }
            if to > coveredEnd { coveredEnd = to }
        }
        return covered / 3600
    }
}

// MARK: - The words (no exclamation marks; the hunter's own number, never a guess)

enum ReadyHuntCopy {
    static func title(_ count: Int, _ words: ReadyHuntWords?) -> String {
        if let said = words {
            if count == 1 { return said.title }
            return ReadyHuntWords.fill(said.titleMany, [String(count)])
        }
        if count == 1 { return "A hunt is ready" }
        return "\(count) hunts are ready"
    }

    static func sleepMinutes(_ value: Double) -> Int {
        return Int((value * 60 + 0.000001).rounded(.down))
    }

    /// 10412 -> "10,412"
    static func grouped(_ value: Double) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        formatter.locale = Locale(identifier: "en_US")
        formatter.maximumFractionDigits = 0
        let rounded: Double = value.rounded()
        return formatter.string(from: NSNumber(value: rounded)) ?? String(Int(rounded))
    }

    static func number(_ metric: String, _ value: Double) -> String {
        if metric == "sleep" {
            let minutes: Int = sleepMinutes(value)
            let hours: Int = minutes / 60
            let rest: Int = minutes % 60
            if rest == 0 { return "\(hours) h last night" }
            return "\(hours) h \(rest) m last night"
        }
        let text: String = grouped(value)
        if metric == "steps" { return "\(text) steps today" }
        if metric == "workout" { return "\(text) workout minutes today" }
        return "\(text) flights today"
    }

    /// W1619 — the same sentence in the app's language; nil when there is no line for it.
    static func bodyInWords(_ metric: String, _ value: Double, _ count: Int, _ lead: String, _ said: ReadyHuntWords) -> String? {
        var kind: String = metric
        var parts: [String] = []
        if metric == "sleep" {
            let minutes: Int = sleepMinutes(value)
            let rest: Int = minutes % 60
            parts.append(String(minutes / 60))
            if rest == 0 { kind = "sleepWhole" } else { parts.append(String(rest)) }
        } else {
            let text: String = grouped(value)
            parts.append(said.comma.isEmpty ? text : text.replacingOccurrences(of: ",", with: said.comma))
        }
        guard let lines = said.bodies[kind] else { return nil }
        if count == 1 { parts.append(lead) }
        if count > 2 { parts.append(String(count)) }
        let which: Int = min(max(count, 1), 3) - 1
        return ReadyHuntWords.fill(lines[which], parts)
    }

    static func body(_ metric: String, _ value: Double, _ count: Int, _ lead: String, _ words: ReadyHuntWords?) -> String {
        if let said = words, let line = bodyInWords(metric, value, count, lead, said) { return line }
        let head: String = number(metric, value)
        if count == 1 { return "\(head). \(lead) is yours." }
        if count == 2 { return "\(head). One tap takes both." }
        return "\(head). One tap takes all \(count)."
    }
}

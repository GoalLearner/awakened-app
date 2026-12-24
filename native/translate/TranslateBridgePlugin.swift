import Capacitor
import Foundation
import NaturalLanguage
import SwiftUI
import Translation
import UIKit

/// W1598 — TRANSLATE on the Community board, with Apple's own on-device translation
/// (owner 2026-12-24: "Let's do apple's version since it's completely free").
///
/// `app.js` (`_boardTrAsk`) sends the lines of one post and the app's language:
///   TranslateBridge.available()                          -> { ok }
///   TranslateBridge.translate({ lines, target, hint })   -> { lines } | { same: true }
///   rejects with UNAVAILABLE | UNSUPPORTED | CANCELLED | NO_MODEL | BUSY | FAILED
///
/// The words never leave the phone. The first time a pair of languages is needed, iOS itself
/// asks the hunter to download them. Needs iOS 18; on an older iPhone `available` says no and
/// the board shows no button. It does not run in the Simulator.
///
/// Apple hands out a session only inside SwiftUI's `translationTask`, and using one after its
/// view is gone is a crash, so an invisible view is added for one translation and removed
/// only after Apple has answered.
///
/// MAIN APP target only. Installed by scripts/prep-local-build.sh (step 8f), which also names
/// the class in capacitor.config.json (Capacitor registers plugins from that list) and links
/// Translation weakly: the framework does not exist on iOS 15 and 16. No iOS 18 type may be a
/// stored property of a class here, or older iPhones can crash at launch.
@objc(TranslateBridgePlugin)
public class TranslateBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TranslateBridgePlugin"
    public let jsName = "TranslateBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "translate", returnType: CAPPluginReturnPromise)
    ]

    private var busy: Bool = false   // main thread only

    @objc func available(_ call: CAPPluginCall) {
        if #available(iOS 18.0, *) {
            call.resolve(["ok": true])
        } else {
            call.resolve(["ok": false])
        }
    }

    @objc func translate(_ call: CAPPluginCall) {
        guard #available(iOS 18.0, *) else {
            call.reject("Needs iOS 18", "UNAVAILABLE")
            return
        }
        let lines: [String] = call.getArray("lines", String.self) ?? []
        let target: String = call.getString("target") ?? ""
        let hint: String = call.getString("hint") ?? ""
        if lines.isEmpty || target.isEmpty {
            call.reject("Nothing to translate", "FAILED")
            return
        }
        Task { @MainActor in
            await self.run(call, lines: lines, target: target, hint: hint)
        }
    }

    @available(iOS 18.0, *)
    @MainActor
    private func run(_ call: CAPPluginCall, lines: [String], target: String, hint: String) async {
        guard !busy, let parent: UIViewController = bridge?.viewController else {
            call.reject("Another translation is running", "BUSY")
            return
        }
        busy = true
        defer { busy = false }

        let from: String? = TranslateBridgePlugin.language(of: lines.joined(separator: "\n"), hint: hint)
        if from == target {
            call.resolve(["same": true])
            return
        }
        let to: Locale.Language = Locale.Language(identifier: target)
        var source: Locale.Language?   // nil: Apple works it out, or asks the hunter
        if let code: String = from {
            let found: Locale.Language = Locale.Language(identifier: code)
            let status: LanguageAvailability.Status = await LanguageAvailability().status(from: found, to: to)
            if status == .unsupported {
                call.reject("Language not supported", "UNSUPPORTED")
                return
            }
            source = found
        }

        do {
            let out: [String] = try await translated(lines, from: source, to: to, over: parent)
            call.resolve(["lines": out])
        } catch {
            call.reject(error.localizedDescription, TranslateBridgePlugin.code(of: error))
        }
    }

    @available(iOS 18.0, *)
    @MainActor
    private func translated(_ lines: [String], from source: Locale.Language?, to target: Locale.Language, over parent: UIViewController) async throws -> [String] {
        var host: UIViewController?
        defer {
            host?.willMove(toParent: nil)
            host?.view.removeFromSuperview()
            host?.removeFromParent()
        }
        return try await withCheckedThrowingContinuation { (answer: CheckedContinuation<[String], Error>) in
            var answered: Bool = false
            let view: TranslateHostView = TranslateHostView(lines: lines, source: source, target: target) { result in
                if answered { return }
                answered = true
                answer.resume(with: result)
            }
            let child: UIViewController = UIHostingController(rootView: view)
            child.view.frame = parent.view.bounds
            child.view.backgroundColor = .clear
            child.view.isUserInteractionEnabled = false
            parent.addChild(child)
            parent.view.addSubview(child.view)
            child.didMove(toParent: parent)
            host = child
        }
    }

    /// The post's language as a two-letter code (Chinese keeps its script). `hint` is what the app took it for.
    private static func language(of text: String, hint: String) -> String? {
        let recognizer = NLLanguageRecognizer()
        if !hint.isEmpty {
            recognizer.languageHints = [NLLanguage(rawValue: hint): 0.8]
        }
        recognizer.processString(text)
        guard let found: NLLanguage = recognizer.dominantLanguage, found != .undetermined else { return nil }
        return found.rawValue
    }

    private static func code(of error: Error) -> String {
        if error is CancellationError { return "CANCELLED" }
        let e = error as NSError
        if e.domain == NSCocoaErrorDomain && e.code == NSUserCancelledError { return "CANCELLED" }
        if e.domain == "TranslationErrorDomain" && e.code == 16 { return "NO_MODEL" }   // "Offline models not available"
        return "FAILED"
    }
}

@available(iOS 18.0, *)
private struct TranslateHostView: View {
    let lines: [String]
    let source: Locale.Language?
    let target: Locale.Language
    let done: @MainActor (Result<[String], Error>) -> Void
    @State private var configuration: TranslationSession.Configuration?

    var body: some View {
        let texts: [String] = lines
        let finish: @MainActor (Result<[String], Error>) -> Void = done
        return Color.clear
            .accessibilityHidden(true)
            .translationTask(configuration) { session in
                do {
                    let requests: [TranslationSession.Request] = texts.map { TranslationSession.Request(sourceText: $0) }
                    let responses: [TranslationSession.Response] = try await session.translations(from: requests)
                    let out: [String] = responses.map { $0.targetText }
                    await finish(.success(out))
                } catch {
                    await finish(.failure(error))
                }
            }
            .onAppear {
                if configuration == nil {
                    configuration = TranslationSession.Configuration(source: source, target: target)
                }
            }
    }
}

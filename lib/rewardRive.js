/* rewardRive.js: the moments drawn by Rive rigs. A relic coming out of a tear in the air (every relic reveal), a rank
 * letter cracking into the next one (a rank-up, and the short version for a division-up), and batch 2: the STRIKE, the
 * pact flame, ARISE, the Wardrobe medallion, the launch logo and the Status tab's hunter (RR.play* below).
 *
 * PLAY, THEN REST. A rig plays once and is then removed: on its `settled` event the state machine is paused, the
 * screen's own picture (the relic card, the rank letter) is shown over it, and the rig is torn down (cleanup, canvas
 * removed). Nothing keeps drawing. The one loop is the profile card's aura (RR.playAura, owner 2026-12-06): it draws
 * only while that card is open and is stopped when the card closes, re-renders or the app goes to the background (W714).
 *
 * A file exported with Rive's Free-plan splash is never used: see splashCheck below.
 *
 * The safeguards are the battle rigs' (fighterRive.js): the runtime is loaded only when a rig is needed (one shared
 * loader, FighterRive._lib), a lost or missing WebGL context means no rig at all, and the screen keeps its own picture
 * until the rig has really drawn. The rig loads in a holder off the edge of the screen and moves into place once it has
 * drawn and the screen's own entrance is over (notBefore): where it lands is read then, not while the screen moves. Anything that fails hands the moment back to the screen's own animation (onFail).
 *
 * Settings (kill switches) sit beside the battle rigs' in BATTLE_FEEL.rive:
 *   BATTLE_FEEL.rive.drops.enabled   false = every relic reveal is the screen's own animation, as before
 *   BATTLE_FEEL.rive.rankUp.enabled  false = rank-ups and division-ups are the screens' own, as before
 *
 * The .riv contracts (tools/rive/build_reward_rigs.py writes both rigs and documents them):
 *   relic_reveal  state machine "Reveal": number rarity (0 common, 1 rare, 2 ultra-rare, 3 mythic), triggers open, skip;
 *                 events burst, settled; referenced image "relic" (the app hands over the relic's picture)
 *   rank_up       state machine "Rank": numbers fromRank, toRank (0 E .. 6 S+), division (0 = new letter, 1 = II,
 *                 2 = I), bool marks, trigger play; events impact, settled; referenced images letterOld, letterNew
 */
(function () {
  'use strict';
  var F = window.BATTLE_FEEL;
  if (!F) return;
  var R = F.rive = F.rive || {};
  R.drops = R.drops || {
    enabled: true,                     // the relic reveal rig (false = the reveal screen's own animation)
    // which tiers get the rig. Mythic keeps its own eleven-second Eclipse Coronation; add 'mythic' to give it the rig.
    tiers: ['common', 'rare', 'ultra_rare'],
    firstDrawMs: 2500,                 // a rig that has not drawn by then gives the reveal back to the screen
    dprCap: 1.5,                       // its pixel ratio (glows and a moving card; the settled card is the screen's own)
    failsafeMs: [2400, 3200, 3900, 4600],   // by tier: the most a reveal can take before the screen takes over anyway
  };
  R.rankUp = R.rankUp || {
    enabled: true,                     // the rank rig (false = the rank-up and division screens' own animation)
    firstDrawMs: 2000,
    failsafeMs: 4200,
  };
  var DIR = (R.dir || 'assets/rive/');
  var TIERS = ['common', 'rare', 'ultra_rare', 'mythic'];
  var RANKS = ['E', 'D', 'C', 'B', 'A', 'S', 'S+'];
  var ART = { w: 600, h: 800, card: 250 };          // relic_reveal: the artboard, and the settled card's width in it
  var RANK_ART = { size: 768, font: 150 };          // rank_up: the artboard, and the letter pictures' font size

  var RR = window.RewardRive = {};
  var live = [];                                    // the rigs playing now (for tests, the perf run and stop())

  function reduced() { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; } }
  function FR() { return window.FighterRive || null; }
  function glBad() { var fr = FR(); return !!(R.needsGL !== false && fr && fr._glLost && fr._glLost()); }
  var manP = null;
  function manifest() {
    if (!manP) {
      manP = fetch((R.manifest || 'assets/rive/manifest.json'), { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { return (j && Array.isArray(j.rewards)) ? j.rewards : []; })
        .catch(function () { return []; });
    }
    return manP;
  }
  RR._resetManifest = function () { manP = null; stampP = {}; stamped = {}; };

  // THE RIVE SPLASH GUARD. A .riv exported on Rive's Free plan carries Rive's splash card (an artboard named Watermark):
  // every time the file loads, the runtime first draws about 2.3 s of an opaque black card, then the rig. The shipped
  // files are exported on a paid plan and carry none (a test checks every file in assets/rive). Should a Free-plan
  // export ever land here, it is not used: nothing is loaded, the screen keeps its own animation, and the console says
  // why.
  var stampP = {}, stamped = {};
  function splashCheck(file) {
    if (!stampP[file]) {
      stampP[file] = fetch(DIR + file + '.riv').then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (ab) {
        if (!ab) return false;
        var b = new Uint8Array(ab), k = [87, 97, 116, 101, 114, 109, 97, 114, 107];   // "Watermark": the splash's artboard
        outer: for (var i = 0; i + k.length <= b.length; i++) {
          for (var j = 0; j < k.length; j++) if (b[i + j] !== k[j]) continue outer;
          return true;
        }
        return false;
      }).catch(function () { return false; }).then(function (yes) {
        stamped[file] = yes;
        if (yes) { try { console.error('[RewardRive] ' + file + '.riv carries the Rive Free-plan splash; it will not play. Re-export it on a paid plan.'); } catch (_) {} }
        return yes;
      });
    }
    return stampP[file];
  }
  RR._splash = function () { return Object.assign({}, stamped); };

  /** Can a relic of this rarity get the rig right now? (Sync: the manifest is checked when it plays.) */
  RR.dropsOn = function (rarity) {
    var d = R.drops || {};
    return !!(F.enabled !== false && R.enabled !== false && d.enabled !== false && (d.tiers || []).indexOf(rarity) !== -1 && !reduced() && !glBad() && FR() && !stamped.relic_reveal);
  };
  RR.rankOn = function () {
    var d = R.rankUp || {};
    return !!(F.enabled !== false && R.enabled !== false && d.enabled !== false && !reduced() && !glBad() && FR() && !stamped.rank_up);
  };
  RR.rankIndex = function (id) { var i = RANKS.indexOf(String(id || 'E')); return i < 0 ? 0 : i; };

  // ── pictures handed to the rigs ────────────────────────────────────────────────────────────────────────────
  function canvasBytes(cv) {
    return new Promise(function (res) {
      try {
        cv.toBlob(function (b) {
          try { cv.width = cv.height = 0; } catch (_) {}   // W1470 — free it now: iOS counts canvas memory until it is collected
          if (!b) { res(null); return; }
          b.arrayBuffer().then(function (ab) { res(new Uint8Array(ab)); }, function () { res(null); });
        }, 'image/png');
      } catch (_) { res(null); }
    });
  }
  // the relic's picture, drawn to cover a 256 x 256 square (the rig's art window crops it as the card's art box does)
  function relicBytes(src) {
    return new Promise(function (res) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 256;
      var g = cv.getContext('2d');
      var plain = function () {
        var gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#2a2147'); gr.addColorStop(1, '#0b0912');
        g.fillStyle = gr; g.fillRect(0, 0, 256, 256); canvasBytes(cv).then(res);
      };
      if (!src) { plain(); return; }
      var im = new Image();
      im.onload = function () {
        try {
          var s = Math.max(256 / im.naturalWidth, 256 / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
          g.drawImage(im, (256 - w) / 2, (256 - h) / 2, w, h);
        } catch (_) {}
        canvasBytes(cv).then(res);
      };
      im.onerror = plain;
      im.src = src;
    });
  }
  // a rank letter in the screen's own font and colour; its text box (ascent + descent) centred in the square, so the
  // rig's letter sits exactly where the screen's letter is (see letterAnchor)
  function letterBytes(text, family, weight, color) {
    var font = (weight || '700') + ' ' + RANK_ART.font + 'px ' + (family || 'serif');
    var ready = (document.fonts && document.fonts.load) ? document.fonts.load(font, text).catch(function () {}) : Promise.resolve();
    return ready.then(function () {
      var cv = document.createElement('canvas'); cv.width = cv.height = 256;
      var g = cv.getContext('2d');
      g.font = font; g.fillStyle = color || '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      var m = g.measureText(text), a = m.fontBoundingBoxAscent || RANK_ART.font * 0.8, d = m.fontBoundingBoxDescent || RANK_ART.font * 0.2;
      g.fillText(text, 128, 128 - (a + d) / 2 + a);
      return canvasBytes(cv);
    });
  }
  /** Where a letter element's glyphs are: the centre of its text's box (a Range, not the element's line box). */
  RR.letterAnchor = function (el) {
    try {
      var tn = null; for (var i = 0; i < el.childNodes.length; i++) if (el.childNodes[i].nodeType === 3 && /\S/.test(el.childNodes[i].nodeValue)) { tn = el.childNodes[i]; break; }
      if (tn) { var rg = document.createRange(); rg.selectNodeContents(tn); var r = rg.getBoundingClientRect(); if (r.width && r.height) return r; }
    } catch (_) {}
    return el.getBoundingClientRect();
  };

  // ── drawing check (fighterRive's, with a softer bar: a reward rig's first frame is a small spark or a letter) ──
  var probe = null;
  function drawn(cv) {
    try {
      if (!cv.width || !cv.height) return false;
      if (!probe) { probe = document.createElement('canvas'); probe.width = probe.height = 32; }
      var g = probe.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, 32, 32); g.drawImage(cv, 0, 0, 32, 32);
      var d = g.getImageData(0, 0, 32, 32).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] > 40) return true;
      return false;
    } catch (_) { return true; }
  }

  // ── one rig, played once ─────────────────────────────────────────────────────────────────────────────────────
  // spec: { file, sm, host, box: {width, height} (px), place() -> {left, top} (viewport px, read when the rig moves into
  //         place), images: { assetName: Promise<bytes> }, inputs(map), start(map) (fires the trigger), events: { name: fn },
  //         notBefore (ms after the call: it waits parked until then, e.g. for a screen's entrance to finish), firstDrawMs,
  //         failsafeMs, delay, fadeMs, onReady(), onSettled(), onFail(why),
  //         blank (its entry state draws nothing: it is placed as soon as it has loaded, without waiting for a first draw),
  //         hold (on settled the state machine is paused and its last frame stays on the screen until h.stop()),
  //         css (more style for the canvas: a z-index, the picture's own drop shadow),
  //         loop (it plays until h.stop(): no failsafe, no settle; once a second it checks its canvas is still on a
  //         shown page and stops itself when it is not: a re-render, a closed sheet),
  //         prepend (the canvas goes in as the host's first child: with css z-index 0 it draws under the host's content) }
  function play(spec) {
    var h = { done: false, rive: null, cv: null, park: null, map: null, started: false, timers: [], spec: spec, t0: Date.now() };
    live.push(h);
    var later = function (fn, ms) { h.timers.push(setTimeout(fn, ms)); };
    var clear = function () { h.timers.forEach(clearTimeout); h.timers = []; };
    var teardown = function (fadeMs) {
      clear();
      var r = h.rive, cv = h.cv, park = h.park;
      h.rive = null; h.map = null;
      try { r && r.pause(); } catch (_) {}
      var gone = function () {
        try { r && r.cleanup(); } catch (_) {}
        try { cv && cv.remove(); } catch (_) {}
        try { if (cv) cv.width = cv.height = 0; } catch (_) {}   // W1470 — its memory goes now, not at the next collection
        try { park && park.remove(); } catch (_) {}
        var i = live.indexOf(h); if (i !== -1) live.splice(i, 1);
      };
      if (fadeMs && cv && cv.isConnected) {
        try { cv.style.transition = 'opacity ' + fadeMs + 'ms ease'; cv.style.opacity = '0'; } catch (_) {}
        setTimeout(gone, fadeMs + 30);
      } else setTimeout(gone, 0);   // never inside the runtime's own draw (settled arrives mid-advance)
    };
    var fail = function (why) {
      if (h.done) return; h.done = true;
      teardown(0);
      try { spec.onFail && spec.onFail(why); } catch (_) {}
    };
    var settle = function () {
      if (h.done) return; h.done = true;
      try { h.rive && h.rive.pause(); } catch (_) {}   // the state machine stops here; the last frame stays on the canvas
      h.settledAt = Date.now();
      try { spec.onSettled && spec.onSettled(); } catch (_) {}
      if (spec.hold) { clear(); return; }               // resting on its last frame (paused: nothing draws) until stop()
      teardown(spec.fadeMs == null ? 320 : spec.fadeMs);
    };
    h.skip = function () {
      if (h.done) return;
      if (!h.started || !h.map) { settle(); return; }
      if (h.map.skip && h.map.skip.fire) { try { h.map.skip.fire(); } catch (_) { settle(); } }
      else settle();
    };
    h.stop = function (fadeMs) { if (h.done) { teardown(fadeMs || 0); return; } h.done = true; teardown(fadeMs || 0); };
    h.settle = settle;

    if (glBad()) { setTimeout(function () { fail('gl'); }, 0); return h; }
    manifest().then(function (ids) {
      if (h.done) return null;
      if (ids.indexOf(spec.file) === -1) { fail('manifest'); return null; }
      return splashCheck(spec.file).then(function (yes) { return yes ? (fail('splash'), null) : ids; });
    }).then(function (ids) {
      if (!ids || h.done) return;
      var fr = FR(); if (!fr || !fr._lib) { fail('runtime'); return; }
      var imgs = spec.images || {}, names = Object.keys(imgs);
      Promise.all([fr._lib()].concat(names.map(function (n) { return imgs[n]; }))).then(function (got) {
        if (h.done) return;
        var rv = got[0], bytes = {};
        names.forEach(function (n, i) { bytes[n] = got[i + 1]; });
        if (glBad()) { fail('gl'); return; }
        try { rv.RuntimeLoader.setWasmUrl(R.wasm || 'lib/rive/rive.wasm'); } catch (_) {}
        var box = spec.box, dpr = Math.min(spec.dprCap || R.dprCap || 2, window.devicePixelRatio || 1);
        var cv = document.createElement('canvas'); cv.className = 'rr-rive'; cv.setAttribute('aria-hidden', 'true');
        // The canvas is only the part of the rig's box that is on the screen (a relic's box is wider and taller than a
        // phone), and the artboard is laid out over the whole box through the layout's bounds: about half the pixels.
        var lay = function (at) {
          var vw = window.innerWidth || box.width, vh = window.innerHeight || box.height;
          var x0 = Math.max(0, -at.left), y0 = Math.max(0, -at.top);
          var x1 = Math.min(box.width, vw - at.left), y1 = Math.min(box.height, vh - at.top);
          // W1486 — a loop keeps its whole box: one placed while its sheet slid in was cut to the part then on the
          // screen and stayed cut (the card's aura and hunter clipped, and its hunter check never saw the hunter)
          if (spec.loop || x1 - x0 < 8 || y1 - y0 < 8) { x0 = 0; y0 = 0; x1 = box.width; y1 = box.height; }
          // W1611 — a rig wider than its card is cut to the inside of the card's frame: the leader's sparks ran past the
          // card and the whole board could be slid sideways
          if (spec.inHost && spec.host) {
            var ir = spec.host.getBoundingClientRect(), il = ir.left + spec.host.clientLeft - at.left, it = ir.top + spec.host.clientTop - at.top;
            var a0 = Math.max(0, il), b0 = Math.max(0, it), a1 = Math.min(box.width, il + spec.host.clientWidth), b1 = Math.min(box.height, it + spec.host.clientHeight);
            if (spec.inHost === 'x') { b0 = y0; b1 = y1; }   // sides only: the climb's burst keeps the whole row's height
            if (a1 - a0 >= 8 && b1 - b0 >= 8) { x0 = a0; y0 = b0; x1 = a1; y1 = b1; }
          }
          var w = x1 - x0, hh = y1 - y0;
          cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(hh * dpr));
          cv.style.width = w + 'px'; cv.style.height = hh + 'px';
          if (h.rive && rv.Layout) {
            try { h.rive.layout = new rv.Layout({ fit: rv.Fit.Contain, alignment: rv.Alignment.Center, minX: -x0 * dpr, minY: -y0 * dpr, maxX: (box.width - x0) * dpr, maxY: (box.height - y0) * dpr }); } catch (_) {}
          }
          return { x: x0, y: y0 };
        };
        var first = { left: 0, top: 0 };
        try { if (spec.place) first = spec.place(); } catch (_) {}
        cv.style.cssText = 'position:absolute;pointer-events:none;' + (spec.css || '');
        var clip = lay(first);
        var park = document.createElement('div'); park.className = 'bf-rive-park'; park.setAttribute('aria-hidden', 'true');
        park.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none;width:' + cv.style.width + ';height:' + cv.style.height + ';';
        park.appendChild(cv); document.body.appendChild(park);
        h.cv = cv; h.park = park;
        var pending = [];
        var opts = {
          src: DIR + spec.file + '.riv', canvas: cv, stateMachines: spec.sm, autoplay: true,
          // One shared WebGL context for every rig (owner 2026-12-06, build 748: a card's hunter went missing and cards
          // were slow to open while the board's loops played). Without it each rig has its own context: on iPhone a
          // picture decoded while another rig's context was current never drew, and five contexts weigh on the phone.
          useOffscreenRenderer: R.offscreen !== false,
          assetLoader: function (asset) {
            try {
              if (asset && asset.isImage && bytes[asset.name]) {
                pending.push(rv.decodeImage(bytes[asset.name]).then(function (im) {
                  try { asset.setRenderImage(im); } catch (_) {}
                  try { im.unref && im.unref(); } catch (_) {}
                }));
                return true;
              }
            } catch (_) {}
            return false;
          },
          onLoad: function () {
            if (h.done) return;
            try {
              var ins = h.rive.stateMachineInputs(spec.sm) || [], map = {};
              for (var i = 0; i < ins.length; i++) map[ins[i].name] = ins[i];
              h.map = map;
              if (spec.inputs) spec.inputs(map);
            } catch (_) { fail('inputs'); return; }
            try {
              h.rive.on(rv.EventType.RiveEvent, function (e) {
                var nm = e && e.data && e.data.name;
                if (nm === 'settled') { settle(); return; }
                var fn = spec.events && spec.events[nm];
                if (fn && !h['ev_' + nm]) { h['ev_' + nm] = 1; try { fn(); } catch (_) {} }
              });
            } catch (_) {}
            Promise.all(pending).then(function () {
              var t0 = Date.now();
              (function wait() {
                if (h.done) return;
                if (glBad() || !h.rive) { fail('gl'); return; }
                if (!spec.blank && !drawn(cv)) {
                  if (Date.now() - t0 > (spec.firstDrawMs || 2500)) { fail('draw'); return; }
                  requestAnimationFrame(wait); return;
                }
                if (spec.notBefore && Date.now() < h.t0 + spec.notBefore) { requestAnimationFrame(wait); return; }
                if (!spec.host || !spec.host.isConnected) { fail('host'); return; }
                // into place: the host's own coordinates
                var hr = spec.host.getBoundingClientRect(), at = spec.place ? spec.place() : { left: 0, top: 0 };
                var c2 = lay(at);
                // W1611 — left/top count from inside the host's border: a row in a thick metal frame put its ring 12px off
                var bl = spec.host.clientLeft || 0, bt = spec.host.clientTop || 0;
                cv.style.left = (at.left + c2.x - hr.left - bl) + 'px'; cv.style.top = (at.top + c2.y - hr.top - bt) + 'px';
                if (spec.prepend) spec.host.insertBefore(cv, spec.host.firstChild); else spec.host.appendChild(cv);
                if (spec.loop) {
                  var watch = setInterval(function () {
                    if (h.done) { clearInterval(watch); return; }
                    var gone = !cv.isConnected; try { gone = gone || !cv.getClientRects().length; } catch (_) {}
                    if (gone) { clearInterval(watch); h.stop(0); }
                  }, 1000);
                }
                try { park.remove(); } catch (_) {}
                h.park = null;
                h.readyAt = Date.now();
                if (spec.board && boardHeld) { try { h.rive.pause(); } catch (_) {} }
                try { spec.onReady && spec.onReady(); } catch (_) {}
                var go = function () {
                  if (h.done) return;
                  h.started = true; h.startedAt = Date.now();
                  try { spec.start(h.map); } catch (_) { fail('start'); return; }
                  if (!spec.loop) later(function () { settle(); }, spec.failsafeMs || 4000);   // the most it may take; it rests anyway
                };
                if (spec.delay) later(go, spec.delay); else go();
              })();
            });
          },
          onLoadError: function () { fail('load'); },
        };
        try {
          if (rv.Layout && rv.Fit && rv.Alignment) opts.layout = new rv.Layout({ fit: rv.Fit.Contain, alignment: rv.Alignment.Center, minX: -clip.x * dpr, minY: -clip.y * dpr, maxX: (box.width - clip.x) * dpr, maxY: (box.height - clip.y) * dpr });
          h.rive = new rv.Rive(opts);
        } catch (_) { fail('create'); }
      }, function () { fail('runtime'); });
    });
    return h;
  }

  /** The relic reveal. o: { host (the reveal overlay), card (the screen's card: the settled card lands on it),
   *  rarity ('common' ..), art (the relic's picture url), onBurst(tier), onReady(), onSettled(), onFail(why) } */
  RR.playDrop = function (o) {
    var tier = Math.max(0, TIERS.indexOf(o.rarity));
    var cr = o.card.getBoundingClientRect();
    var s = (cr.width || 280) / ART.card, w = ART.w * s, hh = ART.h * s;
    var d = R.drops || {};
    return play({
      file: 'relic_reveal', sm: 'Reveal', host: o.host,
      box: { width: w, height: hh },
      place: function () { var r = o.card.getBoundingClientRect(); return { left: r.left + r.width / 2 - w / 2, top: r.top + r.height / 2 - hh / 2 }; },
      images: { relic: relicBytes(o.art) },
      inputs: function (m) { if (m.rarity) m.rarity.value = tier; },
      start: function (m) { m.open.fire(); },
      events: { burst: function () { o.onBurst && o.onBurst(tier); } },
      firstDrawMs: d.firstDrawMs, failsafeMs: (d.failsafeMs || [])[tier] || 4000, dprCap: d.dprCap,
      onReady: o.onReady, onSettled: o.onSettled, onFail: o.onFail,
    });
  };

  /** A rank moment. o: { host (the screen), letter (the element showing the letter), from, to (rank ids), division
   *  (0 a new letter, 1 II, 2 I), marks (bool), fromColor, toColor, notBefore (ms: it moves into place no sooner),
   *  delay (ms between moving into place and playing), onImpact(), onReady(), onSettled(), onFail(why) } */
  RR.playRank = function (o) {
    var el = o.letter, cs = null; try { cs = getComputedStyle(el); } catch (_) {}
    var px = cs ? parseFloat(cs.fontSize) || 38 : 38;
    var fam = cs ? cs.fontFamily : 'serif', wt = cs ? cs.fontWeight : '700';
    var s = px / RANK_ART.font, size = RANK_ART.size * s;
    var rk = R.rankUp || {};
    return play({
      file: 'rank_up', sm: 'Rank', host: o.host,
      box: { width: size, height: size },
      place: function () { var a = RR.letterAnchor(el); return { left: a.left + a.width / 2 - size / 2, top: a.top + a.height / 2 - size / 2 }; },
      images: { letterOld: letterBytes(o.fromText || o.from, fam, wt, o.fromColor), letterNew: letterBytes(o.toText || o.to, fam, wt, o.toColor) },
      inputs: function (m) {
        if (m.fromRank) m.fromRank.value = RR.rankIndex(o.from);
        if (m.toRank) m.toRank.value = RR.rankIndex(o.to);
        if (m.division) m.division.value = Math.max(0, Math.min(2, o.division | 0));
        if (m.marks) m.marks.value = o.marks !== false;
      },
      start: function (m) { m.play.fire(); },
      events: { impact: function () { o.onImpact && o.onImpact(); } },
      firstDrawMs: rk.firstDrawMs, failsafeMs: rk.failsafeMs, delay: o.delay || 0, fadeMs: o.fadeMs, notBefore: o.notBefore || 0,
      onReady: o.onReady, onSettled: o.onSettled, onFail: o.onFail,
    });
  };

  // ── Batch 2: six more moments (owner 2026-12-05, "Do 1-6"). Each is a rig played once over the app's own picture,
  // which stays the picture of record: a rig that cannot play (no file in the manifest, a splash-marked file, no WebGL,
  // reduced motion, its switch off) leaves the moment exactly as it was before. Contracts: tools/rive/build_<rig>.py.
  R.moments = R.moments || {
    strike:   { enabled: true, failsafeMs: 1400, maxLive: 3 },   // the STRIKE on a boss's plate (Hunts tab)
    flame:    { enabled: true, failsafeMs: 2600 },               // the pact flame's hero (Pact Flames)
    arise:    { enabled: true, failsafeMs: 3600, readyByMs: 450 },  // smoke and the burst behind a rising shadow (ARISE)
    showcase: { enabled: true, failsafeMs: 1800 },               // the Wardrobe medallion, when the look changes
    logo:     { enabled: true, failsafeMs: 1800, readyByMs: 900 },  // the launch logo, forged in
    hunter:   { enabled: true, failsafeMs: 6200, gapMs: 20000 }, // the Status tab's hunter takes two breaths
    // batch 3 (owner 2026-12-05, "everything on this list but ascent")
    levelup:  { enabled: true, failsafeMs: 2600 },               // behind the LEVEL UP screen's number
    wisp:     { enabled: true, failsafeMs: 1600, maxLive: 4 },   // the Shadow Army roster: march, rest, and a stir as it opens
    payout:   { enabled: true, failsafeMs: 1800 },               // the win screen's XP and souls cells, as they count up
    xpbar:    { enabled: true, failsafeMs: 1600 },               // the header's daily XP bar, as it fills (and past 100)
    // onboarding (owner 2026-12-06, "Build all four"): the first run, made to feel alive
    obMark:   { enabled: true, failsafeMs: 2200, readyByMs: 260 },  // the tap on the mark: the charge, the cracks of light, the seam
    obWolf:   { enabled: true, failsafeMs: 2000 },               // the Steel Wolf: its eyes wake, then the strike lands
    obRelic:  { enabled: true, failsafeMs: 1800, maxLive: 3 },   // a Twin Maw relic turning: a burst in its rarity's colour
    obGate:   { enabled: true, failsafeMs: 2600, readyByMs: 300 },  // the license pulled through the Gate at the very end
    // the profile card's aura (owner 2026-12-06, "Put it in the app and do the other four"): a loop round the hunter
    aura:     { enabled: true, dprCap: 2, firstDrawMs: 2500 },
    // the Steps board (owner 2026-12-06, "let's add the four on the list"): the leader's card and the 2nd and 3rd
    // places' rings loop while the board is open; the climb and the 100K stamp play once
    lbLeader: { enabled: true },
    lbRing:   { enabled: true },
    lbAura:   { enabled: true },   // the top three's own aura on their crest (lb_aura_<id>)
    lbClimb:  { enabled: true, failsafeMs: 2200 },
    lbStamp:  { enabled: true, failsafeMs: 1800 },
    // the mythics' 3D relics (owner 2026-12-06, "yes build all 3 and preview"): an aura behind the turning relic in
    // its preview (a tap flares it), and the seal over its tile that breaks the first time you see it owned
    mythicAura: { enabled: true, dprCap: 2 },
    mythicSeal: { enabled: true, failsafeMs: 2600 },
  };
  var MOMENT_FILE = { mythicAura: 'mythic_aura_nightfall_blade', mythicSeal: 'mythic_seal', lbLeader: 'lb_leader', lbRing: 'lb_ring_silver', lbClimb: 'lb_climb', lbStamp: 'lb_stamp', arise: 'shadow', hunter: 'hunter_idle', wisp: 'shadow_wisp', obMark: 'ob_mark', obWolf: 'ob_wolf', obRelic: 'ob_relic', obGate: 'ob_gate' };
  RR.momentOn = function (name) {
    var m = (R.moments || {})[name] || {};
    return !!(F.enabled !== false && R.enabled !== false && m.enabled !== false && !reduced() && !glBad() && FR() && !stamped[MOMENT_FILE[name] || name]);
  };
  // a fixed layer over the page for rigs whose box spills past their element (a strike's sparks fly off the row)
  function layer() {
    var el = document.getElementById('rr-layer');
    if (!el) { el = document.createElement('div'); el.id = 'rr-layer'; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:60;'; document.body.appendChild(el); }
    return el;
  }
  function centreBox(r, w, hh) { return { left: r.left + r.width / 2 - w / 2, top: r.top + r.height / 2 - hh / 2 }; }

  /** 1. STRIKE. o: { plate (the boss's round plate), tier (0 a strike, 1 the one that fills the day's 100), onHit() } */
  var STRIKE = { art: 400, plate: 120 };
  RR.playStrike = function (o) {
    var m = R.moments.strike, n = live.filter(function (h) { return h.spec.file === 'strike' && !h.done; }).length;
    if (!o || !o.plate || n >= (m.maxLive || 3)) return null;
    var pr = o.plate.getBoundingClientRect(); if (!pr.width) return null;
    var size = STRIKE.art * pr.width / STRIKE.plate;
    return play({
      file: 'strike', sm: 'Strike', host: layer(), box: { width: size, height: size }, blank: true, fadeMs: 0, dprCap: 1.5,
      place: function () { return centreBox(o.plate.getBoundingClientRect(), size, size); },
      inputs: function (mp) { if (mp.tier) mp.tier.value = o.tier ? 1 : 0; },
      start: function (mp) { mp.strike.fire(); },
      events: { hit: function () { o.onHit && o.onHit(); } },
      firstDrawMs: 1200, failsafeMs: m.failsafeMs,
    });
  };

  /** 2. The pact flame. o: { svg (the hero's .pf-bigflame), tier (0 SPARK .. 4 INFERNO), risk, tierUp } */
  RR.playFlame = function (o) {
    var svg = o && o.svg, host = svg && svg.parentNode; if (!host) return null;
    var m = R.moments.flame, r0 = svg.getBoundingClientRect(); if (!r0.width) return null;
    var show = function () { try { svg.style.visibility = ''; } catch (_) {} };
    return play({
      file: 'flame', sm: 'Flame', host: host, box: { width: r0.width, height: r0.height }, blank: true, fadeMs: 0,
      css: 'filter:drop-shadow(0 6px 22px rgba(255,122,60,.5));',
      place: function () { return svg.getBoundingClientRect(); },
      inputs: function (mp) { if (mp.tier) mp.tier.value = Math.max(0, Math.min(4, o.tier | 0)); if (mp.risk) mp.risk.value = !!o.risk; },
      start: function (mp) { (o.tierUp && mp.tierUp ? mp.tierUp : mp.play).fire(); },
      onReady: function () { try { svg.style.visibility = 'hidden'; } catch (_) {} },
      onSettled: show, onFail: show, firstDrawMs: 1500, failsafeMs: m.failsafeMs,
    });
  };

  /** 3. ARISE. o: { stage (.arise-stage), art (.arise-art), onReady(), onImpact(), onFail(why) }. It rests on its last
   *  frame (h.stop() when the pact is sealed). */
  var ARISE = { w: 600, h: 800, fig: 360, feet: 560 };
  RR.playArise = function (o) {
    if (!o || !o.stage || !o.art) return null;
    var m = R.moments.arise, sr = o.stage.getBoundingClientRect();
    var s = (sr.width * 0.78) / ARISE.fig, w = ARISE.w * s, hh = ARISE.h * s;
    return play({
      file: 'shadow', sm: 'Arise', host: o.stage, box: { width: w, height: hh }, blank: true, hold: true,
      // the halo reaches the artboard's top edge; fade the canvas's top so it never ends in a straight line
      css: 'z-index:0;-webkit-mask-image:linear-gradient(to bottom,transparent,#000 16%);mask-image:linear-gradient(to bottom,transparent,#000 16%);',
      place: function () { var r = o.art.getBoundingClientRect(), b = r.height ? r.bottom : sr.top + sr.height * 0.6; return { left: r.left + r.width / 2 - w / 2, top: b - ARISE.feet * s }; },
      start: function (mp) { mp.rise.fire(); },
      events: { impact: function () { o.onImpact && o.onImpact(); } },
      onReady: o.onReady, onFail: o.onFail, firstDrawMs: 1500, failsafeMs: m.failsafeMs, dprCap: 1.5,
    });
  };

  /** 4. The Wardrobe medallion. o: { med (.wx-med), tier (0 violet, 1 gold) } */
  var SHOW = { art: 400, med: 232 };
  RR.playShowcase = function (o) {
    if (!o || !o.med) return null;
    var m = R.moments.showcase, r0 = o.med.getBoundingClientRect(); if (!r0.width) return null;
    var size = SHOW.art * (o.med.offsetWidth || r0.width) / SHOW.med;
    return play({
      file: 'showcase', sm: 'Show', host: layer(), box: { width: size, height: size }, blank: true, fadeMs: 0, dprCap: 1.5,
      place: function () { return centreBox(o.med.getBoundingClientRect(), size, size); },
      inputs: function (mp) { if (mp.tier) mp.tier.value = o.tier ? 1 : 0; },
      start: function (mp) { mp.play.fire(); },
      firstDrawMs: 1200, failsafeMs: m.failsafeMs, onFail: o.onFail,
    });
  };

  /** 5. The launch logo. o: { img (.splash-logo-img), onDone(rigPlayed) } — the img is hidden while the rig has it. */
  RR.playLogo = function (o) {
    var img = o && o.img, host = img && img.parentNode; if (!host) return null;
    var m = R.moments.logo, r0 = img.getBoundingClientRect(); if (!r0.width) return null;
    var done = false, fin = function (ok) { if (done) return; done = true; try { o.onDone && o.onDone(ok); } catch (_) {} };
    var h = play({
      file: 'logo', sm: 'Forge', host: host, box: { width: r0.width, height: r0.width }, blank: true, fadeMs: 0, dprCap: 2,
      css: 'filter:drop-shadow(0 0 14px rgba(245,158,11,.30));',
      place: function () { var r = img.getBoundingClientRect(); return { left: r.left + r.width / 2 - r0.width / 2, top: r.top + r.height / 2 - r0.width / 2 }; },
      start: function (mp) { mp.play.fire(); },
      onSettled: function () { fin(true); }, onFail: function () { fin(false); },
      firstDrawMs: 800, failsafeMs: m.failsafeMs,
    });
    return h;
  };

  /** 6. The Status tab's hunter: the player's own picture, two breaths, then the picture again. o: { img (#sc-avatar-img),
   *  force (skip the 20 s gap: the owner's Settings preview only) } */
  var HUNTER = { w: 400, h: 600 };
  var hunterAt = 0;
  /** mask (optional): filled with mask.pts, the [u, v] (0..1 of the 400 x 600 box) where the picture is solid */
  function hunterBytes(src, mask) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        var cv = document.createElement('canvas'); cv.width = HUNTER.w; cv.height = HUNTER.h;
        try {
          var k = Math.min(HUNTER.w / im.naturalWidth, HUNTER.h / im.naturalHeight), w = im.naturalWidth * k, hh = im.naturalHeight * k;
          var g = cv.getContext('2d');
          g.drawImage(im, (HUNTER.w - w) / 2, HUNTER.h - hh, w, hh);   // contain, bottom-centred
          if (mask) {
            mask.pts = [];
            var d = g.getImageData(0, 0, HUNTER.w, HUNTER.h).data;
            for (var j = 1; j < 24; j++) for (var i = 1; i < 16; i++) {
              var x = Math.round(i * HUNTER.w / 16), y = Math.round(j * HUNTER.h / 24);
              if (d[(y * HUNTER.w + x) * 4 + 3] >= 250) mask.pts.push([x / HUNTER.w, y / HUNTER.h]);
            }
          }
        } catch (_) { res(null); return; }
        canvasBytes(cv).then(res);
      };
      im.onerror = function () { res(null); };
      im.src = src;
    });
  }
  RR.playHunter = function (o) {
    var img = o && o.img, host = img && img.parentNode; if (!host || !img.complete || !img.naturalWidth) return null;
    var m = R.moments.hunter; if (!o.force && Date.now() - hunterAt < (m.gapMs || 0)) return null;   // force: the Settings preview only
    // the picture's place without its CSS bob (the bob's transform is taken back out of the on-screen rect)
    var base = function () {
      var r = img.getBoundingClientRect(), dx = 0, dy = 0;
      try { var t = getComputedStyle(img).transform; if (t && t !== 'none') { var mx = new DOMMatrix(t); dx = mx.m41; dy = mx.m42; } } catch (_) {}
      return { left: r.left - dx, top: r.top - dy, width: r.width, height: r.height, bottom: r.bottom - dy };
    };
    var r0 = base(); if (!r0.width || !r0.height) return null;
    hunterAt = Date.now();
    // the 2:3 box in which the rig (400 x 600: contain, bottom-centred) draws the picture at the very size the img shows it.
    // W1606 — it filled the img's box, so on a wide phone the hunter grew until the breath was over (owner 2026-12-26)
    var tall = img.naturalHeight / img.naturalWidth, w = Math.min(r0.height, r0.width * tall) / Math.min(1.5, tall), hh = w * 1.5;
    var show = function () { try { img.style.opacity = ''; } catch (_) {} };   // opacity, not visibility: a tap on it still opens the Wardrobe
    var bytes = hunterBytes(img.currentSrc || img.src);
    var h = play({
      file: 'hunter_idle', sm: 'Idle', host: host, box: { width: w, height: hh }, fadeMs: 160,
      css: 'filter:' + (getComputedStyle(img).filter || 'none') + ';',
      images: { hunter: bytes.then(function (b) { if (!b) throw new Error('img'); return b; }) },
      place: function () { var r = base(); return { left: r.left + r.width / 2 - w / 2, top: r.bottom - hh }; },
      start: function (mp) { mp.play.fire(); },
      onReady: function () {
        // the bob keeps going under the breath: the rig takes the same CSS animation, in step with the picture's
        try {
          var cs = getComputedStyle(img), an = img.getAnimations ? img.getAnimations()[0] : null;
          if (h && h.cv && cs.animationName && cs.animationName !== 'none' && an && an.currentTime != null) {
            h.cv.style.animation = cs.animationName + ' ' + cs.animationDuration + ' ' + cs.animationTimingFunction + ' infinite';
            h.cv.style.animationDelay = (-an.currentTime) + 'ms';
          }
        } catch (_) {}
        try { img.style.opacity = '0'; } catch (_) {}
      },
      onSettled: show, onFail: show, firstDrawMs: 1500, failsafeMs: m.failsafeMs, dprCap: 2,
    });
    var stop = h.stop; h.stop = function (ms) { show(); stop(ms); };   // stopped early, the picture comes back too
    return h;
  };

  // ── Batch 3 ─────────────────────────────────────────────────────────────────────────────────────────────────
  /** 7. LEVEL UP. o: { ov (#statup-ov), tier (0 a level, 1 a milestone, 2 mastered), onImpact() } — behind the card,
   *  in place of the CSS burst; centred where the burst was (50% across, 46% down). */
  RR.playLevelUp = function (o) {
    var ov = o && o.ov; if (!ov) return null;
    var m = R.moments.levelup, vw = window.innerWidth || 390, vh = window.innerHeight || 844, size = Math.min(vw * 1.05, 440);
    return play({
      file: 'levelup', sm: 'Level', host: ov, box: { width: size, height: size }, blank: true, fadeMs: 0, dprCap: 1.5, css: 'z-index:0;',
      place: function () { return { left: vw / 2 - size / 2, top: vh * 0.46 - size / 2 }; },
      inputs: function (mp) { if (mp.tier) mp.tier.value = Math.max(0, Math.min(2, o.tier | 0)); },
      start: function (mp) { mp.play.fire(); },
      events: { impact: function () { o.onImpact && o.onImpact(); } },
      onFail: o.onFail, firstDrawMs: 1200, failsafeMs: m.failsafeMs,
    });
  };

  /** 8. The Shadow Army roster. o: { art (.shr-art, 40 px), kind: 'march' | 'rest' | 'stir' } — the rig is 2.5x the
   *  thumbnail, centred on it, inside the row (the row is made the positioning box). */
  var WISP = { art: 200, thumb: 80 };
  RR.playWisp = function (o) {
    var art = o && o.art, row = art && art.parentNode; if (!row) return null;
    var m = R.moments.wisp, n = live.filter(function (h) { return h.spec.file === 'shadow_wisp' && !h.done; }).length;
    if (n >= (m.maxLive || 4)) return null;
    var r0 = art.getBoundingClientRect(); if (!r0.width) return null;
    if (getComputedStyle(row).position === 'static') row.style.position = 'relative';
    var size = WISP.art * r0.width / WISP.thumb, kind = ({ march: 'march', rest: 'rest' })[o.kind] || 'stir';
    return play({
      file: 'shadow_wisp', sm: 'Wisp', host: row, box: { width: size, height: size }, blank: true, fadeMs: 0, dprCap: 2,
      place: function () { return centreBox(art.getBoundingClientRect(), size, size); },
      start: function (mp) { mp[kind] && mp[kind].fire(); },
      firstDrawMs: 1200, failsafeMs: m.failsafeMs,
    });
  };

  /** 9. The win screen's reward cells. o: { cell (.hr-rc), kind (0 XP, 1 souls), onArrive() } — over the cell, inside it. */
  var PAY = { w: 400, h: 240, cell: 200 };
  RR.playPayout = function (o) {
    var cell = o && o.cell; if (!cell) return null;
    var m = R.moments.payout, r0 = cell.getBoundingClientRect(); if (!r0.width) return null;
    if (getComputedStyle(cell).position === 'static') cell.style.position = 'relative';
    var s = r0.width / PAY.cell, w = PAY.w * s, hh = PAY.h * s;
    return play({
      file: 'payout', sm: 'Payout', host: cell, box: { width: w, height: hh }, blank: true, fadeMs: 0, dprCap: 1.5,
      place: function () {   // the artboard's centre on the number (the label sits above it, so not the cell's middle)
        var c = cell.getBoundingClientRect(), b = cell.querySelector('.hr-big'), n = b ? b.getBoundingClientRect() : c;
        return { left: c.left + c.width / 2 - w / 2, top: n.top + n.height / 2 - hh / 2 };
      },
      inputs: function (mp) { if (mp.kind) mp.kind.value = o.kind ? 1 : 0; },
      start: function (mp) { mp.play.fire(); },
      events: { arrive: function () { o.onArrive && o.onArrive(); } },
      firstDrawMs: 1000, failsafeMs: m.failsafeMs,
    });
  };

  /** 10. The header's daily XP bar. o: { bar (the fill: .xp-strip-bar b), cross (the day passed 100) } — a head of light
   *  rides the fill's edge: the rig's `pos` follows the fill's own width every frame, so it is always where the app's
   *  tween has the bar. One at a time: a second gain while one plays only adds the sweep if the day crossed 100. */
  var xpLive = null;
  RR.playXpBar = function (o) {
    var fill = o && o.bar, track = fill && fill.parentNode, host = track && track.parentNode; if (!host) return null;
    if (xpLive && !xpLive.done) { if (o.cross && xpLive.map && xpLive.map.cross) { try { xpLive.map.cross.fire(); } catch (_) {} } return xpLive; }
    var m = R.moments.xpbar, r0 = track.getBoundingClientRect(); if (!r0.width) return null;
    var w = r0.width, hh = w / 10;
    var pct = function () { var v = parseFloat(fill.style.width); return isFinite(v) ? Math.max(0, Math.min(100, v)) : 0; };
    var h = play({
      file: 'xpbar', sm: 'Bar', host: host, box: { width: w, height: hh }, blank: true, fadeMs: 0, dprCap: 2,
      place: function () { var r = track.getBoundingClientRect(); return { left: r.left, top: r.top + r.height / 2 - hh / 2 }; },
      inputs: function (mp) { if (mp.pos) mp.pos.value = pct(); },
      start: function (mp) {
        mp.gain && mp.gain.fire(); if (o.cross && mp.cross) mp.cross.fire();
        (function follow() { if (h.done || !h.map) return; try { h.map.pos.value = pct(); } catch (_) {} requestAnimationFrame(follow); })();
      },
      firstDrawMs: 1000, failsafeMs: m.failsafeMs,
    });
    xpLive = h;
    return h;
  };

  // Warm-up: one throwaway draw of the relic rig off the screen, once per session, while a still screen is up: the
  // runtime, the file and the first draw are then ready. Measured at 390x844 with a 4x slower CPU, the first frame of a
  // reveal comes in about 44 ms instead of 124, a rank-up's in 49 instead of 204.
  // It first checks both files for the splash, so the screens know before they open whether a rig can play.
  var warmP = null;
  RR.warm = function () {
    if (warmP) return warmP;
    if (!(RR.dropsOn('rare') || RR.rankOn())) return Promise.resolve(false);
    warmP = manifest().then(function (ids) {
      var files = ['relic_reveal', 'rank_up'].filter(function (f) { return ids.indexOf(f) !== -1; });
      return Promise.all(files.map(splashCheck));
    }).then(function () {
      if (!RR.dropsOn('rare')) return false;
      return warmDraw();
    });
    return warmP;
  };
  function warmDraw() {
    return new Promise(function (res) {
      var park = document.createElement('div'); park.style.cssText = 'position:fixed;left:-10000px;top:0;width:60px;height:80px;pointer-events:none;';
      document.body.appendChild(park);
      var h = play({
        file: 'relic_reveal', sm: 'Reveal', host: park, box: { width: 60, height: 80 }, place: function () { return { left: -10000, top: 0 }; },
        images: { relic: relicBytes(null) }, start: function () {}, fadeMs: 0,
        onReady: function () { setTimeout(function () { h.stop(); try { park.remove(); } catch (_) {} res(true); }, 80); },
        onFail: function () { try { park.remove(); } catch (_) {} res(false); },
      });
    });
  }

  // ── Onboarding (owner 2026-12-06): four rigs over the first run's own screens. Each is effects only, drawn over the
  // screen's own picture, which stays the picture of record: a rig that cannot play leaves the screen as it was.
  // Contracts: tools/rive/build_ob_<rig>.py. A rig that has not started by readyByMs is dropped, so it never lands late.
  /** Fetch the runtime and the files ahead of the tap (the onboarding calls it as a screen opens). */
  RR.warmFiles = function (files) {
    try {
      var fr = FR(); if (fr && fr._lib) fr._lib().catch(function () {});
      manifest().then(function (ids) { (files || []).forEach(function (f) { if (ids.indexOf(f) !== -1) splashCheck(f); }); });
    } catch (_) {}
  };
  function onTime(h, ms) {
    if (h && ms) setTimeout(function () { if (!h.started && !h.done) { try { h.stop(0); } catch (_) {} try { h.spec.onFail && h.spec.onFail('late'); } catch (_) {} } }, ms);
    return h;
  }
  function screenBox(host) { var r = host.getBoundingClientRect(); return { r: r, box: { width: r.width, height: r.height } }; }

  /** The mark opens the Gate. o: { screen (the gate section) } — the screen runs its own charge and split as before. */
  RR.playObMark = function (o) {
    var host = o && o.screen; if (!host) return null;
    var m = R.moments.obMark, sb = screenBox(host); if (!sb.r.width) return null;
    // W1655 — the mark is the rune over the Gate now, high on the screen: the rig grows until, centred on it, it still covers the foot
    var at = function () { var r = host.getBoundingClientRect(), q = o.mark ? o.mark.getBoundingClientRect() : r; return { r: r, x: q.left + q.width / 2, y: q.top + q.height / 2 }; };
    var a0 = at(), k = Math.max(1, 2 * Math.max(a0.y - a0.r.top, a0.r.bottom - a0.y) / a0.r.height), bw = sb.box.width * k, bh = sb.box.height * k;
    return onTime(play({
      file: 'ob_mark', sm: 'Gate', host: host, box: { width: bw, height: bh }, blank: true, fadeMs: 0, dprCap: 1.5, css: 'z-index:5;',
      place: function () { var a = at(); return { left: a.x - bw / 2, top: a.y - bh / 2 }; },
      start: function (mp) { mp.open.fire(); },
      firstDrawMs: 800, failsafeMs: m.failsafeMs,
    }), m.readyByMs);
  };

  /** The Steel Wolf. o: { art (.ob4-wolf-art), img (its picture), mode 'wake' | 'strike', power (0 nothing, 1 it bleeds,
   *  2 beaten), onHit() } — laid over the picture so the eyes land on the eyes. */
  RR.playObWolf = function (o) {
    var art = o && o.art, img = o && o.img; if (!art || !img) return null;
    var m = R.moments.obWolf, ar = art.getBoundingClientRect(); if (!ar.width || !img.naturalWidth) return null;
    var cover = function () {
      // W1655 — ob-wolf.webp (752 x 1584) lies at the art's full width. The rig is a 1000 square whose eyes sit at (293,420)
      // and (464,411); the painting's are at (212,533) and (385,523), so the square is 1012 of its pixels, from (-84,108).
      var r = art.getBoundingClientRect(), k = img.offsetWidth / 752, w = 1012 * k;
      return { left: r.left + img.offsetLeft - 84 * k, top: r.top + img.offsetTop + 108 * k, width: w, height: w };
    };
    var c0 = cover(), strike = o.mode === 'strike';
    return play({
      file: 'ob_wolf', sm: 'Wolf', host: art, box: { width: c0.width, height: c0.height }, blank: true, fadeMs: 0, dprCap: 1.5, css: 'z-index:2;',
      place: function () { var c = cover(); return { left: c.left, top: c.top }; },
      inputs: function (mp) { if (mp.power) mp.power.value = Math.max(0, Math.min(2, o.power | 0)); },
      start: function (mp) { (strike ? mp.strike : mp.wake).fire(); },
      events: { hit: function () { o.onHit && o.onHit(); } },
      firstDrawMs: 800, failsafeMs: m.failsafeMs,
    });
  };

  /** A Twin Maw relic turning. o: { card (.ob4-relic), host (the screen's copy block), rarity ('common' ..) } */
  var OB_RELIC = { w: 360, h: 480, card: 120 };
  RR.playObRelic = function (o) {
    var card = o && o.card, host = o && o.host; if (!card || !host) return null;
    var m = R.moments.obRelic, n = live.filter(function (h) { return h.spec.file === 'ob_relic' && !h.done; }).length;
    if (n >= (m.maxLive || 3)) return null;
    var cr = card.getBoundingClientRect(); if (!cr.width) return null;
    var k = cr.width / OB_RELIC.card, w = OB_RELIC.w * k, hh = OB_RELIC.h * k;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    return play({
      file: 'ob_relic', sm: 'Flip', host: host, box: { width: w, height: hh }, blank: true, fadeMs: 0, dprCap: 1.5, css: 'z-index:3;',
      place: function () { return centreBox(card.getBoundingClientRect(), w, hh); },
      inputs: function (mp) { if (mp.rarity) mp.rarity.value = Math.max(0, TIERS.indexOf(o.rarity)); },
      start: function (mp) { mp.flip.fire(); },
      firstDrawMs: 800, failsafeMs: m.failsafeMs,
    });
  };

  /** The license through the Gate. o: { hand (.ob4-hand) } — frame 0 is the moment the hand splits. */
  RR.playObGate = function (o) {
    var host = o && o.hand; if (!host) return null;
    var m = R.moments.obGate, sb = screenBox(host); if (!sb.r.width) return null;
    return onTime(play({
      file: 'ob_gate', sm: 'Enter', host: host, box: sb.box, blank: true, fadeMs: 0, dprCap: 2, css: 'z-index:5;',
      place: function () { var r = host.getBoundingClientRect(); return { left: r.left, top: r.top }; },
      start: function (mp) { mp.enter.fire(); },
      onFail: o.onFail, firstDrawMs: 800, failsafeMs: m.failsafeMs,
    }), m.readyByMs);
  };

  // The launch logo. index.html hides the logo before the first paint only when the last launch found the rig able to play
  // (localStorage hb_rr_logo = '1'), so a launch never shows the logo and then takes it away. A launch that could not hide it
  // only checks the file for the next one. window.__rrLogoP resolves when the logo is the plain picture again (the splash
  // waits for it, capped, in app.js hideSplash).
  (function () {
    var root = document.documentElement, img = document.querySelector('#awakened-splash .splash-logo-img');
    var LS = 'hb_rr_logo', ok = function (v) { try { localStorage.setItem(LS, v ? '1' : '0'); } catch (_) {} };
    var reveal = function () { root.classList.add('rr-logo-show'); root.classList.remove('rr-logo-wait'); };
    if (!img) { reveal(); return; }
    var can = RR.momentOn('logo');
    if (!root.classList.contains('rr-logo-wait')) {
      if (!can) { ok(false); return; }
      manifest().then(function (ids) { return ids.indexOf('logo') === -1 ? true : splashCheck('logo'); }).then(function (bad) { ok(!bad); }, function () { ok(false); });
      return;
    }
    if (!can) { reveal(); ok(false); return; }
    var m = R.moments.logo, t0 = (window.performance && performance.now) ? performance.now() : 0;
    window.__rrLogoP = new Promise(function (res) {
      var h = null, late = setTimeout(function () { if (!h || !h.started) { try { h && h.stop(); } catch (_) {} reveal(); res(false); } }, Math.max(0, (m.readyByMs || 900) - t0));
      h = RR.playLogo({ img: img, onDone: function (played) { clearTimeout(late); if (played) img.style.transition = 'none'; reveal(); ok(played); try { window.__rrLogoDoneAt = performance.now(); } catch (_) {} res(played); } });
      if (!h) { clearTimeout(late); reveal(); ok(false); res(false); }
    });
  })();

  // ── The profile card's aura (owner 2026-12-06). The worn aura as a Rive loop round the hunter: each rig draws the
  // hunter's own picture between its back and front layers (tools/rive/build_auras.py), so the card's picture and its
  // CSS aura are hidden while the rig plays and come back when it stops or cannot play. One at a time.
  var AURA = { w: 480, h: 640, picL: 40, picT: 30, picH: 600 }, AURA_IDS = ['motes', 'embers', 'storm', 'void', 'stardust'];
  var auraLive = null;
  RR.auraOn = function (id) { return AURA_IDS.indexOf(id) !== -1 && RR.momentOn('aura') && !stamped['aura_' + id]; };
  /** o: { plate (.pcc-plate), img (.pcc-art), aura (the worn aura's id) } -> h (h.stop() hands the picture back) */
  RR.playAura = function (o) {
    var plate = o && o.plate, img = o && o.img, id = o && o.aura;
    if (!plate || !img || !RR.auraOn(id)) return null;
    if (auraLive) { try { auraLive.stop(); } catch (_) {} auraLive = null; }
    var m = R.moments.aura, fx = plate.querySelector('.wx-aura');
    // the picture as object-fit contain, bottom-centred, draws it; the rig's 400 x 600 slot is the 2:3 box round it
    var slot = function () {
      var r = plate.getBoundingClientRect(), nw = img.naturalWidth, nh = img.naturalHeight;
      if (!r.width || !r.height || !nw || !nh) return null;
      var s = Math.min(r.width / nw, r.height / nh), pw = nw * s, ph = nh * s;
      var w = Math.max(pw, ph / 1.5), hh = w * 1.5;
      return { left: r.left + r.width / 2 - w / 2, top: r.bottom - hh, height: hh };
    };
    // W1486 — owner 2026-12-07 ("Investigate why the avatar is covered sometimes by the aura effects"): on the phone the
    // rig sometimes stops drawing the hunter, and the card's picture came back UNDER the rig's canvas, where the light
    // the rig keeps behind its own hunter (the body glow, the void's well, a storm flash) covered it. Until the rig is
    // seen drawing the hunter, and from the moment it is seen not to, the card's picture sits OVER the canvas (the aura
    // plays behind it); a rig that lost the hunter once does not get it back for that open, so it cannot flicker.
    var hidden = false, lost = false, misses = 0;
    var onTop = function (on) { try { img.style.zIndex = on ? '2' : ''; } catch (_) {} };
    var show = function () {
      onTop(true);
      if (!hidden) return; hidden = false;
      try { img.style.opacity = ''; } catch (_) {}
      try { if (fx) fx.style.visibility = ''; } catch (_) {}
    };
    var stub = { done: false, stop: function () { stub.done = true; show(); onTop(false); try { stub.h && stub.h.stop(0); } catch (_) {} if (auraLive === stub) auraLive = null; } };
    auraLive = stub;
    onTop(true);   // W1486 — over the canvas until the rig is seen drawing the hunter
    var mask = {};
    var hide = function () {
      if (hidden || lost) return; hidden = true; onTop(false);
      try { img.style.opacity = '0'; } catch (_) {}
      try { if (fx) fx.style.visibility = 'hidden'; } catch (_) {}
    };
    // is the hunter on the rig's canvas? null = cannot tell
    var pictureDrawn = function () {
      var cv = stub.h && stub.h.cv, pts = mask.pts, sl = slot();
      if (!cv || !cv.isConnected || !pts || pts.length < 12 || !sl || !cv.width) return null;
      try {
        var cr = cv.getBoundingClientRect(); if (!cr.width || !cr.height) return null;
        var g = cv.getContext('2d'); if (!g) return null;
        var kk = sl.height / AURA.picH, sx = cv.width / cr.width, sy = cv.height / cr.height, xy = [];
        var x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
        for (var i = 0; i < pts.length; i++) {
          var x = Math.floor((sl.left + pts[i][0] * HUNTER.w * kk - cr.left) * sx), y = Math.floor((sl.top + pts[i][1] * HUNTER.h * kk - cr.top) * sy);
          if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) continue;
          xy.push([x, y]); if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
        }
        if (xy.length < 12) return null;
        // W1486 — only the hunter's box is read back (it is looked at twice a second now)
        var bw = x1 - x0 + 1, d = g.getImageData(x0, y0, bw, y1 - y0 + 1).data, seen = xy.length, solid = 0, any = 0;
        for (var j = 0; j < xy.length; j++) { var a = d[((xy[j][1] - y0) * bw + (xy[j][0] - x0)) * 4 + 3]; if (a > 0) any++; if (a >= 200) solid++; }
        // W1486 — nothing at all there is a canvas between a resize and its next frame (the card sliding in), not a rig
        // without the hunter: that one still draws its light behind where the hunter should be
        if (!any) return null;
        return solid / seen >= 0.6;
      } catch (_) { return null; }
    };
    var watchPicture = function () {
      var t0 = Date.now();
      (function first() {
        if (stub.done) return;
        var ok = pictureDrawn();
        if (ok === true || ok === null) { if (ok === true) hide(); later(); return; }   // null: no way to look, keep the card's picture
        if (Date.now() - t0 < 1500) { requestAnimationFrame(first); return; }
        later();   // not drawn: the card keeps its own picture; the aura plays around it
      })();
      function later() {
        var tick = setInterval(function () {
          if (stub.done) { clearInterval(tick); return; }
          var ok = pictureDrawn();
          // W1486 — two looks in a row without the hunter (a single blank frame, a canvas resize, is not a loss): the
          // card's picture comes back over the aura and keeps it for this open
          if (ok === false) { if (hidden && ++misses < 2) return; if (hidden) { lost = true; clearInterval(tick); } show(); }
          else if (ok === true) { misses = 0; hide(); }
        }, 500);
      }
    };
    var go = function () {
      if (stub.done) return;
      var s0 = slot(); if (!s0) { stub.stop(); return; }
      var k = s0.height / AURA.picH, w = AURA.w * k, hh = AURA.h * k;
      stub.h = play({
        file: 'aura_' + id, sm: 'Aura', host: plate, box: { width: w, height: hh }, loop: true, fadeMs: 0, dprCap: m.dprCap || 2,
        css: 'z-index:1;',
        images: { hunter: hunterBytes(img.currentSrc || img.src, mask).then(function (b) { if (!b) throw new Error('img'); return b; }) },
        place: function () { var s = slot() || s0, kk = s.height / AURA.picH; return { left: s.left - AURA.picL * kk, top: s.top - AURA.picT * kk }; },
        start: function () {},
        // W1470 — owner 2026-12-06 on 748: the aura drew and the hunter did not. The card's own picture stays until the
        // rig is seen drawing the hunter (its solid points solid on the rig's canvas), and comes back if it ever stops.
        onReady: function () { if (!stub.done) watchPicture(); },
        onFail: function () { show(); onTop(false); if (auraLive === stub) auraLive = null; },
        firstDrawMs: m.firstDrawMs || 2500,
      });
    };
    if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
    return stub;
  };
  RR.stopAura = function () { if (auraLive) { try { auraLive.stop(); } catch (_) {} auraLive = null; } };
  // the app in the background draws nothing; a card still open when it comes back plays again (app.js re-plays it)
  try { document.addEventListener('visibilitychange', function () { if (document.hidden) RR.stopAura(); }); } catch (_) {}

  // ── The Steps board (owner 2026-12-06). Contracts: tools/rive/build_lb_leader.py, build_lb_moments.py. Each is
  // effects only over the board's own rows, which stay as they are; a rig that cannot play leaves the row untouched.
  function crestOf(el) { return el && el.querySelector('.lb-crest-frame'); }
  function lbLive(file) { return live.filter(function (h) { return h.spec.file === file && !h.done; }); }
  // A hunter's card over the board: the board's loops hold still under it (the card's own aura is the one that plays)
  // and go on when it closes.
  var boardHeld = false;
  RR.holdBoard = function (on) {
    boardHeld = !!on;
    live.forEach(function (h) {
      if (h.done || !h.rive || !h.spec.board || !h.readyAt) return;
      try { if (on) h.rive.pause(); else h.rive.play(); } catch (_) {}
    });
  };
  // a row's loops: a new play on the same row replaces the old; a row no longer on the page lets its loop go
  function lbRowLive(host, sm) { return live.filter(function (h) { return !h.done && h.spec.sm === sm && (h.spec.host === host || !(h.spec.host && h.spec.host.isConnected)); }); }
  /** The leader's card. o: { card (.lb-rank-leader), bare (the leader wears an aura: no gold comets, the crest wears
   *  that instead) } — a loop under the card's content, laid out by its crest. */
  RR.playLbLeader = function (o) {
    var card = o && o.card, cr = crestOf(card); if (!cr || !RR.momentOn('lbLeader')) return null;
    var file = o.bare ? 'lb_leader_bare' : 'lb_leader';
    if (stamped[file]) return null;
    lbRowLive(card, 'Lead').forEach(function (h) { h.stop(0); });
    var r0 = cr.getBoundingClientRect(); if (!r0.width) return null;
    var k = r0.width / 272, w = 1800 * k, hh = 388 * k;
    return play({
      file: file, sm: 'Lead', host: card, box: { width: w, height: hh }, loop: true, board: true, inHost: true, prepend: true, blank: true, fadeMs: 0, dprCap: 2,
      css: 'z-index:0;',
      place: function () { var r = cr.getBoundingClientRect(); return { left: r.left + r.width / 2 - 220 * k, top: r.top + r.height / 2 - 192 * k }; },
      start: function () {}, firstDrawMs: 1500,
    });
  };
  /** A hunter's own aura on their crest (the top three; owner 2026-12-06: "yeah top 3 get to show their personal
   *  auras"). One of AURA_IDS, else null. */
  RR.lbAuraOn = function (id) { return AURA_IDS.indexOf(id) !== -1 && RR.momentOn('lbAura') && !stamped['lb_aura_' + id]; };
  /** Places 2 and 3, or any of the top three who wears an aura. o: { row (.lb-rank-row or the leader's card), place
   *  (2 silver, 3 bronze), aura (a worn aura id: that instead of the metal) } — a loop on the crest's ring, inside the row. */
  RR.playLbRing = function (o) {
    var row = o && o.row, cr = crestOf(row); if (!cr) return null;
    var aura = o.aura && RR.lbAuraOn(o.aura) ? o.aura : null;
    if (!aura && !RR.momentOn('lbRing')) return null;
    var file = aura ? 'lb_aura_' + aura : o.place === 3 ? 'lb_ring_bronze' : 'lb_ring_silver';
    lbRowLive(row, 'Ring').forEach(function (h) { h.stop(0); });
    var r0 = cr.getBoundingClientRect(); if (!r0.width) return null;
    var size = 400 * r0.width / 200;
    return play({
      file: file, sm: 'Ring', host: row, box: { width: size, height: size }, loop: true, board: true, blank: true, fadeMs: 0, dprCap: 2, css: 'z-index:3;',
      place: function () { return centreBox(cr.getBoundingClientRect(), size, size); },
      start: function () {}, firstDrawMs: 1500,
    });
  };
  /** You climbed. o: { row (your row, or the leader's card), num (the element holding your rank number), onReady(),
   *  onImpact(), onFail() } */
  RR.playLbClimb = function (o) {
    var row = o && o.row; if (!row || !RR.momentOn('lbClimb')) return null;
    var m = R.moments.lbClimb, r0 = row.getBoundingClientRect(); if (!r0.height) return null;
    var k = r0.height / 340, w = 1600 * k, hh = r0.height;
    return play({
      file: 'lb_climb', sm: 'Climb', host: row, inHost: 'x', box: { width: w, height: hh }, blank: true, fadeMs: 0, dprCap: 1.5, css: 'z-index:4;',
      place: function () {
        var r = row.getBoundingClientRect(), n = o.num ? o.num.getBoundingClientRect() : null;
        return { left: (n && n.width ? n.left + n.width / 2 : r.left + 25) - 118 * k, top: r.top };
      },
      start: function (mp) { mp.play.fire(); },
      events: { impact: function () { o.onImpact && o.onImpact(); } },
      onReady: o.onReady, onFail: o.onFail, firstDrawMs: 1200, failsafeMs: m.failsafeMs,
    });
  };
  /** The 100K seal lands. o: { seal (.lb-rank-club100k / 200k / 300k), onStart(), onImpact() } — in the board's list
   *  (the seal's row clips; the list scrolls with the sheet). The app scales the seal down onto the row as it starts. */
  RR.playLbStamp = function (o) {
    var seal = o && o.seal; if (!seal || !RR.momentOn('lbStamp')) return null;
    var m = R.moments.lbStamp; if (!seal.getBoundingClientRect().width) return null;
    var host = (seal.closest && seal.closest('.lb-rank-list')) || layer();
    try { if (host.id !== 'rr-layer' && getComputedStyle(host).position === 'static') host.style.position = 'relative'; } catch (_) {}
    return play({
      file: 'lb_stamp', sm: 'Stamp', host: host, box: { width: 100, height: 100 }, blank: true, fadeMs: 0, dprCap: 2, css: 'z-index:5;',
      place: function () { return centreBox(seal.getBoundingClientRect(), 100, 100); },
      start: function (mp) { o.onStart && o.onStart(); mp.play.fire(); },
      events: { impact: function () { o.onImpact && o.onImpact(); } },
      firstDrawMs: 1000, failsafeMs: m.failsafeMs, onFail: o.onFail,
    });
  };

  /** W1471 — a mythic's preview: its aura turns behind the 3D relic. o: { host (the preview's 3D box), relic (the card id) }.
   *  The rig's box is 1.5x the host, centred on it, drawn under the picture. Returns the handle: flare(h) on a tap. */
  RR.playMythicAura = function (o) {
    var host = o && o.host; if (!host || !o.relic || !RR.momentOn('mythicAura')) return null;
    var m = R.moments.mythicAura, r0 = host.getBoundingClientRect(); if (!r0.width) return null;
    var size = r0.width * 1.5;
    return play({
      file: 'mythic_aura_' + o.relic, sm: 'Aura', host: host, box: { width: size, height: size }, loop: true, blank: true, fadeMs: 0,
      dprCap: m.dprCap || 2, prepend: true, css: 'z-index:0;',
      place: function () { return centreBox(host.getBoundingClientRect(), size, size); },
      start: function () {}, firstDrawMs: 1500,
    });
  };
  RR.flareMythicAura = function (h) { try { if (h && !h.done && h.map && h.map.flare) { h.map.flare.fire(); return true; } } catch (_) {} return false; };
  /** W1471 — the seal over a mythic's tile breaks. o: { art (the tile's art box), onImpact(), onDone(), onFail() } */
  RR.playMythicSeal = function (o) {
    var art = o && o.art; if (!art || !RR.momentOn('mythicSeal')) return null;
    var m = R.moments.mythicSeal, r0 = art.getBoundingClientRect(); if (!r0.width) return null;
    var size = Math.max(r0.width, r0.height);
    try { if (getComputedStyle(art).position === 'static') art.style.position = 'relative'; } catch (_) {}
    return play({
      file: 'mythic_seal', sm: 'Seal', host: art, box: { width: size, height: size }, blank: true, fadeMs: 0, dprCap: 2, css: 'z-index:4;',
      place: function () { return centreBox(art.getBoundingClientRect(), size, size); },
      start: function (mp) { mp.play.fire(); },
      events: { impact: function () { o.onImpact && o.onImpact(); } },
      onSettled: o.onDone, onFail: o.onFail, firstDrawMs: 1200, failsafeMs: m.failsafeMs,
    });
  };

  RR._live = function () { return live.map(function (h) { return { file: h.spec.file, done: h.done, started: !!h.started, drawn: h.cv ? drawn(h.cv) : null, onPage: !!(h.cv && h.cv.isConnected && !h.park) }; }); };
  RR._layer = layer;   // the fixed layer STRIKE and the showcase draw into (the Settings preview lifts it over its stage)
  RR._stopAll = function () { live.slice().forEach(function (h) { h.stop(); }); };
})();

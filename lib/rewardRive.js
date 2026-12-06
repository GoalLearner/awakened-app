/* rewardRive.js: the two reward moments drawn by Rive rigs. A relic coming out of a tear in the air (every relic reveal)
 * and a rank letter cracking into the next one (a rank-up, and the short version for a division-up).
 *
 * PLAY, THEN REST. A rig plays once and is then removed: on its `settled` event the state machine is paused, the
 * screen's own picture (the relic card, the rank letter) is shown over it, and the rig is torn down (cleanup, canvas
 * removed). Nothing keeps drawing. There is no idle loop anywhere in this file (W714).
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
  //         failsafeMs, delay, fadeMs, onReady(), onSettled(), onFail(why) }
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
        try { park && park.remove(); } catch (_) {}
        var i = live.indexOf(h); if (i !== -1) live.splice(i, 1);
      };
      if (fadeMs && cv && cv.isConnected) {
        try { cv.style.transition = 'opacity ' + fadeMs + 'ms ease'; cv.style.opacity = '0'; } catch (_) {}
        setTimeout(gone, fadeMs + 30);
      } else gone();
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
      teardown(spec.fadeMs == null ? 320 : spec.fadeMs);
    };
    h.skip = function () {
      if (h.done) return;
      if (!h.started || !h.map) { settle(); return; }
      if (h.map.skip && h.map.skip.fire) { try { h.map.skip.fire(); } catch (_) { settle(); } }
      else settle();
    };
    h.stop = function () { if (h.done) { teardown(0); return; } h.done = true; teardown(0); };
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
          if (x1 - x0 < 8 || y1 - y0 < 8) { x0 = 0; y0 = 0; x1 = box.width; y1 = box.height; }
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
        cv.style.cssText = 'position:absolute;pointer-events:none;';
        var clip = lay(first);
        var park = document.createElement('div'); park.className = 'bf-rive-park'; park.setAttribute('aria-hidden', 'true');
        park.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none;width:' + cv.style.width + ';height:' + cv.style.height + ';';
        park.appendChild(cv); document.body.appendChild(park);
        h.cv = cv; h.park = park;
        var pending = [];
        var opts = {
          src: DIR + spec.file + '.riv', canvas: cv, stateMachines: spec.sm, autoplay: true,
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
                if (!drawn(cv)) {
                  if (Date.now() - t0 > (spec.firstDrawMs || 2500)) { fail('draw'); return; }
                  requestAnimationFrame(wait); return;
                }
                if (spec.notBefore && Date.now() < h.t0 + spec.notBefore) { requestAnimationFrame(wait); return; }
                if (!spec.host || !spec.host.isConnected) { fail('host'); return; }
                // into place: the host's own coordinates
                var hr = spec.host.getBoundingClientRect(), at = spec.place ? spec.place() : { left: 0, top: 0 };
                var c2 = lay(at);
                cv.style.left = (at.left + c2.x - hr.left) + 'px'; cv.style.top = (at.top + c2.y - hr.top) + 'px';
                spec.host.appendChild(cv);
                try { park.remove(); } catch (_) {}
                h.park = null;
                h.readyAt = Date.now();
                try { spec.onReady && spec.onReady(); } catch (_) {}
                var go = function () {
                  if (h.done) return;
                  h.started = true; h.startedAt = Date.now();
                  try { spec.start(h.map); } catch (_) { fail('start'); return; }
                  later(function () { settle(); }, spec.failsafeMs || 4000);   // the most it may take; it rests anyway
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

  RR._live = function () { return live.map(function (h) { return { file: h.spec.file, done: h.done, started: !!h.started, drawn: h.cv ? drawn(h.cv) : null, onPage: !!(h.cv && h.cv.isConnected && !h.park) }; }); };
  RR._stopAll = function () { live.slice().forEach(function (h) { h.stop(); }); };
})();

/* fighterRive.js: a fighter is either its picture (static mode, the game as it has always been) or a Rive rig
 * (Rive mode), per fighter, decided when a fight mounts.
 *
 * Rive mode needs two things: assets/rive/<characterId>.riv, and that id listed in assets/rive/manifest.json. The
 * manifest is how the game knows a file exists without asking the server for files that are not there (no 404s, no
 * console errors). Nothing Rive-related loads until a listed character is on the stage: with an empty manifest the
 * cost of this file is one small JSON read per session.
 *
 * The .riv contract (RIVE_ASSET_GUIDE.md has the full guide):
 *   state machine "Battle"
 *   triggers: attack, heavyAttack, hit, crit, guard, cast, formChange, death   (idle is the default state)
 *   number:   form   (a fighter's form, 0 up, for a rig that has its forms in it; others ignore it). The Eternal
 *             Juggernaut's four forms are four rigs instead (boss_103 ... boss_103_4, one per picture): at a form change
 *             the old one plays formChange and the new picture's rig takes over.
 *   floor 102: each of the dragon's three heads is its own rig, cut from its window of the one picture (R.heads).
 *   optional: mv_<move id>, a trigger for one move's own animation (floor 100's two rigs have one per move). When
 *             an attack, a cast or a stance names its move and the rig has that trigger, it fires instead of the
 *             plain one; a stance (Tumble, Focus) only moves a rig that has its own animation for it.
 *
 * Co-op Gates: a gate's boss (.ct-foe, not a Spawn) is a fighter too. app.js mounts its row (FR.mount) and drives it by
 * hand: FR.set(spot, input, value) for its number inputs (the Gatewarden's stance, aim and form), FR.fire(spot, trigger)
 * for a move, a blow taken, the phase change, its death. Both wait for a rig still loading and apply when it is ready.
 *
 * Events come from battleFeel.js (BattleFeel.event): app.js reports what happened, this file fires the matching
 * trigger on the matching fighter. The existing CSS motion (lunge, knockback) still moves the whole fighter; the
 * rig animates the limbs inside it.
 */
(function () {
  'use strict';
  var F = window.BATTLE_FEEL, BF = window.BattleFeel;
  if (!F || !BF) return;

  var R = F.rive = F.rive || {
    enabled: true,                       // false = never Rive, every fighter is its picture
    manifest: 'assets/rive/manifest.json',
    dir: 'assets/rive/',
    lib: 'lib/rive/rive.js',             // @rive-app/canvas-lite 2.57.1 (MIT), loaded only when a rig is needed
    wasm: 'lib/rive/rive.wasm',          // served from the app (the runtime's default is a CDN; an app must not depend on one)
    stateMachine: 'Battle',
    dprCap: 2,                           // the rig's canvas resolution cap
    // picture file name -> character id (the Juggernaut's four forms are a rig each, named by their pictures, boss_103..._4)
    alias: { 'first-awakened-speaking': 'first_awakened', 'first-awakened-unbound': 'first_awakened_unbound',   // floor 100, phase 1 and 2
             boss_g1a: 'gatewarden', boss_g1b: 'gatewarden', boss_g1c: 'gatewarden' },   // Co-op Gate 1: one rig, its three stances an input
    // floor 102: one picture of the whole dragon, each head a window of it (its third, the spot's t0 / t1 / t2) with a rig
    heads: { boss_102: ['boss_102_fire', 'boss_102_fang', 'boss_102_smoke'] },
    // the rig a fighter turns into: its file is read ahead while the first one fights (the phase change must not wait)
    next: { first_awakened: 'first_awakened_unbound', boss_103: 'boss_103_2', boss_103_2: 'boss_103_3', boss_103_3: 'boss_103_4',
            boss_104: 'boss_104_2', boss_104_2: 'boss_104_3', boss_104_3: 'boss_104_4',   // W1529 — floor 104: each act's form, the next
            boss_105: 'boss_105_frame', boss_105_frame: 'boss_105_burning' },   // W1545 — floor 105: Act II's Frame, then him burning
    formHandoffMs: 800,                  // at a form change the old rig plays it out, then the new picture's rig takes over
    tauntMs: 520,                        // after the foe crits the hunter (or parries), its taunt starts this much later
    firstDrawMs: 3000,                   // after its file loads, a rig that has not drawn the fighter by then gives up for the picture
    glPower: null,                       // the WebGL GPU preference for the runtime's mesh context (null = its own choice)
    needsGL: true,                       // no working WebGL = pictures (see watchGL); tests with a stand-in runtime set false
  };
  var TRIGGERS = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death'];
  var BY_MOVE = { attack: 1, heavyAttack: 1, cast: 1, guard: 1, stance: 1 };   // the events that can name a move (d.move)

  var FR = window.FighterRive = {};
  var live = [];   // { spot, id, mode, rive, inputs }
  var manifestP = null, libP = null;
  // A rig whose artboard has room around the fighter (bosses 10-90: a lunge, a rise, a topple reach past the picture)
  // lists that room in the manifest's "pad": [left, top, right], each a fraction of the picture's width / height. Its
  // canvas grows by that much past the fighter's box, so the fighter itself still stands exactly where the picture was.
  var pads = {};

  function manifest() {
    if (!manifestP) {
      manifestP = fetch(R.manifest, { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { pads = (j && j.pad && typeof j.pad === 'object') ? j.pad : {}; return (j && Array.isArray(j.characters)) ? j.characters : []; })
        .catch(function () { return []; });
    }
    return manifestP;
  }
  FR._resetManifest = function () { manifestP = null; stampP = {}; };
  function lib() {
    if (window.rive && window.rive.Rive) return Promise.resolve(window.rive);
    if (!libP) {
      libP = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = R.lib; s.async = true;
        var restore = watchGL();
        s.onload = function () {
          var rv = window.rive;
          if (!rv || !rv.Rive) { restore(); rej(new Error('rive missing')); return; }
          try { rv.RuntimeLoader.setWasmUrl(R.wasm); } catch (_) {}
          // the mesh context is made when the wasm starts, so the watch lasts until then
          var done = function () { restore(); if (!meshGL.length) glGone(); res(rv); };   // none made: no WebGL at all
          try { rv.RuntimeLoader.awaitInstance().then(done, function () { restore(); res(rv); }); } catch (_) { done(); }
        };
        s.onerror = function () { restore(); libP = null; rej(new Error('rive lib failed')); };
        document.head.appendChild(s);
      });
    }
    return libP;
  }
  FR._lib = lib;

  // the character a spot shows: by its picture's file name (a dragon's head: the picture and the spot's third)
  function idFor(spot) {
    var hd = spot.querySelector('.spr .ar-head');
    if (hd) {
      var u = /url\(\s*["']?([^"')]+)/.exec(hd.style.backgroundImage || '');
      var pic = u ? u[1].split('/').pop().split('?')[0].replace(/\.(png|webp|jpe?g)$/i, '') : '';
      var th = /(?:^|\s)t(\d)(?:\s|$)/.exec(spot.className), hs = R.heads && R.heads[pic];
      return (hs && th && hs[+th[1]]) || null;
    }
    var img = spot.querySelector('.spr img, .ct-spr img'); if (!img) return null;
    var b = (img.getAttribute('src') || '').split('/').pop().split('?')[0].replace(/\.(png|webp|jpe?g)$/i, '');
    return R.alias[b] || b || null;
  }
  FR.idFor = idFor;
  function sideOf(spot) { return spot.classList.contains('ct-foe') ? 'ct' : spot.classList.contains('you') ? 'p' : 'b'; }   // co-op: none of the solo events
  function boxOf(spot) { return spot.querySelector('.spr, .ct-spr'); }
  function find(spot) { for (var i = 0; i < live.length; i++) if (live[i].spot === spot) return live[i]; return null; }
  // W1534 — a rig whose fighter left the screen (the screen was rebuilt: the next act, the result, the tower, EXIT) is
  // let go at once: its file, its textures and its canvas. It used to wait for the next fight's mount, so the last rig
  // of a fight kept drawing (and holding ~10 MB of textures and its canvas) under the result screen and after EXIT.
  function sweep() {
    for (var i = live.length - 1; i >= 0; i--) {
      if (!live[i].spot.isConnected) { var a = live[i]; live.splice(i, 1); toStatic(a, true); }
    }
  }
  FR.sweep = sweep;
  // W1534 — a canvas taken off the page keeps its pixels until it is collected; zero it so they go now
  function dropCanvas(cv) { if (!cv) return; try { cv.remove(); } catch (_) {} try { cv.width = 0; cv.height = 0; } catch (_) {} }

  function toStatic(a, gone) {
    a.mode = 'static';
    try { a.rive && a.rive.cleanup(); } catch (_) {}
    a.rive = null; a.inputs = null;
    dropCanvas(a.cv); a.cv = null;   // W1534
    if (!gone) a.spot.classList.remove('rive-on');
  }
  // The canvas runtime draws the skinned parts (arms, chains, cape) through one WebGL context of its own, made when
  // its wasm starts. If there is no WebGL, or the browser takes that context back (memory pressure on a phone; headless
  // Chromium does it at random), those parts are simply not drawn and the fighter stands there without arms. So the
  // contexts the script makes are watched, and the moment one is lost every rig gives its fighter back the picture,
  // for the rest of the session.
  var meshGL = [], glLost = false;
  function watchGL() {
    var proto = window.HTMLCanvasElement && HTMLCanvasElement.prototype, orig = proto && proto.getContext;
    if (!orig) return function () {};
    proto.getContext = function (type, attrs) {
      // the runtime asks for the 'high-performance' GPU for its meshes; on a two-GPU laptop that wakes the big GPU and
      // the page's other layers blink black while Chrome moves to it. Two small meshes do not need it.
      if (/webgl/i.test(String(type)) && attrs && attrs.powerPreference === 'high-performance' && R.glPower) {
        var a2 = {}; for (var k in attrs) a2[k] = attrs[k]; a2.powerPreference = R.glPower;
        return proto.getContext.call(this, type, a2);
      }
      var g = orig.apply(this, arguments);
      if (g && /webgl/i.test(String(type)) && meshGL.indexOf(g) === -1) {
        meshGL.push(g);
        this.addEventListener('webglcontextlost', glGone);
        try { if (g.isContextLost()) glGone(); } catch (_) {}
      }
      return g;
    };
    return function () { if (proto.getContext !== orig) proto.getContext = orig; };
  }
  function glGone() {
    if (glLost) return;
    glLost = true;
    if (!R.needsGL) return;
    for (var i = 0; i < live.length; i++) if (live[i].mode !== 'static') toStatic(live[i]);
  }
  function glBad() { return R.needsGL && glLost; }
  FR._meshGL = function () { return meshGL; };
  FR._glLost = function () { return glLost; };
  // The Rive splash guard. A .riv exported on Rive's Free plan carries Rive's splash card (artboards named Watermark
  // and NuRive...), which the runtime draws as an opaque black box for about two seconds every time a rig loads. Files
  // exported on a paid plan carry none. The file's bytes are read alongside the load (the second read comes from the
  // browser's cache); a file that carries the splash never takes over its fighter, and says why in the console.
  var MARK = [87, 97, 116, 101, 114, 109, 97, 114, 107], stampP = {};   // "Watermark"
  function hasMark(u8) {
    outer: for (var i = 0, n = u8.length - MARK.length; i <= n; i++) {
      if (u8[i] !== MARK[0]) continue;
      for (var k = 1; k < MARK.length; k++) if (u8[i + k] !== MARK[k]) continue outer;
      return true;
    }
    return false;
  }
  function splashCheck(id) {
    if (!stampP[id]) {
      stampP[id] = fetch(R.dir + id + '.riv').then(function (r) { return r.ok ? r.arrayBuffer() : null; })
        .then(function (b) {
          var yes = !!b && hasMark(new Uint8Array(b));
          if (yes) { try { console.error('[FighterRive] ' + id + '.riv carries the Rive Free-plan splash; it will not play. Re-export it on a paid plan.'); } catch (_) {} }
          return yes;
        })
        .catch(function () { return false; });   // unreadable: the runtime's own load decides
    }
    return stampP[id];
  }
  FR._splash = splashCheck;
  // has the rig drawn the fighter yet? A 12 x 12 copy of its canvas: the corners clear, something painted inside
  var probe = null;
  function drawn(cv) {
    try {
      if (!cv.width || !cv.height) return false;
      if (!probe) { probe = document.createElement('canvas'); probe.width = probe.height = 12; }
      var g = probe.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, 12, 12); g.drawImage(cv, 0, 0, 12, 12);
      var d = g.getImageData(0, 0, 12, 12).data, at = function (x, y) { return d[(y * 12 + x) * 4 + 3]; };
      if (at(0, 0) > 8 || at(11, 0) > 8) return false;   // the top corners are empty air on every rig
      for (var i = 3; i < d.length; i += 4) if (d[i] > 200) return true;
      return false;
    } catch (_) { return true; }   // cannot read it back: trust the runtime
  }
  function startRive(a) {
    a.mode = 'loading';
    if (glBad()) { toStatic(a); return; }
    var stamped = null;
    splashCheck(a.id).then(function (yes) { stamped = yes; if (yes && a.mode === 'loading') toStatic(a); });
    lib().then(function (rv) {
      if (glBad() || stamped) { toStatic(a); return; }
      if (!a.spot.isConnected) return;
      try { rv.RuntimeLoader.setWasmUrl(R.wasm); } catch (_) {}
      var spr = boxOf(a.spot); if (!spr) { toStatic(a); return; }
      // The rig's canvas goes straight into the fighter's box, see-through until the rig draws; the picture stays
      // under it until then.
      var cv = document.createElement('canvas'); cv.className = 'bf-rive'; cv.setAttribute('aria-hidden', 'true');
      var pd = pads[a.id];
      if (Array.isArray(pd) && pd.length === 3 && !a.spot.classList.contains('ct-foe')) {
        var pl = +pd[0] || 0, pt = +pd[1] || 0, pr = +pd[2] || 0;
        cv.style.left = (-pl * 100).toFixed(2) + '%'; cv.style.top = (-pt * 100).toFixed(2) + '%';
        cv.style.width = ((1 + pl + pr) * 100).toFixed(2) + '%'; cv.style.height = ((1 + pt) * 100).toFixed(2) + '%';
      }
      spr.appendChild(cv);   // in first: a co-op canvas is larger than its box (styles.css), and is measured as it stands
      var dpr = Math.min(R.dprCap, window.devicePixelRatio || 1), box = cv.getBoundingClientRect();
      if (!box.width || !box.height) box = spr.getBoundingClientRect();
      cv.width = Math.max(1, Math.round(box.width * dpr)); cv.height = Math.max(1, Math.round(box.height * dpr));
      a.cv = cv;
      var opts = {
        src: R.dir + a.id + '.riv', canvas: cv, stateMachines: R.stateMachine, autoplay: true,
        onLoad: function () {
          try {
            var ins = a.rive.stateMachineInputs(R.stateMachine) || [], map = {};
            for (var i = 0; i < ins.length; i++) map[ins[i].name] = ins[i];
            if (glBad() || a.mode !== 'loading') { toStatic(a); return; }
            if (a.form != null && map.form) map.form.value = a.form;
            for (var pk in a.pend) if (map[pk]) { try { map[pk].value = a.pend[pk]; } catch (_) {} }   // set while it loaded
            try { a.rive.resizeDrawingSurfaceToCanvas(dpr); } catch (_) {}
            // the picture steps aside once the rig really shows the fighter (see-through corners, a painted middle) and
            // the file is known to be clean
            var t0 = Date.now();
            (function wait() {
              if (glBad() || a.mode !== 'loading' || !a.rive || stamped) { if (a.mode === 'loading') toStatic(a); return; }
              if (!a.spot.isConnected) { toStatic(a); return; }
              if (stamped === null || !drawn(cv)) {
                if (Date.now() - t0 > R.firstDrawMs) { toStatic(a); return; }
                requestAnimationFrame(wait); return;
              }
              a.inputs = map; a.mode = 'rive';
              a.spot.classList.add('rive-on');
              if (map.intro && map.intro.fire && !a.introDone) { a.introDone = true; try { map.intro.fire(); } catch (_) {} }   // a boss's entrance
              try { if (spr.__bfBreath) spr.__bfBreath.cancel(); } catch (_) {}   // the rig breathes on its own
            })();
          } catch (_) { toStatic(a); }
        },
        onLoadError: function () { toStatic(a); },
      };
      try {
        // a co-op boss stands on the stage floor at the picture's height (its canvas is cut to that, see styles.css)
        var fit = (a.spot.classList.contains('ct-foe') && rv.Fit && rv.Fit.FitHeight) ? rv.Fit.FitHeight : (rv.Fit && rv.Fit.Contain);
        if (rv.Layout && rv.Fit && rv.Alignment) opts.layout = new rv.Layout({ fit: fit, alignment: rv.Alignment.BottomCenter });
        a.rive = new rv.Rive(opts);
      } catch (_) { toStatic(a); }
    }, function () { toStatic(a); });
  }

  // a fight mounted: every fighter on the stage starts static, and becomes a rig if its id is in the manifest
  // A fighter whose picture changed under it (the Juggernaut's next form: app.js swaps the picture, then reports the
  // form change): the old rig has played the change out, and the new picture's rig takes over with its entrance
  function swapTo(a) {
    if (!a.spot.isConnected) return;
    var id = idFor(a.spot); if (!id || id === a.id) return;
    toStatic(a); a.id = id; a.introDone = false; a.dead = a.down = false;   // W1545 — a new picture's rig starts on its feet
    if (!R.enabled || F.enabled === false) return;
    manifest().then(function (ids) {
      if (a.mode !== 'static' || a.id !== id || !a.spot.isConnected || ids.indexOf(id) === -1) return;
      startRive(a);
      var nx = R.next && R.next[id];
      if (nx && ids.indexOf(nx) !== -1) splashCheck(nx);
    });
  }
  FR.mount = function (stage) {
    if (!stage) return;
    sweep();
    var spots = stage.querySelectorAll('.pkb-spot, .ct-foe:not(.sp)');
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      var id = idFor(sp);
      var a = find(sp);
      if (a && a.id === id) continue;
      if (a) { toStatic(a); a.dead = a.down = false; } else { a = { spot: sp, id: id, mode: 'static', rive: null, inputs: null, form: null, pend: {} }; live.push(a); }
      a.id = id;
      var jf = /jf(\d)/.exec(sp.className);   // the Juggernaut can be met (or resumed) in a later form
      if (jf) a.form = Math.max(0, (+jf[1]) - 1);
    }
    if (!R.enabled || F.enabled === false) return;
    manifest().then(function (ids) {
      for (var j = 0; j < live.length; j++) {
        var b = live[j];
        if (b.mode === 'static' && b.id && b.spot.isConnected && ids.indexOf(b.id) !== -1) {
          startRive(b);
          var nx = R.next && R.next[b.id];
          if (nx && ids.indexOf(nx) !== -1) splashCheck(nx);   // reads the next form's file now, into the cache
        }
      }
    });
  };
  // A one-off showing of a rig on a canvas of the caller's, through one of its state machines (floor 100's phase change
  // cinematic plays the Unbound rig's "Intro": his transformation, then his idle loop). `ready` resolves true once the
  // rig has drawn, false when it cannot play (not in the manifest, no WebGL, a splash-marked file, nothing drawn within
  // `withinMs`); the caller keeps its own picture then. stop() ends it.
  FR.play = function (cv, id, sm, withinMs) {
    var r = null, over = false;
    var ready = (!R.enabled || F.enabled === false || glBad()) ? Promise.resolve(false) : manifest().then(function (ids) {
      if (ids.indexOf(id) === -1 || over) return false;
      return Promise.all([splashCheck(id), lib()]).then(function (x) {
        var rv = x[1];
        if (x[0] || glBad() || over) return false;
        try { rv.RuntimeLoader.setWasmUrl(R.wasm); } catch (_) {}
        return new Promise(function (res) {
          var t0 = Date.now(), limit = withinMs || R.firstDrawMs;
          var opts = {
            src: R.dir + id + '.riv', canvas: cv, stateMachines: sm, autoplay: true,
            onLoad: function () {
              try { r.resizeDrawingSurfaceToCanvas(Math.min(R.dprCap, window.devicePixelRatio || 1)); } catch (_) {}
              (function wait() {
                if (over || glBad()) { res(false); return; }
                if (drawn(cv)) { res(true); return; }
                if (Date.now() - t0 > limit) { res(false); return; }
                requestAnimationFrame(wait);
              })();
            },
            onLoadError: function () { res(false); },
          };
          try {
            if (rv.Layout && rv.Fit && rv.Alignment) opts.layout = new rv.Layout({ fit: rv.Fit.Contain, alignment: rv.Alignment.Center });
            r = new rv.Rive(opts);
          } catch (_) { res(false); }
          setTimeout(function () { res(false); }, limit + 400);   // a load that never answers
        });
      });
    }).catch(function () { return false; });
    return { ready: ready, stop: function () { over = true; try { r && r.cleanup(); } catch (_) {} r = null; } };
  };
  // Warm-up: one throwaway draw of a rig, off the screen, before the fight (app.js calls it from the fight's intro
  // screen). The runtime's wasm, the file and the first draw are then ready when the fight mounts: measured at 390x844
  // with a 4x slower CPU, the rig's first frame comes about 150 ms sooner (Juggernaut 583 -> 437 ms, hunter 252 ->
  // 137 ms). Once per session; nothing without a manifest entry.
  var warmP = null;
  function picId(img) {
    var b = (img.getAttribute('src') || '').split('/').pop().split('?')[0].replace(/\.(png|webp|jpe?g)$/i, '');
    return R.alias[b] || b || null;
  }
  // root: the intro screen. Only a fighter on it whose rig is in the manifest is warmed (any one: the shaders are the
  // same for all), so a fight with no rigs never loads the runtime.
  FR.warm = function (root) {
    if (warmP || !root || !R.enabled || F.enabled === false || glBad()) return warmP || Promise.resolve(false);
    var pics = []; try { pics = [].map.call(root.querySelectorAll('img'), picId); } catch (_) {}
    warmP = manifest().then(function (ids) {
      var id = null;
      for (var i = 0; i < pics.length && !id; i++) if (pics[i] && ids.indexOf(pics[i]) !== -1) id = pics[i];
      if (!id) { warmP = null; return false; }
      return lib().then(function (rv) {
        if (glBad()) return false;
        try { rv.RuntimeLoader.setWasmUrl(R.wasm); } catch (_) {}
        return new Promise(function (res) {
          var park = document.createElement('div'); park.className = 'bf-rive-park'; park.setAttribute('aria-hidden', 'true');
          park.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none;width:120px;height:120px;';
          var cv = document.createElement('canvas'); cv.width = cv.height = 120; park.appendChild(cv); document.body.appendChild(park);
          var r = null, t0 = Date.now();
          var end = function (ok) { try { r && r.cleanup(); } catch (_) {} try { park.remove(); } catch (_) {} res(ok); };
          try {
            r = new rv.Rive({ src: R.dir + id + '.riv', canvas: cv, stateMachines: R.stateMachine, autoplay: true,
              onLoad: function () { (function wait() { if (drawn(cv)) { setTimeout(function () { end(true); }, 100); return; } if (Date.now() - t0 > R.firstDrawMs) { end(false); return; } requestAnimationFrame(wait); })(); },
              onLoadError: function () { end(false); } });
          } catch (_) { end(false); }
        });
      });
    }).catch(function () { return false; });
    return warmP;
  };
  // 'static' | 'loading' | 'rive' (tests and the report read it)
  FR.state = function (spot) { var a = find(spot); return a ? a.mode : 'static'; };
  FR.count = function () { var n = 0; for (var i = 0; i < live.length; i++) if (live[i].mode !== 'static') n++; return n; };   // W1534 — rigs alive (the fight's breadcrumb)
  FR._live = function () { return live.map(function (a) { return { id: a.id, mode: a.mode, cv: a.cv ? a.cv.width + 'x' + a.cv.height + (a.cv.isConnected ? ' on' : ' off') : null, drawn: a.cv ? drawn(a.cv) : null, loaded: !!(a.rive && a.rive.loaded) }; }); };
  FR._allStatic = function () { for (var i = 0; i < live.length; i++) toStatic(live[i]); };   // tests and the perf run
  // W1534 — the Arena closed: every rig goes, whether or not its fighter is still in the (hidden) overlay
  FR.releaseAll = function () { var all = live.splice(0, live.length); for (var i = 0; i < all.length; i++) toStatic(all[i]); };
  FR._inputs = function (spot) { var a = find(spot); return a && a.inputs ? Object.keys(a.inputs) : []; };
  // Driving a rig by hand (Co-op Gates). set: a number input, kept for a rig still loading. fire: a trigger, now or
  // never (a blow that lands while the rig loads is not played late); true when the rig had it and played it.
  FR.set = function (spot, name, value) {
    var a = find(spot);
    if (!a) { if (!spot) return false; a = { spot: spot, id: undefined, mode: 'static', rive: null, inputs: null, form: null, pend: {} }; live.push(a); }   // kept for the rig that mounts here
    a.pend[name] = value;
    if (name === 'form') a.form = value;
    if (a.mode === 'rive' && a.inputs && a.inputs[name]) { try { a.inputs[name].value = value; return true; } catch (_) {} }
    return false;
  };
  // W1545 — `revive` (floor 105: the Frame gets up, a new Construct is cast where the last one fell, the same picture so
  // the same rig) plays only on a rig that is down: on a fresh rig it would start from the death pose
  FR.fire = function (spot, name) {
    var a = find(spot);
    if (!a || a.mode !== 'rive' || !a.inputs || !a.inputs[name] || !a.inputs[name].fire) return false;
    if (name === 'revive' && !a.down) return false;
    try { a.inputs[name].fire(); } catch (_) { return false; }
    if (name === 'death') a.down = true;
    if (name === 'revive') a.dead = a.down = false;
    return true;
  };
  FR.has = function (spot, name) { var a = find(spot); return !!(a && a.mode === 'rive' && a.inputs && a.inputs[name]); };

  // what a boss does about the other fighter: it braces when the hunter winds up a heavy blow, and taunts after it
  // lands a crit on the hunter or parries one (rigs without those triggers skip it)
  function answer(name, side, d) {
    var trig = null, later = 0;
    if (name === 'heavyAttack' && side === 'p') trig = 'brace';
    else if (name === 'crit' && side === 'p' && !(d && d.kill)) { trig = 'taunt'; later = R.tauntMs; }
    else if (name === 'guard' && side === 'b' && d && d.parry) { trig = 'taunt'; later = R.tauntMs; }
    if (!trig) return;
    for (var i = 0; i < live.length; i++) {
      var a = live[i];
      if (!a.spot.isConnected || sideOf(a.spot) !== 'b' || a.dead) continue;
      if (side === 'b' && d && d.spot && d.spot !== a.spot) continue;
      (function (x) {
        var go = function () { if (x.mode === 'rive' && !x.dead && x.inputs && x.inputs[trig] && x.inputs[trig].fire) { try { x.inputs[trig].fire(); } catch (_) {} } };
        if (later) setTimeout(go, later); else go();
      })(a);
    }
  }

  // the battle's events -> the rig's triggers
  BF.onEvent(function (name, side, d) {
    if (name === 'mount') { FR.mount(d.stage); return; }
    answer(name, side, d);
    for (var i = 0; i < live.length; i++) {
      var a = live[i];
      if (!a.spot.isConnected || sideOf(a.spot) !== side) continue;
      if (d && d.spot && d.spot !== a.spot) continue;   // a duo: only the monster the event names
      if (name === 'formChange' && d && d.form != null) a.form = d.form;
      if (name === 'formChange') (function (x) { setTimeout(function () { swapTo(x); }, x.mode === 'rive' ? R.formHandoffMs : 0); })(a);
      if (a.mode !== 'rive' || !a.inputs) continue;
      try {
        if (name === 'formChange' && a.inputs.form && d && d.form != null) a.inputs.form.value = d.form;
        var own = (d && d.move && BY_MOVE[name]) ? a.inputs['mv_' + d.move] : null;   // the move's own animation, if the rig has one
        if (own && own.fire) own.fire();
        else if (TRIGGERS.indexOf(name) !== -1 && a.inputs[name] && a.inputs[name].fire) a.inputs[name].fire();
      } catch (_) {}
      if (name === 'death') a.dead = a.down = true;
    }
  });
})();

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
 *   number:   form   (0..3, the Eternal Juggernaut's four forms; other characters ignore it)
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
    // picture file name -> character id (the four Juggernaut pictures share one rig; its `form` input swaps them)
    alias: { boss_103: 'eternal_juggernaut', boss_103_2: 'eternal_juggernaut', boss_103_3: 'eternal_juggernaut', boss_103_4: 'eternal_juggernaut' },
  };
  var TRIGGERS = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death'];

  var FR = window.FighterRive = {};
  var live = [];   // { spot, id, mode, rive, inputs }
  var manifestP = null, libP = null;

  function manifest() {
    if (!manifestP) {
      manifestP = fetch(R.manifest, { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { return (j && Array.isArray(j.characters)) ? j.characters : []; })
        .catch(function () { return []; });
    }
    return manifestP;
  }
  FR._resetManifest = function () { manifestP = null; };
  function lib() {
    if (window.rive && window.rive.Rive) return Promise.resolve(window.rive);
    if (!libP) {
      libP = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = R.lib; s.async = true;
        s.onload = function () { window.rive && window.rive.Rive ? res(window.rive) : rej(new Error('rive missing')); };
        s.onerror = function () { libP = null; rej(new Error('rive lib failed')); };
        document.head.appendChild(s);
      });
    }
    return libP;
  }
  FR._lib = lib;

  // the character a spot shows: the Juggernaut by its class, anyone else by its picture's file name
  function idFor(spot) {
    if (spot.classList.contains('jugg')) return 'eternal_juggernaut';
    var img = spot.querySelector('.spr img'); if (!img) return null;
    var b = (img.getAttribute('src') || '').split('/').pop().split('?')[0].replace(/\.(png|webp|jpe?g)$/i, '');
    return R.alias[b] || b || null;
  }
  FR.idFor = idFor;
  function sideOf(spot) { return spot.classList.contains('you') ? 'p' : 'b'; }
  function find(spot) { for (var i = 0; i < live.length; i++) if (live[i].spot === spot) return live[i]; return null; }
  function sweep() {
    for (var i = live.length - 1; i >= 0; i--) {
      if (!live[i].spot.isConnected) { try { live[i].rive && live[i].rive.cleanup(); } catch (_) {} live.splice(i, 1); }
    }
  }

  function toStatic(a) {
    a.mode = 'static';
    try { a.rive && a.rive.cleanup(); } catch (_) {}
    a.rive = null; a.inputs = null;
    try { if (a.cv) a.cv.remove(); } catch (_) {}
    a.spot.classList.remove('rive-on');
  }
  function startRive(a) {
    a.mode = 'loading';
    lib().then(function (rv) {
      if (!a.spot.isConnected) return;
      try { rv.RuntimeLoader.setWasmUrl(R.wasm); } catch (_) {}
      var spr = a.spot.querySelector('.spr'); if (!spr) { toStatic(a); return; }
      var cv = document.createElement('canvas'); cv.className = 'bf-rive'; cv.setAttribute('aria-hidden', 'true');
      spr.appendChild(cv); a.cv = cv;
      var opts = {
        src: R.dir + a.id + '.riv', canvas: cv, stateMachines: R.stateMachine, autoplay: true,
        onLoad: function () {
          try {
            a.rive.resizeDrawingSurfaceToCanvas(Math.min(R.dprCap, window.devicePixelRatio || 1));
            var ins = a.rive.stateMachineInputs(R.stateMachine) || [], map = {};
            for (var i = 0; i < ins.length; i++) map[ins[i].name] = ins[i];
            a.inputs = map; a.mode = 'rive';
            a.spot.classList.add('rive-on');
            try { if (spr.__bfBreath) spr.__bfBreath.cancel(); } catch (_) {}   // the rig breathes on its own
            if (a.form != null && map.form) map.form.value = a.form;
          } catch (_) { toStatic(a); }
        },
        onLoadError: function () { toStatic(a); },
      };
      try {
        if (rv.Layout && rv.Fit && rv.Alignment) opts.layout = new rv.Layout({ fit: rv.Fit.Contain, alignment: rv.Alignment.BottomCenter });
        a.rive = new rv.Rive(opts);
      } catch (_) { toStatic(a); }
    }, function () { toStatic(a); });
  }

  // a fight mounted: every fighter on the stage starts static, and becomes a rig if its id is in the manifest
  FR.mount = function (stage) {
    if (!stage) return;
    sweep();
    var spots = stage.querySelectorAll('.pkb-spot');
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      var id = idFor(sp);
      var a = find(sp);
      if (a && a.id === id) continue;
      if (a) toStatic(a); else { a = { spot: sp, id: id, mode: 'static', rive: null, inputs: null, form: null }; live.push(a); }
      a.id = id;
      var jf = /jf(\d)/.exec(sp.className);   // the Juggernaut can be met (or resumed) in a later form
      if (jf) a.form = Math.max(0, (+jf[1]) - 1);
    }
    if (!R.enabled || F.enabled === false) return;
    manifest().then(function (ids) {
      for (var j = 0; j < live.length; j++) {
        var b = live[j];
        if (b.mode === 'static' && b.id && b.spot.isConnected && ids.indexOf(b.id) !== -1) startRive(b);
      }
    });
  };
  // 'static' | 'loading' | 'rive' (tests and the report read it)
  FR.state = function (spot) { var a = find(spot); return a ? a.mode : 'static'; };

  // the battle's events -> the rig's triggers
  BF.onEvent(function (name, side, d) {
    if (name === 'mount') { FR.mount(d.stage); return; }
    for (var i = 0; i < live.length; i++) {
      var a = live[i];
      if (!a.spot.isConnected || sideOf(a.spot) !== side) continue;
      if (d && d.spot && d.spot !== a.spot) continue;   // a duo: only the monster the event names
      if (name === 'formChange' && d && d.form != null) a.form = d.form;
      if (a.mode !== 'rive' || !a.inputs) continue;
      try {
        if (name === 'formChange' && a.inputs.form && d && d.form != null) a.inputs.form.value = d.form;
        if (TRIGGERS.indexOf(name) !== -1 && a.inputs[name] && a.inputs[name].fire) a.inputs[name].fire();
      } catch (_) {}
    }
  });
})();

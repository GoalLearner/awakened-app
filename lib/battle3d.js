/* battle3d.js: the DEBUG_3D_BATTLE prototype (Phase 4). Off unless asked for; never on in a normal fight.
 *
 * Turn it on (any one):  window.DEBUG_3D_BATTLE = true   ·   localStorage DEBUG_3D_BATTLE = '1'   ·   ?debug3d=1
 *
 * When on, a fight's two fighters are drawn as 3D models (assets/3d/hunter.glb, assets/3d/juggernaut.glb: rigged
 * Blender stand-ins with idle / attack / hit / death clips) on a WebGL canvas over the 2D background. three.js
 * (lib/three/three-battle.min.js, only the pieces used, 638 KB / 161 KB gzipped) loads only then.
 *
 * Same event contract as the Rive rigs (BattleFeel.onEvent): attack / heavyAttack / cast play the attack clip and
 * lunge the model, hit / crit the hit clip, death the death clip, formChange swells and recolours the Juggernaut.
 * The Phase 3 camera runs in 3D: drift toward the attacker, a crit punch (field of view), the boss's signature
 * dolly-in, the finisher's real orbit around the pair and the cut back, home when the moves unlock.
 *
 * Battle3D.stats() reports frames per second, draw calls, triangles, GPU objects and the JS heap (the report's
 * numbers come from it).
 */
(function () {
  'use strict';
  var F = window.BATTLE_FEEL, BF = window.BattleFeel;
  if (!F || !BF) return;
  var D = F.debug3d = F.debug3d || {
    lib: 'lib/three/three-battle.min.js',
    hunter: 'assets/3d/hunter.glb',
    foe: 'assets/3d/juggernaut.glb',
    dprCap: 2,
    fov: 34,
    cam: { x: 0.1, y: 1.9, z: 9.4 }, look: { x: 0, y: 1.15, z: -0.4 },
    you: { x: -1.05, z: 1.0 }, them: { x: 1.05, z: -1.8 },
    lungeM: 0.9, lungeMs: 170, backMs: 260,
    drift: 0.08, critFov: 29, critMs: 250, sigDolly: 0.22, sigMs: 900, orbitDeg: 28, orbitMs: 900,
  };

  function flag() {
    try {
      if (window.DEBUG_3D_BATTLE === true) return true;
      if (window.localStorage && localStorage.getItem('DEBUG_3D_BATTLE') === '1') return true;
      return /[?&]debug3d=1\b/.test(location.search || '');
    } catch (_) { return false; }
  }
  var B3 = window.Battle3D = { enabled: flag };
  var V = null;   // the live view

  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function start(stage) {
    if (V && V.stage === stage && V.cv.isConnected) return;
    stop();
    var cv = document.createElement('canvas');
    cv.className = 'bf-3d-canvas'; cv.setAttribute('aria-hidden', 'true');
    var motes = stage.querySelector(':scope > .pkb-motes');
    stage.insertBefore(cv, motes ? motes.nextSibling : stage.firstChild);
    stage.classList.add('bf-3d');
    V = { stage: stage, cv: cv, ready: false, t0: performance.now(), frames: 0, fps: 0, fpsT: 0, fpsN: 0, raf: 0, tweens: [], loadMs: 0 };
    var v = V;
    import(new URL(D.lib, document.baseURI).href).then(function (T) {
      if (V !== v || !cv.isConnected) return;
      return build(v, T);
    }).catch(function (e) { v.error = String(e && e.message || e); stage.classList.remove('bf-3d'); try { cv.remove(); } catch (_) {} });
  }
  function stop() {
    if (!V) return;
    cancelAnimationFrame(V.raf);
    try { V.renderer && V.renderer.dispose(); } catch (_) {}
    try { V.stage.classList.remove('bf-3d'); V.cv.remove(); } catch (_) {}
    V = null;
  }
  B3.stop = stop;

  function build(v, T) {
    var W = v.stage.offsetWidth, H = v.stage.offsetHeight;
    var r = new T.WebGLRenderer({ canvas: v.cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(D.dprCap, window.devicePixelRatio || 1));
    r.setSize(W, H, false);
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping;
    var scene = new T.Scene();
    var cam = new T.PerspectiveCamera(D.fov, W / H, 0.1, 60);
    var base = new T.Vector3(D.cam.x, D.cam.y, D.cam.z), look = new T.Vector3(D.look.x, D.look.y, D.look.z);
    cam.position.copy(base); cam.lookAt(look);
    scene.add(new T.HemisphereLight(0xbfc8ff, 0x231a12, 1.1));
    var key = new T.DirectionalLight(0xffe2b8, 2.2); key.position.set(-3, 6, 5); scene.add(key);
    var rim = new T.DirectionalLight(0x8a7dff, 1.4); rim.position.set(4, 3, -6); scene.add(rim);
    var shadowMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false });
    v.T = T; v.renderer = r; v.scene = scene; v.cam = cam; v.base = base; v.look = look; v.fov = D.fov;
    v.clock = new T.Clock();
    var loader = new T.GLTFLoader();
    var t0 = performance.now();
    function load(url) { return new Promise(function (res, rej) { loader.load(url, res, undefined, rej); }); }
    return Promise.all([load(D.hunter), load(D.foe)]).then(function (g) {
      if (V !== v) return;
      v.loadMs = Math.round(performance.now() - t0);
      v.you = fighter(v, g[0], D.you, D.them, shadowMat, 0.6);
      v.them = fighter(v, g[1], D.them, D.you, shadowMat, 0.8);
      v.ready = true;
      v.raf = requestAnimationFrame(function (t) { loop(v, t); });
    });
  }
  function fighter(v, gltf, at, toward, shadowMat, rad) {
    var T = v.T, root = new T.Group();
    root.add(gltf.scene);
    root.position.set(at.x, 0, at.z);
    root.rotation.y = Math.atan2(toward.x - at.x, toward.z - at.z);   // the models face +Z
    var blob = new T.Mesh(new T.CircleGeometry(rad, 24), shadowMat); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.01;
    root.add(blob);
    v.scene.add(root);
    var mixer = new T.AnimationMixer(gltf.scene), acts = {};
    gltf.animations.forEach(function (c) { acts[c.name.replace(/\..*$/, '')] = mixer.clipAction(c); });
    if (acts.idle) acts.idle.play();
    ['attack', 'hit', 'death'].forEach(function (k) { if (acts[k]) { acts[k].setLoop(T.LoopOnce, 1); acts[k].clampWhenFinished = true; } });
    var f = { root: root, home: root.position.clone(), mixer: mixer, acts: acts, cur: acts.idle, dead: false, form: 0, mats: [] };
    gltf.scene.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive) f.mats.push(o.material); });
    mixer.addEventListener('finished', function (e) {
      if (f.dead || e.action === acts.death) return;
      if (acts.idle) { acts.idle.reset().play(); e.action.crossFadeTo(acts.idle, 0.18, false); f.cur = acts.idle; }
    });
    return f;
  }
  function play(f, name) {
    if (!f || f.dead) return;
    var a = f.acts[name]; if (!a) return;
    a.reset(); a.play();
    if (f.cur && f.cur !== a) f.cur.crossFadeTo(a, 0.08, false);
    f.cur = a;
    if (name === 'death') f.dead = true;
  }
  function tween(v, ms, fn, done) { v.tweens.push({ t: 0, ms: Math.max(1, ms), fn: fn, done: done }); }
  function lunge(v, f, to) {
    var from = f.home.clone(), dir = new v.T.Vector3(to.root.position.x - from.x, 0, to.root.position.z - from.z).normalize().multiplyScalar(D.lungeM);
    tween(v, D.lungeMs, function (k) { f.root.position.copy(from).addScaledVector(dir, ease(k)); }, function () {
      tween(v, D.backMs, function (k) { f.root.position.copy(from).addScaledVector(dir, 1 - ease(k)); });
    });
  }
  // ── the camera (Phase 3, in 3D) ─────────────────────────────────────────────────────────────────────────────────
  function camTo(v, pos, fov, ms) {
    var p0 = v.cam.position.clone(), f0 = v.cam.fov;
    v.camTw = { t: 0, ms: ms, fn: function (k) { var e = ease(k); v.cam.position.lerpVectors(p0, pos, e); v.cam.fov = f0 + (fov - f0) * e; v.cam.updateProjectionMatrix(); v.cam.lookAt(v.look); } };
  }
  function home(v, ms) { camTo(v, v.base.clone(), v.fov, ms == null ? 320 : ms); v.shot = 'neutral'; }
  function toward(v, f, k) { var p = v.base.clone(); p.lerp(new v.T.Vector3(f.root.position.x, v.base.y, f.root.position.z + 3.5), k); return p; }
  function orbit(v, ms, deg) {
    var mid = new v.T.Vector3((v.you.home.x + v.them.home.x) / 2, 0, (v.you.home.z + v.them.home.z) / 2);
    var off = v.base.clone().sub(mid), r = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z), y = v.base.y - 0.25, A = deg * Math.PI / 180;
    v.camTw = { t: 0, ms: ms, fn: function (k) {
      var a = a0 - A + 2 * A * ease(k);
      v.cam.position.set(mid.x + Math.sin(a) * r, y, mid.z + Math.cos(a) * r);
      v.cam.fov = v.fov - 1; v.cam.updateProjectionMatrix(); v.cam.lookAt(mid.x, 1.1, mid.z);
    } };
    v.shot = 'finisher';
  }

  function loop(v, now) {
    if (V !== v || !v.cv.isConnected) { if (V === v) stop(); return; }
    var dt = Math.min(0.05, v.clock.getDelta());
    v.you.mixer.update(dt); v.them.mixer.update(dt);
    for (var i = v.tweens.length - 1; i >= 0; i--) {
      var tw = v.tweens[i]; tw.t += dt * 1000;
      var k = Math.min(1, tw.t / tw.ms); tw.fn(k);
      if (k >= 1) { v.tweens.splice(i, 1); if (tw.done) tw.done(); }
    }
    if (v.camTw) { var c = v.camTw; c.t += dt * 1000; var kk = Math.min(1, c.t / c.ms); c.fn(kk); if (kk >= 1) { v.camTw = null; if (c.after) c.after(); } }
    v.renderer.render(v.scene, v.cam);
    v.frames++; v.fpsN++;
    if (now - v.fpsT >= 1000) { v.fps = Math.round(v.fpsN * 1000 / (now - v.fpsT || 1)); v.fpsN = 0; v.fpsT = now; }
    v.raf = requestAnimationFrame(function (t) { loop(v, t); });
  }

  BF.onEvent(function (name, side, d) {
    if (name === 'mount') { if (flag() && d.stage) start(d.stage); else if (V && V.stage !== d.stage) stop(); return; }
    var v = V; if (!v || !v.ready) return;
    var me = side === 'p' ? v.you : v.them, other = side === 'p' ? v.them : v.you;
    if (name === 'attack' || name === 'heavyAttack' || name === 'cast') {
      play(me, 'attack'); if (name !== 'cast') lunge(v, me, other);
      if (side === 'p' && (d.exe || d.ult)) orbit(v, D.orbitMs, D.orbitDeg);
      else if (side === 'b' && name === 'heavyAttack') { camTo(v, toward(v, v.them, D.sigDolly), v.fov - 4, D.sigMs); v.shot = 'signature'; }
      else { camTo(v, toward(v, me, D.drift), v.fov, 420); v.shot = 'drift'; }
    } else if (name === 'hit' || name === 'crit') {
      play(me, 'hit');
      if (name === 'crit') { var keep = v.cam.position.clone(); camTo(v, keep, D.critFov, 90); v.camTw.after = function () { camTo(v, keep, v.fov, D.critMs); }; }
    } else if (name === 'death') play(me, 'death');
    else if (name === 'formChange') {
      var f = v.them; f.form = d.form != null ? d.form : f.form + 1;
      var s0 = f.root.scale.x, s1 = 1 + 0.04 * f.form;
      tween(v, 600, function (k) { var s = s0 + (s1 - s0) * ease(k); f.root.scale.set(s, s, s); });
      f.mats.forEach(function (m) { m.emissive.setHex(0xff5a2a); m.emissiveIntensity = 0.15 + 0.12 * f.form; });
      camTo(v, toward(v, f, D.sigDolly), v.fov - 4, D.sigMs); v.shot = 'signature';
    } else if (name === 'unlock') home(v, 320);
  });

  B3.state = function () { return V ? (V.error ? 'error' : V.ready ? 'ready' : 'loading') : 'off'; };
  B3.stats = function () {
    if (!V || !V.renderer) return null;
    var i = V.renderer.info, m = performance.memory;
    return { fps: V.fps, frames: V.frames, loadMs: V.loadMs, calls: i.render.calls, triangles: i.render.triangles,
      geometries: i.memory.geometries, textures: i.memory.textures, heapMB: m ? +(m.usedJSHeapSize / 1048576).toFixed(1) : null, shot: V.shot || 'neutral' };
  };
})();

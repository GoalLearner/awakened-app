/* battleFeel.js: how a fight FEELS. Every tuning number for the battle's game feel lives in BATTLE_FEEL below.
 *
 * Presentation only. Nothing here reads or changes damage, turn order or the engine: app.js tells this module what
 * just happened (a hit landed, a parry, a boss changed form) and this module adds the feel on top of the existing
 * motion library (W752 / W1141): a true hit-stop, a white flash, sparks and embers, a shake sized to the damage, a
 * zoom punch on a crit, idle breathing, haptic patterns, a slow-motion beat on a form change.
 *
 * Performance rules (iOS WKWebView): only transform and opacity animate; the particle canvas runs requestAnimationFrame
 * only while a particle is alive and stops the moment the last one dies; particles come from a fixed pool (no
 * allocation per hit); layout is read once when a fight mounts (and on resize), never per frame.
 *
 * Reduced motion (the OS setting): no shake, no zoom, no slow motion, no breathing, shorter lunges, a softer flash,
 * half the particles. Haptics stay (they are not motion).
 */
(function () {
  'use strict';

  var F = window.BATTLE_FEEL = {
    enabled: true,             // false = this whole module does nothing; the game plays exactly as before it existed

    // ── The swing ────────────────────────────────────────────────────────────────────────────────────────────────
    lunge: {
      px: 72,                  // how far a melee lunge travels toward the target (the motion library's "lunge" pose)
      dashPx: 104,             // the longer "dash" pose (rushes, charges)
      ms: 180,                 // lunge travel time; the return is the motion library's own settle
      // the brief's starting point was 40px / 150ms. The game already lunged 72px (W1141, tuned on device), so that
      // stays the default; set px: 40, ms: 150 to try the brief's numbers.
    },

    // ── The impact ───────────────────────────────────────────────────────────────────────────────────────────────
    hitStop: {
      freeze: true,            // true = every running animation on the stage pauses for the hit-stop (Web Animations
                               // pause/resume): the swing and the body stop dead on the contact frame, then go on.
      normal: 80,              // ms, a plain hit (the game's own hit-stop lengths, W752: kept)
      crit: 140,               // ms, a critical hit
      kill: 240,               // ms, the blow that ends a fighter, and an ultimate
    },
    flash: {
      ms: 50,                  // the white silhouette flash on the struck fighter (about 3 frames at 60fps)
      opacity: 0.85,           // how white (1 = solid white)
    },
    knockback: {
      minPx: 4,                // the smallest shove (a poke)
      maxPx: 16,               // the biggest shove (a blow that takes a big chunk of health)
      perHealth: 60,           // px per 100% of max health taken, before the clamp above (W752 formula)
    },
    shake: {
      enabled: true,
      minPx: 1.5,              // a chip hit still nudges the screen this much
      maxPx: 7,                // the shake for a blow that takes `fullAt` of max health or more
      fullAt: 0.35,            // fraction of max health that earns the full shake
      ms: 240,                 // shake length
      critMult: 2,             // crits shake this many times harder
      capPx: 12,               // never more than this, whatever the multipliers say
      withMoveShake: 0.4,      // when the move's own camera already shakes (mc-shake), ours is scaled by this
    },
    zoomPunch: {
      crit: 1.04,              // the stage scales to this on a crit or an ultimate, then springs back
      ms: 260,
    },

    // ── Damage numbers ───────────────────────────────────────────────────────────────────────────────────────────
    numbers: {
      ms: 760,                 // the number's whole life: pop (0.6 → 1.2 → 1.0), float up, fade
      rise: 34,                // px it floats up
      critScale: 1.2,          // a crit's number settles this much bigger (it also turns gold, in the CSS)
    },

    // ── Idle ─────────────────────────────────────────────────────────────────────────────────────────────────────
    breathing: {
      enabled: true,           // both fighters breathe while idle (scale 1.0 to `scale` and back)
      scale: 1.015,
      ms: 2500,                // one breath in (the breath out takes the same)
      // the two fighters breathe out of step (the foe starts half a breath later) so the stage never pulses as one.
      // Cost: one compositor transform per fighter. Set enabled: false if a device runs warm (see the W714 note in
      // the report).
    },

    // ── Haptics (Capacitor Haptics; a browser with navigator.vibrate gets a pattern; anything else, nothing) ───
    haptics: {
      enabled: true,
      hit: 'LIGHT',            // a normal hit
      crit: 'HEAVY',           // a critical hit (was MEDIUM before this module)
      kill: 'HEAVY',           // the finisher (the game's own finisher beat also fires HEAVY)
      parry: 'RIGID',          // a parry and a riposte: one sharp tap
      buff: 'SOFT2',           // a buff or a charge: two soft taps
      formChange: 'LONG',      // a boss changes form: a warning notification, then a long buzz
      softGapMs: 90,           // the gap between the two SOFT2 taps
      // Capacitor's impact styles are only LIGHT / MEDIUM / HEAVY, so RIGID = one HEAVY tap and SOFT2 = two LIGHT
      // taps. True iOS .rigid / .soft need a native plugin change (see the report).
    },

    // ── Particles (one canvas over the stage, pooled) ────────────────────────────────────────────────────────────
    particles: {
      enabled: true,
      max: 160,                // the pool size; a burst never allocates, it takes free particles or skips
      dprCap: 2,               // canvas resolution cap (3x phones draw at 2x: a third fewer pixels, no visible loss)
      sparks: { count: 12, critCount: 24, speed: [2.4, 6.2], life: [240, 460], gravity: 0.16, width: 1.6 },
      embers: { count: 14, speed: [0.5, 1.6], life: [700, 1200], rise: 0.05, size: [1.4, 2.8] },    // burn
      wisps:  { count: 9, speed: [0.3, 0.9], life: [800, 1300], size: [5, 11] },                     // curse, sap, stun
      shards: { count: 14, speed: [2.2, 5], life: [380, 660], size: [4, 8], gravity: 0.1 },          // guard, parry
      blood:  { count: 8, speed: [1.6, 3.6], life: [300, 520], gravity: 0.22, width: 1.8 },          // bleed
      colors: {
        spark: ['#fff6df', '#ffd98a', '#f5b842'],
        sparkMagic: ['#f3e8ff', '#c4b5fd', '#a78bfa'],
        ember: ['#ffb35c', '#ff7a2f', '#ffd27a'],
        wisp: ['#a78bfa', '#7c3aed', '#c084fc'],
        shard: ['#e0f7ff', '#7dd3fc', '#38bdf8'],
        blood: ['#ef4444', '#b91c1c'],
      },
    },

    // ── A boss changes form ──────────────────────────────────────────────────────────────────────────────────────
    formChange: {
      slowRate: 0.5,           // every running stage animation plays at this speed...
      slowMs: 600,             // ...for this long
      flashOpacity: 0.7,       // a white flash over the whole stage
      flashMs: 420,
      punch: 1.06,             // the camera pushes in to this, then eases back
      punchMs: 640,
    },

    // ── The 2.5D camera (lib/battleCamera.js) ────────────────────────────────────────────────────────────────────
    camera: {
      enabled: true,           // false = the camera never moves (Phase 1 feel stays)
      drift: { frac: 0.07, zoom: 1.03, ms: 420 },    // a swing: the scene slides 7% of the way to centre the attacker, 3% closer
      crit: { zoom: 1.1, inMs: 90, holdMs: 160, outMs: 260, focus: 0.6 },   // the punch-in on the struck fighter (~250 ms in + hold)
      signature: { zoom: 1.12, ms: 900, holdMs: 450, formHoldMs: 1100, blurPx: 6, vignette: 0.6 },   // a boss's heavy, a form change
      finisher: { zoom: 1.08, bars: 0.1, orbitPx: 40, orbitMs: 900, cutMs: 120 },   // execute / ultimate: bars 10% of the height each
      settleMs: 320,           // the ease back to neutral
      returnAfterMs: 380,      // how long a shot holds after the blow lands
      depth: { bg: 0.35, motes: 0.6, you: 1.15, foe: 0.85 },   // parallax: 1 = the fighters' plane; less = farther
      // the camera is always back to neutral when the moves unlock (before the player picks)
    },

    // ── Reduced motion (prefers-reduced-motion: reduce) ──────────────────────────────────────────────────────────
    reduced: {
      lungeScale: 0.5,         // lunges travel half as far
      flashOpacity: 0.35,      // the white flash is subtler
      particleScale: 0.5,      // half the particles
      // and: no shake, no zoom punch, no slow motion, no breathing, no hit-stop freeze (the timing pause stays),
      // no camera moves
    },
  };

  // ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  var BF = window.BattleFeel = {};
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (_) {}
  function reduced() { return !!(mq && mq.matches) || !!F.forceReduced; }
  BF.reduced = reduced;
  var canWAAPI = typeof Element !== 'undefined' && !!Element.prototype.animate;
  var canIndividual = false;
  try { canIndividual = !!(window.CSS && CSS.supports && CSS.supports('translate', '1px') && CSS.supports('scale', '1')); } catch (_) {}
  function on() { return F.enabled !== false; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function anims(root) {
    try { if (root.getAnimations) return root.getAnimations({ subtree: true }); } catch (_) {}
    try {
      return document.getAnimations().filter(function (a) { var t = a.effect && a.effect.target; return t && root.contains(t); });
    } catch (_) { return []; }
  }

  // ── Haptics ────────────────────────────────────────────────────────────────────────────────────────────────────
  function cap() { try { var P = window.Capacitor && window.Capacitor.Plugins; return P && P.Haptics; } catch (_) { return null; } }
  var VIB = { LIGHT: 12, MEDIUM: 22, HEAVY: 40, RIGID: 18, SOFT2: [10, 80, 10], LONG: [30, 60, 380] };
  // kind = a key of F.haptics (hit, crit, parry, ...) or a raw pattern (LIGHT, HEAVY, RIGID, SOFT2, LONG). Returns true
  // when it handled the haptic (so the caller skips its own).
  BF.haptic = function (kind) {
    if (!on()) return false;
    var H = F.haptics; if (!H.enabled) return true;   // haptics off here = none at all (the caller must not add its own)
    var p = String(H[kind] || kind || 'LIGHT').toUpperCase();
    var h = cap();
    try {
      if (h) {
        if (p === 'LIGHT' || p === 'MEDIUM' || p === 'HEAVY') h.impact({ style: p });
        else if (p === 'RIGID') h.impact({ style: 'HEAVY' });
        else if (p === 'SOFT2') { h.impact({ style: 'LIGHT' }); setTimeout(function () { try { h.impact({ style: 'LIGHT' }); } catch (_) {} }, H.softGapMs); }
        else if (p === 'LONG') { h.notification({ type: 'WARNING' }); setTimeout(function () { try { h.vibrate ? h.vibrate({ duration: 400 }) : h.impact({ style: 'HEAVY' }); } catch (_) {} }, 120); }
        else h.impact({ style: 'LIGHT' });
        return true;
      }
    } catch (_) {}
    try { if (navigator.vibrate) navigator.vibrate(VIB[p] || 12); } catch (_) {}
    return true;
  };

  // ── Particles ──────────────────────────────────────────────────────────────────────────────────────────────────
  var P = { stage: null, cv: null, ctx: null, w: 0, h: 0, dpr: 1, pool: [], live: 0, raf: 0, last: 0, centers: null };
  function poolInit() {
    if (P.pool.length) return;
    for (var i = 0; i < F.particles.max; i++) P.pool.push({ on: false, k: 0, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, s: 1, c: '', g: 0, r: 0, vr: 0, ph: 0 });
  }
  function sizeCanvas() {
    if (!P.cv || !P.stage) return;
    P.dpr = Math.min(F.particles.dprCap, window.devicePixelRatio || 1);
    P.w = P.stage.offsetWidth; P.h = P.stage.offsetHeight;   // layout size: the camera's transforms don't change it
    P.cv.width = Math.max(1, Math.round(P.w * P.dpr)); P.cv.height = Math.max(1, Math.round(P.h * P.dpr));
    P.ctx = P.cv.getContext('2d');
    P.centers = new WeakMap();
  }
  var resizeBound = false;
  function ensureCanvas(stage) {
    if (!stage) return false;
    if (P.cv && P.cv.isConnected && P.stage === stage) return true;
    var c = null;
    for (var i = 0; i < stage.children.length; i++) if (stage.children[i].classList.contains('bf-particles')) { c = stage.children[i]; break; }
    if (!c) {
      c = document.createElement('canvas');
      c.className = 'bf-particles'; c.setAttribute('aria-hidden', 'true');
      var fx = stage.querySelector('#pkb-fx');
      stage.insertBefore(c, fx && fx.parentNode === stage ? fx : null);
    }
    P.stage = stage; P.cv = c; sizeCanvas(); poolInit();
    if (!resizeBound) { resizeBound = true; window.addEventListener('resize', function () { if (P.cv && P.cv.isConnected) sizeCanvas(); }); }
    return true;
  }
  // a fighter's chest point in stage pixels, measured once per fight (spots only move by transform)
  function center(spot, yFrac) {
    if (!spot || !P.stage) return null;
    var c = P.centers && P.centers.get(spot);
    if (!c) {
      var x = 0, y = 0, el = spot;
      if (spot.offsetParent === P.stage) { x = spot.offsetLeft; y = spot.offsetTop; }
      else {
        var r = spot.getBoundingClientRect(), R = P.stage.getBoundingClientRect(), k = R.width ? P.w / R.width : 1;
        x = (r.left - R.left) * k; y = (r.top - R.top) * k;
        el = null;
      }
      c = { x: x, y: y, w: el ? spot.offsetWidth : spot.getBoundingClientRect().width, h: el ? spot.offsetHeight : spot.getBoundingClientRect().height };
      if (P.centers) P.centers.set(spot, c);
    }
    return { x: c.x + c.w * 0.5, y: c.y + c.h * (yFrac == null ? 0.45 : yFrac) };
  }
  var K = { spark: 1, ember: 2, wisp: 3, shard: 4, blood: 5 };
  function emit(kind, at, n, opt) {
    if (!on() || !F.particles.enabled || !at || !P.ctx) return;
    var cfg = F.particles[kind === 'spark' ? 'sparks' : kind === 'ember' ? 'embers' : kind === 'wisp' ? 'wisps' : kind === 'shard' ? 'shards' : 'blood'];
    var cols = F.particles.colors[(opt && opt.colors) || kind];
    if (reduced()) n = Math.round(n * F.reduced.particleScale);
    var dir = (opt && opt.dir) || 0;   // -1 = sprays left, 1 = right, 0 = all round
    for (var i = 0, made = 0; i < P.pool.length && made < n; i++) {
      var p = P.pool[i]; if (p.on) continue;
      made++; P.live++;
      p.on = true; p.k = K[kind]; p.t = 0; p.life = rnd(cfg.life[0], cfg.life[1]); p.c = pick(cols); p.ph = Math.random() * 6.28;
      p.x = at.x + rnd(-8, 8); p.y = at.y + rnd(-10, 10);
      var a, sp = rnd(cfg.speed[0], cfg.speed[1]) * ((opt && opt.power) || 1);
      if (kind === 'ember' || kind === 'wisp') { a = rnd(-Math.PI * 0.85, -Math.PI * 0.15); }
      else if (dir) { a = (dir > 0 ? 0 : Math.PI) + rnd(-1.1, 1.1); }
      else { a = rnd(0, Math.PI * 2); }
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
      p.g = cfg.gravity || 0; p.s = cfg.size ? rnd(cfg.size[0], cfg.size[1]) : (cfg.width || 1.5);
      p.r = rnd(0, 6.28); p.vr = rnd(-0.3, 0.3);
      if (kind === 'ember') p.g = -(cfg.rise || 0.05);
    }
    if (!P.raf) { P.last = 0; P.raf = requestAnimationFrame(tick); }
  }
  BF.emit = emit;
  function tick(now) {
    P.raf = 0;
    if (!P.cv || !P.cv.isConnected) { for (var j = 0; j < P.pool.length; j++) P.pool[j].on = false; P.live = 0; return; }
    var dt = P.last ? Math.min(48, now - P.last) : 16.7; P.last = now;
    var f = dt / 16.7, c = P.ctx, d = P.dpr;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, P.w, P.h);
    c.globalCompositeOperation = 'lighter';
    var live = 0;
    for (var i = 0; i < P.pool.length; i++) {
      var p = P.pool[i]; if (!p.on) continue;
      p.t += dt;
      if (p.t >= p.life) { p.on = false; continue; }
      live++;
      var u = p.t / p.life, al = 1 - u;
      p.vy += p.g * f; p.x += p.vx * f; p.y += p.vy * f; p.r += p.vr * f;
      c.globalAlpha = al;
      if (p.k === 1 || p.k === 5) {   // spark / blood: a streak along its velocity
        p.vx *= Math.pow(0.94, f); p.vy *= Math.pow(0.97, f);
        c.strokeStyle = p.c; c.lineWidth = p.s * (1 - u * 0.5);
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4); c.stroke();
      } else if (p.k === 2) {         // ember: a hot dot that flickers and wanders as it rises
        p.vx += Math.sin(p.ph + p.t * 0.012) * 0.03 * f;
        c.globalAlpha = al * (0.65 + 0.35 * Math.sin(p.ph + p.t * 0.05));
        c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s * (1 - u * 0.4), 0, 6.283); c.fill();
      } else if (p.k === 3) {         // wisp: a soft violet puff that swells, sways and fades
        p.x += Math.sin(p.ph + p.t * 0.006) * 0.4 * f;
        c.globalAlpha = al * 0.32;
        c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s * (0.6 + u), 0, 6.283); c.fill();
      } else {                        // shard: a spinning sliver of a guard
        p.vx *= Math.pow(0.95, f);
        var s = p.s, co = Math.cos(p.r), si = Math.sin(p.r);
        c.fillStyle = p.c; c.beginPath();
        c.moveTo(p.x + co * s, p.y + si * s); c.lineTo(p.x - si * s * 0.35, p.y + co * s * 0.35);
        c.lineTo(p.x - co * s, p.y - si * s); c.closePath(); c.fill();
      }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    P.live = live;
    if (live) P.raf = requestAnimationFrame(tick);
    else c.clearRect(0, 0, P.w, P.h);
  }
  BF._liveParticles = function () { return P.live; };
  BF._rafRunning = function () { return !!P.raf; };

  // ── Flash: a white silhouette over the struck fighter (masked by its own picture) ─────────────────────────────
  // the overlay is made (and its mask decoded) when the fight mounts, so the first hit pays nothing
  function prepFlash(spot) {
    var spr = spot && spot.querySelector('.spr'), img = spr && spr.querySelector('img');
    if (!img || !img.currentSrc) return null;
    var fl = spr.querySelector(':scope > .bf-flash');
    if (!fl) { fl = document.createElement('i'); fl.className = 'bf-flash'; fl.setAttribute('aria-hidden', 'true'); spr.appendChild(fl); }
    if (fl.__src !== img.currentSrc) {
      fl.__src = img.currentSrc;
      var u = 'url("' + img.currentSrc.replace(/"/g, '%22') + '")';
      fl.style.webkitMaskImage = u; fl.style.maskImage = u;
    }
    return fl;
  }
  function flash(spot, strength) {
    if (!canWAAPI || !spot) return;
    var fl = prepFlash(spot); if (!fl) return;
    var o = (reduced() ? F.reduced.flashOpacity : F.flash.opacity) * (strength || 1);
    try { fl.animate([{ opacity: o }, { opacity: o, offset: 0.6 }, { opacity: 0 }], { duration: F.flash.ms, easing: 'linear', id: 'bf-fx-flash' }); } catch (_) {}
  }
  BF.flash = flash;

  // ── Camera nudges on the stage: individual translate/scale properties, so they stack with the motion library's own
  // transform (mc-* classes, settle, nudge) instead of fighting it ───────────────────────────────────────────────
  function shake(stage, px) {
    if (!canWAAPI || !canIndividual || !stage || !F.shake.enabled || reduced() || px < 0.5) return;
    var fr = [], n = 7;
    for (var i = 0; i < n; i++) {
      var k = 1 - i / n, a = rnd(0, 6.283);
      fr.push({ translate: (Math.cos(a) * px * k).toFixed(1) + 'px ' + (Math.sin(a) * px * k * 0.7).toFixed(1) + 'px' });
    }
    fr.push({ translate: '0px 0px' });
    try { if (stage.__bfShake) stage.__bfShake.cancel(); } catch (_) {}
    try { stage.__bfShake = stage.animate(fr, { duration: F.shake.ms, easing: 'linear', id: 'bf-fx-shake' }); } catch (_) {}
  }
  function zoom(stage, to, ms) {
    if (!canWAAPI || !canIndividual || !stage || reduced() || !to || to === 1) return;
    try { if (stage.__bfZoom) stage.__bfZoom.cancel(); } catch (_) {}
    try {
      stage.__bfZoom = stage.animate([{ scale: '1' }, { scale: String(to), offset: 0.22, easing: 'cubic-bezier(.2,.8,.3,1)' }, { scale: '1' }],
        { duration: ms, easing: 'cubic-bezier(.3,0,.2,1)', id: 'bf-fx-zoom' });
    } catch (_) {}
  }
  BF.shake = shake; BF.zoom = zoom;
  // the crit zoom is ours when we can run it (the CSS .critzoom class steps aside so the two never stack)
  BF.ownsZoom = function () { return on() && canWAAPI && canIndividual; };

  // ── Hit-stop: the whole stage freezes on the contact frame, then plays on ───────────────────────────────────────
  function hitStop(stage, ms) {
    if (!canWAAPI || !stage || !F.hitStop.freeze || !(ms > 0) || reduced()) return;
    var list = anims(stage), held = [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.id && a.id.indexOf('bf-fx') === 0) continue;   // our shake, zoom and flash play through the freeze
      var t = a.effect && a.effect.target;
      if (t && t.closest && t.closest('.pkb-float, .pkb-toast, .pkb2-ovl')) continue;   // numbers and cards keep moving
      if (a.playState === 'running') { try { a.pause(); held.push(a); } catch (_) {} }
    }
    if (!held.length) return;
    setTimeout(function () {
      for (var j = 0; j < held.length; j++) { try { if (held[j].playState === 'paused') held[j].play(); } catch (_) {} }
    }, ms);
  }
  BF.hitStop = hitStop;

  // ── Breathing ──────────────────────────────────────────────────────────────────────────────────────────────────
  function breathe(stage) {
    if (!canWAAPI || !canIndividual || !F.breathing.enabled || reduced()) return;
    var sprs = stage.querySelectorAll('.pkb-spot .spr');
    for (var i = 0; i < sprs.length; i++) {
      var spr = sprs[i];
      if (spr.__bfBreath && spr.__bfBreath.playState !== 'idle' && spr.__bfBreath.playState !== 'finished') continue;
      var h = spr.offsetHeight || 200, s = F.breathing.scale;
      var lift = ((s - 1) * h * 0.5).toFixed(2);   // scaling about the centre would push the feet down; lift them back
      var foe = !!spr.closest('.pkb-spot.foe');
      try {
        spr.__bfBreath = spr.animate([{ scale: '1', translate: '0px 0px' }, { scale: String(s), translate: '0px -' + lift + 'px' }],
          { duration: F.breathing.ms, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out', iterationStart: foe ? 1 : 0, id: 'bf-breathe' });
      } catch (_) {}
    }
  }

  // ── The battle's event stream (Phase 2/4): the Rive rigs and the 3D view listen here ─────────────────────────
  // name: attack | heavyAttack | hit | crit | guard | cast | formChange | death | mount
  // side: 'p' (the hunter) | 'b' (the foe);  d: { stage, spot, form, ult, ... }
  var listeners = [];
  BF.onEvent = function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i !== -1) listeners.splice(i, 1); }; };
  BF.event = function (name, side, d) {
    if (!on()) return;
    d = d || {};
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](name, side, d); } catch (_) {} }
  };
  function sideOfSpot(spot) { return spot && spot.classList.contains('you') ? 'p' : 'b'; }

  // ── Public hooks (app.js calls these) ──────────────────────────────────────────────────────────────────────────
  // a fight mounted (or re-painted): canvas, measurements, CSS knobs, breathing
  BF.attach = function (stage) {
    if (!on() || !stage) return;
    ensureCanvas(stage);
    var rm = reduced(), ls = rm ? F.reduced.lungeScale : 1;
    stage.style.setProperty('--bf-lunge', (F.lunge.px * ls).toFixed(0) + 'px');
    stage.style.setProperty('--bf-dash', (F.lunge.dashPx * ls).toFixed(0) + 'px');
    stage.style.setProperty('--bf-lunge-s', (F.lunge.ms / 1000).toFixed(3) + 's');
    stage.style.setProperty('--bf-num-ms', F.numbers.ms + 'ms');
    stage.style.setProperty('--bf-num-rise', '-' + F.numbers.rise + 'px');
    stage.style.setProperty('--bf-num-crit', String(F.numbers.critScale));
    var spots = stage.querySelectorAll('.pkb-spot');
    for (var i = 0; i < spots.length; i++) prepFlash(spots[i]);
    breathe(stage);
    BF.event('mount', null, { stage: stage });
  };
  // the knockback for a hit (app.js's W752 shove reads this)
  BF.knockback = function (dmg, max) {
    var k = F.knockback;
    return k.minPx + Math.min(k.maxPx - k.minPx, max > 0 ? (dmg / max) * k.perHealth : 0);
  };
  // a blow landed. o = { stage, def, atk, dmg, max, crit, ult, kill, gl, stop, riposte, moveShakes }
  BF.impact = function (o) {
    if (!on() || !o || !o.stage) return;
    ensureCanvas(o.stage);
    breathe(o.stage);
    var big = !!(o.crit || o.ult || o.kill);
    if (o.def) BF.event(o.crit ? 'crit' : 'hit', sideOfSpot(o.def), { spot: o.def, stage: o.stage, kill: !!o.kill });
    flash(o.def, big ? 1 : 0.8);
    var at = center(o.def, 0.42), dir = o.def && o.def.classList.contains('foe') ? 1 : -1;
    var S = F.particles.sparks;
    emit('spark', at, big ? S.critCount : S.count, { dir: dir, power: big ? 1.25 : 1, colors: o.gl === 'magic' ? 'sparkMagic' : 'spark' });
    var pct = o.max > 0 ? Math.max(0, o.dmg) / o.max : 0, sh = F.shake;
    var px = sh.minPx + (sh.maxPx - sh.minPx) * Math.min(1, pct / sh.fullAt);
    if (o.crit || o.ult) px *= sh.critMult;
    if (o.moveShakes) px *= sh.withMoveShake;
    shake(o.stage, Math.min(sh.capPx, px));
    if ((o.crit || o.ult) && !(window.BattleCamera && BattleCamera.active())) zoom(o.stage, F.zoomPunch.crit, F.zoomPunch.ms);   // the camera's punch-in replaces it
    hitStop(o.stage, o.stop || 0);
  };
  // a reaction played on a fighter (app.js's _pkbReactFx): the status gets its particles
  BF.react = function (spot, kind) {
    if (!on() || !spot) return;
    if (kind === 'defeat') BF.event('death', sideOfSpot(spot), { spot: spot });
    var stage = spot.closest('.pkb-stage'); if (!stage || !ensureCanvas(stage)) return;
    var at = center(spot, 0.5);
    if (kind === 'burn' || kind === 'dtickburn') emit('ember', at, F.particles.embers.count);
    else if (kind === 'bleed' || kind === 'dtickbleed') emit('blood', at, F.particles.blood.count);
    else if (kind === 'sap' || kind === 'shred' || kind === 'stun') emit('wisp', at, F.particles.wisps.count);
    else if (kind === 'resist') emit('shard', at, F.particles.shards.count);
  };
  // a parry (or a riposte's answer): cyan shards and one sharp tap
  BF.parry = function (spot) {
    if (!on()) return;
    BF.haptic('parry');
    if (!spot) return;
    BF.event('guard', sideOfSpot(spot), { spot: spot, parry: true });
    var stage = spot.closest('.pkb-stage'); if (!stage || !ensureCanvas(stage)) return;
    emit('shard', center(spot, 0.4), Math.round(F.particles.shards.count * 1.4), { dir: 1, power: 1.2 });
  };
  // a buff or a charge on a fighter: two soft taps (kind 'guard' for a brace, else 'cast')
  BF.buff = function (spot, kind) {
    if (!on()) return;
    BF.haptic('buff');
    if (spot) BF.event(kind === 'guard' ? 'guard' : 'cast', sideOfSpot(spot), { spot: spot });
  };
  // a boss changes form: slow motion, a white flash, a push-in, the long haptic
  // d = { side, form } (form 0..3 for the Juggernaut's four forms; the rig's `form` input)
  BF.formChange = function (stage, d) {
    if (!on()) return;
    BF.haptic('formChange');
    BF.event('formChange', (d && d.side) || 'b', { stage: stage, form: d && d.form != null ? d.form : null });
    if (!stage) return;
    var C = F.formChange, rm = reduced();
    if (!rm && canWAAPI) {
      var list = anims(stage), slowed = [];
      for (var i = 0; i < list.length; i++) { var a = list[i]; if (a.id === 'bf-breathe') continue; try { a.playbackRate = C.slowRate; slowed.push(a); } catch (_) {} }
      setTimeout(function () { for (var j = 0; j < slowed.length; j++) { try { slowed[j].playbackRate = 1; } catch (_) {} } }, C.slowMs);
      zoom(stage, C.punch, C.punchMs);
    }
    if (canWAAPI) {
      var w = document.createElement('div'); w.className = 'bf-stageflash'; w.setAttribute('aria-hidden', 'true');
      stage.appendChild(w);
      var o = rm ? C.flashOpacity * 0.4 : C.flashOpacity;
      try {
        var an = w.animate([{ opacity: 0 }, { opacity: o, offset: 0.18 }, { opacity: 0 }], { duration: C.flashMs, easing: 'ease-out', id: 'bf-fx-stageflash' });
        an.onfinish = function () { try { w.remove(); } catch (_) {} };
      } catch (_) { try { w.remove(); } catch (_2) {} }
    }
  };
})();

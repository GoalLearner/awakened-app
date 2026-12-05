/* battleCamera.js: the 2.5D battle camera (Phase 3). Presentation only.
 *
 * The stage sits in two wrappers (app.js's stage markup):
 *   .bf-cam   the clip box: takes the stage's place in the layout and never moves, so nothing the camera does can
 *             paint over the band or the move buttons below it;
 *   .bf-rig   what the camera moves (translate + scale), so the stage's own transforms (the motion library's mc-*
 *             camera classes, settle, nudge, battleFeel's shake and zoom punch) stay untouched and stack on top.
 *
 * Depth: the background and the motes are counter-moved so they travel less than the fighters (parallax), the hunter
 * (near) and the foe (far) are offset against each other for the finisher's fake orbit.
 *
 * Shots (every one interruptible; the camera is always back to neutral before the player picks a move):
 *   drift       a swing starts: the scene drifts a little toward the attacker
 *   crit        a critical hit: a quick punch-in on the struck fighter
 *   signature   a boss's heavy or a form change: a slow push-in on the boss, the background blurs, a vignette closes in
 *   finisher    the hunter's execute or ultimate: letterbox bars, a fake orbit (parallax sweep), then a hard cut back
 *
 * Only transform and opacity animate (Web Animations, run by the compositor). At neutral every camera animation is
 * cancelled: a waiting fight has nothing running. Reduced motion: the camera stays still.
 * Every number is in BATTLE_FEEL.camera (lib/battleFeel.js).
 */
(function () {
  'use strict';
  var F = window.BATTLE_FEEL, BF = window.BattleFeel;
  if (!F || !BF) return;
  var C = F.camera;
  var canWAAPI = typeof Element !== 'undefined' && !!Element.prototype.animate;
  var canIndividual = false;
  try { canIndividual = !!(window.CSS && CSS.supports && CSS.supports('translate', '1px') && CSS.supports('scale', '1')); } catch (_) {}

  var CAM = window.BattleCamera = {};
  var S = { cam: null, rig: null, stage: null, W: 0, H: 0, shot: 'neutral', timer: 0, until: 0, fx: null };

  function active() {
    return !!(C && C.enabled && F.enabled !== false && canWAAPI && canIndividual && S.rig && S.rig.isConnected && !BF.reduced() &&
      !(S.stage && S.stage.classList.contains('bf-3d')));   // the 3D prototype runs its own camera
  }
  CAM.active = active;
  CAM.shot = function () { return S.shot; };

  function el(sel) { return S.stage ? S.stage.querySelector(sel) : null; }
  function spot(side) { return S.stage ? S.stage.querySelector(side === 'p' ? '.pkb-spot.you' : '.pkb-spot.foe.tgt, .pkb-spot.foe') : null; }
  function centre(sp) {
    if (!sp) return { x: S.W / 2, y: S.H / 2 };
    return { x: sp.offsetLeft + sp.offsetWidth / 2, y: sp.offsetTop + sp.offsetHeight * 0.45 };
  }

  // move one element's individual translate/scale from where it is now to (tx, ty, s) over ms
  function move(node, tx, ty, s, ms, easing) {
    if (!node) return;
    var cs = getComputedStyle(node);
    var fromT = cs.translate && cs.translate !== 'none' ? cs.translate : '0px 0px';
    var fromS = cs.scale && cs.scale !== 'none' ? cs.scale : '1';
    try { if (node.__camA) node.__camA.cancel(); } catch (_) {}
    var toT = tx.toFixed(2) + 'px ' + ty.toFixed(2) + 'px', toS = s.toFixed(4);
    node.__camA = node.animate([{ translate: fromT, scale: fromS }, { translate: toT, scale: toS }],
      { duration: Math.max(1, ms), easing: easing || 'cubic-bezier(.25,.8,.25,1)', fill: 'forwards', id: 'bf-cam' });
  }
  function clear(node) { try { if (node && node.__camA) { node.__camA.cancel(); node.__camA = null; } } catch (_) {} }

  // place the camera: rig at (tx, ty, s); the background layers counter-moved for depth; o = orbit offset (px)
  function frame(tx, ty, s, ms, easing, o) {
    var D = C.depth;
    move(S.rig, tx, ty, s, ms, easing);
    // a layer at depth d should look moved by d*T and scaled 1+(s-1)*d. Inside the rig it already gets T and s, so
    // it is counter-moved by the difference (divided by s: its translate happens inside the rig's scale).
    var bgs = S.stage.querySelectorAll(':scope > .pkb-bgwrap, :scope > .pkb2-dragonbase, :scope > .bf-bgblur');
    var orb = o || 0;
    // a layer at depth d should LOOK moved by d*T (plus the orbit's o*(d-1) against the fighters) and scaled
    // 1+(s-1)*d. Inside the rig it already gets T and s, so its own translate is (T+o)*(d-1)/s and its own scale
    // (1+(s-1)*d)/s.
    for (var i = 0; i < bgs.length; i++) {
      var d = D.bg;
      var offX = d * tx + orb * (d - 1), offY = d * ty;   // where the background's centre ends up, on screen
      var v = Math.max(1 + (s - 1) * d, 1 + 2 * Math.abs(offX) / Math.max(1, S.W), 1 + 2 * Math.abs(offY) / Math.max(1, S.H));   // overscan: no edge ever shows
      move(bgs[i], (tx + orb) * (d - 1) / s, ty * (d - 1) / s, v / s, ms, easing);
    }
    var mo = el(':scope > .pkb-motes');
    if (mo) move(mo, (tx + orb) * (D.motes - 1) / s, ty * (D.motes - 1) / s, (1 + (s - 1) * D.motes) / s, ms, easing);
    var you = spot('p'), foe = S.stage.querySelectorAll('.pkb-spot.foe');
    if (you) move(you, orb * (D.you - 1) / s, 0, 1, ms, easing);
    for (var j = 0; j < foe.length; j++) move(foe[j], orb * (D.foe - 1) / s, 0, 1, ms, easing);
  }
  function neutralNow() {
    var nodes = [S.rig].concat([].slice.call(S.stage ? S.stage.querySelectorAll(':scope > .pkb-bgwrap, :scope > .pkb2-dragonbase, :scope > .bf-bgblur, :scope > .pkb-motes, .pkb-spot') : []));
    for (var i = 0; i < nodes.length; i++) clear(nodes[i]);
    // the overlays rest at their CSS defaults (bars scaleY(0), vignette and blur at opacity 0): drop their animations too
    var ov = [].slice.call(S.cam ? S.cam.querySelectorAll(':scope > .bf-bar, :scope > .bf-vig') : []);
    var bb = S.stage && S.stage.querySelector(':scope > .bf-bgblur'); if (bb) ov.push(bb);
    for (var j = 0; j < ov.length; j++) { try { ov[j].__barA && ov[j].__barA.cancel(); ov[j].__fadeA && ov[j].__fadeA.cancel(); ov[j].__barA = ov[j].__fadeA = null; } catch (_) {} }
  }
  function later(ms, fn) { clearTimeout(S.timer); S.timer = setTimeout(fn, ms); }

  // ── The overlays: letterbox bars, vignette, the blurred background copy ───────────────────────────────────────
  function overlay(cls) {
    var x = S.cam.querySelector(':scope > .' + cls);
    if (!x) { x = document.createElement('div'); x.className = cls; x.setAttribute('aria-hidden', 'true'); S.cam.appendChild(x); }
    return x;
  }
  function fade(node, to, ms) {
    if (!node) return;
    var from = getComputedStyle(node).opacity;
    try { if (node.__fadeA) node.__fadeA.cancel(); } catch (_) {}
    node.__fadeA = node.animate([{ opacity: from }, { opacity: String(to) }], { duration: Math.max(1, ms), easing: 'ease-out', fill: 'forwards', id: 'bf-cam' });
  }
  function bars(on, ms) {
    var t = overlay('bf-bar t'), b = overlay('bf-bar b'), h = Math.round(S.H * C.finisher.bars);
    t.style.height = b.style.height = h + 'px';
    [t, b].forEach(function (x) {
      var from = getComputedStyle(x).transform; from = from && from !== 'none' ? from : 'scaleY(0)';
      try { if (x.__barA) x.__barA.cancel(); } catch (_) {}
      x.__barA = x.animate([{ transform: from }, { transform: on ? 'scaleY(1)' : 'scaleY(0)' }], { duration: ms, easing: on ? 'cubic-bezier(.2,.8,.2,1)' : 'ease-in', fill: 'forwards', id: 'bf-cam' });
    });
  }
  // the background, blurred once (a static copy faded in: the blur is drawn once, only its opacity animates)
  function blurBg(on, ms) {
    var src = el(':scope > .pkb-bgwrap'); if (!src) return;
    var b = el(':scope > .bf-bgblur');
    if (!b && on) {
      b = src.cloneNode(true); b.className = 'pkb-bgwrap bf-bgblur'; b.removeAttribute('id'); b.setAttribute('aria-hidden', 'true');
      [].forEach.call(b.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
      b.style.setProperty('--bf-blur', C.signature.blurPx + 'px');
      src.parentNode.insertBefore(b, src.nextSibling);
    }
    if (b) fade(b, on ? 1 : 0, ms);
  }
  function vignette(on, ms) { fade(overlay('bf-vig'), on ? C.signature.vignette : 0, ms); }

  // ── Shots ──────────────────────────────────────────────────────────────────────────────────────────────────────
  CAM.neutral = function (ms) {
    if (!S.rig) return;
    clearTimeout(S.timer);
    var t = ms == null ? C.settleMs : ms;
    if (S.shot === 'neutral' && !S.rig.__camA) return;
    S.shot = 'neutral';
    if (!active() || t <= 0) { neutralNow(); return; }
    frame(0, 0, 1, t, 'cubic-bezier(.3,0,.2,1)', 0);
    bars(false, Math.min(t, 200)); vignette(false, t); blurBg(false, t);
    later(t + 40, function () { if (S.shot === 'neutral') neutralNow(); });   // nothing left running at rest
  };
  CAM.drift = function (side) {
    if (!active() || S.shot === 'signature' || S.shot === 'finisher') return;
    var f = centre(spot(side)), c = { x: S.W / 2, y: S.H / 2 }, k = C.drift.frac;
    S.shot = 'drift';
    frame((c.x - f.x) * k, (c.y - f.y) * k, C.drift.zoom, C.drift.ms, 'cubic-bezier(.25,.6,.3,1)', 0);
  };
  CAM.crit = function (defSide) {
    if (!active()) return;
    var f = centre(spot(defSide)), c = { x: S.W / 2, y: S.H / 2 }, z = C.crit.zoom, keep = C.crit.focus;
    var tx = (1 - z) * (f.x - c.x) * keep, ty = (1 - z) * (f.y - c.y) * keep;
    var prev = S.shot; S.shot = 'crit';
    frame(tx, ty, z, C.crit.inMs, 'cubic-bezier(.1,.9,.2,1)', 0);
    later(C.crit.inMs + C.crit.holdMs, function () {
      if (S.shot !== 'crit') return;
      if (prev === 'finisher') { S.shot = 'finisher'; CAM.landed(); return; }
      CAM.neutral(C.crit.outMs);
    });
  };
  CAM.signature = function (side, hold) {
    if (!active()) return;
    var f = centre(spot(side || 'b')), c = { x: S.W / 2, y: S.H / 2 }, z = C.signature.zoom;
    S.shot = 'signature';
    frame((1 - z) * (f.x - c.x) * 0.7, (1 - z) * (f.y - c.y) * 0.7, z, C.signature.ms, 'cubic-bezier(.4,0,.2,1)', 0);
    blurBg(true, C.signature.ms * 0.6); vignette(true, C.signature.ms * 0.6);
    later(C.signature.ms + (hold || C.signature.holdMs), function () { if (S.shot === 'signature') CAM.neutral(C.settleMs * 1.4); });
  };
  CAM.finisher = function (defSide) {
    if (!active()) return;
    var f = centre(spot(defSide || 'b')), c = { x: S.W / 2, y: S.H / 2 }, z = C.finisher.zoom, A = C.finisher.orbitPx;
    S.shot = 'finisher';
    bars(true, 160);
    // the fake orbit: the near hunter and the far foe slide against each other and the background (parallax),
    // from one side to the other while the scene pushes in on the foe
    frame((1 - z) * (f.x - c.x) * 0.6, (1 - z) * (f.y - c.y) * 0.6, z, 140, 'ease-out', -A);
    later(150, function () {
      if (S.shot !== 'finisher') return;
      frame((1 - z) * (f.x - c.x) * 0.6, (1 - z) * (f.y - c.y) * 0.6, z, C.finisher.orbitMs, 'cubic-bezier(.45,0,.55,1)', A);
    });
    S.until = Date.now() + 150 + C.finisher.orbitMs;
  };
  // the blow landed: hold the shot a moment, then go home (a finisher cuts back hard)
  CAM.landed = function () {
    if (!active()) return;
    if (S.shot === 'finisher') {
      var wait = Math.max(C.returnAfterMs, S.until - Date.now());
      later(wait, function () { if (S.shot === 'finisher') CAM.neutral(C.finisher.cutMs); });
      return;
    }
    if (S.shot === 'drift') later(C.returnAfterMs, function () { if (S.shot === 'drift') CAM.neutral(); });
  };

  // ── Mount + the battle's events ────────────────────────────────────────────────────────────────────────────────
  CAM.attach = function (stage) {
    if (!stage) return;
    var rig = stage.parentNode, cam = rig && rig.parentNode;
    if (!rig || !rig.classList || !rig.classList.contains('bf-rig') || !cam.classList.contains('bf-cam')) { S.rig = null; return; }
    clearTimeout(S.timer);
    S.cam = cam; S.rig = rig; S.stage = stage; S.shot = 'neutral';
    var old = stage.querySelector(':scope > .bf-bgblur'); if (old) old.remove();   // a new fight may have a new background
    S.W = rig.offsetWidth; S.H = rig.offsetHeight;
    rig.style.transformOrigin = '50% 50%';
  };
  window.addEventListener('resize', function () { if (S.rig && S.rig.isConnected) { S.W = S.rig.offsetWidth; S.H = S.rig.offsetHeight; } });
  BF.onEvent(function (name, side, d) {
    if (name === 'mount') { CAM.attach(d.stage); return; }
    if (!active()) return;
    var boss = !!(S.stage && S.stage.querySelector('.pkb-spot.foe.boss'));
    if (name === 'attack' || name === 'heavyAttack' || name === 'cast') {
      if (side === 'p' && (d.exe || d.ult)) CAM.finisher('b');
      else if (side === 'b' && boss && name === 'heavyAttack') CAM.signature('b');
      else CAM.drift(side);
    } else if (name === 'crit') { CAM.crit(side); CAM.landed(); }
    else if (name === 'hit') CAM.landed();
    else if (name === 'formChange') CAM.signature(side || 'b', C.signature.formHoldMs);
    else if (name === 'unlock') CAM.neutral(C.settleMs);
  });
})();

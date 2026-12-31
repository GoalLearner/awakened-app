/* W1636 — the forging of a Mega-Rare (owner 2026-12-27: "the most prized cinematic reveals in the game"). It covers the
   reveal from 4.2 s to 8.2 s: metal is poured into the item's own shape, three blows, a hush, the strike at 6.42 s, then the
   finished item turns once over the whole screen and goes into its card. Everything is drawn from the song's time, so it is
   always where the music is. Pictures and outlines: tools/build_mega_forge.py. If anything is missing, the reveal plays as
   it did before. */
(function () {
  'use strict';
  var SHAPES = /* shapes */{"nightfall_blade":{"bb":[0.4,0.072,0.598,0.927],"mid":[0.498,0.498,0.497,0.498,0.498,0.498,0.5,0.5,0.5,0.502,0.5,0.499,0.5,0.5,0.499,0.5,0.5],"pts":[[0.532,0.488],[0.557,0.328],[0.493,0.563],[0.503,0.898],[0.512,0.197],[0.503,0.267],[0.512,0.73],[0.477,0.297],[0.492,0.533],[0.477,0.793],[0.502,0.227],[0.517,0.693],[0.458,0.373],[0.492,0.165],[0.415,0.288],[0.478,0.605],[0.463,0.588],[0.513,0.26],[0.525,0.4],[0.482,0.293],[0.52,0.75],[0.477,0.595],[0.502,0.23],[0.487,0.77],[0.553,0.315],[0.487,0.382],[0.523,0.858],[0.528,0.853],[0.488,0.793],[0.498,0.238],[0.508,0.785],[0.492,0.797],[0.507,0.565],[0.492,0.202],[0.542,0.378],[0.508,0.192],[0.485,0.758],[0.49,0.32],[0.508,0.453],[0.517,0.588],[0.55,0.325],[0.502,0.737],[0.422,0.313],[0.512,0.777],[0.458,0.473],[0.477,0.763],[0.537,0.345],[0.423,0.305],[0.48,0.792],[0.528,0.777],[0.497,0.873],[0.478,0.35],[0.505,0.54],[0.423,0.3],[0.477,0.747],[0.485,0.242],[0.497,0.768],[0.5,0.232],[0.517,0.842],[0.54,0.363],[0.488,0.68],[0.49,0.725],[0.478,0.598],[0.502,0.478],[0.49,0.642],[0.492,0.797],[0.508,0.627],[0.533,0.528],[0.542,0.463],[0.538,0.408],[0.483,0.345],[0.467,0.405],[0.513,0.282],[0.498,0.782],[0.475,0.465],[0.483,0.717],[0.488,0.678],[0.515,0.51],[0.508,0.622],[0.503,0.452],[0.497,0.828],[0.503,0.268],[0.437,0.313],[0.477,0.7],[0.462,0.588],[0.472,0.337],[0.523,0.508],[0.443,0.33],[0.512,0.67],[0.49,0.592]]},"sunbreaker_mantle":{"bb":[0.137,0.112,0.865,0.893],"mid":[0.61,0.467,0.5,0.48,0.478,0.487,0.495,0.49,0.478,0.5,0.483,0.483,0.493,0.603,0.507,0.475,0.47],"pts":[[0.603,0.47],[0.38,0.297],[0.473,0.553],[0.462,0.815],[0.658,0.203],[0.662,0.225],[0.552,0.728],[0.285,0.245],[0.365,0.52],[0.482,0.772],[0.413,0.213],[0.643,0.698],[0.305,0.355],[0.463,0.193],[0.625,0.237],[0.495,0.598],[0.472,0.58],[0.522,0.223],[0.355,0.38],[0.367,0.242],[0.353,0.743],[0.64,0.587],[0.655,0.213],[0.752,0.757],[0.327,0.272],[0.618,0.362],[0.778,0.802],[0.687,0.8],[0.557,0.772],[0.438,0.217],[0.712,0.767],[0.58,0.773],[0.558,0.555],[0.57,0.205],[0.528,0.36],[0.657,0.202],[0.675,0.748],[0.512,0.28],[0.663,0.432],[0.375,0.582],[0.563,0.29],[0.463,0.733],[0.535,0.265],[0.697,0.762],[0.378,0.453],[0.752,0.752],[0.668,0.835],[0.462,0.323],[0.61,0.252],[0.735,0.77],[0.76,0.762],[0.785,0.807],[0.48,0.33],[0.578,0.527],[0.62,0.247],[0.452,0.74],[0.668,0.86],[0.64,0.217],[0.477,0.757],[0.357,0.215],[0.673,0.795],[0.473,0.347],[0.545,0.685],[0.318,0.835],[0.76,0.723],[0.377,0.592],[0.332,0.46],[0.39,0.64],[0.583,0.773],[0.348,0.623],[0.415,0.515],[0.485,0.443],[0.595,0.387],[0.702,0.322],[0.507,0.848],[0.378,0.383],[0.588,0.233],[0.587,0.765],[0.59,0.443],[0.633,0.717],[0.513,0.683],[0.547,0.493],[0.577,0.617],[0.573,0.43],[0.762,0.788],[0.405,0.227],[0.647,0.265],[0.562,0.703],[0.462,0.58],[0.592,0.308]]},"vigil_bow":{"bb":[0.25,0.1,0.748,0.898],"mid":[0.665,0.613,0.597,0.61,0.625,0.622,0.618,0.593,0.578,0.532,0.533,0.522,0.458,0.36,0.302,0.26,0.263],"pts":[[0.555,0.57],[0.633,0.347],[0.53,0.638],[0.583,0.222],[0.595,0.257],[0.362,0.77],[0.623,0.275],[0.517,0.61],[0.407,0.83],[0.623,0.235],[0.343,0.745],[0.575,0.44],[0.59,0.202],[0.603,0.27],[0.488,0.67],[0.488,0.658],[0.602,0.253],[0.567,0.467],[0.538,0.273],[0.4,0.782],[0.485,0.663],[0.615,0.237],[0.278,0.797],[0.682,0.295],[0.622,0.448],[0.258,0.832],[0.605,0.242],[0.272,0.817],[0.257,0.84],[0.527,0.64],[0.597,0.223],[0.588,0.447],[0.6,0.218],[0.335,0.787],[0.608,0.313],[0.417,0.523],[0.593,0.658],[0.612,0.335],[0.3,0.775],[0.702,0.29],[0.268,0.805],[0.398,0.553],[0.308,0.79],[0.642,0.395],[0.682,0.28],[0.407,0.827],[0.285,0.805],[0.64,0.405],[0.522,0.617],[0.658,0.277],[0.338,0.78],[0.597,0.243],[0.292,0.795],[0.592,0.238],[0.643,0.428],[0.427,0.733],[0.347,0.767],[0.583,0.665],[0.393,0.56],[0.325,0.695],[0.257,0.84],[0.507,0.683],[0.6,0.605],[0.602,0.54],[0.597,0.473],[0.477,0.395],[0.558,0.47],[0.593,0.267],[0.408,0.81],[0.533,0.542],[0.3,0.762],[0.438,0.732],[0.515,0.59],[0.517,0.68],[0.542,0.52],[0.637,0.257],[0.537,0.292],[0.395,0.748],[0.487,0.658],[0.605,0.372],[0.562,0.588],[0.645,0.348],[0.412,0.725],[0.618,0.66],[0.593,0.205],[0.638,0.262],[0.285,0.788],[0.277,0.808],[0.545,0.558],[0.583,0.587]]},"signet_of_the_second_awakened":{"bb":[0.118,0.133,0.887,0.853],"mid":[0.495,0.485,0.497,0.502,0.509,0.513,0.518,0.525,0.528,0.548,0.54,0.568,0.572,0.547,0.417,0.422,0.422],"pts":[[0.738,0.417],[0.352,0.288],[0.36,0.472],[0.532,0.198],[0.467,0.222],[0.727,0.592],[0.313,0.242],[0.638,0.448],[0.678,0.64],[0.42,0.208],[0.567,0.567],[0.523,0.337],[0.328,0.188],[0.597,0.233],[0.732,0.502],[0.388,0.49],[0.298,0.22],[0.33,0.357],[0.4,0.238],[0.537,0.607],[0.435,0.495],[0.662,0.208],[0.507,0.622],[0.33,0.267],[0.447,0.343],[0.41,0.708],[0.49,0.702],[0.723,0.64],[0.498,0.212],[0.7,0.633],[0.688,0.643],[0.3,0.473],[0.45,0.2],[0.462,0.342],[0.523,0.197],[0.66,0.612],[0.597,0.273],[0.652,0.392],[0.6,0.49],[0.292,0.283],[0.588,0.597],[0.34,0.262],[0.685,0.627],[0.332,0.407],[0.713,0.615],[0.302,0.312],[0.575,0.248],[0.363,0.64],[0.372,0.628],[0.478,0.733],[0.432,0.317],[0.667,0.453],[0.615,0.243],[0.557,0.603],[0.315,0.213],[0.595,0.62],[0.388,0.21],[0.712,0.685],[0.545,0.33],[0.648,0.557],[0.612,0.588],[0.697,0.497],[0.585,0.41],[0.467,0.53],[0.692,0.643],[0.663,0.518],[0.705,0.445],[0.402,0.4],[0.55,0.362],[0.567,0.31],[0.588,0.358],[0.517,0.23],[0.392,0.632],[0.507,0.4],[0.387,0.583],[0.363,0.557],[0.628,0.432],[0.595,0.515],[0.287,0.392],[0.393,0.672],[0.633,0.222],[0.4,0.262],[0.728,0.57],[0.378,0.49],[0.637,0.298],[0.317,0.432],[0.598,0.288],[0.698,0.55],[0.703,0.492],[0.348,0.19]]},"gatewarden_helm":{"bb":[0.153,0.067,0.845,0.933],"mid":[0.498,0.492,0.487,0.487,0.467,0.45,0.445,0.475,0.478,0.495,0.54,0.548,0.575,0.415,0.37,0.425,0.543],"pts":[[0.325,0.54],[0.723,0.383],[0.627,0.62],[0.258,0.292],[0.617,0.313],[0.248,0.81],[0.658,0.333],[0.658,0.592],[0.56,0.3],[0.313,0.772],[0.34,0.443],[0.263,0.28],[0.395,0.327],[0.532,0.66],[0.455,0.643],[0.395,0.312],[0.478,0.467],[0.737,0.33],[0.307,0.845],[0.443,0.65],[0.38,0.302],[0.46,0.36],[0.717,0.45],[0.632,0.303],[0.63,0.622],[0.642,0.292],[0.585,0.448],[0.27,0.29],[0.645,0.888],[0.432,0.368],[0.723,0.508],[0.27,0.645],[0.36,0.378],[0.325,0.817],[0.382,0.355],[0.703,0.525],[0.28,0.412],[0.578,0.342],[0.748,0.417],[0.388,0.6],[0.565,0.337],[0.272,0.832],[0.408,0.305],[0.488,0.302],[0.34,0.435],[0.535,0.753],[0.667,0.803],[0.422,0.653],[0.59,0.53],[0.305,0.702],[0.668,0.683],[0.687,0.587],[0.47,0.518],[0.702,0.473],[0.5,0.41],[0.455,0.47],[0.262,0.323],[0.628,0.518],[0.375,0.795],[0.265,0.752],[0.74,0.562],[0.397,0.678],[0.263,0.508],[0.363,0.315],[0.442,0.355],[0.743,0.777],[0.445,0.643],[0.583,0.397],[0.69,0.56],[0.455,0.385],[0.59,0.74],[0.593,0.647],[0.387,0.282],[0.59,0.318],[0.572,0.897],[0.477,0.53],[0.307,0.558],[0.615,0.572],[0.695,0.753],[0.388,0.688],[0.57,0.31],[0.477,0.333],[0.268,0.493],[0.313,0.715],[0.497,0.307],[0.275,0.303],[0.455,0.527],[0.717,0.673],[0.335,0.505],[0.667,0.612]]},"boots_of_the_sixty_day_march":{"bb":[0.18,0.097,0.818,0.922],"mid":[0.69,0.69,0.693,0.692,0.693,0.697,0.701,0.712,0.712,0.706,0.707,0.708,0.737,0.718,0.703,0.638,0.638],"mid2":[0.42,0.42,0.458,0.455,0.451,0.454,0.457,0.463,0.46,0.452,0.446,0.443,0.46,0.435,0.383,0.341,0.341],"pts":[[0.528,0.473],[0.653,0.287],[0.705,0.578],[0.638,0.187],[0.723,0.21],[0.508,0.78],[0.608,0.232],[0.418,0.532],[0.64,0.828],[0.487,0.197],[0.723,0.748],[0.538,0.348],[0.728,0.175],[0.675,0.223],[0.47,0.65],[0.74,0.622],[0.488,0.208],[0.78,0.375],[0.602,0.228],[0.43,0.797],[0.753,0.633],[0.778,0.197],[0.485,0.812],[0.377,0.262],[0.707,0.357],[0.742,0.875],[0.608,0.872],[0.685,0.828],[0.638,0.2],[0.417,0.823],[0.337,0.832],[0.705,0.582],[0.502,0.188],[0.512,0.355],[0.637,0.185],[0.782,0.802],[0.602,0.27],[0.448,0.432],[0.402,0.625],[0.745,0.28],[0.658,0.785],[0.605,0.255],[0.695,0.817],[0.748,0.453],[0.412,0.807],[0.627,0.315],[0.705,0.24],[0.767,0.827],[0.758,0.817],[0.715,0.888],[0.663,0.322],[0.415,0.542],[0.542,0.235],[0.378,0.793],[0.42,0.202],[0.737,0.81],[0.465,0.198],[0.652,0.862],[0.452,0.34],[0.452,0.737],[0.738,0.775],[0.448,0.64],[0.422,0.462],[0.745,0.698],[0.34,0.832],[0.805,0.68],[0.648,0.525],[0.635,0.443],[0.398,0.385],[0.365,0.315],[0.452,0.38],[0.483,0.22],[0.713,0.82],[0.74,0.443],[0.652,0.768],[0.483,0.735],[0.417,0.5],[0.755,0.673],[0.39,0.43],[0.393,0.852],[0.472,0.212],[0.665,0.255],[0.718,0.753],[0.73,0.622],[0.662,0.3],[0.757,0.497],[0.468,0.288],[0.392,0.728],[0.74,0.628],[0.777,0.177]]}}/* end */;
  // the light behind the finished item, and one ray in four
  var TONE = { nightfall_blade: [150, 80, 235], sunbreaker_mantle: [225, 130, 35], vigil_bow: [80, 140, 235], signet_of_the_second_awakened: [215, 150, 45], gatewarden_helm: [215, 45, 40], boots_of_the_sixty_day_march: [215, 150, 45] };
  var T0 = 4.2, HIT = 6.42, END = 8.3, BLOWS = [4.95, 5.5, 5.95], POW = [5, 7, 9], AT = [0.72, 0.5, 0.28];
  var MF = window.MegaForge = { on: true, from: T0, blows: BLOWS, _live: null };
  function cl(v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return v < a ? a : v > b ? b : v; }
  function ss(a, b, v) { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); }
  function rng(s) { return function () { s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pic(u) { return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { if (!window.createImageBitmap) { res(i); return; } createImageBitmap(i).then(res, function () { res(i); }); }; i.onerror = function () { rej(new Error(u)); }; i.src = u; }); }

  /** Resolves to the item's pictures, or null when it cannot be forged. */
  MF.load = function (id) {
    if (!MF.on || !SHAPES[id]) return Promise.resolve(null);
    var b = 'assets/relics3d/' + id;
    return Promise.all([pic(b + '-hot.webp'), pic(b + '-turn.webp'), pic(b + '-still.webp')]).then(function (p) {
      var g = document.createElement('canvas'); g.width = g.height = 100;   // the item is the middle 75: room for the light around it
      var x = g.getContext('2d');
      x.imageSmoothingQuality = 'high'; x.globalAlpha = 0.03; x.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 160; k++) { var a = k * 2.399, r = Math.pow(k / 160, 1.25) * 11; x.drawImage(p[0], 0, 0, 600, 600, 12.5 + Math.cos(a) * r, 12.5 + Math.sin(a) * r, 75, 75); }
      return { id: id, hot: p[0], turn: p[1], still: p[2], glow: g, shape: SHAPES[id], tone: TONE[id] };
    }).catch(function () { return null; });
  };

  /** o: { stage, kit, time() in seconds, card() the picture's box on the card or null } */
  MF.start = function (o) {
    MF.stop();
    var kit = o.kit, sh = kit.shape, bb = sh.bb, tone = kit.tone;
    var box = o.stage.getBoundingClientRect(), W = box.width || innerWidth, H = box.height || innerHeight;
    var cv = document.createElement('canvas'); cv.className = 'mega-forge'; cv.setAttribute('aria-hidden', 'true');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.opacity = '0';
    var X = cv.getContext('2d'); if (!X) return false;
    o.stage.appendChild(cv);
    // the item as large as the screen takes, in the middle
    var S0 = Math.min(H * 0.88 / (bb[3] - bb[1]), W * 0.96 / (bb[2] - bb[0]));
    var CX = W / 2, CY = H * 0.505, ox = (bb[0] + bb[2]) / 2, oy = (bb[1] + bb[3]) / 2;
    // while it is made it sits under the two lines of words (W1637); the strike throws it to its full size
    var S1 = Math.min(S0, H * 0.73 / (bb[3] - bb[1])), CY1 = Math.max(CY, H * 0.215 + S1 * (bb[3] - bb[1]) / 2);
    var px = function (u, S) { return CX + (u - ox) * S; }, py = function (v, S) { return (S === S1 ? CY1 : CY) + (v - oy) * S; };
    var midAt = function (q, m) { m = m || sh.mid; q = cl(q) * 16; var i = Math.min(15, Math.floor(q)); return m[i] + (m[i + 1] - m[i]) * (q - i); };
    var blowAt = AT.map(function (q, n) { return [px(midAt(q, n === 1 && sh.mid2), S1), py(bb[1] + (bb[3] - bb[1]) * q, S1)]; });
    var u = Math.min(W / 393, 1.4), SP = [], few = 1;
    function burst(seed, n, t0, at, pow, life, up) {
      var r = rng(seed);
      for (var i = 0; i < n; i++) {
        var p = at || sh.pts[Math.floor(r() * sh.pts.length)], a = up ? -Math.PI / 2 + (r() - 0.5) * 2.6 : r() * Math.PI * 2, v = pow * u * (0.25 + Math.pow(r(), 1.8));
        SP.push({ t0: t0 + r() * 0.03, x: at ? p[0] + (r() - 0.5) * 34 * u : px(p[0], S0), y: at ? p[1] + (r() - 0.5) * 44 * u : py(p[1], S0),
          vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: life * (0.35 + 0.65 * r()), w: (0.7 + r() * 1.5) * u, g: (420 + r() * 300) * u, k: r() });
      }
    }
    burst(11, 150, BLOWS[0], blowAt[0], 620, 0.75, 1); burst(12, 190, BLOWS[1], blowAt[1], 700, 0.8, 1); burst(13, 240, BLOWS[2], blowAt[2], 780, 0.8, 1);
    burst(14, 480, HIT, null, 1050, 1.5, 0); burst(15, 150, HIT + 0.02, null, 420, 1.9, 0);
    var EM = [], re = rng(5); for (var i = 0; i < 110; i++) EM.push({ a: re() * 6.283, d: (260 + re() * 320) * u, s: re() * 0.9, w: (0.8 + re() * 1.6) * u, q: re(), p: re(), x: re() * W });
    var RY = [], rr = rng(77); for (i = 0; i < 18; i++) RY.push({ a: rr() * 6.283, w: 0.004 + rr() * 0.016, l: rr() });

    function sparks(t) {
      X.globalCompositeOperation = 'lighter'; X.lineCap = 'round';
      for (var i = 0; i < SP.length; i++) {
        var s = SP[i], a = t - s.t0; if (a < 0 || a > s.l || s.k > few) continue;
        var b = Math.max(0, a - 0.028), e = (1 - Math.exp(-2.6 * a)) / 2.6, d = (1 - Math.exp(-2.6 * b)) / 2.6, f = 1 - a / s.l;
        X.strokeStyle = f > 0.6 ? 'rgba(255,244,205,' + f.toFixed(2) + ')' : f > 0.3 ? 'rgba(255,184,74,' + Math.min(1, f * 1.2).toFixed(2) + ')' : 'rgba(226,84,22,' + (f * 1.6).toFixed(2) + ')';
        X.lineWidth = s.w * (0.5 + f * 0.7); X.beginPath();
        X.moveTo(s.x + s.vx * d, s.y + s.vy * d + s.g * b * b * 0.5); X.lineTo(s.x + s.vx * e, s.y + s.vy * e + s.g * a * a * 0.5); X.stroke();
      }
      X.globalCompositeOperation = 'source-over';
    }
    function embers(t) {
      X.globalCompositeOperation = 'lighter';
      for (var i = 0; i < EM.length; i++) {
        var e = EM[i], q = (t - T0 - e.s * 0.6), v = t - HIT;
        if (q > 0 && q < 1) {   // drawn in from the dark
          var m = 1 - q * q * q, a = e.a + q * 1.1, h = py(bb[1] + (bb[3] - bb[1]) * e.q, S1);
          X.fillStyle = 'rgba(255,' + (150 + 80 * q | 0) + ',' + (60 + 60 * q | 0) + ',' + q.toFixed(2) + ')';
          X.beginPath(); X.arc(CX + Math.cos(a) * e.d * m, CY + (h - CY) * q + Math.sin(a) * e.d * 1.2 * m, e.w, 0, 7); X.fill();
        } else if (v > 0.15) {   // and rising once it is done
          var y = (e.p * H * 1.2 + H - v * (40 + e.w * 40)) % (H * 1.1), f = ss(0.15, 0.7, v) * (1 - ss(1.3, 1.85, v));
          if (f > 0) { X.fillStyle = 'rgba(255,150,60,' + (f * (0.3 + 0.6 * Math.abs(Math.sin(v * 5 + e.a)))).toFixed(2) + ')'; X.beginPath(); X.arc(e.x + Math.sin(v * 2 + e.a) * 9, y, e.w * 0.8, 0, 7); X.fill(); }
        }
      }
      X.globalCompositeOperation = 'source-over';
    }
    function rays(v) {
      if (v < 0 || v > 1.6) return;
      var f = (1 - ss(0.5, 1.6, v)) * ss(0, 0.06, v) * 0.2, L = (300 + 700 * ss(0, 0.3, v)) * u;
      X.save(); X.globalCompositeOperation = 'lighter'; X.translate(CX, CY); X.rotate(v * 0.1);
      for (var i = 0; i < RY.length; i++) {
        var a = RY[i].a, w = RY[i].w, c = i % 4 ? '255,214,150' : tone.join(','), g = X.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
        g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(0.12, 'rgba(' + c + ',' + f.toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + c + ',0)');
        X.fillStyle = g; X.beginPath(); X.moveTo(0, 0); X.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L); X.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L); X.fill();
      }
      X.restore();
    }
    function light(r, a, b, f) {
      var g = X.createRadialGradient(CX, CY, 10, CX, CY, r); g.addColorStop(0, 'rgba(' + a + ',' + f.toFixed(3) + ')'); g.addColorStop(0.5, 'rgba(' + b + ',' + (f * 0.55).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
      X.fillStyle = g; X.fillRect(-40, -40, W + 80, H + 80);
    }
    var to = null;
    function draw(t) {
      X.setTransform(dpr, 0, 0, dpr, 0, 0); X.globalAlpha = 1; X.fillStyle = '#030208'; X.fillRect(0, 0, W, H);
      var sx = 0, sy = 0, blow = 0, i, a, f;
      for (i = 0; i < 4; i++) { a = t - (i < 3 ? BLOWS[i] : HIT); if (a >= 0 && a < 0.6) { f = (i < 3 ? POW[i] : 17) * Math.exp(-a * 8); sx += Math.sin(a * 71) * f * 0.6; sy += Math.cos(a * 58) * f; if (i < 3) blow = Math.max(blow, Math.exp(-a * 5)); } }
      X.save(); X.translate(sx, sy);
      var v = t - HIT, after = v >= 0, hush = after ? 0 : ss(6.1, 6.22, t), fill = ss(4.45, 5, t), heat = cl(0.55 + blow * 0.6) * (1 - hush * 0.93);
      if (after) light(H * 0.55, tone.join(','), tone.map(function (c) { return c * 0.4 | 0; }).join(','), 0.42 * (1 - ss(0.9, 1.7, v)));
      else light(H * 0.5, '150,52,10', '70,18,10', 0.55 * fill * heat);
      rays(v); embers(t);
      var out = after ? 1 - Math.exp(-v * 22) : 0, S = after ? (S1 + (S0 - S1) * out) * (1 + 0.1 * Math.exp(-v * 7)) : S1 * (1 + 0.033 * ss(4.4, 6.4, t)), cx = CX, cy = CY1 + (CY - CY1) * out, m = ss(7.55, 8.1, t);
      if (m > 0) { if (!to) to = (o.card && o.card()) || { x: CX, y: H * 0.27, s: S0 * 0.33 }; S += (to.s - S) * m; cx += (to.x - cx) * m; cy += (to.y - cy) * m; }
      var x = cx - ox * S, y = cy - oy * S;
      if (!after) {
        var top = y + S * bb[1], bot = y + S * bb[3], ln = bot - (bot - top) * fill;
        X.globalCompositeOperation = 'lighter'; X.globalAlpha = 0.5 * heat * ss(0.55, 1, fill); X.imageSmoothingQuality = 'high'; X.drawImage(kit.glow, x - S / 6, y - S / 6, S * 4 / 3, S * 4 / 3); X.globalCompositeOperation = 'source-over';
        X.save();
        if (fill < 1) { X.beginPath(); X.moveTo(-40, H + 60); for (i = -2; i <= 26; i++) { var qx = i * W / 24; X.lineTo(qx, ln + Math.sin(qx * 0.16 + t * 17) * 5 + Math.sin(qx * 0.07 - t * 11) * 6); } X.lineTo(W + 40, H + 60); X.closePath(); X.clip(); }
        X.globalAlpha = 1 - hush * 0.55; X.drawImage(kit.hot, 600, 0, 600, 600, x, y, S, S);
        X.globalAlpha = cl(0.25 + blow * 1.1 + (1 - ss(4.5, 5.1, t)) * 0.6) * (1 - hush); X.drawImage(kit.hot, 0, 0, 600, 600, x, y, S, S);
        X.restore(); X.globalAlpha = 1;
        f = ss(T0 + 0.05, 4.4, t) * (1 - ss(4.9, 5.05, t));
        if (f > 0) [sh.mid, sh.mid2].forEach(function (mid) {   // the pour: a pair gets two
          if (!mid) return;
          var lx = CX + (midAt(1 - fill, mid) - ox) * S, y0 = H * 0.2, thin = function (q) { return cl((q - y0) / 70); }, hd = ss(4.2, 4.5, t) * ln, g = X.createLinearGradient(lx - 9, 0, lx + 9, 0), q;
          g.addColorStop(0, 'rgba(255,110,20,0)'); g.addColorStop(0.3, 'rgba(255,150,40,' + f + ')'); g.addColorStop(0.5, 'rgba(255,246,214,' + f + ')'); g.addColorStop(0.7, 'rgba(255,150,40,' + f + ')'); g.addColorStop(1, 'rgba(255,110,20,0)');
          X.fillStyle = g; X.beginPath(); X.moveTo(lx, y0);
          for (q = y0; q <= hd; q += 14) X.lineTo(lx - (6 + 2.5 * Math.sin(q * 0.05 - t * 30)) * thin(q), q);
          for (q = hd; q >= y0; q -= 14) X.lineTo(lx + (6 + 2.5 * Math.sin(q * 0.06 - t * 27)) * thin(q), q);
          X.fill();
        });
      } else {
        X.globalCompositeOperation = 'lighter';
        a = 0.55 * (1 - ss(0.1, 1, v)); if (a > 0) { X.globalAlpha = a; X.drawImage(kit.glow, x - S / 6, y - S / 6, S * 4 / 3, S * 4 / 3); }
        X.globalAlpha = 1;
        var k = Math.round(ss(0.3, 1.45, v) * 36) % 36;
        if (k) X.drawImage(kit.turn, k % 6 * 384, Math.floor(k / 6) * 384, 384, 384, x, y, S, S); else X.drawImage(kit.still, x, y, S, S);
        X.globalCompositeOperation = 'source-over';
        a = 1 - ss(0.04, 0.38, v); if (a > 0) { X.globalAlpha = a; X.drawImage(kit.hot, 0, 0, 600, 600, x, y, S, S); X.globalAlpha = 1; }
      }
      X.globalCompositeOperation = 'lighter';
      for (i = 0; i < 5; i++) {   // rings off the blows and the strike
        var big = i > 2; a = big ? (v - (i - 3) * 0.1) / 0.7 : (t - BLOWS[i]) / 0.38;
        if (a > 0 && a < 1) { var R = (big ? [720, 560][i - 3] : [150, 190, 230][i]) * u * (1 - Math.pow(1 - a, 3)); X.strokeStyle = 'rgba(255,' + (big ? '232,190,' : '190,110,') + ((1 - a) * 0.7).toFixed(2) + ')'; X.lineWidth = (big ? 9 : 4) * (1 - a) + 0.6; X.beginPath(); X.ellipse(big ? CX : blowAt[i][0], big ? CY : blowAt[i][1], R, big ? R : R * 0.34, 0, 0, 7); X.stroke(); }
      }
      X.globalCompositeOperation = 'source-over'; sparks(t); X.restore();
      f = after ? Math.exp(-v * 9) : blow > 0.8 ? (blow - 0.8) * 0.7 : 0;
      if (f > 0.01) { X.fillStyle = 'rgba(255,246,226,' + cl(f).toFixed(3) + ')'; X.fillRect(0, 0, W, H); }
    }
    var live = MF._live = { cv: cv, raf: 0, frames: 0, id: kit.id }, last = 0, slow = 0, warm = [HIT + 0.05, 4.8, 5, HIT + 0.9];
    (function step(now) {
      if (MF._live !== live) return;
      var t = o.time();
      if (t >= END) { MF.stop(); return; }
      if (t > 1 && t < T0 - 0.3 && warm.length) { try { draw(warm.pop()); } catch (e) { MF.stop(); return; } }   // unseen, so no picture is met for the first time at the strike
      if (t >= T0) {
        try { draw(t); } catch (e) { MF.stop(); return; }   // the screen underneath has played on all along
        cv.style.opacity = String(ss(T0, 4.5, t) * (1 - ss(7.95, 8.25, t))); live.frames++;
        // a phone that cannot keep up gets fewer sparks on a smaller canvas
        if (last && few === 1 && now - last > 30 && (slow += now - last > 70 ? 4 : 1) > 12) { few = 0.45; dpr = 1; cv.width = Math.round(W); cv.height = Math.round(H); live.lite = true; }
        last = now;
      }
      live.raf = requestAnimationFrame(step);
    })(performance.now());
    return true;
  };
  MF.stop = function () { var l = MF._live; MF._live = null; if (l) { cancelAnimationFrame(l.raf); l.cv.remove(); l.cv.width = l.cv.height = 0; } };
})();

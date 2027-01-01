/*
 * rivals.js: who you can fight besides your own shadow. Three ninja of our own, drawn in
 * code: head and shoulders, in a few pictures each, so that hair and scarf move. How they
 * fight is in bot.js.
 *
 * NJ.rivals.list: { id, name, kanji, line, color, skin, sleeve, win }; frames(id) draws one.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { makeCanvas } = NJ.cutout, { TAU, INK } = NJ.effects.brush;
  const W = 480, H = 520, COUNT = 8;

  const LIST = [
    { id: 'shadow', name: 'Shadow', kanji: '影', color: '#6b5a92', skin: '#8d80ab', sleeve: '#2b2440', line: 'A dark copy of you. It can do everything, and likes nothing best.', win: 'Your shadow fades.' },
    { id: 'ember', name: 'Ember', kanji: '炎', color: '#ff6a2b', skin: '#f2b88f', sleeve: '#a3202a', line: 'Fireball after fireball, and both hands at once. Rarely defends.', win: 'Ember burns out.' },
    { id: 'tide', name: 'Tide', kanji: '潮', color: '#2aa7c9', skin: '#ffe3d1', sleeve: '#f4f7fb', line: 'Gathers chakra behind a wall, then sends the Water dragon.', win: 'Tide runs out.' },
    { id: 'volt', name: 'Volt', kanji: '雷', color: '#ffd21f', skin: '#a86b45', sleeve: '#3c2f6b', line: 'Fast: Chidori, shuriken, and suddenly right behind you.', win: 'Volt is out of power.' }
  ];
  const by = id => LIST.find(r => r.id === id) || LIST[0];

  // pts: [x, y] for a line, [cx, cy, x, y] for a curve.
  const trace = (x, pts) => { x.beginPath(); pts.forEach((p, i) => (i ? p.length > 2 ? x.quadraticCurveTo(...p) : x.lineTo(...p) : x.moveTo(...p))); };
  const shape = (x, pts, fill, line = 8) => { trace(x, pts); x.closePath(); if (line) { x.strokeStyle = INK; x.lineWidth = line * 2; x.stroke(); } x.fillStyle = fill; x.fill(); };
  const inside = (x, pts, draw) => { x.save(); trace(x, pts); x.closePath(); x.clip(); draw(); x.restore(); };
  const line = (x, pts, w, color = INK) => { trace(x, pts); x.strokeStyle = color; x.lineWidth = w; x.stroke(); };
  const flip = pts => pts.map(p => (p.length > 2 ? [W - p[0], p[1], W - p[2], p[3]] : [W - p[0], p[1]])); // to the other side of the face

  const FACE = [[152, 196], [150, 262, 172, 306], [196, 346, 240, 358], [284, 346, 308, 306], [330, 262, 328, 196], [318, 120, 240, 116], [162, 120, 152, 196]];
  function head(x, { skin, dark }) {
    for (const s of [0, 1]) { const ear = [[154, 232], [132, 214, 132, 240], [136, 276, 162, 276]]; shape(x, s ? flip(ear) : ear, skin); line(x, s ? flip([[150, 240], [142, 244, 150, 260]]) : [[150, 240], [142, 244, 150, 260]], 4); }
    shape(x, FACE, skin);
    inside(x, FACE, () => { x.fillStyle = dark; trace(x, [[120, 110], [360, 110], [360, 180], [240, 214, 120, 180]]); x.fill(); trace(x, [[300, 180], [350, 180], [350, 380], [226, 380], [318, 318, 306, 190]]); x.fill(); }); // shade under the hair and on one side
  }
  // open: 1 wide, 0 shut. Returns where the eye is, for the jutsu that light it up.
  function eye(x, cx, cy, d, { iris, open = 1, sharp = 6, big = 1 }) {
    const w = 27 * big, h = 17 * big * open, lid = [[cx - w * d, cy + 4], [cx - w * 0.5 * d, cy - h * 1.2 - sharp * 0.2, cx + w * 0.2 * d, cy - h], [cx + w * 0.9 * d, cy - h * 0.7 - sharp, cx + w * 1.05 * d, cy - sharp], [cx + w * 0.6 * d, cy + h * 0.8, cx, cy + h * 0.72], [cx - w * 0.6 * d, cy + h * 0.7, cx - w * d, cy + 4]];
    if (open < 0.2) line(x, [[cx - w * d, cy + 2], [cx, cy + 12, cx + w * 1.05 * d, cy - 2]], 7);
    else {
      trace(x, lid); x.closePath(); x.fillStyle = '#fff'; x.fill();
      x.save(); trace(x, lid); x.closePath(); x.clip(); const r = 12.5 * big; x.fillStyle = INK; x.beginPath(); x.arc(cx + 2 * d, cy - 2, r + 2, 0, TAU); x.fill(); x.fillStyle = iris; x.beginPath(); x.arc(cx + 2 * d, cy - 2, r - 1, 0, TAU); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(cx + 2 * d, cy - 2, r * 0.45, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 3, cy - 8, r * 0.32, 0, TAU); x.fill(); x.restore();
      line(x, lid.slice(0, 3), 8); line(x, [[cx + w * 0.8 * d, cy + h * 0.45], [cx + w * 0.3 * d, cy + h * 0.85, cx - w * 0.2 * d, cy + h * 0.74]], 3);
    }
    return { x: cx / H, y: (cy - 2) / H, r: 12.5 * big / H, lid: [[-w, 4], [0, -h], [w, -sharp], [w * 0.4, h * 0.7], [-w * 0.4, h * 0.7]].map(([a, b]) => ({ x: (cx + a * d) / H, y: (cy + b) / H })) };
  }

  const DRAW = {
    // Hair like a fire, a plaster on the nose, and a grin.
    ember(x, t, open) {
      const s = Math.sin(t * TAU), lick = i => 7 * Math.sin(t * TAU + i * 1.9), R = by('ember');
      const back = [[150, 220], [92, 212], [126, 176], [70 + lick(0), 128], [126, 130], [96 + lick(1), 54], [160, 88], [178 + lick(2), 14], [222, 70], [262 + lick(3), 4], [282, 74], [346 + lick(4), 34], [338, 104], [404 + lick(5), 92], [360, 152], [408 + lick(6), 190], [332, 214]];
      shape(x, back, '#e8351c'); inside(x, back, () => { x.fillStyle = '#ff8a1f'; for (const [a, b, c] of [[118, 120, 0], [178, 74, 2], [256, 64, 3], [320, 92, 4], [366, 140, 5]]) { trace(x, [[a - 26, b + 90], [a - 8, b + 20, a + lick(c), b - 34], [a + 18, b + 30, a + 30, b + 96]]); x.fill(); } });
      const coat = [[24, 530], [30, 424, 120, 398], [188, 372], [292, 372], [360, 398], [450, 424, 456, 530]];
      shape(x, [[196, 330], [284, 330], [290, 400], [190, 400]], '#d99a70'); shape(x, coat, R.sleeve);
      inside(x, coat, () => { x.fillStyle = '#701422'; x.fillRect(0, 490, W, 40); x.fillStyle = '#ffb02e'; for (let i = 0; i < 9; i++) { const a = i * 58 - 10; trace(x, [[a, 530], [a + 6, 500, a + 24 + lick(i) * 0.5, 470], [a + 34, 500, a + 54, 530]]); x.fill(); } });
      for (const q of [0, 1]) { const c = [[240, 470], [206, 430, 176, 340], [150, 352], [146, 410, 206, 486]]; shape(x, q ? flip(c) : c, '#c82c35'); } // a high, open collar
      head(x, { skin: R.skin, dark: '#dc9469' });
      const eyes = [eye(x, 196, 238, -1, { iris: '#ffb800', open, sharp: 8 }), eye(x, 284, 238, 1, { iris: '#ffb800', open, sharp: 8 })];
      line(x, [[222, 212], [170, 200]], 12); line(x, [[258, 212], [310, 200]], 12);
      shape(x, [[216, 258], [264, 254], [266, 274], [218, 278]], '#fff6e4', 4); line(x, [[228, 262], [232, 272]], 3, '#d8b48a'); line(x, [[250, 260], [254, 270]], 3, '#d8b48a');
      const grin = [[206, 302], [240, 314, 280, 294], [274, 332, 238, 332], [214, 330, 206, 302]]; shape(x, grin, '#7c1420', 4); inside(x, grin, () => { x.fillStyle = '#fff'; x.fillRect(200, 290, 90, 20); trace(x, [[258, 306], [266, 320], [272, 304]]); x.fill(); });
      const fringe = [[146, 214], [150, 150, 176, 120], [310, 112], [338, 150, 334, 214], [312, 170], [300, 196], [276, 152], [256, 192 + s * 3], [236, 150], [204, 196 + s * 3], [192, 156], [166, 204], [164, 176]]; shape(x, fringe, '#e8351c'); shape(x, [[154, 166], [156, 130, 176, 96], [310, 88], [332, 130, 332, 166], [312, 150], [172, 150]], '#e8351c', 0); // no seam where it meets the rest
      for (const [a, b, c] of [[196, 148, 2], [240, 144, 3], [286, 146, 4]]) shape(x, [[a - 15, b], [a - 6, b - 40, a + lick(c) * 0.5, b - 74], [a + 10, b - 38, a + 15, b], [a, b + 22]], '#ff8a1f', 0);
      return eyes;
    },
    // Long hair like a wave, half-closed eyes, and a robe with the sea on it.
    tide(x, t, open) {
      const s = Math.sin(t * TAU), c = Math.cos(t * TAU), R = by('tide');
      const back = [[240, 66], [110, 66, 108, 210], [112, 330, 62 + s * 6, 420], [44 + s * 9, 470, 74 + s * 8, 530], [406 - c * 8, 530], [436 - c * 9, 470, 418 - c * 6, 420], [368, 330, 372, 210], [370, 66, 240, 66]];
      shape(x, back, '#15486b'); inside(x, back, () => { for (const [a, k] of [[112, 1], [146, 1], [344, -1], [374, -1]]) line(x, [[a + 8 * k, 180], [a + 14 * k, 340, a - 30 * k + s * 6, 530]], 7, '#2b7fa6'); });
      shape(x, [[200, 92], [180, 30, 240, 24], [300, 30, 280, 92]], '#15486b'); line(x, [[168, 66], [312, 44]], 15); line(x, [[168, 66], [312, 44]], 7, '#ffd66b'); // a bun with a pin in it
      const robe = [[20, 530], [28, 436, 124, 404], [196, 378], [284, 378], [356, 404], [452, 436, 460, 530]];
      shape(x, [[200, 330], [280, 330], [286, 408], [194, 408]], '#f0c4ab'); shape(x, robe, R.sleeve);
      inside(x, robe, () => { for (let r = 0; r < 3; r++) for (let i = -1; i < 9; i++) { const a = i * 62 + (r % 2) * 31, b = 474 + r * 30; for (const [q, f] of [[32, '#1b6f9c'], [25, '#fff'], [17, '#39b3d3'], [9, '#fff']]) { x.fillStyle = f; x.beginPath(); x.arc(a, b + 14, q, Math.PI, 0); x.fill(); } } });
      shape(x, [[196, 372], [248, 470], [222, 510], [150, 392]], '#1f86ad'); shape(x, [[284, 372], [214, 510], [262, 530], [330, 392]], '#1f86ad');
      head(x, { skin: R.skin, dark: '#f3c6b4' });
      const look = { iris: '#1fb5c9', open: open * 0.66, sharp: 2 }, eyes = [eye(x, 197, 242, -1, look), eye(x, 283, 242, 1, look)];
      line(x, [[224, 214], [200, 205, 172, 214]], 7); line(x, [[256, 214], [280, 205, 308, 214]], 7); line(x, [[238, 272], [234, 284, 244, 285]], 4); line(x, [[222, 318], [240, 323, 260, 316]], 6);
      x.fillStyle = '#ff9f9a'; x.globalAlpha = 0.4; for (const a of [178, 302]) { x.beginPath(); x.ellipse(a, 280, 15, 8, 0, 0, TAU); x.fill(); } x.globalAlpha = 1;
      const fringe = [[140, 236], [124, 118, 240, 92], [356, 118, 340, 236], [330, 276, 340 - c * 5, 322], [312, 276, 316, 214], [300, 170, 250, 132], [206, 182, 168, 204], [164, 280, 138 + s * 5, 324], [150, 276, 140, 236]]; shape(x, fringe, '#1c5c86');
      inside(x, fringe, () => line(x, [[160, 148], [230, 96, 322, 140]], 9, '#58b9dc'));
      shape(x, [[240, 158], [252, 174, 240, 184], [228, 174, 240, 158]], '#39c6e6', 4); // a drop on the forehead
      return eyes;
    },
    // White hair cut like a bolt, goggles, and a scarf that never rests.
    volt(x, t, open) {
      const s = Math.sin(t * TAU), c = Math.cos(t * TAU), R = by('volt');
      const tail = [[320, 396], [372, 356 + s * 10, 408, 384 + c * 12], [436, 404 + s * 10, 464, 366 + c * 10], [470, 424 + c * 10], [436, 462 + s * 10, 400, 436 + c * 10], [364, 420 + s * 8, 316, 446]]; shape(x, tail, '#f2b705');
      const back = [[146, 236], [104, 206], [132, 182], [88, 142], [136, 132], [112, 70], [176, 92], [196, 34], [240, 76], [300, 26], [304, 82], [372, 62], [342, 118], [398, 132], [350, 170], [376, 208], [334, 236]]; shape(x, back, '#eef0ff');
      inside(x, back, () => { x.fillStyle = '#b9bde4'; trace(x, [[300, 20], [420, 20], [420, 250], [330, 250], [352, 150, 300, 90]]); x.fill(); });
      const vest = [[26, 530], [34, 430, 126, 402], [196, 376], [284, 376], [354, 402], [446, 430, 454, 530]]; shape(x, vest, R.sleeve);
      inside(x, vest, () => { shape(x, [[78, 440], [124, 440], [104, 476], [138, 476], [72, 536], [92, 490], [62, 490]], '#ffd21f', 5); x.fillStyle = '#2a204e'; x.fillRect(330, 380, 24, 160); });
      shape(x, [[200, 326], [280, 326], [286, 392], [194, 392]], '#8a5433');
      head(x, { skin: R.skin, dark: '#8a5433' });
      const look = { iris: '#9a6bff', open, sharp: 7 }, eyes = [eye(x, 197, 246, -1, look), eye(x, 283, 246, 1, look)];
      line(x, [[224, 222], [174, 214]], 10); line(x, [[256, 218], [308, 200]], 10); line(x, [[238, 274], [234, 286, 246, 286]], 4); line(x, [[218, 316], [250, 326, 276, 304]], 6);
      shape(x, [[304, 268], [322, 266], [312, 282], [324, 282], [300, 308], [306, 290], [296, 290]], '#ffd21f', 3);
      const scarf = [[146, 372], [170, 396, 240, 402], [310, 396, 334, 372], [356, 408, 334, 442], [290, 466, 240, 466], [190, 466, 146, 442], [124, 408, 146, 372]]; shape(x, scarf, '#ffcf24'); inside(x, scarf, () => { for (const [a, b] of [[176, 400], [214, 412], [286, 406]]) line(x, [[a, b], [a - 12, b + 20, a + 2, b + 46]], 5, '#c98f00'); });
      const fringe = [[142, 204], [150, 142, 190, 122], [316, 120], [342, 150, 338, 206], [318, 190], [150, 190]]; shape(x, fringe, '#eef0ff'); shape(x, [[150, 178], [154, 130, 184, 96], [318, 92], [336, 140, 334, 178]], '#eef0ff', 0); shape(x, [[306, 96], [322, 92], [337, 140, 335, 178], [322, 178], [324, 130, 306, 96]], '#b9bde4', 0);
      shape(x, [[138, 176], [344, 168], [346, 196], [140, 204]], '#3a3350', 6); // goggles, pushed up
      for (const [a, b] of [[196, 182], [286, 178]]) { x.fillStyle = INK; x.beginPath(); x.ellipse(a, b, 43, 33, 0, 0, TAU); x.fill(); x.fillStyle = '#ffb61c'; x.beginPath(); x.ellipse(a, b, 35, 25, 0, 0, TAU); x.fill(); x.fillStyle = '#6a4bd8'; x.beginPath(); x.ellipse(a, b, 27, 18, 0, 0, TAU); x.fill(); line(x, [[a - 14, b + 8], [a + 2, b - 12]], 7, '#d9ccff'); }
      return eyes;
    }
  };

  const made = {};
  // A few pictures of one rival. The last one has its eyes shut.
  function frames(id) {
    if (!DRAW[id]) return null;
    return (made[id] = made[id] || Array.from({ length: COUNT }, (_, i) => {
      const f = makeCanvas(W, H), { x } = f; x.lineJoin = x.lineCap = 'round'; const eyes = DRAW[id](x, i / (COUNT * 2 - 2) * 2, i === COUNT - 1 ? 0 : 1);
      return Object.assign(f, { box: { cx: 0.5, left: 0.06, right: 0.94, top: 0.03 }, mouth: { x: 0.5, y: 0.61, head: 0.48 }, eyes: i === COUNT - 1 ? null : eyes });
    }));
  }

  NJ.rivals = { list: LIST, by, frames };
})(window);

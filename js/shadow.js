/*
 * shadow.js: the rival's body. Before a match it copies a few seconds of you, darkens them
 * and gives them red eyes. In the fight those pictures are its body, so nothing has to cut
 * you out again. Without a copy it is a ninja made of ink, and in practice it is a log. The
 * other rivals come from rivals.js. Whoever it is, it holds up the sign it is making.
 *
 * `world` is what the rival's Show draws, in the same form as the camera's.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { makeCanvas } = NJ.cutout, { clamp } = NJ.seals;
  const { TAU, INK, light, smooth, quick, rnd } = NJ.effects.brush;

  const DARK = { tint: [0.4, 0.33, 0.52], lift: [0.012, 0.0, 0.03], rim: [0.95, 0.12, 0.16], sun: [0.75, -0.55], rimSize: 0.013, paint: 1, sat: 0.35 };
  const MOST = 40, HIGH = 460; // pictures kept, and how tall they are

  class Shadow {
    constructor() {
      this.body = makeCanvas(400, 400); this.shape = makeCanvas(96, 96); this.flat = makeCanvas(400, 400);
      this.world = { frame: this.flat.c, person: null, matte: { ready: true, area: 0.3, box: { cx: 0.5, left: 0.25, right: 0.75, top: 0.2 }, mouth: { x: 0.5, y: 0.45, head: 0.3 }, canvas: this.shape.c }, room: { drawEmpty() {} }, palms: { L: null, R: null }, eyes: null, lips: null, rings: [], places: {}, fresh: true };
      this.ink = [drawNinja()]; this.cast = null; this.who = NJ.rivals.by('shadow'); this.reset(); this.frames = []; this.t = 0;
    }
    // id: one of rivals.js.
    be(id) { this.who = NJ.rivals.by(id); this.cast = NJ.rivals.frames(id); this.raise = { L: 0, R: 0 }; this.held = {}; }
    reset() { this.raise = { L: 0, R: 0 }; this.held = {}; this.spots = {}; this.push = this.hurt = this.sink = 0; this.away = false; this.shown = 1; }

    /* copying you */
    forget() { this.frames = []; this.took = 0; }
    get copied() { return this.frames.length >= 4; }
    // person: a cutout in the DARK look. eyes: from the face tracker, or null.
    copy(person, matte, eyes, now) {
      if (!matte.box || !matte.mouth || now - (this.took || 0) < 55 || this.frames.length >= MOST) return;
      if (!this.frames.length) this.from = now; this.took = now;
      const k = Math.min(1, HIGH / person.height), f = makeCanvas(Math.round(person.width * k), Math.round(person.height * k)), { x, w, h } = f;
      x.translate(w, 0); x.scale(-1, 1); x.drawImage(person, 0, 0, w, h); // it faces you, so it is not a mirror picture
      if (eyes) redEyes(x, eyes, h);
      x.setTransform(1, 0, 0, 1, 0, 0); this.gloom(x, w, h);
      const b = matte.box, m = matte.mouth, aspect = w / h;
      f.box = { cx: 1 - b.cx, left: 1 - b.right, right: 1 - b.left, top: b.top }; f.mouth = { x: 1 - m.x, y: m.y, head: m.head };
      f.eyes = eyes && eyes.map(e => ({ x: aspect - e.x, y: e.y, r: e.r, lid: e.lid.map(p => ({ x: aspect - p.x, y: p.y })) }));
      this.frames.push(f);
    }
    // Darker toward the ground, as if it rose out of ink.
    gloom(x, w, h) {
      const g = x.createLinearGradient(0, h * 0.25, 0, h); g.addColorStop(0, 'rgba(16,10,30,.06)'); g.addColorStop(1, 'rgba(12,7,24,.82)');
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    }

    /* moving */
    strike() { this.push = 1; }                 // leans in when it throws something
    struck(k = 1) { this.hurt = Math.max(this.hurt, k); }

    // Forward and back through the copied pictures, so there is never a jump.
    get now() {
      const all = this.cast || (this.copied ? this.frames : this.ink), n = all.length; if (n < 2) return all[0];
      const rate = this.cast ? 5 : this.copied ? clamp(1000 * (n - 1) / Math.max(1, this.took - this.from), 3, 15) : 1, at = Math.floor(this.t * rate) % (2 * n - 2); return all[at < n ? at : 2 * n - 2 - at];
    }
    step(dt, W, H, { log = false, down = false, signs = null } = {}) {
      this.t += dt; this.push = Math.max(0, this.push - dt / 0.45); this.hurt = Math.max(0, this.hurt - dt / 0.55); this.sink = clamp(this.sink + (down ? dt / 0.9 : -dt / 0.3));
      const { body, shape, flat, world, t } = this;
      if (body.w !== W || body.h !== H) { for (const c of [body, flat]) { c.c.width = c.w = W; c.c.height = c.h = H; } shape.c.width = shape.w = 96; shape.c.height = shape.h = Math.round(96 * H / W); }
      const { x } = body; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
      const f = log ? null : this.now, U = Math.min(W, H);
      // Stands in the middle, head near the top, whatever the shape of the panel.
      const src = f || { w: 400, h: 560, box: { cx: 0.5, left: 0.18, right: 0.82, top: 0 }, mouth: { x: 0.5, y: 0.3, head: 0.3 }, eyes: null };
      const wide = (src.box.right - src.box.left) * src.w, tall = (1 - src.box.top) * src.h, k = Math.min(0.8 * H / tall, Math.max(0.94 * W / wide, 0.62 * H / tall));
      const lean = smooth(this.push) * 0.07, back = Math.sin(this.hurt * Math.PI) * 0.06, s = k * (1 + lean * 1.5 + 0.008 * Math.sin(t * 2.1));
      const px = W / 2 + U * (0.012 * Math.sin(t * 0.9) + back * Math.sin(t * 40) * 0.6 - lean * 0.4), py = H + U * (0.01 + back + this.sink * 0.9 * (H / U));
      const X = v => px + (v - src.box.cx) * src.w * s, Y = v => py - (1 - v) * src.h * s;
      if (f) x.drawImage(f.c, X(0), Y(0), src.w * s, src.h * s);
      else { const c = (this.log = this.log || NJ.log()), a = 0.05 * Math.sin(t * 1.3) + this.hurt * 0.16 * Math.sin(this.hurt * 14); x.save(); x.translate(W / 2, H * 1.02); x.rotate(a); const q = 0.86 * H / 560; x.scale(q, q); x.drawImage(c, -149, -548); x.restore(); }
      if (signs && !log) this.hands(dt, signs, W, H);
      if (this.hurt > 0.55) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(255,255,255,${(this.hurt - 0.55) * 1.7})`; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; }

      const q = shape.x; q.globalCompositeOperation = 'copy'; q.drawImage(body.c, 0, 0, shape.w, shape.h); q.globalCompositeOperation = 'source-over';
      flat.x.fillStyle = INK; flat.x.fillRect(0, 0, W, H); flat.x.drawImage(body.c, 0, 0);
      const m = world.matte, b = src.box, mo = src.mouth;
      m.box = { cx: X(b.cx) / W, left: X(b.left) / W, right: X(b.right) / W, top: clamp(Y(b.top) / H, 0.02, 0.9) }; m.mouth = { x: X(mo.x) / W, y: Y(mo.y) / H, head: mo.head * src.h * s / H };
      world.eyes = src.eyes && !this.away ? src.eyes.map(e => ({ x: (X(0) + e.x * src.h * s) / H, y: (Y(0) + e.y * src.h * s) / H, r: e.r * src.h * s / H, lid: e.lid.map(p => ({ x: (X(0) + p.x * src.h * s) / H, y: (Y(0) + p.y * src.h * s) / H })) })) : null;
      world.person = this.away ? null : body.c;
      // Where its hands are, if somebody knows. spots: the same, in shares of the panel.
      this.spots = {}; for (const k of ['L', 'R']) {
        const q = (world.places[k] = (this.held[k] && this.held[k].at) || null);
        this.spots[k] = q && { x: clamp(q.x * H / W, 0.1, 0.9), y: clamp(q.y, 0.15, 0.85), s: clamp(q.size, 0.08, 0.3) };
      }
    }
  }

  // The hand drawings of seal-art.js as pictures, in the rival's own skin.
  const pictures = {};
  function handPicture(name, skin) {
    const key = name + skin; if (pictures[key]) return pictures[key].ok ? pictures[key] : null;
    const svg = (NJ.sealArt(name, true) || NJ.sealArt(name)).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="368" height="368"').replace('>', `><style>path,circle{fill:none;stroke-linecap:round;stroke-linejoin:round}.ink{stroke:${INK}}.ink.solid{fill:${INK}}.skin{stroke:${skin}}.skin.solid{fill:${skin}}.line{stroke:${INK};stroke-width:4}.spot{fill:${SPOTS[name] || '#ffd400'}}</style>`);
    const img = (pictures[key] = new Image()); img.onload = () => { img.ok = true; }; img.src = 'data:image/svg+xml,' + encodeURIComponent(svg); return null;
  }
  const SPOTS = { dragon: '#178ee6', fire: '#f0482b', rasengan: '#1fa4ff', chidori: '#8f82ff', swap: '#49be67', wall: '#be8652', clone: '#ff8e2e', teleport: '#ffd400', sharingan: '#e83c44', gather: '#4fb9ff', cloak: '#ff6e32' };
  // A hand comes up from below with the sign it is making, and goes down again after it.
  Shadow.prototype.hands = function (dt, signs, W, H) {
    const { x } = this.body, U = Math.min(W, H), pair = signs.L && signs.R;
    for (const k of ['L', 'R']) {
      const s = signs[k], was = this.held[k]; if (s && (!was || was.name !== s.name)) this.held[k] = { name: s.name, x: pair || (this.held[k === 'L' ? 'R' : 'L'] && this.raise[k === 'L' ? 'R' : 'L'] > 0.3) ? (k === 'L' ? 0.25 : 0.75) : k === 'L' ? 0.3 : 0.66 };
      const up = (this.raise[k] = clamp(this.raise[k] + (s ? dt / 0.16 : -dt / 0.22))), h = this.held[k]; if (!h || up <= 0) { if (h && !s) this.held[k] = null; continue; }
      const r = U * 0.2, img = handPicture(h.name, this.who.skin), cx = h.x * W, cy = H * 0.68 + (1 - smooth(up)) * U * 0.7; h.at = { x: cx / H, y: (cy - 0.1 * r) / H, size: r * 0.85 / H };
      x.fillStyle = INK; x.beginPath(); x.moveTo(cx - 0.3 * r, cy + 0.55 * r); x.lineTo(cx + 0.3 * r, cy + 0.55 * r); x.lineTo(cx + 0.62 * r, H + 9); x.lineTo(cx - 0.62 * r, H + 9); x.fill();
      x.fillStyle = this.who.sleeve; x.beginPath(); x.moveTo(cx - 0.24 * r, cy + 0.6 * r); x.lineTo(cx + 0.24 * r, cy + 0.6 * r); x.lineTo(cx + 0.55 * r, H + 9); x.lineTo(cx - 0.55 * r, H + 9); x.fill();
      if (img) { x.save(); x.translate(cx, cy); if (k === 'L') x.scale(-1, 1); x.drawImage(img, -r, -r, 2 * r, 2 * r); x.restore(); }
    }
  };

  function redEyes(x, eyes, h) {
    for (const e of eyes) {
      x.save(); x.beginPath(); e.lid.forEach(p => x.lineTo(p.x * h, p.y * h)); x.closePath(); x.fillStyle = '#2a0308'; x.fill(); x.clip();
      x.fillStyle = '#ff2b2b'; x.beginPath(); x.arc(e.x * h, e.y * h, e.r * h * 1.15, 0, TAU); x.fill(); x.fillStyle = '#ffe1c9'; x.beginPath(); x.arc(e.x * h, e.y * h, e.r * h * 0.42, 0, TAU); x.fill(); x.restore();
      light(x, e.x * h, e.y * h, e.r * h * 5, '255,30,30', 0.75);
    }
  }

  // Head and shoulders in ink, with a forehead plate and two red eyes.
  function drawNinja() {
    const f = makeCanvas(420, 440), { x } = f;
    const g = x.createLinearGradient(0, 40, 0, 440); g.addColorStop(0, '#3b3352'); g.addColorStop(1, '#14101f');
    x.lineJoin = x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = 9; x.fillStyle = g;
    x.beginPath(); x.moveTo(20, 446); x.quadraticCurveTo(26, 306, 118, 276); x.lineTo(170, 250); x.lineTo(250, 250); x.lineTo(302, 276); x.quadraticCurveTo(394, 306, 400, 446); x.closePath(); x.stroke(); x.fill(); // shoulders
    x.beginPath(); // hair in spikes, like a brush that ran dry
    [[122, 150], [88, 128], [116, 108], [84, 62], [138, 74], [136, 22], [182, 54], [208, 6], [232, 52], [282, 20], [284, 72], [338, 62], [304, 108], [332, 130], [298, 150]].forEach(p => x.lineTo(...p)); x.closePath(); x.stroke(); x.fill();
    x.beginPath(); x.moveTo(126, 130); x.quadraticCurveTo(122, 262, 210, 276); x.quadraticCurveTo(298, 262, 294, 130); x.closePath(); x.stroke(); x.fill(); // face
    x.fillStyle = '#1c1729'; x.beginPath(); x.moveTo(125, 196); x.quadraticCurveTo(210, 224, 295, 196); x.quadraticCurveTo(290, 268, 210, 280); x.quadraticCurveTo(130, 268, 125, 196); x.fill(); // mask
    x.fillStyle = '#231d36'; x.fillRect(118, 112, 184, 40); x.fillStyle = '#8f93a8'; x.lineWidth = 6; x.beginPath(); x.roundRect ? x.roundRect(156, 108, 108, 46, 8) : x.rect(156, 108, 108, 46); x.stroke(); x.fill();
    x.strokeStyle = INK; x.lineWidth = 5; x.beginPath(); x.moveTo(176, 142); x.lineTo(244, 120); x.stroke(); // a scratch across the plate
    const eyes = [[176, 1], [244, -1]].map(([cx, d]) => ({ x: cx / 440, y: 177 / 440, r: 0.021, lid: [[-24, -3 - 4 * d], [0, -11], [24, -3 + 4 * d], [12, 9], [-12, 9]].map(([a, b]) => ({ x: (cx + a) / 440, y: (177 + b) / 440 })) }));
    redEyes(x, eyes, 440);
    return Object.assign(f, { box: { cx: 0.5, left: 0.05, right: 0.95, top: 0.02 }, mouth: { x: 0.5, y: 0.53, head: 0.5 }, eyes });
  }

  NJ.shadow = { Shadow, DARK };
})(window);

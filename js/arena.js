/*
 * arena.js: what happens between the panels. One see-through canvas lies on top of both,
 * and attacks break out of one panel, cross the page and burst in the other.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { TAU, INK, rnd, smooth, quick, hash, light, bolt, orbPicture, Lettering, makePuff } = NJ.effects.brush;
  const { clamp } = NJ.seals, { makeCanvas } = NJ.cutout;

  const RGB = { fire: '255,120,40', rasengan: '60,165,255', chidori: '120,140,255', dragon: '70,170,255' };
  const SPOT = { fire: '#ff5a1f', rasengan: '#1fa4ff', chidori: '#7b6cff', dragon: '#2f9df0' };
  const SIZE = { fire: 0.2, rasengan: 0.13, chidori: 0.15, dragon: 0.2 }; // radius as a share of the short side
  const mix = (a, b, k) => a + (b - a) * k;

  class Air {
    constructor(canvas, sound, calm) { Object.assign(this, { canvas, sound, calm }); this.x = canvas.getContext('2d'); this.puffs = [3, 21].map(n => makePuff(n, ['#8f97b5', '#c3c9dd', '#eceff7', '#ffffff'])); this.W = this.H = this.U = 100; this.reset(); }
    resize(W, H) { if (this.W === W && this.H === H) return; this.W = this.canvas.width = W; this.H = this.canvas.height = H; this.U = Math.min(W, H); }
    reset() { this.flying = new Map(); this.bursts = []; this.sparks = []; this.words = []; this.smoke = []; this.t = 0; this.x.clearRect(0, 0, this.W, this.H); this.clean = true; }

    // A shot leaves its caster. from: where, in pixels of this canvas. grow: its size at
    // the start and at the end. Each hand has its own way across.
    launch(shot, from, grow) { this.flying.set(shot.id, { shot, from, grow, name: shot.name, seed: rnd(0, 99), trail: [], bend: shot.name === 'dragon' ? 0.16 : (shot.hand === 'L' ? -1 : 1) * (0.03 + 0.07 * hash(shot.id)) }); }
    has(id) { return this.flying.has(id); }

    // Where a shot is right now, on a slightly bent line.
    place(f, to, p = f.shot.p) {
      const { from: a } = f, k = f.name === 'dragon' ? smooth(p) * 0.35 + p * 0.65 : p * (0.72 + 0.28 * p), dx = to.x - a.x, dy = to.y - a.y, b = Math.sin(Math.PI * k) * f.bend;
      const sway = f.name === 'dragon' ? Math.sin(p * 9 + f.seed) * 0.035 * Math.sin(Math.PI * p) : 0;
      return { x: a.x + dx * k - dy * (b + sway), y: a.y + dy * k + dx * (b + sway) - Math.abs(dx) * 0.04 * Math.sin(Math.PI * k), r: this.U * SIZE[f.name] * mix(...f.grow, k) };
    }

    // targets: [{ x, y }, { x, y }], the chest of each fighter.
    step(dt, targets) {
      const { x, W, H } = this; this.t += dt;
      const busy = this.flying.size || this.bursts.length || this.sparks.length || this.words.length || this.smoke.length;
      if (!busy && this.clean) return;
      x.clearRect(0, 0, W, H); this.clean = !busy; if (!busy) return;
      for (const f of this.flying.values()) { f.to = targets[1 - f.shot.who]; this.draw(f, dt); }
      this.smoke = this.smoke.filter(s => (s.t += dt) < s.life); for (const s of this.smoke) { const k = s.t / s.life, r = s.r * (0.5 + 0.7 * quick(k * 1.5)); x.save(); x.globalAlpha = clamp((1 - k) * 2.2); x.translate(s.x + s.dx * k, s.y + s.dy * k); x.rotate(s.a + k); x.drawImage(s.c, -r, -r, 2 * r, 2 * r); x.restore(); }
      this.bursts = this.bursts.filter(b => this.burst(b, dt));
      x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
      this.sparks = this.sparks.filter(s => (s.t += dt) < s.life);
      for (const s of this.sparks) { s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; x.globalAlpha = clamp((s.life - s.t) * 4); x.strokeStyle = s.c; x.lineWidth = s.w; x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035); x.stroke(); }
      x.restore();
      this.words = this.words.filter(l => l.draw(x, dt));
    }

    draw(f, dt) {
      const { x, U } = this, { name, shot } = f, at = this.place(f, f.to), before = this.place(f, f.to, Math.max(0, shot.p - 0.03)), a = Math.atan2(at.y - before.y, at.x - before.x) || 0, r = at.r * smooth((shot.t - shot.wind) / 0.12 + 0.4);
      f.at = at; f.angle = a;
      if (name === 'dragon') return this.dragon(f, at, a, r);
      light(x, at.x, at.y, r * 3.1, RGB[name], 0.5);
      const d = r * (name === 'fire' ? 2.35 : 1.9), img = orbPicture(name, this.calm ? 0.4 : this.t + f.seed);
      x.save(); x.translate(at.x, at.y); x.rotate(a);
      if (name !== 'fire') { // it leaves a wake
        const long = Math.min(U * 0.6, Math.hypot(at.x - f.from.x, at.y - f.from.y)), g = x.createLinearGradient(-long, 0, 0, 0); g.addColorStop(0, `rgba(${RGB[name]},0)`); g.addColorStop(1, `rgba(${RGB[name]},.75)`);
        x.fillStyle = g; x.beginPath(); x.moveTo(-long, 0); x.quadraticCurveTo(-long * 0.3, -r * 0.9, 0, -r * 0.8); x.lineTo(0, r * 0.8); x.quadraticCurveTo(-long * 0.3, r * 0.9, -long, 0); x.fill();
      }
      if (img) x.drawImage(img, -d - (name === 'fire' ? 0.4 * d : 0), -d, 2 * d, 2 * d); else { x.fillStyle = `rgb(${RGB[name]})`; x.beginPath(); x.arc(0, 0, r * 0.8, 0, TAU); x.fill(); }
      x.restore();
      if (name === 'chidori') for (let i = 0; i < 4; i++) { const n = Math.floor(this.calm ? 0 : this.t * 24), q = hash(n * 1.7 + i) * TAU, l = r * (1.2 + 1.8 * hash(n + i * 3)); bolt(x, at.x, at.y, at.x + Math.cos(q) * l, at.y + Math.sin(q) * l, U * 0.0028, '110,150,255', 0.26); }
      for (let i = 0; i < dt * 60; i++) this.spark(at.x + rnd(-0.4, 0.4) * r, at.y + rnd(-0.4, 0.4) * r, a + Math.PI + rnd(-0.6, 0.6), rnd(0.2, 0.9) * U, name);
    }
    spark(px, py, a, v, name) {
      const c = name === 'fire' ? (Math.random() < 0.5 ? '#ffd27a' : '#ff6a2a') : name === 'chidori' ? '#c4ccff' : name === 'gold' ? '#ffd84a' : '#9fdcff';
      this.sparks.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: this.U * (name === 'dragon' ? 2.2 : 0.6), t: 0, life: rnd(0.25, 0.7), w: this.U * rnd(0.002, 0.007), c });
    }
    // The water dragon: its head at the shot, its body along the way it came.
    dragon(f, at, a, r) {
      const { x, U } = this, { head, ribbon, DEEP, BLUE, SKY, FOAM } = NJ.dragon, { p } = f.shot, n = 26, pts = [];
      for (let i = 0; i <= n; i++) { const s = i / n, q = this.place(f, f.to, Math.max(0, p - 0.55 * (1 - s))); pts.push([q.x, q.y, q.r * 0.36 * Math.min(1, 0.08 + 1.4 * Math.pow(s, 0.8))]); }
      light(x, at.x, at.y, r * 3, RGB.dragon, 0.4);
      x.fillStyle = DEEP; ribbon(x, pts.map(q => [q[0], q[1], q[2] + 0.009 * U])); x.fillStyle = BLUE; ribbon(x, pts); x.fillStyle = SKY; ribbon(x, pts, 0.6, -0.2, -0.26); x.fillStyle = FOAM; ribbon(x, pts, 0.13, -0.42, -0.5);
      const k = r * 1.75; x.save(); x.translate(at.x, at.y); x.rotate(a); x.scale(k, k * (Math.cos(a) < 0 ? -1 : 1)); head(x, 0.3 + 0.35 * p, this.t); x.restore();
      for (let i = 0; i < 2; i++) this.spark(at.x + rnd(-0.5, 0.5) * r, at.y + rnd(-0.5, 0.5) * r, rnd(0, TAU), rnd(0.2, 0.7) * U, 'dragon');
    }

    // A shot is over. how: 'hit', 'guard', 'dodge' or 'clash'. Returns where that was.
    finish(id, how) {
      const f = this.flying.get(id); if (!f) return null; this.flying.delete(id);
      const at = f.at || { ...f.from, r: this.U * SIZE[f.name] };
      if (how === 'dodge') { this.bursts.push({ kind: 'fade', name: f.name, x: at.x, y: at.y, r: at.r, t: 0, life: 0.25, seed: f.seed }); return at; }
      this.bursts.push({ kind: 'blast', name: f.name, x: at.x, y: at.y, r: at.r * (how === 'hit' ? 2 : 1.5), t: 0, life: 0.5, seed: f.seed });
      for (let i = 0; i < (how === 'hit' ? 46 : 24); i++) this.spark(at.x, at.y, rnd(0, TAU), rnd(0.4, 1.9) * this.U, f.name);
      return at;
    }
    // The jagged star of a manga blow.
    star(px, py, r, color, life = 0.32) { this.bursts.push({ kind: 'star', x: px, y: py, r, color, t: 0, life, seed: rnd(0, 99) }); }
    say(text, px, py, size, color, options) { const s = size * this.U, w = [...text].length * s * 0.55; this.words.push(new Lettering(text, clamp(px, Math.min(w, this.W / 2), Math.max(this.W - w, this.W / 2)), clamp(py, s, this.H - s), s, color, options)); }
    poof(px, py, r) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, d = r * rnd(0.2, 0.8); this.smoke.push({ x: px, y: py, dx: Math.cos(a) * d, dy: Math.sin(a) * d - r * 0.2, r: r * rnd(0.4, 0.7), a: rnd(0, TAU), t: 0, life: rnd(0.4, 0.7), c: this.puffs[i % 2] }); } }

    burst(b, dt) {
      const { x } = this; b.t += dt; const k = b.t / b.life; if (k >= 1) return false;
      if (b.kind === 'star') {
        const r = b.r * (0.55 + 0.45 * quick(k * 2.2)), n = 13; x.save(); x.translate(b.x, b.y); x.rotate(hash(b.seed) * 0.6); x.globalAlpha = clamp((1 - k) * 4); x.lineJoin = 'miter';
        for (const [q, c] of [[1.14, INK], [1, '#fff'], [0.72, b.color], [0.4, '#fff']]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, d = r * q * (i % 2 ? 0.52 + 0.1 * hash(b.seed + i) : 0.82 + 0.5 * hash(b.seed + i * 3)); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); x.fill(); }
        x.restore(); return true;
      }
      const fade = b.kind === 'fade', r = b.r * (fade ? 1 : 0.8 + 0.7 * quick(k));
      light(x, b.x, b.y, r * 2.4, RGB[b.name], 0.7 * (1 - k));
      if (b.name === 'dragon') { // a crown of water
        x.save(); x.translate(b.x, b.y); x.globalAlpha = clamp((1 - k) * 2.5);
        for (const [n, c, q] of [[15, '#0d4da3', 1], [17, '#43b4f4', 0.82], [19, '#dcf7ff', 0.55]]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, d = r * q * 1.25 * quick(k * 2.5 + 0.2) * (i % 2 ? 0.55 : 0.8 + 0.45 * hash(i + n)); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); x.fill(); }
        x.restore(); return true;
      }
      const img = orbPicture(b.name, this.t + b.seed, fade ? 0 : quick(k)), d = r * (fade ? 1.9 : 1.7);
      if (img) { x.save(); x.globalAlpha = fade ? 1 - k : 1; x.drawImage(img, b.x - d, b.y - d, 2 * d, 2 * d); x.restore(); }
      return true;
    }
  }

  NJ.arena = { Air, SPOT, RGB };
})(window);

/*
 * arena.js: what happens between the panels. One see-through canvas lies on top of both,
 * and attacks break out of one panel, cross the page and burst in the other.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { TAU, INK, rnd, smooth, quick, hash, light, bolt, orbPicture, Lettering, makePuff } = NJ.effects.brush;
  const { clamp } = NJ.seals, { JUTSU } = NJ.rules;

  const RGB = { fire: '255,120,40', rasengan: '60,165,255', chidori: '120,140,255', dragon: '70,170,255', shuriken: '200,214,240', blaze: '255,120,40', thunder: '150,120,255', storm: '110,130,255', twin: '60,165,255', gale: '120,230,240', black: '150,70,255', oil: '255,190,60' };
  const SPOT = { fire: '#ff5a1f', rasengan: '#1fa4ff', chidori: '#7b6cff', dragon: '#2f9df0', shuriken: '#8b93ad', blaze: '#ff6a1f', thunder: '#8a5cff', storm: '#5d7dff', twin: '#1fa4ff', gale: '#19b8c4', black: '#8f3bff', oil: '#ffae1f' };
  const SIZE = { fire: 0.2, rasengan: 0.13, chidori: 0.15, dragon: 0.2, shuriken: 0.05, blaze: 0.27, thunder: 0.28, storm: 0.24, twin: 0.27, gale: 0.26, black: 0.25, oil: 0.29 }; // radius as a share of the short side
  const BEAST = { dragon: 1, thunder: 1 }, LIKE = { blaze: 'fire', storm: 'rasengan', twin: 'rasengan', gale: 'rasengan', black: 'black', oil: 'fire' }; // how each one flies, and what it breaks up into
  const mix = (a, b, k) => a + (b - a) * k;

  // A Rasengan anywhere, with a deep blue heart so that it stands out on a bright room.
  function orb(x, px, py, d, t) {
    const g = x.createRadialGradient(px, py, 0, px, py, d * 0.62), img = orbPicture('rasengan', t); g.addColorStop(0, 'rgba(18,92,220,.9)'); g.addColorStop(0.8, 'rgba(14,74,205,.75)'); g.addColorStop(1, 'rgba(14,74,205,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, d * 0.62, 0, TAU); x.fill(); if (img) x.drawImage(img, px - d, py - d, 2 * d, 2 * d);
  }
  // How the younger power combos look. r: size, a: where they fly to, t: time.
  const MADE = {
    // Two that chase each other, and a ribbon of light from one to the other.
    twin(x, at, a, r, t) {
      const q = t * 8, o = [0, Math.PI].map(s => [at.x + Math.cos(q + s) * r * 0.72, at.y + Math.sin(q + s) * r * 0.72]);
      x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.strokeStyle = `rgba(120,205,255,${0.75 - i * 0.1})`; x.lineWidth = r * (0.16 - i * 0.02); for (const s of [0, Math.PI]) { x.beginPath(); x.arc(at.x, at.y, r * (0.72 + i * 0.12), q + s - 1.5 - i * 0.12, q + s - 0.2); x.stroke(); } } x.restore();
      for (const [px, py] of o) orb(x, px, py, r * 1.12, t * 1.3);
    },
    // Three crescent blades of wind around a small, hard core.
    gale(x, at, a, r, t) {
      x.save(); x.translate(at.x, at.y); x.scale(1, 0.92); x.rotate(t * 15); x.lineJoin = 'round';
      for (let i = 0; i < 3; i++) {
        x.rotate(TAU / 3); const blade = k => { x.beginPath(); x.moveTo(r * 0.3, -r * 0.34 * k); x.bezierCurveTo(r * 0.8, -r * 1.15 * k, r * 1.75, -r * 1.1 * k, r * 2.05, -r * 0.1); x.bezierCurveTo(r * 1.6, -r * 0.52, r * 0.95, -r * 0.4, r * 0.42, r * 0.22 * k); x.closePath(); };
        x.fillStyle = '#eafdff'; x.strokeStyle = INK; x.lineWidth = r * 0.11; blade(1); x.stroke(); x.fill(); x.fillStyle = 'rgba(70,205,220,.75)'; x.beginPath(); x.moveTo(r * 0.5, 0); x.quadraticCurveTo(r * 1.1, -r * 0.5, r * 2, -r * 0.12); x.quadraticCurveTo(r * 1.15, -r * 0.72, r * 0.45, -r * 0.2); x.fill();
      }
      x.restore(); x.save(); x.globalCompositeOperation = 'lighter'; x.strokeStyle = 'rgba(190,250,255,.5)'; x.lineWidth = r * 0.05; for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse(at.x, at.y, r * (1.5 + i * 0.3), r * (1.4 + i * 0.3), 0, t * 11 + i * 2, t * 11 + i * 2 + 1.3); x.stroke(); } x.restore();
      orb(x, at.x, at.y, r * 1.05, t * 2);
    },
    black(x, at, a, r, t) {
      x.save(); x.translate(at.x, at.y); x.rotate(a + Math.PI / 2); // its flames blow back
      for (let j = 3; j > 0; j--) for (const s of [-0.5, 0.5, 0]) { x.save(); x.translate(s * r * (1.5 - j * 0.25), r * (0.4 + j * 0.75)); x.rotate(Math.PI + s * 0.5); NJ.blackFlame(x, 0, r * 0.3, r * (0.9 - j * 0.14), r * 1.3, t, j * 3 + s); x.restore(); }
      for (let i = 0; i < 9; i++) { x.save(); x.rotate((i - 4) * 0.52 + Math.PI); NJ.blackFlame(x, 0, -r * 0.42, r * 0.75, r * 1.05, t * 1.4, i); x.restore(); }
      for (const [q, c] of [[0.96, '#8f3bff'], [0.88, '#0d0716'], [0.36, '#5b1fb8'], [0.2, '#e3c9ff']]) { x.fillStyle = c; x.beginPath(); x.arc(0, 0, r * q * (1 + 0.03 * Math.sin(t * 20)), 0, TAU); x.fill(); }
      x.restore();
    },
    // Fire fed with toad oil: a big golden blaze full of burning drops.
    oil(x, at, a, r, t) {
      const img = orbPicture('fire', t), d = r * 2.9; x.save(); x.translate(at.x, at.y); x.rotate(a); if (img) for (const [q, k] of [[-0.28, 0.9], [0.28, 0.9], [0, 1.1]]) { x.save(); x.rotate(q + 0.08 * Math.sin(t * 9 + q * 9)); x.drawImage(img, -d * 1.4 * k, -d * k, 2 * d * k, 2 * d * k); x.restore(); }
      x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,214,90,.5)'; x.beginPath(); x.arc(0, 0, r * 0.7, 0, TAU); x.fill(); x.restore();
      for (let i = 0; i < 7; i++) { const q = t * (3 + i % 3) + i * 0.9, s = r * (0.7 + 0.5 * hash(i)), px = at.x + Math.cos(q) * s, py = at.y + Math.sin(q) * s * 0.8, b = r * (0.1 + 0.08 * hash(i + 9)); for (const [k, c] of [[1.45, INK], [1, '#ffc928'], [0.45, '#fff6c9']]) { x.fillStyle = c; x.beginPath(); x.arc(px - (k < 1 ? b * 0.25 : 0), py - (k < 1 ? b * 0.25 : 0), b * k, 0, TAU); x.fill(); } }
    }
  };

  class Air {
    constructor(canvas, sound, calm) { Object.assign(this, { canvas, sound, calm }); this.x = canvas.getContext('2d'); this.puffs = [3, 21].map(n => makePuff(n, ['#8f97b5', '#c3c9dd', '#eceff7', '#ffffff'])); this.W = this.H = this.U = 100; this.reset(); }
    resize(W, H) { if (this.W === W && this.H === H) return; this.W = this.canvas.width = W; this.H = this.canvas.height = H; this.U = Math.min(W, H); }
    reset() { this.flying = new Map(); this.bursts = []; this.sparks = []; this.words = []; this.smoke = []; this.t = 0; this.x.clearRect(0, 0, this.W, this.H); this.clean = true; }

    // A shot leaves its caster. from: where, in pixels of this canvas. grow: its size at
    // the start and at the end. Each hand has its own way across.
    launch(shot, from, grow) { this.flying.set(shot.id, { shot, from, grow, name: shot.name, seed: rnd(0, 99), trail: [], bend: BEAST[shot.name] ? 0.16 : (shot.hand === 'L' ? -1 : 1) * (0.03 + 0.07 * hash(shot.id)) }); }
    has(id) { return this.flying.has(id); }

    // Where a shot is right now, on a slightly bent line.
    place(f, to, p = f.shot.p) {
      const { from: a } = f, k = BEAST[f.name] ? smooth(p) * 0.35 + p * 0.65 : p * (0.72 + 0.28 * p), dx = to.x - a.x, dy = to.y - a.y, b = Math.sin(Math.PI * k) * f.bend;
      const sway = BEAST[f.name] ? Math.sin(p * 9 + f.seed) * 0.035 * Math.sin(Math.PI * p) : 0;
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
      if (name === 'shuriken') return this.star4(f, at, a, r);
      if (BEAST[name]) { this.dragon(f, at, a, r); if (name === 'thunder') this.bolts(at, r, 9, 2.6); return; }
      if (LIKE[name]) return this.combo(f, at, a, r, dt);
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
    // Lightning that jumps off something. far: how many times its size.
    bolts(at, r, n, far) {
      const { x, U } = this, beat = Math.floor(this.calm ? 0 : this.t * 22); light(x, at.x, at.y, r * 3.2, '140,110,255', 0.35);
      for (let i = 0; i < n; i++) { const q = hash(beat * 1.3 + i * 2.1) * TAU, l = r * (0.9 + far * hash(beat + i * 3.7)), s = hash(beat + i) * 0.6 * r; bolt(x, at.x + Math.cos(q) * s, at.y + Math.sin(q) * s, at.x + Math.cos(q) * l, at.y + Math.sin(q) * l, U * 0.0042, i % 2 ? '150,120,255' : '120,170,255', 0.28); }
    }
    // A shuriken: small, quick and spinning.
    star4(f, at, a, r) {
      const { x } = this, long = r * 5; x.save(); x.translate(at.x, at.y); x.rotate(a);
      const g = x.createLinearGradient(-long, 0, 0, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.8)'); x.fillStyle = g; x.beginPath(); x.moveTo(-long, 0); x.lineTo(0, -r * 0.5); x.lineTo(0, r * 0.5); x.fill();
      x.rotate(this.calm ? 0.4 : this.t * 26 + f.seed); for (const [k, c] of [[1.5, INK], [1.14, '#c9d0e2'], [0.62, '#8b93ad']]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 8; i++) { const q = i / 8 * TAU, d = r * k * (i % 2 ? 0.36 : 1); x.lineTo(Math.cos(q) * d, Math.sin(q) * d); } x.closePath(); x.fill(); }
      x.fillStyle = INK; x.beginPath(); x.arc(0, 0, r * 0.2, 0, TAU); x.fill(); x.restore();
    }
    // Two jutsu in one.
    combo(f, at, a, r, dt) {
      const { x, U } = this, { name } = f, t = this.calm ? 0.4 : this.t + f.seed; light(x, at.x, at.y, r * 3.4, RGB[name], 0.6);
      if (MADE[name]) { MADE[name].call(this, x, at, a, r, t, f); for (let i = 0; i < dt * 90; i++) this.spark(at.x + rnd(-0.6, 0.6) * r, at.y + rnd(-0.6, 0.6) * r, a + Math.PI + rnd(-0.8, 0.8), rnd(0.3, 1.2) * U, name); return; }
      if (name === 'blaze') { const img = orbPicture('fire', t), d = r * 2.5; x.save(); x.translate(at.x, at.y); for (const q of [0, 2.1, 4.2]) { x.save(); x.rotate(q + t * 3.4); if (img) x.drawImage(img, -d * 1.25, -d, 2 * d, 2 * d); x.restore(); } x.restore(); }
      const core = orbPicture('rasengan', t * 1.3), d = r * (name === 'blaze' ? 1.25 : 1.9), g = x.createRadialGradient(at.x, at.y, 0, at.x, at.y, d * 0.62); g.addColorStop(0, 'rgba(18,92,220,.9)'); g.addColorStop(0.8, 'rgba(14,74,205,.75)'); g.addColorStop(1, 'rgba(14,74,205,0)'); x.fillStyle = g; x.beginPath(); x.arc(at.x, at.y, d * 0.62, 0, TAU); x.fill();
      if (core) x.drawImage(core, at.x - d, at.y - d, 2 * d, 2 * d);
      if (name === 'blaze') { x.save(); x.translate(at.x, at.y); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; for (let i = 0; i < 7; i++) { const q = t * 9 + i * 0.9; x.strokeStyle = i % 2 ? 'rgba(255,190,90,.8)' : 'rgba(255,110,30,.8)'; x.lineWidth = r * 0.09 * (1 - i / 9); x.beginPath(); x.ellipse(0, 0, r * (1 + i * 0.1), r * (0.42 + i * 0.07), i * 0.85, q, q + 1.7); x.stroke(); } x.restore(); } else this.bolts(at, r, 10, 2.3);
      for (let i = 0; i < dt * 90; i++) this.spark(at.x + rnd(-0.6, 0.6) * r, at.y + rnd(-0.6, 0.6) * r, a + Math.PI + rnd(-0.8, 0.8), rnd(0.3, 1.2) * U, name === 'blaze' ? 'fire' : 'chidori');
    }
    spark(px, py, a, v, name) {
      name = { blaze: 'fire', thunder: 'chidori', storm: 'chidori', oil: Math.random() < 0.5 ? 'gold' : 'fire' }[name] || name;
      const c = name === 'shuriken' ? '#fff' : name === 'fire' ? (Math.random() < 0.5 ? '#ffd27a' : '#ff6a2a') : name === 'chidori' ? '#c4ccff' : name === 'gold' ? '#ffd84a' : name === 'black' ? (Math.random() < 0.5 ? '#a45bff' : '#e3c9ff') : name === 'gale' ? '#e9feff' : '#9fdcff';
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
      if (how === 'dodge' || how === 'swallow') { this.bursts.push({ kind: 'fade', name: f.name, x: at.x, y: at.y, r: at.r, t: 0, life: 0.25, seed: f.seed }); return at; }
      if (f.name === 'shuriken') { for (let i = 0; i < 9; i++) this.spark(at.x, at.y, rnd(0, TAU), rnd(0.3, 0.9) * this.U, f.name); return at; }
      if (JUTSU[f.name].of && how !== 'fuse') this.star(at.x, at.y, this.U * 0.6, SPOT[f.name], 0.5);
      this.bursts.push({ kind: 'blast', name: f.name, x: at.x, y: at.y, r: at.r * (how === 'hit' ? 2 : 1.5), t: 0, life: 0.5, seed: f.seed });
      for (let i = 0; i < (how === 'hit' ? 46 : 24); i++) this.spark(at.x, at.y, rnd(0, TAU), rnd(0.4, 1.9) * this.U, f.name);
      return at;
    }
    // The jagged star of a manga blow.
    star(px, py, r, color, life = 0.32) { this.bursts.push({ kind: 'star', x: px, y: py, r, color, t: 0, life, seed: rnd(0, 99) }); }
    say(text, px, py, size, color, options) { const s = size * this.U, w = [...text].length * s * 0.55; this.words.push(new Lettering(text, clamp(px, Math.min(w, this.W / 2), Math.max(this.W - w, this.W / 2)), clamp(py, s, this.H - s), s, color, options)); }
    poof(px, py, r) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, d = r * rnd(0.2, 0.8); this.smoke.push({ x: px, y: py, dx: Math.cos(a) * d, dy: Math.sin(a) * d - r * 0.2, r: r * rnd(0.4, 0.7), a: rnd(0, TAU), t: 0, life: rnd(0.4, 0.7), c: this.puffs[i % 2] }); } }

    burst(b, dt) {
      const { x } = this, name = LIKE[b.name] || (b.name === 'thunder' ? 'dragon' : b.name); b.t += dt; const k = b.t / b.life; if (k >= 1) return false;
      if (b.kind === 'star') {
        const r = b.r * (0.55 + 0.45 * quick(k * 2.2)), n = 13; x.save(); x.translate(b.x, b.y); x.rotate(hash(b.seed) * 0.6); x.globalAlpha = clamp((1 - k) * 4); x.lineJoin = 'miter';
        for (const [q, c] of [[1.14, INK], [1, '#fff'], [0.72, b.color], [0.4, '#fff']]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, d = r * q * (i % 2 ? 0.52 + 0.1 * hash(b.seed + i) : 0.82 + 0.5 * hash(b.seed + i * 3)); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); x.fill(); }
        x.restore(); return true;
      }
      const fade = b.kind === 'fade', r = b.r * (fade ? 1 : 0.8 + 0.7 * quick(k));
      light(x, b.x, b.y, r * 2.4, RGB[b.name], 0.7 * (1 - k));
      if (b.name === 'shuriken') return true;
      if (name === 'black') { x.save(); x.translate(b.x, b.y); x.globalAlpha = clamp((1 - k) * 2.5); for (let i = 0; i < 11; i++) { x.rotate(TAU / 11); NJ.blackFlame(x, 0, -r * 0.35 * quick(k), r * 0.5, r * (fade ? 0.8 : 1.3), this.t, i); } x.restore(); return true; }
      if (name === 'dragon') { // a crown of water
        x.save(); x.translate(b.x, b.y); x.globalAlpha = clamp((1 - k) * 2.5);
        for (const [n, c, q] of [[15, '#0d4da3', 1], [17, '#43b4f4', 0.82], [19, '#dcf7ff', 0.55]]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, d = r * q * 1.25 * quick(k * 2.5 + 0.2) * (i % 2 ? 0.55 : 0.8 + 0.45 * hash(i + n)); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); x.fill(); }
        x.restore(); return true;
      }
      const img = orbPicture(name, this.t + b.seed, fade ? 0 : quick(k)), d = r * (fade ? 1.9 : 1.7);
      if (img) { x.save(); x.globalAlpha = fade ? 1 - k : 1; x.drawImage(img, b.x - d, b.y - d, 2 * d, 2 * d); x.restore(); }
      return true;
    }
  }

  NJ.arena = { Air, SPOT, RGB };
})(window);

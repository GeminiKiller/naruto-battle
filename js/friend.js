/*
 * friend.js: how a friend gets onto your page.
 *
 * Sender  makes the picture that goes out. It holds you, cut out of your room, and below
 *         that your outline in white on black, because video has no see-through colour.
 *         Where the video does not get through, still() sends single pictures instead.
 * Friend  is the rival's body when the rival is a person. It takes such a picture apart
 *         again and puts them into the painted scene. Until it arrives, and whenever
 *         nobody stands in front of their camera, the ninja made of ink stands in.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { Matte, Cutout, makeCanvas } = NJ.cutout, { Shadow } = NJ.shadow, { num } = NJ.mirror;

  const LONG = 480, RATE = 20;                                  // pixels of the longer side, pictures a second
  const even = v => Math.max(16, Math.round(v / 16) * 16);       // what video coders like

  class Sender {
    constructor() { this.page = makeCanvas(LONG, 552); this.white = makeCanvas(256, 192); this.small = makeCanvas(320, 368); this.busy = false; this.page.x.fillRect(0, 0, LONG, 552); }
    get stream() { return (this.out = this.out || this.page.c.captureStream(RATE)); }

    // frame: your mirrored picture. matte: your outline in it.
    draw(frame, matte) {
      const { page, white } = this, { x } = page, k = LONG / Math.max(frame.w, frame.h), w = even(frame.w * k), h = even(frame.h * k), all = h * 1.5, m = matte.canvas;
      if (page.w !== w || page.h !== all) { page.c.width = page.w = w; page.c.height = page.h = all; }
      if (white.w !== m.width || white.h !== m.height) { white.c.width = white.w = m.width; white.c.height = white.h = m.height; }
      white.x.globalCompositeOperation = 'copy'; white.x.drawImage(m, 0, 0); white.x.globalCompositeOperation = 'source-in'; white.x.fillStyle = '#fff'; white.x.fillRect(0, 0, white.w, white.h);
      x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.clearRect(0, 0, w, h);
      x.translate(w, 0); x.scale(-1, 1); // they face you, so it is not a mirror picture
      // A little more than the outline, so that the other side can find the exact edge.
      for (const [a, b] of [[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3], [0, 0]]) x.drawImage(m, a, b, w, h);
      x.globalCompositeOperation = 'source-in'; x.drawImage(frame.c, 0, 0, w, h);
      x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.restore();
      x.fillStyle = '#000'; x.fillRect(0, h, w, h / 2); x.save(); x.translate(w, h); x.scale(-1, 1); x.drawImage(white.c, 0, 0, w, h / 2); x.restore();
    }

    // One small picture, given to `send`. It waits until the last one is on its way.
    async still(send) {
      const { page, small } = this; if (this.busy) return; this.busy = true;
      try {
        const w = Math.round(page.w * 0.6), h = Math.round(page.h * 0.6); if (small.w !== w || small.h !== h) { small.c.width = small.w = w; small.c.height = small.h = h; }
        small.x.drawImage(page.c, 0, 0, w, h); const blob = await new Promise(done => small.c.toBlob(done, 'image/jpeg', 0.6));
        if (blob) await Promise.all([send(await blob.arrayBuffer()), new Promise(r => setTimeout(r, 90))]);
      } finally { this.busy = false; }
    }
  }

  class Friend extends Shadow {
    constructor() {
      super(); this.matte = new Matte(); this.cut = new Cutout(); this.pic = makeCanvas(LONG, 368); this.grid = makeCanvas(192, 144, { willReadFrequently: true });
      const v = (this.video = document.createElement('video')); v.muted = v.playsInline = v.autoplay = true; v.className = 'feed'; v.setAttribute('aria-hidden', 'true'); document.body.append(v);
      this.live = null; this.said = null; this.there = false; this.goodAt = this.stillAt = this.nudged = -1e4; this.count = this.stills = 0;
      document.addEventListener('pointerdown', () => this.play());
    }
    get now() { return this.live || this.ink[0]; }
    watch(stream) { if (!stream) { this.live = null; this.there = false; this.matte.ready = false; } this.seen = -1; this.goodAt = -1e4; this.video.srcObject = stream; this.play(); }
    // Some phones only start a video after a touch, or stop it when they save power.
    play() { if (this.video.srcObject && this.video.paused) this.video.play().catch(() => {}); }
    // They stand there, but the video does not show them.
    get lacks() { return this.there && performance.now() - this.goodAt > 1500; }
    async still(bytes) {
      if (!bytes || !(bytes.byteLength > 0 && bytes.byteLength < 12e4)) return;
      try { const page = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })); if (page.width > 1024 || page.height > 1024) return page.close(); if (this.page) this.page.close(); this.page = page; this.stills++; } catch (e) { /* a broken picture: the next one comes soon */ }
    }

    // What their side says about them: where the hands are, and their eyes while those glow.
    about(m) {
      const place = p => (p && typeof p === 'object' ? { x: num(p.x, -1, 4), y: num(p.y, -1, 2), size: num(p.size, 0.02, 0.6, 0.12) } : null), [L, R] = Array.isArray(m.hands) ? m.hands.map(place) : [], point = p => ({ x: num(p && p.x, -1, 4), y: num(p && p.y, -1, 2) });
      const eyes = Array.isArray(m.eyes) && m.eyes.length === 2 && m.eyes.every(e => e && Array.isArray(e.lid) && e.lid.length > 2 && e.lid.length < 40) ? m.eyes.map(e => ({ ...point(e), r: num(e.r, 0.001, 0.2), lid: e.lid.map(point) })) : null;
      this.said = { L, R, eyes }; this.there = !!m.there;
    }

    read(dt, look) {
      const v = this.video, now = performance.now(); if (now - this.nudged > 1000) { this.nudged = now; this.play(); }
      if (v.srcObject && v.readyState >= 2 && v.currentTime !== this.seen) {
        this.seen = v.currentTime; this.count++;
        if (this.take(v, v.videoWidth, v.videoHeight, dt, look)) this.goodAt = now;
        else if (now - this.stillAt > 3000 && !(this.there && now - this.goodAt < 3000)) this.live = null; // black pictures do not erase them at once
      }
      if (!this.page) return; const { page } = this; this.page = null;
      if (now - this.goodAt > 400) { if (this.take(page, page.width, page.height, dt, look)) this.stillAt = now; else this.live = null; } page.close();
    }
    // Takes one picture apart. Returns whether somebody is in it.
    take(v, W, all, dt, look) {
      const { pic, grid, matte } = this; if (W < 16 || all < 24) return false;
      const H = Math.round(all / 1.5), aspect = W / H, gw = Math.round(aspect > 1 ? 192 : 192 * aspect), gh = Math.round(aspect > 1 ? 192 / aspect : 192), n = gw * gh;
      if (pic.w !== W || pic.h !== H) { pic.c.width = pic.w = W; pic.c.height = pic.h = H; }
      if (grid.w !== gw || grid.h !== gh) { grid.c.width = grid.w = gw; grid.c.height = grid.h = gh; this.values = new Float32Array(n); }
      pic.x.drawImage(v, 0, 0, W, H, 0, 0, W, H); grid.x.drawImage(v, 0, H + 1, W, all - H - 1, 0, 0, gw, gh);
      // The outline fades out at the left and right end of the picture, or a wide pose would
      // stop in a straight line.
      const d = grid.x.getImageData(0, 0, gw, gh).data, values = this.values || (this.values = new Float32Array(n)), soft = Math.max(3, Math.round(gw * 0.07)); let sum = 0;
      for (let i = 0; i < n; i++) { const c = i % gw; sum += values[i] = Math.min(1, Math.max(0, (d[i * 4] - 28) / 190)) * Math.min(1, (Math.min(c, gw - 1 - c) + 0.5) / soft); }
      if (sum < 0.015 * n) return false;
      matte.update(values, gw, gh, null, aspect, null); if (!matte.box || !matte.mouth) return false;
      // Follow slowly, or they would grow and shrink with every move of an arm.
      const was = this.live, k = was ? 1 - Math.exp(-dt / 0.9) : 1, ease = (a, b) => Object.fromEntries(Object.entries(b).map(([n, q]) => [n, was ? a[n] + (q - a[n]) * k : q]));
      const flip = p => (p ? { ...p, x: aspect - p.x } : null), { L, R, eyes } = this.said || {};
      this.live = { c: this.cut.render(pic.c, matte, look), w: W, h: H, box: ease(was && was.box, matte.box), mouth: ease(was && was.mouth, matte.mouth), hands: { L: flip(R), R: flip(L) }, eyes: eyes && eyes.map(e => ({ ...flip(e), lid: e.lid.map(flip) })) };
      return true;
    }
    step(dt, W, H, options) { this.read(dt, options.look); super.step(dt, W, H, options); }
  }

  NJ.friend = { Sender, Friend };
})(window);

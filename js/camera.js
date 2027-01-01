/*
 * camera.js: you, as the game sees you. Opens the camera, mirrors its picture, finds your
 * hands and cuts you out of the room when something needs that.
 *
 * step() fills `world`, which is what a Show draws. onHands(seen, seconds) is called each
 * time the hands were looked at.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { readHand, HandTracker, clamp, dist } = NJ.seals;
  const { Matte, Cutout, Room, makeCanvas } = NJ.cutout;
  const touch = matchMedia('(pointer: coarse)').matches;

  // Browsers name what went wrong. These are the reasons the page can explain.
  const KINDS = { SecurityError: 'NotAllowedError', OverconstrainedError: 'NotFoundError', AbortError: 'NotReadableError' };
  const trouble = kind => Object.assign(new Error(kind), { kind });

  class Camera {
    constructor({ onHands = () => {}, onLost = () => {} } = {}) {
      Object.assign(this, { onHands, onLost });
      this.vision = new NJ.Vision(); this.cutout = new Cutout(); this.matte = new Matte(); this.room = new Room(); this.tracker = new HandTracker();
      this.video = document.createElement('video'); this.video.muted = this.video.playsInline = true; this.video.className = 'feed'; this.video.setAttribute('aria-hidden', 'true');
      document.body.append(this.video); // Safari only keeps videos running that are part of the page
      this.frame = makeCanvas(1280, 720); this.small = makeCanvas(256, 144, { willReadFrequently: true });
      this.world = { frame: this.frame.c, matte: this.matte, room: this.room, person: null, palms: { L: null, R: null }, eyes: null, lips: null, rings: [], fresh: false };
      this.shape = 1; this.most = 960; this.crop = { x: 0, y: 0, w: 1280, h: 720 }; this.hands = []; this.forget();
    }
    forget() { this.seenTime = -1; this.handsAt = this.handsRan = this.peopleAt = this.learnedAt = this.closeAt = this.closeUntil = this.misses = this.letGoAt = this.round = 0; this.missing = ''; this.fist = null; this.trusted = []; this.doubted = []; }

    /* starting and stopping */
    async start(onProgress) {
      let kind = null, done = 0, seen = false;
      this.vision.turn(this.shape < 1.1);
      const engine = this.vision.load(p => { done = p; onProgress(p, p >= 1 && !seen); }).catch(e => { console.error(e); kind = kind || (this.vision.models ? 'Engine' : 'Download'); });
      await this.open().catch(e => { console.warn(e); kind = e.kind || KINDS[e.name] || e.name; });
      if (!kind) { seen = true; onProgress(done, false); await engine; }
      if (kind) { this.close(); throw trouble(kind); }
      this.fit(); this.tracker.reset();
      if (!(navigator.connection && navigator.connection.saveData)) this.vision.loadFace(); // for red eyes; the game also works without
    }
    async open() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw trouble('Insecure');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
      const track = this.stream.getVideoTracks()[0];
      track.addEventListener('ended', () => { if (this.stream && this.stream.getVideoTracks()[0] === track) { this.close(); this.onLost('Ended'); } });
      this.video.srcObject = this.stream; await this.video.play();
    }
    close() { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; }
    wake() { if (this.stream && this.video.paused) this.video.play().catch(() => {}); this.handsRan = 0; this.tracker.reset(); }

    // Uses the part of the camera picture that fills a panel of this shape.
    fit(shape = this.shape, most = this.most) {
      this.shape = shape; this.most = most;
      const { video, frame, small } = this, vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
      const w0 = Math.min(vw, vh * shape), h0 = Math.min(vh, vw / shape), k = Math.min(1, most / Math.max(w0, h0));
      this.crop = { x: (vw - w0) / 2, y: (vh - h0) * 0.4, w: w0, h: h0, vw, vh }; this.aim = this.crop.y;
      const W = Math.round(w0 * k / 2) * 2, H = Math.round(h0 * k / 2) * 2;
      if (frame.w === W && frame.h === H) return;
      frame.c.width = frame.w = W; frame.c.height = frame.h = H;
      small.w = small.c.width = W >= H ? 256 : Math.round(256 * W / H); small.h = small.c.height = W >= H ? Math.round(256 * H / W) : 256;
      this.world.person = null; this.matte.ready = false; this.seenTime = -1;
      if (this.vision.ready) this.vision.turn(W / H < 1.1).catch(e => console.warn(e));
    }

    // Everything works on the mirrored picture, so left and right are simply what you see.
    grab() {
      const { video, frame: { x, w, h } } = this;
      if (video.videoWidth !== this.crop.vw || video.videoHeight !== this.crop.vh) this.fit(); // phone turned
      const { crop } = this;
      x.setTransform(-1, 0, 0, 1, w, 0); x.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
    }
    // A phone held upright sees far more than the panel shows. Then the panel keeps the top of
    // your head near its upper edge, because the hands are beside and below it. It only moves
    // when that is clearly off, and never during an effect that stands on the picture.
    look(still) {
      const { crop, matte } = this, spare = crop.vh - crop.h; if (spare < 0.05 * crop.h || !this.someone || still) return;
      const to = clamp(crop.y + (matte.box.top - 0.08) * crop.h, 0, spare);
      if (Math.abs(to - this.aim) > 0.09 * crop.h) this.aim = to;
    }
    follow(dt) { const { crop } = this, d = this.aim - crop.y; if (Math.abs(d) < 1) return; crop.y += d * Math.min(1, dt * 5); if (Math.abs(this.aim - crop.y) < 1) crop.y = this.aim; this.room.forget(); }
    get aspect() { return this.frame.w / this.frame.h; }
    get someone() { return this.matte.ready && this.matte.area > 0.015; }

    // need: { matte, cut, eyes, look }: what the drawing wants to know about you. always: a
    // friend watches, so your outline is needed all the time, but nothing stands on the picture.
    // Returns false as long as there is no picture.
    step(now, need) {
      const { video, vision, world } = this, fresh = !!this.stream && video.readyState >= 2 && video.currentTime !== this.seenTime;
      if (fresh) { this.seenTime = video.currentTime; this.follow(Math.min(0.2, (now - (this.grabbedAt || now)) / 1000)); this.grabbedAt = now; this.grab(); }
      world.fresh = false; if (this.seenTime < 0) return false;
      if (vision.ready) this.sense(now, fresh, need);
      return true;
    }
    sense(now, fresh, need) {
      const { vision, world, matte, small, frame, room, aspect } = this;
      // Hands: as often as the device allows without starving the animation.
      if (fresh && now - this.handsAt >= Math.max(30, vision.cost.hands * 1.5)) {
        const dt = this.handsRan ? Math.min(0.36, (now - this.handsRan) / 1000) : 0.03; this.handsRan = now;
        const seen = this.tracker.update(this.findHands(now), aspect, now);
        this.hands = seen.hands; this.onHands(seen, dt); this.handsAt = performance.now();
      }
      if (!need.eyes || !vision.faceModel) world.eyes = null; else if (fresh) world.eyes = vision.eyes(frame.c);

      // The person: every frame while an effect needs them, otherwise now and then to learn
      // the room. The room is only learned while the hands are known exactly, or a raised
      // hand would be taken for a part of the wall.
      const all = need.matte || need.cut, sure = now - this.handsRan < 100; this.traced = false;
      if (fresh && (all || (need.always && now - this.peopleAt > vision.cost.people * 2.5) || (sure && now - this.peopleAt > Math.max(260, vision.cost.people * 6)))) {
        this.peopleAt = now; this.traced = true;
        small.x.drawImage(frame.c, 0, 0, small.c.width, small.c.height);
        const known = now - this.handsRan < Math.max(200, vision.cost.hands * 2.2) ? this.hands : [];
        matte.update(vision.people(small.c, frame.c), small.w, small.h, known, aspect, all ? room.bare(small, matte) : null); this.look(all);
        if (sure && !all && now - this.learnedAt > 250) { this.learnedAt = now; room.learn(frame.c, matte); }
        if (need.cut) { this.cut = this.cutout.render(frame.c, matte, need.look); world.fresh = true; }
      }
      world.person = need.cut && this.someone ? this.cut : null;
    }

    // The tracker sometimes takes a cheek, a chin or a fold in a shirt for a hand, and is as
    // sure of it as of a real one. From closer up it knows better. So a hand that turns up
    // gets a second look before it counts, and one in front of your face another every half
    // second. On a slow device only the ones in front of your face are checked.
    realHands(raws, now) {
      const { vision, matte, frame, aspect } = this; if (!vision.canCheck) return raws;
      const { mouth: m, box } = matte, all = raws.map(raw => readHand(raw, aspect));
      this.trusted = this.trusted.filter(k => now - k.at < (this.round - k.round < 2 ? 1500 : 400)); this.doubted = this.doubted.filter(k => now - k.at < 600);
      return raws.filter((raw, i) => {
        const h = all[i], near = (list, r) => list.find(k => dist(k.palm, h.palm) < r * h.size), k = near(this.trusted, 1.2), d = near(this.doubted, 0.8), { round } = this;
        const onFace = m && h.palm.y > box.top && h.palm.y < m.y + 0.72 * m.head && Math.abs(h.palm.x - m.x * aspect) < 0.8 * m.head;
        // Hands that touch hide each other, and then a second look says little.
        const alone = !all.some(o => o !== h && dist(o.palm, h.palm) < 2.4 * h.size);
        if (k) { k.palm = h.palm; k.at = now; k.round = round; if (!onFace || !alone || now - k.sure < Math.max(500, vision.cost.close * 8)) return true; }
        else if (!onFace && vision.cost.close > 60) { this.trusted.push({ palm: h.palm, at: now, round, sure: -1e9 }); return true; }
        else if (d && now - d.at < Math.max(Math.min(250, 60 * d.times), vision.cost.close * 4)) return false; // look again soon, then less and less often
        if (vision.closer(frame.c, { ...h.palm, side: 4.4 * h.size }).some(q => dist(readHand(q, aspect).palm, h.palm) < (alone ? 0.6 : 1.2) * h.size)) {
          if (k) k.sure = now; else this.trusted.push({ palm: h.palm, at: now, round, sure: now });
          this.doubted = this.doubted.filter(o => o !== d);
          return true;
        }
        if (k && now - k.sure < Math.max(900, vision.cost.close * 14)) return true; // one bad look is no proof
        this.trusted = this.trusted.filter(o => o !== k);
        if (d) Object.assign(d, { palm: h.palm, at: now, times: d.times + 1 }); else this.doubted.push({ palm: h.palm, at: now, times: 1 });
        return false;
      });
    }
    findHands(now) {
      this.round++;
      const raws = this.vision.hands(this.frame.c), kept = this.realHands(raws, now);
      if (raws.length === 2 && kept.length < 2 && now - this.letGoAt > 300) { this.letGoAt = now; this.vision.letGo(); }
      return this.pushed(kept, now) || this.lookCloser(kept, now);
    }
    // A fist pushed at the camera grows so fast that the tracker loses it. Look for it where
    // it just was, in two cuts large enough for a fist twice the size.
    pushed(raws, now) {
      const { vision, aspect } = this, hands = raws.map(r => readHand(r, aspect)), fist = hands.find(h => h.pose === 'fist');
      if (fist) { this.fist = { palm: fist.palm, size: fist.size, at: now }; return null; }
      if (raws.length || !this.fist || now - this.fist.at > 420 || vision.cost.close > 90) return null;
      const look = side => this.realHands(vision.closer(this.frame.c, { ...this.fist.palm, side: side * this.fist.size }), now), wide = look(9); if (wide.length) return wide.slice(0, 1);
      const near = vision.cost.close < 45 ? look(6.4) : []; return near.length ? near.slice(0, 1) : null;
    }
    // When a hand seems to be missing, look again from closer up: around the hand that was
    // found, or in front of the chest when there was none. That is slow, so it is left out for
    // signs that need no second hand, and every miss makes the next look wait longer. On a
    // phone the other hand is probably holding it.
    lookCloser(raws, now) {
      const { vision, matte, aspect } = this;
      if (raws.length === 2 || !matte.box) { this.misses = 0; return raws; }
      const one = raws.length ? readHand(raws[0], aspect) : null, what = one ? 'one' : 'none';
      if (what !== this.missing) { this.missing = what; this.misses = 0; }
      if (one && ['open', 'horns', 'three', 'ring', 'thumb'].includes(one.pose)) return raws;
      const wait = one ? 90 * 2 ** Math.min(this.misses + (touch ? 2 : 0), 3) : now < this.closeUntil ? 90 : Math.min(1000, 350 * 2 ** this.misses);
      if (now - this.closeAt < Math.max(wait, vision.cost.close * 3)) return raws;
      this.closeAt = now;
      const more = this.realHands(vision.closer(this.frame.c, one ? { ...one.palm, side: 4.4 * one.size } : { x: matte.box.cx * aspect, y: matte.mouth.y + 0.36, side: 0.9 }), now);
      if (more.length <= raws.length) { this.misses++; return raws; }
      this.misses = 0; this.closeUntil = now + 1200;
      return more;
    }

    // The outline only gives a rough idea of where a mouth is. One look at the face tells how
    // far off it is.
    lips() {
      const { matte: { mouth: m }, vision, frame, aspect } = this;
      try { const at = m && vision.faceModel && vision.eyes(frame.c); if (at) { const x = at.mouth.x / aspect - m.x, y = at.mouth.y - m.y; if (Math.hypot(x * aspect, y) < 0.6 * m.head) return { x, y }; } } catch (e) { console.warn(e); }
      return { x: 0, y: 0 };
    }
  }
  NJ.camera = { Camera, touch };
})(window);

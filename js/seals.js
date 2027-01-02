/*
 * seals.js: turns hand landmarks into hand seals.
 *
 * No DOM and no MediaPipe in here, just geometry, so it can be tested in Node.
 * Every coordinate is in mirrored "display" space: the user's right hand is on
 * the right of the screen. Lengths are fractions of the frame height.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});

  const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]; // knuckle, middle joint, tip
  const PALM = [0, 5, 9, 13, 17];

  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const unit = (x, y) => { const l = Math.hypot(x, y) || 1e-6; return { x: x / l, y: y / l }; };
  const angleBetween = (a, b) => Math.acos(clamp(a.x * b.x + a.y * b.y, -1, 1)) * 180 / Math.PI;

  /* ------------------------------------------------------------------ *
   *  One hand
   * ------------------------------------------------------------------ */

  // raw: { lm, world, side, score }, where lm is 21 normalised points and side is 'L' | 'R'.
  function readHand(raw, aspect) {
    const p = raw.lm.map(q => ({ x: q.x * aspect, y: q.y, z: (q.z || 0) * aspect }));
    const w = raw.world && raw.world.length === 21 ? raw.world : p;

    // How far each fingertip reaches past its middle joint, seen from the wrist.
    // Joint angles are unreliable when the back of the hand faces the camera;
    // this ratio is not. Extended is above 1.2, curled is below 0.9.
    const reach = FINGERS.map(([, pip, tip]) =>
      (dist(p[tip], p[0]) / (dist(p[pip], p[0]) || 1e-6) +
       dist3(w[tip], w[0]) / (dist3(w[pip], w[0]) || 1e-6)) / 2);

    // Palm length collapses when the hand tilts at the camera, so take palm width too.
    const size = Math.max(dist(p[0], p[9]), 1.3 * dist(p[5], p[17]), 1e-4);

    const palm = { x: 0, y: 0 };
    PALM.forEach(i => { palm.x += p[i].x / PALM.length; palm.y += p[i].y / PALM.length; });

    // 0 = palm edge-on, about 0.6 and up = palm (or back of hand) flat to the camera.
    const facing = Math.abs((p[5].x - p[0].x) * (p[17].y - p[0].y) -
                            (p[5].y - p[0].y) * (p[17].x - p[0].x)) / (size * size);

    // How far the hand leans: 0 = upright, 90 = sideways, 180 = hanging down.
    const lean = angleBetween(unit(p[9].x - p[0].x, p[9].y - p[0].y), { x: 0, y: -1 });

    const [i, m, r, k] = reach;
    // These fingers are up, and clearly higher than the others.
    const only = (up, down, gap) => Math.min(...up) > 1.15 && Math.min(...up) - Math.max(...down) > gap;
    let pose = 'none';
    const apart = dist(p[4], p[8]) / size;
    if ((apart < 0.36 && only([m, r, k], [i], 0.08)) || (apart < 0.46 && facing > 0.25 && only([m, r, k], [i], 0.16))) pose = 'ring'; // thumb and index meet, or nearly
    else if (Math.min(i, m, r, k) > 1.17) pose = 'open';
    else if (only([i, m, r], [k], 0.12)) pose = 'three';
    else if (only([i, k], [m, r], 0.16)) pose = 'horns';
    else if (only([i, m], [r, k], 0.12)) pose = 'two';
    else if (only([i], [m, r, k], 0.16)) pose = 'one';
    else if (k > 1.08 && k - Math.max(i, m, r) > 0.15 && dist(p[4], p[10]) > 0.55 * size && dist(p[4], p[17]) > 0.75 * size && dist(p[4], p[20]) > 1.2 * size) pose = 'call'; // thumb and little finger stick out, far apart
    else if (only([k], [i, m, r], 0.3) && lean < 35) pose = 'horns'; // the tracker often drops the index finger
    else if (Math.max(i, m, r, k) < 1.12 && thumbUp(p, size)) pose = 'thumb';
    else if (Math.max(i, m, r, k) < 1.12 && thumbDown(p, size)) pose = 'down';
    else if (Math.max(i, m, r, k) < 0.98) pose = 'fist';

    const knuckle = pose === 'two' ? mid(p[5], p[9]) : p[5];
    const tip = pose === 'two' ? mid(p[8], p[12]) : p[8];
    return {
      side: raw.side, score: raw.score, p, size, palm, facing, lean, reach, pose, knuckle, tip,
      // From the wrist, not the knuckle: where fingers overlap the joints get mixed
      // up, but this long line still points the right way.
      dir: unit(tip.x - p[0].x, tip.y - p[0].y),
      // Ring and little finger folded right into the palm, or half open because they
      // are laced into the other hand, as in the clasped Tiger seal.
      tucked: Math.max(r, k) < 0.97, laced: Math.max(r, k) > 1
    };
  }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  // The thumb stands straight up and is the highest part of the hand by far.
  const thumbUp = (p, size) => angleBetween(unit(p[4].x - p[2].x, p[4].y - p[2].y), { x: 0, y: -1 }) < 40 &&
    Math.min(...p.slice(5).map(q => q.y)) - p[4].y > 0.22 * size;
  // And the other way round.
  const thumbDown = (p, size) => angleBetween(unit(p[4].x - p[2].x, p[4].y - p[2].y), { x: 0, y: 1 }) < 55 &&
    p[4].y - Math.max(...p.slice(5).map(q => q.y)) > 0.22 * size;

  /* ------------------------------------------------------------------ *
   *  Hands over time
   * ------------------------------------------------------------------ */

  // MediaPipe often loses one hand when two hands touch, and swaps left/right
  // labels while they overlap. The tracker keeps identities steady and remembers
  // how the hands were touching when one of them disappeared.
  class HandTracker {
    constructor() { this.reset(); }
    reset() { this.tracks = []; this.merged = null; this.mergedAt = 0; this.seenAt = 0; this.crossed = this.tips = false; this.twinsAt = 0; }

    // Returns { hands, merged }, where merged is null, 'together', 'crossed' or 'tips'.
    update(raws, aspect, now) {
      const before = this.tracks.filter(t => now - t.at < 260);
      let seen = raws.map(r => readHand(r, aspect));
      // While a hand moves fast, the model can report it twice for a moment. Two fingers up
      // would then pass for two hands held together.
      if (seen.length === 2 && before.length < 2 && twice(...seen)) {
        this.twinsAt = this.twinsAt || now;
        if (now - this.twinsAt < 200) seen = [seen[0].score >= seen[1].score ? seen[0] : seen[1]];
      } else this.twinsAt = 0;

      const pairs = [];
      for (const h of seen) for (const t of this.tracks) {
        const d = dist(h.palm, t.hand.palm) / h.size + (h.side === t.hand.side ? 0 : 0.8);
        if (d < 3) pairs.push({ h, t, d });
      }
      pairs.sort((a, b) => a.d - b.d);

      const next = [], usedH = new Set(), usedT = new Set();
      for (const { h, t } of pairs) {
        if (usedH.has(h) || usedT.has(t)) continue;
        usedH.add(h); usedT.add(t);
        t.votes.L *= 0.92; t.votes.R *= 0.92; t.votes[h.side] += h.score;
        t.hand = h; t.at = now; next.push(t);
      }
      for (const h of seen) if (!usedH.has(h)) {
        next.push({ hand: h, at: now, votes: { L: h.side === 'L' ? h.score : 0, R: h.side === 'R' ? h.score : 0 } });
      }

      if (seen.length === 2) {
        this.merged = null;
        this.tips = isTips(seen[0], seen[1]);
        this.crossed = isCross(seen[0], seen[1]);
      } else if (seen.length === 1 && before.length === 2 && (this.tips || touching(before[0].hand, before[1].hand))) {
        this.merged = this.tips ? 'tips' : this.crossed ? 'crossed' : 'together';
        this.mergedAt = now;
      } else if (now - this.seenAt > 300 || now - this.mergedAt > (this.merged === 'together' && seen.length && !raised(seen[0]) ? 700 : 6000)) {
        this.merged = null;
      }
      if (seen.length) this.seenAt = now;

      // A track survives a few missed frames, so a hand keeps its side when it returns.
      for (const t of this.tracks) if (!usedT.has(t) && now - t.at < 260 && next.length < 2) next.push(t);
      this.tracks = next.slice(0, 2);

      const side = t => (t.votes.R >= t.votes.L ? 'R' : 'L');
      const live = this.tracks.filter(t => t.at === now);
      if (live.length === 2 && side(live[0]) === side(live[1])) {
        const [a, b] = live.sort((u, v) => u.hand.palm.x - v.hand.palm.x);
        a.hand.side = 'L'; b.hand.side = 'R';
      } else live.forEach(t => { t.hand.side = side(t); });
      return { hands: live.map(t => t.hand), merged: this.merged };
    }
  }
  const touching = (a, b) => dist(a.palm, b.palm) < 1.05 * (a.size + b.size);
  const twice = (a, b) => a.side === b.side && dist(a.palm, b.palm) < 0.42 * (a.size + b.size);

  /* ------------------------------------------------------------------ *
   *  Built-in seals (no training needed)
   * ------------------------------------------------------------------ */

  function segmentGap(a1, a2, b1, b2) {
    const cross = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
    if (cross(a1, a2, b1) * cross(a1, a2, b2) < 0 && cross(b1, b2, a1) * cross(b1, b2, a2) < 0) return 0;
    const toSeg = (p, a, b) => {
      const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1e-9;
      const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l);
      return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
    };
    return Math.min(toSeg(a1, b1, b2), toSeg(a2, b1, b2), toSeg(b1, a1, a2), toSeg(b2, a1, a2));
  }

  const raised = h => h.pose === 'two' || h.pose === 'one';
  const tilt = h => angleBetween(h.dir, { x: 0, y: -1 }); // 0 = fingers straight up, 90 = sideways
  const pointsUp = h => tilt(h) < 40;
  const pointsSideways = h => tilt(h) > 58 && tilt(h) < 122;

  // Which way the first two fingers lean: 0 = up, 90 = to the right, -90 = to the left.
  const slant = h => { const tip = mid(h.p[8], h.p[12]); return Math.atan2(tip.x - h.p[0].x, h.p[0].y - tip.y) * 180 / Math.PI; };

  // Two hands apart, two fingers each, leaning in like a roof until the tips meet: the fire
  // sign. In the clone seal the fingers also touch, but there one hand points up and the
  // other sideways, or they pass each other and cross further down.
  function isTips(a, b) {
    const [l, r] = a.palm.x < b.palm.x ? [a, b] : [b, a], s = (l.size + r.size) / 2, lean = [slant(l), -slant(r)];
    // Hands cut off by the edge of the picture often read as open. That is fine as long as
    // they lean in this much: two open palms never do.
    const fingers = h => raised(h) || (Math.min(...lean) > 30 && Math.min(h.reach[0], h.reach[1]) > 1.15);
    if (!fingers(l) || !fingers(r) || Math.min(...lean) < 12 || Math.max(...lean) > 115 || Math.abs(lean[0] - lean[1]) > 45) return false;
    const ends = h => (h.pose === 'one' ? [h.p[5], h.p[8]] : [mid(h.p[5], h.p[9]), mid(h.p[8], h.p[12])]), [lk, lt] = ends(l), [rk, rt] = ends(r);
    const tips = dist(lt, rt) / s;
    return tips < 1.6 && tips < dist(lk, rk) / s - 0.35 && (lt.x - rt.x) / s < 0.3;
  }

  // Two raised hands whose fingers cross: the clone seal.
  function isCross(a, b) {
    if (!raised(a) || !raised(b) || isTips(a, b)) return false;
    const angle = angleBetween(a.dir, b.dir);
    return angle > 45 && angle < 135 && segmentGap(a.knuckle, a.tip, b.knuckle, b.tip) < 0.3 * (a.size + b.size);
  }

  // What one hand asks for on its own. Every jutsu can be cast this way, because the
  // other hand may be holding the phone.
  function sign(h) {
    if (h.pose === 'two') return pointsSideways(h) ? 'clone' : pointsUp(h) && h.tucked ? 'teleport' : null;
    if (h.pose === 'one') return pointsUp(h) && h.facing > 0.3 ? 'fire' : null; // edge-on, it is a finger on the lips
    if (h.pose === 'three') return pointsUp(h) ? 'dragon' : null;
    if (h.pose === 'ring') return h.lean < 70 ? 'sharingan' : null;
    if (h.pose === 'call') return h.lean < 100 ? 'toad' : null;
    if (h.pose === 'thumb') return 'swap';
    if (h.pose === 'down') return 'wall';
    if (h.pose === 'fist') return h.facing > 0.4 && h.lean < 45 ? 'gather' : null;
    return null;
  }
  // Powers that sit in the hand for as long as it keeps the shape. An open hand seen
  // edge-on is a clap, and one that hangs down is only resting.
  const power = h => (h.lean > 115 ? null : h.pose === 'open' && h.facing > 0.36 ? 'rasengan' : h.pose === 'horns' ? 'chidori' : null);

  // Returns { seal, signs: { L, R }, palms: { L, R } }. seal is a jutsu that both hands make
  // together, signs are what each hand makes by itself, and a palm is a hand with its
  // `power`. All of them may be null.
  function readSeal(hands, merged) {
    const out = { seal: null, signs: { L: null, R: null }, palms: { L: null, R: null } };
    const [a, b] = hands;
    const hold = h => { h.power = power(h); if (h.power) out.palms[h.side] = h; };

    if (hands.length === 2) {
      const s = (a.size + b.size) / 2;
      const apart = dist(a.palm, b.palm) / s;
      if (isTips(a, b)) { out.seal = 'fire'; return out; }
      if (isCross(a, b)) out.seal = 'clone';
      else if (raised(a) && raised(b) && angleBetween(a.dir, b.dir) < 38 && pointsUp(a) && pointsUp(b) && apart < 2.8) out.seal = 'fire';
      else if (a.pose === 'two' && b.pose === 'two') out.seal = null; // on the way to one of those
      else if (apart > 2.4) {
        // A fist is also what a resting hand looks like, so any other sign beats it.
        const signs = hands.map(sign), busy = signs.some(n => n && n !== 'gather') || hands.some(power);
        hands.forEach((h, i) => { if (signs[i] !== 'gather' || !busy) out.signs[h.side] = signs[i]; });
      }
      if (apart > 1.7) hands.forEach(hold);
    } else if (hands.length === 1) {
      // Hands that touch often merge into one. Two fingers held flat across the chest
      // are the clone seal even when the upright hand behind them was missed.
      if (merged) {
        if (merged === 'tips') out.seal = a.reach[0] > 1.1 && Math.abs(slant(a)) > 12 && Math.abs(slant(a)) < 115 ? 'fire' : null;
        else if (raised(a) && merged === 'crossed') out.seal = 'clone';
        else if (raised(a)) out.seal = pointsSideways(a) && a.pose === 'two' ? 'clone' : pointsUp(a) ? 'fire' : null;
      } else {
        if (a.pose === 'two' && a.laced && pointsUp(a)) out.seal = 'fire'; else out.signs[a.side] = sign(a);
        hold(a);
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   *  Holding a seal charges it, then casts once
   * ------------------------------------------------------------------ */
  class SealHold {
    // keeps: signs that are not cast, but stay full for as long as they are held.
    constructor(times, keeps = []) { this.times = times; this.keeps = keeps; this.reset(); }
    reset() { this.seal = null; this.charge = 0; this.spent = null; this.quiet = 0; this.gap = 0; }

    // Returns the seal on the one update where it finishes charging, otherwise null.
    update(seal, dt) {
      if (this.spent) {
        this.quiet = seal === this.spent ? 0 : this.quiet + dt;
        if (this.quiet > 0.35) this.spent = null;
      }
      if (seal && seal === this.spent) { this.charge = 0; this.seal = null; return null; }

      if (seal && (seal === this.seal || !this.seal)) {
        this.seal = seal;
        this.gap = 0;
        this.charge += dt / (this.times[seal] || this.times.default);
      } else if (this.seal) {
        // Tracking flickers: a few missing frames only pause the charge.
        this.gap += dt;
        if (this.gap > 0.12) this.charge -= dt / (seal ? 0.12 : 0.3);
        if (this.charge <= 0) { this.charge = 0; this.seal = null; }
      }
      if (this.charge >= 1 && this.keeps.includes(this.seal)) { this.charge = 1; return null; }
      if (this.charge >= 1) {
        const done = this.seal;
        this.spent = done; this.quiet = 0; this.charge = 0; this.seal = null;
        return done;
      }
      return null;
    }
  }

  /* ------------------------------------------------------------------ *
   *  A fist pushed at the camera grows, and fast
   * ------------------------------------------------------------------ */
  class Punch {
    constructor() { this.reset(); }
    reset() { this.was = []; this.peak = 0; this.at = 0; this.seen = 0; }

    // hand: what readHand gave, or null. now in ms. Returns true once for every punch.
    update(hand, now) {
      if (!hand) { if (this.landed(now)) return true; if (now - this.seen > 250) this.was = []; return false; }
      this.seen = now; const fist = hand.pose === 'fist', { size } = hand;
      if (this.peak) { // wait until it is pulled back, or has rested for a while
        this.peak = Math.max(this.peak, size); if (size > this.peak * 0.86 && now - this.at < 900) return false;
        this.peak = 0; this.was = [];
      }
      // Up close the knuckles hide the fingers, so the end of a punch may look like anything
      // but fingers that are clearly up.
      if (!fist && hand.pose !== 'none' && hand.pose !== 'thumb' && hand.pose !== 'down') { const hit = this.landed(now); this.was = []; return hit; }
      this.was = this.was.filter(s => now - s.t < 420);
      const low = this.was.length > 1 ? Math.min(...this.was.map(s => s.size)) : Infinity;
      if (fist) this.was.push({ t: now, size });
      if (size < low * 1.32) return false;
      this.peak = size; this.at = now; this.was = []; return true;
    }

    // Right in front of the camera a fist is often too close to be recognised. One that was
    // coming fast, and is gone or looks like another sign now, has landed.
    landed(now) {
      const last = this.was[this.was.length - 1]; if (!last || this.peak || now - last.t > 260) return false;
      const from = this.was.filter(s => last.t - s.t < 200).reduce((a, s) => (s.size < a.size ? s : a), last), grown = last.size / from.size - 1;
      if (grown < 0.1 || grown < (last.t - from.t) * 0.0009) return false;
      this.peak = last.size; this.at = now; this.was = []; return true;
    }
  }

  NJ.seals = { Punch, readHand, readSeal, sign, power, isTips, HandTracker, SealHold, clamp, dist };
  if (typeof module !== 'undefined' && module.exports) module.exports = NJ.seals;
})(typeof window !== 'undefined' ? window : globalThis);

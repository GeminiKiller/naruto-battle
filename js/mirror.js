/*
 * mirror.js: one fight on two devices. No camera, no drawing, no connection.
 *
 * One device is the judge: it runs rules.js for both players and sends what it sees with
 * pack(). The other one holds a Mirror. It looks like a Fight, but decides nothing: it
 * repeats what the judge said, with the sides swapped, because everyone is fighter 0 on
 * their own screen.
 *
 * Whatever arrives comes from somebody else's browser, so clean() lets nothing through
 * that the game does not know.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { Fight, JUTSU, income } = NJ.rules;

  const TIMERS = ['guards', 'swap', 'gone', 'behind', 'eyes', 'cloak', 'wall', 'toad', 'burn'], PHASES = ['ready', 'fight', 'pause', 'done'];
  const num = (v, lo, hi, or = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
  const jutsu = n => typeof n === 'string' && Object.prototype.hasOwnProperty.call(JUTSU, n), attack = n => jutsu(n) && !!JUTSU[n].hurt, signed = n => jutsu(n) && !JUTSU[n].of && n !== 'shuriken';
  const short = v => Math.round(v * 1000) / 1000;
  const swap = who => (who === 0 ? 1 : who === 1 ? 0 : null), HANDS = ['L', 'R'], other = hand => (hand === 'L' ? 'R' : 'L'); // they face you: left is right

  // What the judge sends: the state of the fight, and what happened since the last time.
  function pack(fight, events = []) {
    return {
      k: 'fight', phase: fight.phase, t: short(fight.t), left: short(fight.left), round: fight.round, wins: [...fight.wins],
      fighters: fight.fighters.map(f => ({ health: f.health, chakra: short(f.chakra), cloaked: f.cloaked, gather: f.gather, signs: Object.fromEntries(HANDS.map(h => [h, f.signs[h] && { name: f.signs[h].name, charge: short(f.signs[h].charge) }])), wait: Object.fromEntries(Object.entries(f.wait).filter(([, v]) => v > 0).map(([n, v]) => [n, short(v)])), ...Object.fromEntries(TIMERS.map(k => [k, short(f[k])])) })),
      shots: fight.shots.map(s => ({ id: s.id, who: s.who, name: s.name, hand: s.hand, t: short(s.t), wind: s.wind, fly: s.fly, p: short(s.p), behind: s.behind, won: !!s.won })),
      events
    };
  }

  const sign = s => (s && signed(s.name) ? { name: s.name, charge: num(s.charge, 0, 1) } : null);
  function shot(s) {
    if (!s || !attack(s.name) || swap(s.who) === null) return null;
    return { id: num(s.id, 0, 1e9), who: swap(s.who), name: s.name, hand: other(s.hand), t: num(s.t, 0, 9), wind: num(s.wind, 0, 3), fly: num(s.fly, 0.1, 5, 1), p: num(s.p, 0, 1), behind: !!s.behind, won: !!s.won };
  }
  const wins = w => (Array.isArray(w) ? [num(w[1], 0, 9), num(w[0], 0, 9)] : [0, 0]);

  // Every kind of event, and what may be in it.
  const EVENTS = {
    ready: e => ({ round: num(e.round, 1, 99) }),
    fight: () => ({}),
    cast: e => (jutsu(e.name) ? { name: e.name, hand: other(e.hand), ...(attack(e.name) ? { id: num(e.id, 0, 1e9), behind: !!e.behind } : {}) } : null),
    refused: e => (jutsu(e.name) && ['wait', 'chakra', 'health'].includes(e.why) ? { name: e.name, why: e.why } : null),
    ends: e => (TIMERS.includes(e.what) ? { what: e.what } : null),
    fuse: e => (attack(e.name) && JUTSU[e.name].of && Array.isArray(e.ids) ? { name: e.name, id: num(e.id, 0, 1e9), ids: e.ids.slice(0, 2).map(i => num(i, 0, 1e9)) } : null),
    swallow: e => (attack(e.name) ? { name: e.name, id: num(e.id, 0, 1e9), back: num(e.back, 0, 1e9) } : null),
    beats: e => (attack(e.name) && attack(e.other) ? { name: e.name, other: e.other, id: num(e.id, 0, 1e9), lost: num(e.lost, 0, 1e9) } : null),
    clash: e => (Array.isArray(e.ids) && Array.isArray(e.names) && e.names.length === 2 && e.names.every(attack) ? { ids: [num(e.ids[0], 0, 1e9), num(e.ids[1], 0, 1e9)], names: [...e.names] } : null),
    dodge: e => (attack(e.name) ? { name: e.name, id: num(e.id, 0, 1e9), behind: !!e.behind, how: e.how === 'swap' ? 'swap' : 'teleport' } : null),
    block: e => (attack(e.name) ? { name: e.name, id: num(e.id, 0, 1e9), behind: !!e.behind } : null),
    guard: e => (attack(e.name) ? { name: e.name, id: num(e.id, 0, 1e9), left: num(e.left, 0, 2) } : null),
    hit: e => (attack(e.name) ? { name: e.name, id: num(e.id, 0, 1e9), hurt: num(e.hurt, 0, 100), strong: !!e.strong, behind: !!e.behind, broke: ['wall', 'toad'].includes(e.broke) ? e.broke : '', open: !!e.open } : null),
    round: e => ({ winner: swap(e.winner), why: e.why === 'out' ? 'out' : 'time', wins: wins(e.wins) }),
    match: e => ({ winner: swap(e.winner), wins: wins(e.wins) })
  };
  const SIDED = ['cast', 'fuse', 'refused', 'ends', 'beats', 'dodge', 'block', 'guard', 'swallow', 'hit'];
  function event(e) {
    if (!e || typeof e.type !== 'string' || !Object.prototype.hasOwnProperty.call(EVENTS, e.type)) return null;
    const more = EVENTS[e.type](e), who = swap(e.who); if (!more || (SIDED.includes(e.type) && who === null)) return null;
    return { type: e.type, ...(who === null ? {} : { who }), ...more };
  }

  // Turns a message into a fight seen from the other side, or null if it makes no sense.
  function clean(m) {
    if (!m || !PHASES.includes(m.phase) || !Array.isArray(m.fighters) || m.fighters.length !== 2 || !Array.isArray(m.shots) || !Array.isArray(m.events)) return null;
    const fighters = [m.fighters[1], m.fighters[0]].map(f => (f && typeof f === 'object' ? {
      health: num(f.health, 0, 100), chakra: num(f.chakra, 0, 100), cloaked: !!f.cloaked, gather: !!f.gather, signs: { L: sign(f.signs && f.signs.R), R: sign(f.signs && f.signs.L) },
      wait: Object.fromEntries(Object.entries(f.wait || {}).filter(([n]) => jutsu(n)).map(([n, v]) => [n, num(v, 0, 60)])), ...Object.fromEntries(TIMERS.map(k => [k, num(f[k], 0, 60)]))
    } : null));
    if (fighters.includes(null)) return null;
    return { phase: m.phase, t: num(m.t, 0, 1e4), left: num(m.left, 0, 1e4), round: num(m.round, 1, 99), wins: wins(m.wins), fighters, shots: m.shots.slice(0, 40).map(shot).filter(Boolean), events: m.events.slice(0, 60).map(event).filter(Boolean) };
  }

  class Mirror extends Fight {
    // send(message): to the judge.
    constructor(send) { super(); this.send = send; this.events = []; this.mine = { L: '', R: '' }; this.said = { L: 0, R: 0 }; this.clock = 0; }

    hear(message) {
      const m = clean(message); if (!m) return;
      const own = this.fighters[0].signs, { phase, t, left, round, wins: w } = m;
      Object.assign(this, { phase, t, left, round, wins: w, fighters: m.fighters }); this.fighters[0].signs = own; // nobody knows your hands sooner than you
      this.shots = m.shots.map(s => Object.assign(this.shots.find(o => o.id === s.id) || {}, s)); // the drawing holds on to these
      this.events.push(...m.events);
    }

    // Your hands. Sent when a sign changes, and ten times a second while it builds up.
    tell(who, hand, name, charge) {
      super.tell(who, hand, name, charge);
      const is = name || ''; if (is === this.mine[hand] && (!is || this.clock - this.said[hand] < 0.1)) return;
      this.mine[hand] = is; this.said[hand] = this.clock; this.send({ k: 'tell', hand, name: is || null, charge: short(charge || 0) });
    }
    cast(who, name, hand = 'R') {
      const why = this.blocked(who, name);
      if (why) { if (why !== 'pause' && why !== 'never' && name !== 'shuriken') this.say('refused', { who, name, why }); return why; }
      this.fighters[0].signs[hand] = null; this.mine[hand] = ''; this.send({ k: 'cast', name, hand }); return '';
    }

    // Carries on between two messages, so that nothing on the screen stands still. Whether
    // something hits or ends is not decided here: it waits right before that.
    step(dt) {
      this.clock += dt; this.t += dt; if (this.phase !== 'fight') return;
      const { rules } = this; this.left = Math.max(0, this.left - dt);
      for (const f of this.fighters) {
        f.chakra = Math.min(rules.chakra, f.chakra + income(f, rules) * dt);
        for (const n in f.wait) f.wait[n] = Math.max(0, f.wait[n] - dt);
        for (const k of TIMERS) if (k !== 'guards' && f[k] > 0) f[k] = Math.max(0.001, f[k] - dt);
      }
      for (const s of this.shots) { s.t += dt; if (s.t > s.wind) s.p = Math.min(0.97, s.p + dt / s.fly * (this.fighters[1 - s.who].eyes > 0 && !s.behind ? rules.slowed : 1)); }
    }
  }

  // The judge's side of tell and cast.
  function obey(fight, m) {
    if (!m || typeof m !== 'object') return false;
    if (m.k === 'tell') { const s = sign(m); fight.tell(1, other(m.hand), s && s.name, s ? s.charge : 0); return true; }
    if (m.k === 'cast' && jutsu(m.name)) { fight.cast(1, m.name, other(m.hand)); return true; }
    return false;
  }

  NJ.mirror = { Mirror, pack, clean, obey, num };
})(typeof window !== 'undefined' ? window : globalThis);

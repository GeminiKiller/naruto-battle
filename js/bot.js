/*
 * bot.js: the rival that plays by itself. It uses the same three calls as you do,
 * tell(), cast() and the state of the fight, and it needs time to see and to sign.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { JUTSU, ATTACKS, answerTo } = NJ.rules;

  // sign: how long it holds a sign. rest: pause between its own attacks. react: how long
  // it needs to notice yours. see: how often it notices. smart: how often it then picks
  // the attack that beats yours. tricks: how much it likes everything that is no attack.
  // twice: how often it throws two attacks at once, one with each hand.
  const LEVELS = {
    easy: { sign: 1.5, rest: [2.6, 4.2], react: [0.9, 1.5], see: 0.3, smart: 0.4, tricks: 0.4, twice: 0 },
    normal: { sign: 1, rest: [1.25, 2.5], react: [0.55, 0.95], see: 0.6, smart: 0.62, tricks: 0.8, twice: 0.14 },
    hard: { sign: 0.56, rest: [0.7, 1.6], react: [0.22, 0.45], see: 0.94, smart: 0.88, tricks: 1, twice: 0.2 }
  };

  class Bot {
    constructor(fight, who, level = 'normal', random = Math.random) { Object.assign(this, { fight, who, random, is: LEVELS[level] || level }); this.reset(); }
    reset() { this.sign = this.also = null; this.rest = this.between([0.8, 1.6]); this.seen = new Set(); this.plan = null; }
    between([a, b]) { return a + this.random() * (b - a); }
    chance(p) { return this.random() < p; }
    pick(list) { return list[Math.floor(this.random() * list.length)]; }

    step(dt) {
      const { fight, who } = this, me = fight.fighters[who];
      if (fight.phase !== 'fight') { if (this.sign || this.plan) this.reset(); fight.tell(who, 'R', null); fight.tell(who, 'L', null); return; }
      this.watch();
      if (this.plan && (this.plan.in -= dt) <= 0) { const { name } = this.plan; this.plan = null; if (!fight.blocked(who, name)) this.start(name, 0.72); }
      this.also = this.hold(this.also, 'L', dt);
      if (this.sign) {
        this.sign = this.hold(this.sign, 'R', dt);
        if (!this.sign) this.rest = this.between(this.is.rest) * (me.cloak > 0 ? 0.5 : 1);
        return;
      }
      fight.tell(who, 'R', null);
      if ((this.rest -= dt) <= 0 && !this.plan) { const name = this.want(); if (name) this.start(name); else this.rest = 0.25; if (name && JUTSU[name].hurt) this.double(name); }
    }
    // Holds a sign for a little longer, then casts it. Returns what is left of it.
    hold(sign, hand, dt) {
      const { fight, who } = this; if (!sign) { fight.tell(who, hand, null); return null; }
      sign.t += dt; const charge = sign.t / sign.takes; fight.tell(who, hand, sign.name, Math.min(1, charge)); if (charge < 1) return sign;
      if (!fight.blocked(who, sign.name)) fight.cast(who, sign.name, hand); fight.tell(who, hand, null); return null;
    }
    // A second attack from the other hand, if there is chakra for both.
    double(name) {
      const spare = this.fight.fighters[this.who].chakra - JUTSU[name].cost, all = ATTACKS.filter(n => n !== name && JUTSU[n].cost <= spare);
      if (all.length && this.chance(this.is.twice)) this.also = { name: this.pick(all), t: 0, takes: this.sign.takes * (1.05 + 0.25 * this.random()) };
    }
    // An answer is signed in more of a hurry than an attack.
    start(name, hurry = 1) { this.sign = { name, t: 0, takes: this.is.sign * hurry * (0.9 + 0.2 * this.random()) }; }

    // Your attacks: each one gets one chance to be noticed.
    watch() {
      const { fight, who } = this;
      for (const s of fight.shots) {
        if (s.who === who || this.seen.has(s.id)) continue;
        this.seen.add(s.id);
        if (!this.chance(this.is.see)) continue;
        const name = this.answer(s); if (name) this.plan = { name, in: this.between(this.is.react) };
        if (name && this.sign && this.sign.t / this.sign.takes < 0.6) this.sign = this.also = null; // drops what it was doing
      }
    }
    answer(s) {
      const can = n => !this.fight.blocked(this.who, n), best = answerTo(s.name), pair = this.fight.shots.some(o => o !== s && o.who === s.who && !o.behind && o.p < 0.7);
      if (this.fight.fighters[this.who].wall > 0.8 && !s.behind) return null; // safe behind its wall
      if (pair && !s.behind && this.chance(0.7 * this.is.tricks) && can('wall')) return 'wall'; // one answer is not enough for two
      if (!s.behind && this.chance(this.is.smart) && can(best)) return best;
      if (this.chance(0.6 * this.is.tricks)) { const safe = (s.behind ? ['swap'] : ['swap', 'wall']).filter(can); if (safe.length) return this.pick(safe); }
      const any = ATTACKS.filter(n => can(n) && JUTSU[s.name].beats !== n);
      return !s.behind && any.length ? this.pick(any) : null;
    }

    // Its own next move.
    want() {
      const { fight, who, is } = this, me = fight.fighters[who], you = fight.fighters[1 - who], can = n => !fight.blocked(who, n);
      if (can('cloak') && this.chance(0.35 + 0.5 * is.tricks)) return 'cloak';
      if (me.behind > 0) { const heavy = ['dragon', 'fire', 'rasengan', 'chidori'].find(can); if (heavy) return heavy; }
      if (this.chance(0.22 * is.tricks)) {
        const tricks = ['clone', 'teleport', 'sharingan'].filter(n => can(n) && !(n === 'clone' && me.guards) && !(n === 'teleport' && me.chakra < 56));
        if (you.guards && tricks.includes('teleport')) return 'teleport';
        if (tricks.length) return this.pick(tricks);
      }
      const all = ATTACKS.filter(can); if (!all.length) return null;
      if (me.chakra < 45 && this.chance(0.35)) return null; // saves up for something bigger
      return this.pick(all);
    }
  }

  NJ.bot = { Bot, LEVELS };
})(typeof window !== 'undefined' ? window : globalThis);

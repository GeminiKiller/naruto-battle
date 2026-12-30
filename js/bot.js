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
  const LEVELS = {
    easy: { sign: 1.5, rest: [2.6, 4.2], react: [0.9, 1.5], see: 0.3, smart: 0.4, tricks: 0.4 },
    normal: { sign: 1, rest: [1.25, 2.5], react: [0.55, 0.95], see: 0.6, smart: 0.62, tricks: 0.8 },
    hard: { sign: 0.62, rest: [0.5, 1.4], react: [0.25, 0.5], see: 0.9, smart: 0.88, tricks: 1 }
  };

  class Bot {
    constructor(fight, who, level = 'normal', random = Math.random) { Object.assign(this, { fight, who, random, is: LEVELS[level] || level }); this.reset(); }
    reset() { this.sign = null; this.rest = this.between([0.8, 1.6]); this.seen = new Set(); this.plan = null; }
    between([a, b]) { return a + this.random() * (b - a); }
    chance(p) { return this.random() < p; }
    pick(list) { return list[Math.floor(this.random() * list.length)]; }

    step(dt) {
      const { fight, who } = this, me = fight.fighters[who];
      if (fight.phase !== 'fight') { if (this.sign || this.plan) this.reset(); fight.tell(who, null); return; }
      this.watch();
      if (this.plan && (this.plan.in -= dt) <= 0) { const { name } = this.plan; this.plan = null; if (!fight.blocked(who, name)) this.start(name, 0.72); }
      if (this.sign) {
        this.sign.t += dt; const charge = this.sign.t / this.sign.takes;
        fight.tell(who, this.sign.name, Math.min(1, charge));
        if (charge >= 1) { fight.cast(who, this.sign.name); this.sign = null; this.rest = this.between(this.is.rest) * (me.cloak > 0 ? 0.5 : 1); fight.tell(who, null); }
        return;
      }
      fight.tell(who, null);
      if ((this.rest -= dt) <= 0 && !this.plan) { const name = this.want(); if (name) this.start(name); else this.rest = 0.25; }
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
        if (name && this.sign && this.sign.t / this.sign.takes < 0.6) this.sign = null; // drops what it was doing
      }
    }
    answer(s) {
      const can = n => !this.fight.blocked(this.who, n), best = answerTo(s.name);
      if (!s.behind && this.chance(this.is.smart) && can(best)) return best;
      if (this.chance(0.6 * this.is.tricks) && can('swap')) return 'swap';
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

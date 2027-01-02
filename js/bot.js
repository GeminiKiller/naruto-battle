/*
 * bot.js: the rival that plays by itself. It uses the same three calls as you do,
 * tell(), cast() and the state of the fight, and it needs time to see and to sign.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});
  const { JUTSU, ATTACKS, COMBOS, answerTo, comboOf } = NJ.rules;

  // sign: how long it holds a sign. rest: pause between its own attacks. react: how long
  // it needs to notice yours. see: how often it notices. smart: how often it then picks
  // the attack that beats yours. tricks: how much it likes everything that is no attack.
  // twice: how often it throws two attacks at once, one with each hand. star: how often it
  // fills a pause with a shuriken. focus: how often it gathers chakra when it runs low.
  const LEVELS = {
    easy: { sign: 1.5, rest: [2.6, 4.2], react: [0.9, 1.5], see: 0.3, smart: 0.4, tricks: 0.4, twice: 0, star: 0.12, focus: 0.2 },
    normal: { sign: 1, rest: [1.4, 2.8], react: [0.58, 1], see: 0.58, smart: 0.6, tricks: 0.8, twice: 0.11, star: 0.14, focus: 0.32 },
    hard: { sign: 0.8, rest: [1.25, 2.5], react: [0.4, 0.75], see: 0.78, smart: 0.74, tricks: 0.9, twice: 0.15, star: 0.16, focus: 0.36 }
  };
  // Who fights how. likes: how often it picks each attack, 1 if not listed. The rest changes
  // the level: pace for its pauses, and how much it likes each of the other things.
  const STYLES = {
    shadow: {},
    ember: { likes: { fire: 4, rasengan: 2.4, dragon: 0.4, chidori: 0.5 }, pace: 0.96, tricks: 0.5, twice: 1.9, star: 0.6, focus: 1.2, fond: ['toad'] },
    tide: { likes: { dragon: 5, rasengan: 1.4, fire: 0.5 }, pace: 0.98, tricks: 1.15, twice: 0.8, star: 0.5, focus: 1.9, fond: ['wall', 'clone', 'toad'] },
    volt: { likes: { chidori: 5, rasengan: 1.3, fire: 0.5, dragon: 0.7 }, pace: 1, tricks: 1, twice: 1, star: 1.8, focus: 0.7, fond: ['teleport', 'sharingan'] }
  };
  function styled(level, style) {
    const l = LEVELS[level] || level, s = STYLES[style] || {}, k = (v, by = 1) => Math.min(1, v * by);
    return { ...l, rest: l.rest.map(v => v * (s.pace || 1)), tricks: k(l.tricks, s.tricks), twice: k(l.twice, s.twice), star: k(l.star, s.star), focus: k(l.focus, s.focus), likes: s.likes || {}, fond: s.fond || [] };
  }

  class Bot {
    constructor(fight, who, level = 'normal', style = 'shadow', random = Math.random) { Object.assign(this, { fight, who, random, is: styled(level, style) }); this.reset(); }
    reset() { this.sign = this.also = this.calm = null; this.rest = this.between([0.8, 1.6]); this.seen = new Set(); this.plan = null; this.idle = 0; }
    between([a, b]) { return a + this.random() * (b - a); }
    chance(p) { return this.random() < p; }
    pick(list) { return list[Math.floor(this.random() * list.length)]; }
    favour(list) { let at = this.random() * list.reduce((t, n) => t + (this.is.likes[n] || 1), 0); return list.find(n => (at -= this.is.likes[n] || 1) < 0) || list[list.length - 1]; }

    step(dt) {
      const { fight, who } = this, me = fight.fighters[who];
      if (fight.phase !== 'fight') { if (this.sign || this.plan || this.calm) this.reset(); fight.tell(who, 'R', null); fight.tell(who, 'L', null); return; }
      this.watch();
      if (this.plan && (this.plan.in -= dt) <= 0) { const { name } = this.plan; this.plan = null; if (!fight.blocked(who, name)) { this.calm = null; this.start(name, 0.72); } }
      if (this.calm) return this.gather(dt);
      this.also = this.hold(this.also, 'L', dt);
      if (this.sign) {
        this.sign = this.hold(this.sign, 'R', dt);
        if (!this.sign) this.rest = this.between(this.is.rest) * (me.cloak > 0 ? 0.5 : 1);
        return;
      }
      fight.tell(who, 'R', null); this.fidget(dt);
      if ((this.rest -= dt) <= 0 && !this.plan) { const name = this.want(); if (name) this.start(name); else if (!this.calm) this.rest = 0.25; if (name && JUTSU[name].beats) this.double(name); }
    }
    // Between two attacks: a shuriken now and then, more so while you gather chakra.
    fidget(dt) {
      if ((this.idle -= dt) > 0) return; this.idle = 0.5;
      const open = this.fight.fighters[1 - this.who].gather; if (this.chance(open ? 0.35 + this.is.star : this.is.star) && !this.fight.blocked(this.who, 'shuriken')) this.fight.cast(this.who, 'shuriken', 'L');
    }
    // Stands still and gathers chakra until it has enough, or you attack.
    gather(dt) {
      const c = this.calm, me = this.fight.fighters[this.who]; c.t += dt;
      if (c.t > c.until || me.chakra > 88 || me.stun > 0) { this.calm = null; this.rest = this.between([0.2, 0.6]); this.fight.tell(this.who, 'R', null); return; }
      this.fight.tell(this.who, 'R', 'gather', Math.min(1, c.t / 0.5));
    }
    // Holds a sign for a little longer, then casts it. Returns what is left of it.
    hold(sign, hand, dt) {
      const { fight, who } = this; if (!sign) { fight.tell(who, hand, null); return null; }
      sign.t += dt; const charge = sign.t / sign.takes; fight.tell(who, hand, sign.name, Math.min(1, charge)); if (charge < 1) return sign;
      if (!fight.blocked(who, sign.name)) fight.cast(who, sign.name, hand); fight.tell(who, hand, null); return null;
    }
    // A second attack from the other hand, if there is chakra for both. Two that become a
    // power combo come first.
    double(name) {
      const spare = this.fight.fighters[this.who].chakra - JUTSU[name].cost, can = n => JUTSU[n].cost <= spare && !this.fight.blocked(this.who, n), all = ATTACKS.filter(n => n !== name && can(n)), combos = [...new Set(COMBOS.flatMap(c => JUTSU[c].of))].filter(n => comboOf(n, name) && can(n));
      if ((all.length || combos.length) && this.chance(this.is.twice)) this.also = { name: this.favour(combos.length && (!all.length || this.chance(0.7)) ? combos : all), t: 0, takes: this.sign.takes * (1.05 + 0.25 * this.random()) };
    }
    // An answer is signed in more of a hurry than an attack.
    start(name, hurry = 1) { this.sign = { name, t: 0, takes: this.is.sign * hurry * (0.9 + 0.2 * this.random()) }; }

    // Your attacks: each one gets one chance to be noticed.
    watch() {
      const { fight, who } = this;
      for (const s of fight.shots) {
        if (s.who === who || this.seen.has(s.id)) continue;
        this.seen.add(s.id);
        if (s.name === 'shuriken' || !this.chance(this.is.see)) continue;
        const name = this.answer(s); if (name) this.plan = { name, in: this.between(this.is.react) };
        if (name && this.sign && this.sign.t / this.sign.takes < 0.6) this.sign = this.also = null; // drops what it was doing
      }
    }
    answer(s) {
      const can = n => !this.fight.blocked(this.who, n), best = answerTo(s.name), pair = this.fight.shots.some(o => o !== s && o.who === s.who && o.name !== 'shuriken' && !o.behind && o.p < 0.7);
      if (JUTSU[s.name].of) return this.chance(0.35 + 0.6 * this.is.smart * this.is.tricks) ? ['swap', 'wall'].find(n => can(n) && !(n === 'wall' && (s.behind || JUTSU[s.name].cuts))) || null : null; // nothing stops a power combo
      const { wall, toad } = this.fight.fighters[this.who]; if (Math.max(wall, toad) > 0.8 && !s.behind) return null; // safe already
      if (pair && !s.behind && this.chance(0.7 * this.is.tricks) && can('wall')) return 'wall'; // one answer is not enough for two
      if (!s.behind && this.chance(this.is.smart) && can(best)) return best;
      if (this.chance(0.6 * this.is.tricks)) { const safe = (s.behind ? ['swap'] : ['swap', 'wall', 'toad']).filter(can); const fond = safe.filter(n => this.is.fond.includes(n)); if (safe.length) return this.pick(fond.length && this.chance(0.6) ? fond : safe); }
      const any = ATTACKS.filter(n => can(n) && JUTSU[s.name].beats !== n);
      return !s.behind && any.length ? this.favour(any) : null;
    }

    // Its own next move.
    want() {
      const { fight, who, is } = this, me = fight.fighters[who], you = fight.fighters[1 - who], can = n => !fight.blocked(who, n), coming = fight.shots.some(s => s.who !== who && s.name !== 'shuriken');
      if (can('cloak') && this.chance(0.35 + 0.5 * is.tricks)) return 'cloak';
      if (me.behind > 0) { const heavy = ['dragon', 'fire', 'rasengan', 'chidori'].find(can); if (heavy) return heavy; }
      if (me.chakra < 48 && !coming && this.chance(is.focus)) { this.calm = { t: 0, until: this.between([1.2, 2.6]) }; return null; }
      if (this.chance(0.22 * is.tricks)) {
        const tricks = ['clone', 'teleport', 'sharingan', ...['wall', 'toad'].filter(n => is.fond.includes(n))].filter(n => can(n) && !(n === 'clone' && me.guards) && !(n === 'teleport' && me.chakra < 56)), fond = tricks.filter(n => is.fond.includes(n));
        if (you.guards && tricks.includes('teleport')) return 'teleport';
        if (tricks.length) return this.pick(fond.length && this.chance(0.7) ? fond : tricks);
      }
      const all = ATTACKS.filter(can); if (!all.length) return null;
      if (me.chakra < 45 && this.chance(0.35)) return null; // saves up for something bigger
      return this.favour(all);
    }
  }

  NJ.bot = { Bot, LEVELS, STYLES };
})(typeof window !== 'undefined' ? window : globalThis);

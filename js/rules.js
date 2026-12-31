/*
 * rules.js: the fight itself. No camera, no drawing, no clock of its own.
 *
 * Feed it with tell(), cast() and step(seconds), and read what happened from take(),
 * a list of events. Because nothing else decides anything, one player's device can run
 * this file for both sides of an online fight.
 *
 * Fighters are 0 and 1. An attack first builds up beside its caster (wind), then flies
 * (fly). Both are in seconds.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});

  const JUTSU = {
    chidori: { cost: 20, hurt: 13, wind: 0.35, fly: 0.85, beats: 'dragon' },
    rasengan: { cost: 24, hurt: 16, wind: 0.4, fly: 0.95, beats: 'chidori' },
    fire: { cost: 30, hurt: 20, wind: 0.5, fly: 1.1, beats: 'rasengan' },
    dragon: { cost: 42, hurt: 28, wind: 0.95, fly: 1.1, beats: 'fire' },
    swap: { cost: 18, wait: 4, lasts: 1 },          // whatever lands meanwhile hits a log
    wall: { cost: 24, wait: 7, lasts: 3 },          // stops whatever comes from the front
    clone: { cost: 32, wait: 9, guards: 2 },        // hits that land on a clone instead
    teleport: { cost: 26, wait: 9, lasts: 4.5 },    // the next attack in this time comes from behind
    sharingan: { cost: 22, wait: 15, lasts: 8 },    // attacks at you are slower, signs are seen early
    cloak: { cost: 0, below: 35, lasts: 8 }         // once a round, at low health
  };
  const ATTACKS = Object.keys(JUTSU).filter(n => JUTSU[n].hurt);
  const RULES = { health: 100, chakra: 100, start: 60, regen: 9, round: 60, ready: 3, pause: 4, wins: 2, rounds: 5, stronger: 1.25, behind: 0.55, slowed: 0.72, gone: 0.7, rage: 1.35, hide: 0.6, thirst: 1.7, refund: 8 };

  // The attack that beats this one, and what happens when two of them meet.
  const answerTo = name => ATTACKS.find(n => JUTSU[n].beats === name);

  class Fight {
    // rules: overrides, for example { round: Infinity, free: true } to practise.
    constructor(rules = {}) {
      this.rules = { ...RULES, ...rules }; this.events = []; this.wins = [0, 0]; this.round = 0; this.ids = 0;
      this.next();
    }
    next() {
      const { health, start } = this.rules;
      this.round++; this.phase = 'ready'; this.t = 0; this.left = this.rules.round; this.shots = [];
      this.fighters = [0, 1].map(() => ({ health, chakra: start, guards: 0, swap: 0, gone: 0, behind: 0, eyes: 0, cloak: 0, wall: 0, cloaked: false, wait: {}, signs: { L: null, R: null } }));
      this.say('ready', { round: this.round });
    }
    say(type, more) { this.events.push({ type, ...more }); }
    take() { const e = this.events; this.events = []; return e; }

    // What a fighter's hand is doing right now, before anything is cast. Each hand, 'L' or 'R'
    // on the screen, can make a sign of its own; a sign for both hands counts as 'R'.
    tell(who, hand, name, charge) { this.fighters[who].signs[hand] = name ? { name, charge } : null; }

    // Can this be cast now? '' means yes, otherwise the reason: 'pause', 'wait', 'chakra' or 'health'.
    blocked(who, name) {
      const f = this.fighters[who], j = JUTSU[name];
      if (this.phase !== 'fight') return 'pause';
      if (this.rules.free) return ''; // practice
      if (f.wait[name] > 0) return 'wait';
      if (name === 'cloak') return f.cloaked ? 'wait' : f.health > j.below ? 'health' : '';
      return f.chakra < j.cost ? 'chakra' : '';
    }

    cast(who, name, hand = 'R') {
      const why = this.blocked(who, name), f = this.fighters[who], j = JUTSU[name];
      if (why) { if (why !== 'pause') this.say('refused', { who, name, why }); return why; }
      f.chakra = Math.max(0, f.chakra - j.cost); if (j.wait) f.wait[name] = j.wait; f.signs[hand] = null;
      if (j.hurt) {
        const behind = f.behind > 0; f.behind = 0;
        const shot = { id: ++this.ids, who, name, hand, t: 0, wind: j.wind, fly: j.fly * (behind ? this.rules.behind : 1), p: 0, behind, boost: 1 };
        this.shots.push(shot); this.say('cast', { who, name, hand, id: shot.id, behind });
        return '';
      }
      if (name === 'swap') f.swap = j.lasts;
      if (name === 'wall') f.wall = j.lasts;
      if (name === 'clone') f.guards = j.guards;
      if (name === 'teleport') { f.behind = j.lasts; f.gone = this.rules.gone; }
      if (name === 'sharingan') f.eyes = j.lasts;
      if (name === 'cloak') { f.cloak = j.lasts; f.cloaked = true; }
      this.say('cast', { who, name, hand });
      return '';
    }

    step(dt) {
      // Small steps, so that a slow device plays by the same rules as a fast one.
      for (let left = dt; left > 1e-6; left -= 0.02) this.tick(Math.min(left, 0.02));
    }
    tick(dt) {
      const { rules } = this; this.t += dt;
      if (this.phase === 'ready') { if (this.t >= rules.ready) { this.phase = 'fight'; this.t = 0; this.say('fight'); } return; }
      if (this.phase === 'pause') { if (this.t >= rules.pause) this.next(); return; }
      if (this.phase !== 'fight') return;
      this.left -= dt;
      this.fighters.forEach((f, who) => {
        f.chakra = Math.min(rules.chakra, f.chakra + rules.regen * (f.cloak > 0 ? rules.thirst : 1) * dt);
        for (const n in f.wait) f.wait[n] = Math.max(0, f.wait[n] - dt);
        for (const k of ['swap', 'gone', 'behind', 'eyes', 'cloak', 'wall']) if (f[k] > 0 && (f[k] -= dt) <= 0) { f[k] = 0; this.say('ends', { who, what: k }); }
      });
      for (const s of this.shots) {
        s.t += dt;
        if (s.t > s.wind) s.p = Math.min(1, s.p + dt / s.fly * (this.fighters[1 - s.who].eyes > 0 && !s.behind ? rules.slowed : 1));
      }
      this.meet();
      for (const s of this.shots) if (!s.over && s.p >= 1) { s.over = true; this.land(s); }
      this.shots = this.shots.filter(s => !s.over);
      if (this.phase === 'fight' && this.left <= 0) this.end('time');
    }

    // Attacks from opposite sides meet halfway, or right in front of the slower caster.
    meet() {
      for (const a of this.shots) for (const b of this.shots) {
        if (a.who !== 0 || b.who !== 1 || a.over || b.over || a.behind || b.behind || a.p + b.p < 1) continue;
        const best = JUTSU[a.name].beats === b.name ? a : JUTSU[b.name].beats === a.name ? b : null, at = a.p; // 0 is beside fighter 0
        for (const s of [a, b]) if (s !== best) s.over = true;
        if (best) { best.boost = this.rules.stronger; best.won = true; this.say('beats', { who: best.who, name: best.name, other: (best === a ? b : a).name, id: best.id, lost: (best === a ? b : a).id, at }); }
        else this.say('clash', { names: [a.name, b.name], ids: [a.id, b.id], at });
      }
    }

    land(s) {
      const who = 1 - s.who, f = this.fighters[who], by = this.fighters[s.who], { rules } = this, about = { who, name: s.name, id: s.id, behind: s.behind };
      if (f.swap > 0 || f.gone > 0) { f.chakra = Math.min(rules.chakra, f.chakra + rules.refund); return this.say('dodge', { ...about, how: f.swap > 0 ? 'swap' : 'teleport' }); }
      if (f.wall > 0 && !s.behind) return this.say('block', about);
      if (f.guards > 0 && !s.behind) { f.guards = Math.max(0, f.guards - (s.name === 'dragon' ? 2 : 1)); return this.say('guard', { ...about, left: f.guards }); }
      const hurt = Math.max(1, Math.round(JUTSU[s.name].hurt * s.boost * (by.cloak > 0 ? rules.rage : 1) * (f.cloak > 0 ? rules.hide : 1)));
      f.health = Math.max(rules.endless ? 1 : 0, f.health - hurt); this.say('hit', { ...about, hurt, strong: s.boost > 1 });
      if (f.health <= 0) this.end('out');
    }

    end(why) {
      const [a, b] = this.fighters.map(f => f.health), winner = a === b ? null : a > b ? 0 : 1;
      if (winner !== null) this.wins[winner]++;
      this.shots = []; this.t = 0; this.fighters.forEach(f => { f.signs = { L: null, R: null }; });
      const last = Math.max(...this.wins) >= this.rules.wins || this.round >= this.rules.rounds;
      this.phase = last ? 'done' : 'pause';
      this.say('round', { winner, why, wins: [...this.wins] });
      if (last) this.say('match', { winner: this.wins[0] === this.wins[1] ? null : this.wins[0] > this.wins[1] ? 0 : 1, wins: [...this.wins] });
    }
  }

  NJ.rules = { Fight, JUTSU, ATTACKS, RULES, answerTo };
})(typeof window !== 'undefined' ? window : globalThis);

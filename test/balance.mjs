// Plays many fights without a camera and prints how they go: node test/balance.mjs [fights] [shadow|ember|tide|volt]
import '../js/rules.js'; import '../js/bot.js';
const { Fight, JUTSU, ATTACKS, answerTo, comboOf } = NJ.rules, { Bot } = NJ.bot, N = +process.argv[2] || 400, STYLE = process.argv[3] || 'shadow';

// A person: reads the rival's sign, needs a moment, holds each sign for half a second, and
// the camera misses some of them.
class Person {
  constructor(fight, skill) { this.f = fight; this.s = skill; this.queue = null; this.rest = 1; this.seen = 0; this.known = new Set(); this.star = 1; this.calm = 0; }
  step(dt) {
    const { f, s } = this, r = Math.random; if (f.phase !== 'fight') { this.queue = null; this.rest = 1; return; }
    const can = n => !f.blocked(0, n), rival = f.fighters[1], sign = rival.signs.R || rival.signs.L, both = rival.signs.R && rival.signs.L, combo = both && comboOf(rival.signs.R.name, rival.signs.L.name) || f.shots.some(o => o.who === 1 && JUTSU[o.name].of), pair = both || f.shots.filter(o => o.who === 1).length > 1;
    if (sign && sign.charge > 0.35 && !this.reading) {
      this.reading = true;
      if (ATTACKS.includes(sign.name) && r() < s.notice) { const best = answerTo(sign.name); this.calm = 0; f.tell(0, 'R', null); const n = combo && r() < s.right && can('swap') ? 'swap' : pair && r() < s.right && can('wall') ? 'wall' : r() < s.right && can(best) ? best : can('swap') && r() < 0.5 ? 'swap' : can('toad') && r() < 0.5 ? 'toad' : can('wall') ? 'wall' : null; if (n) this.queue = { name: n, in: s.react * (0.75 + 0.5 * r()) + (n === 'swap' ? 0.7 : 0) + s.hold }; }
    }
    if (!sign) this.reading = false;
    if (this.queue) { if ((this.queue.in -= dt) <= 0) { if (r() < s.miss) this.queue.in = 0.6; else { const n = this.queue.name, more = JUTSU[n].hurt && r() < s.twice && [...ATTACKS, 'clone', 'sharingan', 'toad'].filter(o => (o !== n && ATTACKS.includes(o) || comboOf(o, n)) && can(o) && JUTSU[o].cost <= f.fighters[0].chakra - JUTSU[n].cost); f.cast(0, n); if (more && more.length) f.cast(0, (r() < s.right && more.filter(o => comboOf(o, n)).sort(() => r() - 0.5)[0]) || more[Math.floor(r() * more.length)], 'L'); this.queue = null; this.rest = s.rest * (0.6 + 0.8 * r()); } } return; }
    // Runs low: makes a fist until there is enough again. Between attacks it throws a shuriken.
    if (this.calm > 0) { this.calm -= dt; f.tell(0, 'R', 'gather', Math.min(1, (s.gather - this.calm) / 0.35)); if (this.calm <= 0) f.tell(0, 'R', null); return; }
    if ((this.star -= dt) <= 0) { this.star = 0.5; if (r() < s.star && can('shuriken')) f.cast(0, 'shuriken', 'L'); }
    if (f.fighters[0].chakra < 32 && !sign && r() < s.focus * dt * 2) { this.calm = s.gather; return; }
    if ((this.rest -= dt) <= 0) {
      const mine = f.fighters[0], all = ATTACKS.filter(can);
      const n = can('cloak') ? 'cloak' : !mine.guards && can('clone') && r() < 0.12 ? 'clone' : can('teleport') && mine.chakra > 56 && r() < 0.1 ? 'teleport' : all.length ? all[Math.floor(r() * all.length)] : null;
      if (n) this.queue = { name: n, in: s.hold }; else this.rest = 0.3;
    }
  }
}
const SKILLS = {
  beginner: { react: 1.0, hold: 0.8, notice: 0.4, right: 0.45, miss: 0.25, rest: 2.4, twice: 0.05, star: 0.1, focus: 0.2, gather: 2.2 },
  average: { react: 0.7, hold: 0.65, notice: 0.65, right: 0.7, miss: 0.15, rest: 1.5, twice: 0.12, star: 0.2, focus: 0.5, gather: 2 },
  good: { react: 0.45, hold: 0.55, notice: 0.85, right: 0.88, miss: 0.08, rest: 0.9, twice: 0.25, star: 0.3, focus: 0.9, gather: 1.6 }
};
console.log('player    level    wins   round  out%  per round: casts hits guards walls dodges beats clashes combos swallowed');
for (const [who, skill] of Object.entries(SKILLS)) for (const level of ['easy', 'normal', 'hard']) {
  const c = { won: 0, rounds: 0, time: 0, out: 0 }, e = {};
  for (let i = 0; i < N; i++) {
    const f = new Fight({ ready: 0.1, pause: 0.1 }), bot = new Bot(f, 1, level, STYLE), me = new Person(f, skill); let t = 0;
    while (f.phase !== 'done') { const left = f.left; me.step(0.033); bot.step(0.033); f.step(0.033); for (const v of f.take()) { e[v.type] = (e[v.type] || 0) + 1; if (v.type === 'round') { c.rounds++; c.time += f.rules.round - Math.max(0, left); if (v.why === 'out') c.out++; } if (v.type === 'match' && v.winner === 0) c.won++; } }
  }
  const per = k => ((e[k] || 0) / c.rounds).toFixed(1).padStart(5);
  console.log(who.padEnd(9), level.padEnd(7), String(Math.round(100 * c.won / N)).padStart(4) + '%', (c.time / c.rounds).toFixed(0).padStart(5) + 's', String(Math.round(100 * c.out / c.rounds)).padStart(4) + '%', '          ', per('cast'), per('hit'), per('guard'), per('block'), per('dodge'), per('beats'), per('clash'), per('fuse'), per('swallow'));
}

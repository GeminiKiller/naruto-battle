// node test/mirror.mjs: plays fights over a pretend connection and checks that both sides
// see the same fight, then throws rubbish at it.
import '../js/rules.js'; import '../js/bot.js'; import '../js/mirror.js';
const { Fight, JUTSU } = NJ.rules, { Bot } = NJ.bot, { Mirror, pack, obey } = NJ.mirror, NAMES = Object.keys(JUTSU);
const flip = e => ({ ...e, ...(e.hand ? { hand: e.hand === 'L' ? 'R' : 'L' } : {}), ...('who' in e ? { who: 1 - e.who } : {}), ...(e.wins ? { wins: [e.wins[1], e.wins[0]] } : {}), ...('winner' in e ? { winner: e.winner === null ? null : 1 - e.winner } : {}) });
const key = e => JSON.stringify([e.type, e.who, e.name, e.id, e.what, e.how, e.hand, e.hurt, e.winner, e.wins, e.round]);
let fights = 0, events = 0, wrong = 0, refused = 0;

for (let n = 0; n < 40; n++) {
  const lag = 0.02 + 0.2 * Math.random(), line = []; let now = 0, sent = 0;          // one way, in seconds
  const post = (to, m) => line.push({ at: now + lag, to, m: JSON.parse(JSON.stringify(m)) });
  const judge = new Fight(), mirror = new Mirror(m => post('judge', m)), a = new Bot(judge, 0, 'hard'), b = new Bot(mirror, 0, 'hard');
  Object.assign(b, { who: 0 }); const seenByJudge = [], seenByMirror = [];
  while (now < 400) {
    const dt = 0.016 + 0.05 * Math.random(); now += dt;
    while (line.length && line[0].at <= now) { const { to, m } = line.shift(); if (to === 'judge') obey(judge, m); else mirror.hear(m); }
    a.step(dt); judge.step(dt); const e = judge.take(); seenByJudge.push(...e);
    if (e.length || now - sent > 0.1) { sent = now; post('mirror', pack(judge, e)); }
    b.step(dt); mirror.step(dt); for (const x of mirror.take()) (x.type === 'refused' ? refused++ : seenByMirror.push(x));
    if (seenByMirror.some(x => x.type === 'match')) break;
  }
  const want = seenByJudge.filter(e => e.type !== 'refused').map(flip).map(key), got = seenByMirror.map(key); fights++; events += got.length;
  if (want.length !== got.length || want.some((k, i) => k !== got[i])) { wrong++; console.log('different', want.length, got.length, want.find((k, i) => k !== got[i]), got.find((k, i) => k !== want[i])); }
  if (!got.length || JSON.parse(got[got.length - 1])[0] !== 'match') { wrong++; console.log('no end'); }
}
console.log(`${fights} fights, ${events} events, ${wrong} not the same, ${refused} refused`);

// Rubbish: real messages with random parts replaced.
const junk = [null, undefined, NaN, Infinity, -5, 1e99, '', '<img src=x onerror=alert(1)>', '__proto__', 'constructor', [], {}, true, { name: '__proto__' }, [null, null]];
let broke = 0; const pick = l => l[Math.floor(Math.random() * l.length)];
const spoil = (v, depth = 0) => (Math.random() < 0.12 ? pick(junk) : Array.isArray(v) ? v.map(x => spoil(x, depth + 1)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, spoil(x, depth + 1)])) : v);
const f = new Fight(), m = new Mirror(() => {}); f.step(3.1);
for (let i = 0; i < 20000; i++) {
  if (Math.random() < 0.2) { f.fighters[0].chakra = 100; f.cast(Math.random() < 0.5 ? 0 : 1, pick(NAMES), pick(['L', 'R'])); } f.step(0.05);
  try {
    m.hear(spoil(pack(f, f.take()))); m.step(0.05); obey(f, spoil({ k: pick(['tell', 'cast']), hand: pick(['L', 'R']), name: pick(NAMES), charge: Math.random() }));
    for (const e of m.take()) for (const v of Object.values(e).flat()) if (typeof v === 'string' && /[<_]/.test(v)) throw new Error('let through ' + v);
    for (const x of m.fighters) if (!(x.health >= 0 && x.health <= 100) || Number.isNaN(x.chakra)) throw new Error('bad fighter');
    for (const s of m.shots) if (!JUTSU[s.name] || !(s.p >= 0 && s.p <= 1)) throw new Error('bad shot');
  } catch (e) { broke++; if (broke < 4) console.log(e.message); }
}
console.log(`20000 spoiled messages, ${broke} broke something`);
process.exit(wrong || broke ? 1 : 0);

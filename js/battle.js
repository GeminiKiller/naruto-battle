/*
 * battle.js: the game. Turns hands into signs and signs into casts, tells the panels what to
 * show when the rules say that something happened, and keeps the score on the page.
 */
(function () {
  'use strict';
  const { readSeal, SealHold, Punch, clamp } = NJ.seals, { Fight, JUTSU: COST, ATTACKS, COMBOS, answerTo, comboOf } = NJ.rules, { Bot } = NJ.bot, RIVALS = NJ.rivals.list;
  const { Camera, touch } = NJ.camera, { Shadow, DARK } = NJ.shadow, { Air, SPOT } = NJ.arena, PLACES = NJ.places.list;
  const { Mirror, pack, obey } = NJ.mirror, { Sender, Friend } = NJ.friend, { Online, newCode, codeIn, linkTo, script } = NJ.online;
  const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const YOU = 0, RIVAL = 1;

  // tip: the sign in a few words. how: the sign with both hands free. one: with one hand, because the other one may be
  // holding the phone. does: what it is good for in a fight.
  const JUTSU = {
    dragon: { tip: 'Three fingers', name: 'Water dragon', short: 'Dragon', kanji: '水龍弾の術', rgb: '23,142,230', how: 'Three fingers up' },
    fire: { tip: 'Two hands, tips touch', name: 'Fireball', short: 'Fireball', kanji: '豪火球の術', rgb: '240,72,43', how: 'Two fingers each hand, tips touch', one: 'One finger up' },
    rasengan: { tip: 'Open palm', name: 'Rasengan', short: 'Rasengan', kanji: '螺旋丸', rgb: '31,164,255', how: 'Open palm' },
    chidori: { tip: 'Index and little finger', name: 'Chidori', short: 'Chidori', kanji: '千鳥', rgb: '143,130,255', how: 'Index and little finger up' },
    shuriken: { tip: 'Push a fist forward', name: 'Shuriken', short: 'Shuriken', kanji: '手裏剣', rgb: '150,160,186', how: 'Push a fist at the camera', does: 'It costs no chakra.' },
    swap: { tip: 'Thumbs up', name: 'Substitution', short: 'Swap', kanji: '変わり身の術', rgb: '73,190,103', how: 'Thumbs up', does: 'Dodges whatever hits you in the next second.' },
    wall: { tip: 'Thumbs down', name: 'Earth wall', short: 'Wall', kanji: '土流壁', rgb: '190,134,82', how: 'Thumbs down', does: 'Stops everything from the front for three seconds.' },
    clone: { tip: 'Cross your fingers', name: 'Shadow clone', short: 'Clones', kanji: '影分身の術', rgb: '255,142,46', how: 'Cross two fingers of each hand', one: 'Two fingers, sideways', does: 'Your clones take the next two hits.' },
    teleport: { tip: 'Two fingers', name: 'Teleport', short: 'Teleport', kanji: '飛雷神の術', rgb: '255,212,0', how: 'Two fingers up', does: 'You are behind your rival. Only a dodge can stop your next attack.' },
    sharingan: { tip: 'Make a ring', name: 'Sharingan', short: 'Sharingan', kanji: '写輪眼', rgb: '232,60,68', how: 'Thumb and index make a ring', does: 'You see the next sign early, and attacks on you are slower.' },
    toad: { tip: 'Thumb and little finger', name: 'Toad', short: 'Toad', kanji: '蛙呼びの術', rgb: '112,186,72', how: 'Thumb and little finger out', does: 'It swallows the next attack and spits it back.' },
    gather: { tip: 'Hold up a fist', name: 'Gather chakra', short: 'Chakra', kanji: '気', rgb: '79,185,255', how: 'Hold up a fist', does: 'The blue bar fills faster while you hold it.' },
    cloak: { tip: 'Hold up a fist', name: 'Nine tails', short: 'Nine tails', kanji: '九尾の衣', rgb: '255,110,50', how: 'Hold up a fist', does: 'You hit harder and get hurt less.' }
  };
  // Two jutsu at once that become one.
  Object.assign(JUTSU, {
    blaze: { name: 'Blazing Rasengan', short: 'Blazing', kanji: '灼熱螺旋丸', rgb: '255,106,31', does: 'Hits hard.' },
    thunder: { name: 'Thunder dragon', short: 'Thunder', kanji: '雷龍弾の術', rgb: '150,120,255', does: 'The hardest hit of all.' },
    storm: { name: 'Storm Rasengan', short: 'Storm', kanji: '嵐螺旋丸', rgb: '93,125,255', does: 'Cheap and quick.' },
    twin: { name: 'Twin Rasengan', short: 'Twin', kanji: '双螺旋丸', rgb: '31,164,255', does: 'The easiest one: both palms.' },
    gale: { name: 'Wind star', short: 'Wind star', kanji: '風星の術', rgb: '25,184,196', does: 'Cuts straight through a wall.' },
    black: { name: 'Black fire', short: 'Black fire', kanji: '黒炎の術', rgb: '150,80,255', does: 'Goes on burning for five seconds.' },
    oil: { name: 'Toad fire', short: 'Toad fire', kanji: '蛙火の術', rgb: '255,174,31', does: 'The toad adds its oil to your fire.' }
  });
  const NAMES = Object.keys(JUTSU).filter(n => !COST[n].of), KEYS = [...ATTACKS].sort((a, b) => NAMES.indexOf(a) - NAMES.indexOf(b)).concat(NAMES.filter(n => !COST[n].hurt && n !== 'cloak' && n !== 'toad')), keyOf = n => (n === 'shuriken' ? 'the space bar' : n === 'toad' ? 'T' : (KEYS.indexOf(n === 'cloak' ? 'gather' : n) + 1) % 10), howTo = n => (touch && JUTSU[n].one) || JUTSU[n].how, artOf = n => (touch && NJ.sealArt(n, true)) || NJ.sealArt(n);
  const LEVELS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];

  const KEEP = 'naruto_battle';
  const prefs = { muted: false, level: 'easy', rival: 'shadow', cards: 'side', known: [], taught: false, ...(() => { try { return JSON.parse(localStorage.getItem(KEEP)); } catch (e) { return null; } })() };
  const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify(prefs)); } catch (e) { /* private window */ } };

  /* ------------------------------------------------------------------ *
   *  Parts
   * ------------------------------------------------------------------ */
  const sound = new NJ.sound.Sound();
  // The rival sounds from its own side, and never stops a sound of yours.
  const far = {
    mine: new Set(), get side() { return upright() ? 0 : 0.5; },
    play(n, o, d) { sound.play(n, { side: this.side, ...o }, d); },
    loop(n, o = {}) { if (!sound.loops[n]) { this.mine.add(n); return sound.loop(n, { ...o, level: (o.level || 1) * 0.7 }); } return null; },
    stop(n, over) { if (this.mine.delete(n)) sound.stop(n, over); }
  };
  const camera = new Camera({ onHands: think, onLost: fail }), shadow = new Shadow(), TIMES = { clone: 0.45, fire: 0.45, swap: 0.4, wall: 0.4, teleport: 0.55, cloak: 0.7, rasengan: 0.5, chidori: 0.45, gather: 0.3, default: 0.5 };
  const shows = [new NJ.effects.Show($('you'), sound, { calm }), new NJ.effects.Show($('rival'), far, { calm, free: 0.27 })], worlds = [camera.world, shadow.world], air = new Air($('air'), sound, calm);
  const panels = [$('panel-0'), $('panel-1')], huds = [$('hud-0'), $('hud-1')];
  const upright = () => innerWidth <= innerHeight;
  let foe = shadow, net = null;                       // the rival's body, and the line to a friend
  const them = () => NJ.rivals.by(net ? 'shadow' : prefs.rival), named = () => !net && them().id !== 'shadow';
  const rival = () => (net ? 'Your friend' : named() ? them().name : 'Your shadow'), rivalIn = () => (named() ? rival() : rival().toLowerCase()); // at the start of a line, and inside one

  let mode = 'menu', fight = null, bot = null, place = PLACES[0], running = false, starting = false, slow = 0, level = prefs.level;

  /* ------------------------------------------------------------------ *
   *  Sizes. Drops a step when the device cannot keep up.
   * ------------------------------------------------------------------ */
  const SIZES = [[960, 720, 1200], [760, 560, 900], [600, 440, 720], [460, 340, 560]];
  let size = 1, lag = 0, boxes = [{}, {}];
  function layout() {
    const all = $('arena').getBoundingClientRect(); if (!all.width || !all.height) return;
    const [mine, its, both] = SIZES[size], k = Math.min(both / Math.max(all.width, all.height), Math.min(devicePixelRatio || 1, 1.5));
    air.resize(Math.round(all.width * k), Math.round(all.height * k));
    boxes = panels.map(p => { const b = p.firstElementChild.getBoundingClientRect(); return { x: (b.left - all.left) * k, y: (b.top - all.top) * k, w: b.width * k, h: b.height * k, shape: clamp(b.width / b.height, 0.4, 2.4) }; });
    camera.fit(boxes[YOU].shape, mine);
    const fit = (show, s, most) => show.resize(Math.round(most * Math.min(1, s) / 2) * 2, Math.round(most / Math.max(1, s) / 2) * 2);
    shows[YOU].resize(camera.frame.w, camera.frame.h); fit(shows[RIVAL], boxes[RIVAL].shape, its);
  }
  let settle = 0;
  new ResizeObserver(() => { clearTimeout(settle); settle = setTimeout(layout, 80); }).observe($('arena'));
  function pace(ms) { lag = clamp(lag + (ms > 60 ? 0.04 : -0.04), 0, 1); if (lag >= 1 && size < SIZES.length - 1) { size++; lag = 0; layout(); } }
  // From a spot in a panel, given as shares of it, to the canvas on top of both.
  const spot = (who, fx, fy) => { const b = boxes[who]; return { x: b.x + fx * b.w, y: b.y + fy * b.h }; };
  const chest = who => { const { box } = worlds[who].matte, { toad } = shows[who].acts; if (toad && !toad.going) { const m = toad.mouth(shows[who]); return spot(who, m.x, m.y); } if (fight && fight.fighters[who].wall > 0) return spot(who, box ? clamp(box.cx, 0.25, 0.75) : 0.5, shows[who].low + 0.14); return spot(who, box ? clamp(box.cx, 0.15, 0.85) : 0.5, box ? clamp(box.top + 0.42 * (1 - box.top), 0.3, 0.75) : 0.6); };

  /* ------------------------------------------------------------------ *
   *  Your hands
   * ------------------------------------------------------------------ */
  // Each hand holds a sign of its own, so two jutsu can be cast at once. A sign that takes
  // both hands counts as one more.
  const HANDS = ['L', 'R'], holds = { L: new SealHold(TIMES, ['gather']), R: new SealHold(TIMES, ['gather']), both: new SealHold(TIMES) }, punches = { L: new Punch(), R: new Punch() }, all = Object.values(holds);
  const glimpse = { L: null, R: null }, places = { L: null, R: null, both: null }; let pressed = { L: null, R: null };
  const letGo = () => { all.forEach(h => h.reset()); HANDS.forEach(k => punches[k].reset()); pressed = { L: null, R: null }; };
  const chargeOf = name => Math.max(0, ...all.map(h => (h.seal === name ? h.charge : 0)));

  function think({ hands, merged }, dt) {
    const w = camera.world, { seal, signs, palms } = readSeal(hands, merged), n = hands.length;
    // A power has to be seen twice in a row: on a slow device one bad look would last long
    // enough to light it.
    for (const k of HANDS) { const h = palms[k], was = glimpse[k]; glimpse[k] = h && h.power; if (h && was !== h.power) palms[k] = null; }
    // A fist gathers chakra. When your health is low, it wakes the nine tails first.
    for (const k of HANDS) if (signs[k] === 'gather' && fight && (mode === 'learn' ? lesson() === 'cloak' : !fight.blocked(YOU, 'cloak'))) signs[k] = 'cloak';
    const nameOf = k => (seal ? null : signs[k] || (palms[k] && palms[k].power) || null);
    const follow = (k, to) => { const a = places[k]; places[k] = to ? (a ? { x: a.x + (to.x - a.x) * 0.5, y: a.y + (to.y - a.y) * 0.5, size: a.size + (to.size - a.size) * 0.5 } : to) : holds[k].seal ? a : null; };
    for (const k of HANDS) { const h = hands.find(h => h.side === k); follow(k, h && { x: h.palm.x, y: h.palm.y, size: h.size }); }
    follow('both', n ? { x: hands.reduce((t, h) => t + h.palm.x, 0) / n, y: hands.reduce((t, h) => t + h.palm.y, 0) / n, size: Math.max(...hands.map(h => h.size)) * (n > 1 ? 1.25 : 1) } : null);
    if (!fight || fight.phase !== 'fight') { letGo(); w.palms = { L: null, R: null }; w.rings = []; sound.charge(0); return; }
    const now = performance.now(); for (const k of HANDS) if (punches[k].update(hands.find(h => h.side === k) || null, now) && !fight.blocked(YOU, 'shuriken')) fight.cast(YOU, 'shuriken', k);
    if (pressed.L || pressed.R) return; // a tapped sign is being held instead
    // The camera may take your left hand for the right one, or for a moment swap the two. A
    // sign follows its hand, so that it neither starts again nor goes off twice.
    const mine = (k, hold) => { const name = nameOf(k); return name && (name === hold.seal || name === hold.spent) ? 1 : 0; };
    if (mine('L', holds.R) + mine('R', holds.L) > mine('L', holds.L) + mine('R', holds.R)) [holds.L, holds.R] = [holds.R, holds.L];
    // The ball of light grows in the hand that calls it, and only if it can be thrown.
    w.palms = {}; for (const k of HANDS) { const p = seal ? null : palms[k]; w.palms[k] = p && holds[k].spent !== p.power && !fight.blocked(YOU, p.power) ? p : null; }
    for (const k of HANDS) use(k, holds[k].update(nameOf(k), dt));
    use('both', holds.both.update(seal, dt)); charge();
  }
  function use(k, ready) { if (!ready) return; sound.play('seal', { step: ATTACKS.indexOf(ready) + 1 }); fight.cast(YOU, ready, k === 'both' ? 'R' : k); }
  // Rings around your hands, and the news for the other side.
  function charge() {
    const w = camera.world, { L, R, both } = holds, main = both.seal ? both : R; sound.charge(Math.max(L.charge, R.charge, both.charge));
    w.rings = Object.entries(holds).filter(([k, h]) => h.seal && places[k]).map(([k, h]) => ({ ...places[k], charge: h.charge, rgb: JUTSU[h.seal].rgb }));
    fight.tell(YOU, 'L', L.seal, L.charge); fight.tell(YOU, 'R', main.seal, main.charge);
  }
  // A click or a key makes the same sign for you, and takes just as long. A second one goes
  // to the other hand.
  let rest = 0, down = false;                         // a tap gathers chakra for a moment, and a finger that stays does for longer
  function press(name) {
    if (!running || !fight || fight.phase !== 'fight') return;
    const again = pressed.R === name && !pressed.L && comboOf(name, name) && fight.fighters[YOU].chakra >= 2 * COST[name].cost; // tapped twice: one in each hand
    if (!again && (pressed.L === name || pressed.R === name)) return;
    sound.unlock(); if (name === 'shuriken') { if (fight.cast(YOU, name, 'R')) pulse(cards[name].b, 'no'); return; }
    for (const k of HANDS) if (pressed[k] === 'gather') { pressed[k] = null; holds[k].reset(); } // the other hand has to rest
    if (name === 'gather') { letGo(); pressed.R = name; rest = 1.6; return; }
    if (!pressed.L && !pressed.R) letGo(); const k = !pressed.R ? 'R' : !pressed.L ? 'L' : null; if (k) pressed[k] = name;
  }
  function pressing(dt) {
    if (pressed.R === 'gather' && (rest -= dt) <= 0 && !down) { pressed.R = null; holds.R.reset(); charge(); return; }
    if (!pressed.L && !pressed.R) return; const both = pressed.L && pressed.R;
    for (const k of HANDS) {
      if (!pressed[k]) continue; places[k] = places[k] || { x: (both ? (k === 'L' ? 0.25 : 0.75) : 0.5) * camera.aspect, y: 0.7, size: 0.12 };
      const ready = holds[k].update(pressed[k], dt); use(k, ready); if (ready) { pressed[k] = null; holds[k].spent = null; }
    }
    charge();
  }

  /* ------------------------------------------------------------------ *
   *  What the rules say, and how it looks
   * ------------------------------------------------------------------ */
  const CRY = { twin: 'ドゴォッ', gale: 'ズシャァッ', black: 'ボォォッ', oil: 'ゴォォォッ', blaze: 'ドゴォォン', thunder: 'ズガァァン', storm: 'バリバリッ', fire: 'ドカァン', rasengan: 'ギュドン', chidori: 'バチィッ', dragon: 'ザッパァン' };
  const guests = [null, null];                        // who stands behind whom after a teleport
  const HAPPENS = {
    ready({ round }) {
      clear(); place = PLACES[(round - 1) % PLACES.length]; shows[RIVAL].scene = new NJ.places.Scene(place, shows[RIVAL].W, shows[RIVAL].H);
      if (mode === 'fight') { shout(`Round ${round}`, '', 1.7); sound.play('gong', { level: 0.7 }); sound.ambience(place.sound || place.id); }
    },
    fight() { if (mode === 'fight') { shout('Fight!', '', 0.9); sound.play('gong', { pitch: 1.5 }); } },

    cast({ who, name, hand, id }) {
      const show = shows[who], w = worlds[who], j = COST[name];
      if (name !== 'shuriken') card(who, name);
      if (who === YOU && navigator.vibrate) navigator.vibrate(25);
      if (who === RIVAL) foe.strike();
      if (j.hurt) {
        if (name === 'fire') { w.lips = who === YOU ? camera.lips() : null; show.cast('fire', w); }
        else if (name === 'dragon') { if (w.matte.box) show.cast('dragon', w); }
        else if (name === 'shuriken') return;
        else shows[who].palms[hand].force(name, j.wind, who === RIVAL ? foe.spots[hand] : null);
        const now = fight.shots.filter(s => s.who === who && s.t < 0.6 && s.name !== 'shuriken'); if (now.length === 2 && now[1].id === id && now[0].hand !== now[1].hand && !comboOf(now[0].name, now[1].name)) tale(who === YOU, now[0].name, `${who === YOU ? 'You throw' : `${rival()} throws`} <b>two at once</b>`, now[1].name);
        return;
      }
      if (name === 'wall' || name === 'toad') show.cast(name, w);
      else if (!w.matte.box) { if (name === 'cloak' || name === 'swap') sound.play('poof'); if (name !== 'teleport') return; arrive(who); }
      else if (name === 'clone') show.guard(4, w);
      else if (name === 'teleport') arrive(who);
      else if (name !== 'sharingan' || w.eyes) show.cast(name, w);
      else late[who] = who === YOU ? 0.8 : 4; // the rival may be away: once back, the eyes glow
      if (who === YOU && mode === 'fight') say(`<b>${JUTSU[name].name}.</b> ${JUTSU[name].does}`, 2.6);
      if (who === YOU && name === 'cloak') sound.play('roar');
    },

    // Two jutsu became one: both lights run together, and the page holds its breath.
    fuse({ who, name, id, ids }) {
      const show = shows[who], w = worlds[who], [a, b] = COST[name].of; for (const i of ids) { const at = air.finish(i, 'fuse'); if (at) air.poof(at.x, at.y, air.U * 0.1); }
      if (show.acts.dragon && a !== 'dragon' && b !== 'dragon') show.acts.dragon = null;
      if (a === 'clone') show.guard(0, w); if (a === 'sharingan') { late[who] = 0; const { sharingan } = show.acts; if (sharingan) sharingan.t = Math.max(sharingan.t, sharingan.life - 0.5); } if (a === 'toad' && show.acts.toad) show.acts.toad.swallow(show, NJ.arena.RGB.oil, id, COST.oil.wind);
      if (b === 'fire' && show.fire) show.fire.end(); if (who === YOU && mode !== 'intro') say(`<b>${JUTSU[name].name}!</b> ${JUTSU[name].does}`, 2.2);
      card(who, name); tale(who === YOU, a, `${who === YOU ? 'Power combo' : `${rival()}'s power combo`}: <b>${JUTSU[name].name}</b>`, b); const at = chest(who);
      air.star(at.x, at.y, air.U * 0.42, SPOT[name], 0.38); air.say('合体', at.x, at.y - air.U * 0.3, 0.17, SPOT[name], { life: 0.9 }); show.flash(NJ.arena.RGB[name], 0.9); show.focus(0.5, 0.5, 0.5, '#15131c'); show.shake(1);
      sound.play('surge'); sound.play('roar', { pitch: 1.1, level: 0.8 }); freeze(0.14); if (who === YOU && navigator.vibrate) navigator.vibrate([40, 30, 90]); if (who === RIVAL) foe.strike();
    },
    beats({ who, name, id, lost, other }) {
      if (other === 'shuriken') { const at = air.finish(lost, 'clash'); if (at) { air.say('キンッ', at.x, at.y - air.U * 0.1, 0.07, '#dfe2ec', { life: 0.5 }); sound.play('steel', { level: 0.4 }); } return; }
      tale(who === YOU, name, `<b>${JUTSU[name].name}</b> beats <b>${JUTSU[other].name}</b>`, other);
      const at = air.finish(lost, 'clash'); if (!at) return;
      air.star(at.x, at.y, air.U * 0.3, SPOT[fight.shots.find(s => s.id === id)?.name || other]); air.say('ズバァッ', at.x, at.y - air.U * 0.2, 0.11, '#ffd400', { life: 0.7 }); sound.play('clash'); jolt(0.5); freeze(0.07);
    },
    clash({ ids, names: [a, b] }) {
      if (a === 'shuriken') { const at = air.finish(ids[0], 'clash'); air.finish(ids[1], 'clash'); if (at) { air.star(at.x, at.y, air.U * 0.1, '#ffd400', 0.2); sound.play('steel', { level: 0.5 }); } return; }
      tale(null, a, a === b ? `Two <b>${JUTSU[a].name}s</b> cancel out` : `<b>${JUTSU[a].name}</b> and <b>${JUTSU[b].name}</b> cancel out`, b);
      const at = air.finish(ids[0], 'clash') || air.finish(ids[1], 'clash'); air.finish(ids[1], 'clash'); if (!at) return;
      air.star(at.x, at.y, air.U * 0.34, '#ffd400'); air.say('ガキィン', at.x, at.y - air.U * 0.22, 0.12, '#ffd400', { life: 0.8 }); sound.play('clash'); jolt(0.6); freeze(0.07);
    },

    hit({ who, name, id, hurt, strong, behind, broke, open }) {
      if (broke === 'wall' && shows[who].acts.wall) { shows[who].acts.wall.fall(shows[who]); sound.play('stone'); } if (broke === 'toad' && shows[who].acts.toad) shows[who].acts.toad.leave(shows[who]);
      if (COST[name].burns) shows[who].cast('burn', worlds[who]);
      if (name === 'shuriken') {
        const at = air.finish(id, 'hit') || chest(who); air.star(at.x, at.y, air.U * 0.13, '#dfe2ec', 0.22); sound.play('hit', { level: 0.35, side: who === YOU ? -0.3 : 0.3 }); shows[who].shake(0.25); if (who === RIVAL) foe.struck(0.5);
        if (open) tale(who === RIVAL, name, `<b>Shuriken</b> breaks ${who === YOU ? 'your' : `${rivalIn()}'s`} focus, <b>\u2212${hurt}</b>`, 'gather'); return;
      }
      if (broke) tale(who === RIVAL, name, `<b>${JUTSU[name].name}</b> ${broke === 'toad' ? 'is too big for' : COST[name].cuts ? 'cuts through' : 'smashes'} ${who === YOU ? 'your' : `${rivalIn()}'s`} <b>${broke}</b>, <b>\u2212${hurt}</b>`, broke); else tale(who === RIVAL, name, `<b>${JUTSU[name].name}</b> hits ${who === YOU ? 'you' : rivalIn()}${behind ? ' from behind' : ''}, <b>\u2212${hurt}</b>`);
      const show = shows[who], at = air.finish(id, 'hit') || chest(who), big = strong || hurt >= 24;
      air.star(at.x, at.y, air.U * (big ? 0.42 : 0.3), SPOT[name]); air.say(CRY[name] || CRY.dragon, at.x, at.y - air.U * (big ? 0.3 : 0.22), big ? 0.15 : 0.115, SPOT[name], { life: 0.9, wait: 0.04 });
      sound.play('hit', { level: big ? 1.1 : 0.85, side: who === YOU ? -0.3 : 0.3 }); if (name === 'dragon') sound.play('splash'); if (name === 'chidori') sound.play('zap', { level: 0.7 }); if (name === 'fire') sound.play('ignite', { level: 0.7 });
      show.shake(big ? 1 : 0.75); show.focus((at.x - boxes[who].x) / boxes[who].w, (at.y - boxes[who].y) / boxes[who].h, 0.35, '#15131c');
      if (who === RIVAL) foe.struck(); else { if (navigator.vibrate) navigator.vibrate(big ? [60, 40, 60] : 60); }
      if (!calm) pulse(panels[who], 'hurt'); freeze(big ? 0.12 : 0.07);
    },
    block({ who, name, id }) {
      if (name === 'shuriken') { air.finish(id, 'guard'); sound.play('steel', { level: 0.5 }); sound.play('knock', { level: 0.2 }); return; }
      const { wall } = shows[who].acts, at = air.finish(id, 'guard') || chest(who); if (wall) wall.struck(); shows[who].shake(0.5);
      air.star(at.x, at.y, air.U * 0.24, '#d9a066'); air.say('ガンッ', at.x, at.y - air.U * 0.18, 0.1, '#d9a066', { life: 0.7 }); sound.play('hit', { level: 0.6 }); sound.play('stone', { level: 0.45 }); freeze(0.05);
      tale(who === YOU, name, `${who === YOU ? 'Your' : `${rival()}'s`} <b>wall</b> stops <b>${JUTSU[name].name}</b>`, 'wall');
    },
    swallow({ who, name, id, back }) {
      const show = shows[who], { toad } = show.acts; air.finish(id, 'swallow'); if (toad) toad.swallow(show, NJ.arena.RGB[name], back); if (!back) return;
      tale(who === YOU, name, `${who === YOU ? 'Your' : `${rival()}'s`} <b>toad</b> swallows <b>${JUTSU[name].name}</b> and spits it back`, 'toad'); const at = chest(who); air.say('ゴクンッ', at.x, at.y - air.U * 0.24, 0.11, '#8ed15a', { life: 0.7 }); freeze(0.05);
    },
    guard({ who, name, id, left }) {
      tale(who === YOU, name, `${who === YOU ? 'Your' : `${rival()}'s`} <b>clone</b> takes <b>${JUTSU[name].name}</b>, ${left ? 'one left' : 'none left'}`, 'clone');
      const at = air.finish(id, 'guard') || chest(who); air.star(at.x, at.y, air.U * 0.22, '#dfe2ec'); air.poof(at.x, at.y, air.U * 0.2); sound.play('hit', { level: 0.45 }); shows[who].guard(left * 2, worlds[who]);
    },
    dodge({ who, name, id, how }) {
      if (name === 'shuriken') { air.finish(id, 'dodge'); return; }
      const out = how === 'swap'; tale(who === YOU, name, `${who === YOU ? 'You dodge' : `${rival()} dodges`} <b>${JUTSU[name].name}</b>, ${out ? 'it hits a log' : 'gone by teleport'}`, out ? 'swap' : 'teleport');
      const at = air.finish(id, 'dodge') || chest(who); air.say('ヒュッ', at.x, at.y, 0.1, '#fff', { life: 0.6 }); sound.play('whoosh', { from: 2400, to: 300, dur: 0.3 });
    },

    refused({ who, name, why }) {
      if (who !== YOU) return; pulse(cards[name].b, 'no'); sound.play('knock', { level: 0.3, pitch: 1.5 });
      say(why === 'chakra' ? `<b>Not enough chakra</b> for ${JUTSU[name].name}. Hold up a fist to gather some.` : why === 'health' ? '<b>Nine tails only wakes</b> when your health is low.' : `<b>${JUTSU[name].name}</b> needs a moment before you can use it again.`, 1.8);
    },
    ends({ who, what }) { if (what === 'behind') leave(who); const { wall, toad, burn } = shows[who].acts; if (what === 'wall' && wall) wall.fall(shows[who]); if (what === 'toad' && toad) toad.leave(shows[who]); if (what === 'burn' && burn) burn.over = true; },

    round({ winner, why, wins }) {
      air.reset(); for (const w of [YOU, RIVAL]) { leave(w); for (const p of Object.values(shows[w].palms)) p.forced = 0; if (shows[w].fire) shows[w].fire.end(); shows[w].guard(0, worlds[w]); const { wall, toad, burn } = shows[w].acts; if (wall) wall.fall(shows[w]); if (toad) toad.leave(shows[w]); if (burn) burn.over = true; }
      if (winner !== null) { panels[1 - winner].classList.add('out'); shows[1 - winner].shake(1); if (winner === YOU) foe.struck(); }
      slow = why === 'out' && !calm ? 0.9 : 0; sound.play('gong', { pitch: winner === YOU ? 1.2 : 0.7 }); sound.charge(0);
      shout(why === 'out' ? 'K.O.' : 'Time!', winner === null ? 'Nobody wins this round' : `${winner === YOU ? 'You win' : `${rival()} wins`} the round`, 2.6);
      wins.forEach((n, who) => huds[who].querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < n)));
    },
    match({ winner, wins }) { ending = setTimeout(() => over(winner, wins), 3000); }
  };
  let ending = 0, late = [0, 0], still = 0;           // late: seconds left to find the eyes
  const freeze = secs => { if (!calm) still = Math.max(still, secs); };                    // a blow stops time for a blink
  const jolt = k => shows.forEach(s => s.shake(k));

  // After a teleport you stand in the rival's place, right behind it, and the other way round.
  function arrive(who) {
    const other = 1 - who, w = worlds[who]; sound.play('vanish'); shows[who].visit(who === YOU ? place : shows[RIVAL].scene.place, w); sound.play('arrive', {}, 0.12);
    if (who === RIVAL) foe.away = true;
    const side = (worlds[other].matte.box || { cx: 0.5 }).cx > 0.5 ? 0.2 : 0.8, k = 0.66;
    guests[who] = { side, t: 0, x: side };
    shows[other].poof(side * shows[other].W, 0.55 * shows[other].H, shows[other].U * 0.35);
    shows[other].guest = { draw(x, show) {
      const pic = who === YOU ? camera.world.person : foe.body.c, b = w.matte.box; if (!pic || !b) return;
      const h = k * show.H, wide = h * pic.width / pic.height; x.save(); x.globalAlpha = clamp(guests[who] ? guests[who].t * 8 : 0);
      x.drawImage(pic, side * show.W - b.cx * wide, show.H * 1.02 - h, wide, h); x.restore();
    } };
  }
  function leave(who) {
    if (!guests[who]) return; const other = 1 - who, s = shows[other]; s.poof(guests[who].side * s.W, 0.55 * s.H, s.U * 0.3); guests[who] = null; s.guest = null; sound.play('poof', { level: 0.6 });
    if (who === YOU) { shows[YOU].scene = null; shows[YOU].flash('255,236,170', 0.6); } else foe.away = false;
  }

  // Attacks leave their caster when they are ready.
  function launches() {
    for (const who of [YOU, RIVAL]) { const { toad } = shows[who].acts; if (toad) toad.wide = fight.shots.some(s => s.who !== who && s.p > 0.45 && !s.behind); }
    for (const s of fight.shots) {
      if (s.t < s.wind || air.has(s.id)) continue;
      const { who, name } = s, w = worlds[who], show = shows[who], m = w.matte.mouth, palm = show.palms[s.hand], { toad } = show.acts; let from;
      if (toad && toad.id === s.id && !toad.going) { const at = toad.mouth(show); if (COST[name].of) { if (show.fire) show.fire.end(); HANDS.forEach(k => { show.palms[k].forced = 0; }); } air.launch(s, spot(who, at.x, at.y), who === YOU ? [0.8, 0.95] : [0.6, 1.35]); sound.play('whoosh', { from: who === YOU ? 500 : 1800, to: who === YOU ? 2600 : 400, dur: 0.45, level: 0.7 }); sound.play('croak', { pitch: 1.25, level: 0.6 }); continue; }
      if (guests[who]) { from = spot(1 - who, guests[who].side, 0.55); }
      else if (name === 'fire') from = spot(who, m ? m.x : 0.5, m ? m.y + 0.12 : 0.5);
      else if (name === 'dragon') from = spot(who, 0.5, 0.35);
      else from = palm.on ? spot(who, palm.x / show.W, palm.y / show.H) : chest(who);
      if (name === 'shuriken') { const h = who === YOU ? places[s.hand] : foe.spots[s.hand]; from = h && !guests[who] ? spot(who, clamp(who === YOU ? h.x / camera.aspect : h.x, 0.05, 0.95), clamp(h.y, 0.08, 0.92)) : from; sound.play('steel', { side: who === YOU ? -0.2 : 0.4 }); air.launch(s, from, [1, 1]); continue; }
      if ((name === 'fire' || name === 'blaze') && show.fire) show.fire.end(); if (COST[name].of) { HANDS.forEach(k => { show.palms[k].forced = 0; }); from = chest(who); }
      if (s.behind) { leave(who); from = from || chest(who); }
      palm.forced = 0;
      air.launch(s, from, s.behind ? [0.5, 1.5] : who === YOU ? [1.15, 0.95] : [0.8, 1.35]);
      sound.play('whoosh', { from: who === YOU ? 500 : 1800, to: who === YOU ? 2600 : 400, dur: 0.45, level: 0.6, side: who === YOU ? 0 : 0.3 }); if (name === 'dragon') sound.play('roar', { pitch: 1.25, level: 0.7 });
    }
  }
  function clear() { clearTimeout(ending); shows.forEach(s => s.reset()); guests[0] = guests[1] = null; air.reset(); foe.reset(); late = [0, 0]; letGo(); $('tale').replaceChildren(); slow = still = 0; panels.forEach(p => p.classList.remove('out')); for (const c of document.querySelectorAll('.card')) c.classList.remove('in'); }

  /* ------------------------------------------------------------------ *
   *  Main loop
   * ------------------------------------------------------------------ */
  let last = 0;
  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick); frames++;
    if (document.hidden) { last = 0; return; }
    const gap = last ? (now - last) / 1000 : 1 / 60; last = now;
    let dt = Math.min(gap, 0.2); if (still > 0) { still -= dt; dt *= 0.12; } else if (slow > 0) { slow -= dt; dt *= 0.35; }
    guard('tracking', () => {
      const show = shows[YOU], copying = mode === 'copy', cut = copying || show.layered, seen = !!net && mode === 'fight', warm = !!fight && fight.phase === 'ready';
      if (!camera.step(now, { cut, matte: show.needsMatte || copying, always: seen || warm, eyes: show.wantsEyes || late[YOU] > 0 || copying, look: copying ? DARK : show.look })) return;
      if (seen && camera.traced) { sender.draw(camera.frame, camera.matte); if (net && now - lackedAt < 1500) sender.still(bytes => net.page(bytes)); }
      if (copying && copyFor > 0 && camera.world.fresh && camera.someone) shadow.copy(camera.world.person, camera.matte, camera.world.eyes, now);
    }, () => camera.vision.rescue().catch(() => fail('Engine')));
    if (!running) return;
    guard('drawing', () => {
      if (mode === 'copy') copying(gap);
      late.forEach((t, who) => { if (t > 0) { late[who] = t - dt; if (worlds[who].eyes) { late[who] = 0; shows[who].cast('sharingan', worlds[who]); } } });
      if (fight) {
        pressing(dt); if (bot) bot.step(dt); if (!waits()) fight.step(dt);
        const news = fight.take(); if (net) report(now, news);
        for (const e of news) { HAPPENS[e.type](e); if (mode === 'intro') teach(e); if (!fight) return; }
        if (mode === 'intro') { lecture(dt); if (!fight) return; } else if (mode === 'learn' && fight.fighters[YOU].gather) { if ((gathered += dt) > 0.7) know('gather'); } else gathered = 0;
        launches(); rivalHands(); focusing(dt);
        for (const g of guests) if (g) g.t += dt;
      }
      const out = !!fight && ['pause', 'done'].includes(fight.phase) && panels[RIVAL].classList.contains('out');
      foe.step(dt, shows[RIVAL].W, shows[RIVAL].H, { log: mode === 'learn', signs: fight && !net && fight.phase === 'fight' && !foe.away ? fight.fighters[RIVAL].signs : null, down: out || mode === 'copy' && !shadow.copied, look: shows[RIVAL].look });
      if (mode !== 'menu') { shows[RIVAL].step(dt, worlds[RIVAL]); air.step(dt, [chest(YOU), chest(RIVAL)]); }
      shows[YOU].step(dt, worlds[YOU]);
      board(gap);
    }, () => { shows.forEach(s => s.reset()); air.reset(); });
    pace(gap * 1000);
  }
  // One bad frame never ends the fight. When a part keeps failing, it is replaced.
  const faults = { tracking: 0, drawing: 0 };
  function guard(part, run, replace) {
    try { run(); faults[part] = Math.max(0, faults[part] - 0.05); }
    catch (e) { console.error(e); if (part === 'drawing') shows.forEach(s => s.clean()); if (++faults[part] >= 3) { faults[part] = 0; replace(); } }
  }
  // Whoever holds up a fist has light running up around them.
  function focusing() {
    fight.fighters.forEach((f, who) => { const { acts } = shows[who], on = f.gather && fight.phase === 'fight' && !(who === RIVAL && foe.away); if (on && (!acts.gather || acts.gather.over)) { if (acts.gather) acts.gather.over = false; else shows[who].cast('gather', worlds[who]); } else if (!on && acts.gather) acts.gather.over = true; huds[who].children[3].classList.toggle('filling', f.gather); });
  }
  // The rival signs: a ring fills around each hand, and a ball of light grows in it.
  function rivalHands() {
    const { signs } = fight.fighters[RIVAL], w = worlds[RIVAL], { W, H, U } = shows[RIVAL], pair = signs.L && signs.R; w.rings = [];
    for (const k of HANDS) {
      const s = signs[k]; if (!s || foe.away) continue;
      w.rings.push({ ...(w.places[k] || { x: (pair ? (k === 'L' ? 0.24 : 0.76) : 0.5) * W / H, y: 0.66, size: 0.15 * U / H }), charge: s.charge, rgb: JUTSU[s.name].rgb });
      if ((s.name === 'rasengan' || s.name === 'chidori') && s.charge > 0.35) shows[RIVAL].palms[k].force(s.name, 0.15, foe.spots[k]);
    }
  }

  /* ------------------------------------------------------------------ *
   *  Score, signs and advice
   * ------------------------------------------------------------------ */
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const cards = {};
  NAMES.forEach((name, i) => {
    if (name === 'swap') $('signs').append(el('span', 'beats'));
    const j = JUTSU[name], b = el('button', `sign ${COST[name].beats ? 'attack' : name === 'shuriken' ? 'star' : 'trick'}`, `<span class="face"><span class="flood"></span><span class="art">${artOf(name)}</span><span class="how">${j.tip}</span><span class="name">${j.short}</span><span class="cost${name === 'cloak' ? ' free' : ''}">${COST[name].cost || { shuriken: '0', gather: '+', cloak: 'Low' }[name]}</span><span class="rest"></span></span>${COST[name].beats && i < 3 ? '<span class="arrow" aria-hidden="true"></span>' : ''}`);
    b.type = 'button'; b.style.setProperty('--spot', `rgb(${j.rgb})`); const beats = COST[name].beats ? ` Beats ${JUTSU[COST[name].beats].name}.` : ''; b.title = `${howTo(name)}. Or press ${keyOf(name)}.${beats}`; b.dataset.name = name; b.setAttribute('aria-label', `${j.name}: ${howTo(name)}.${beats}`);
    b.addEventListener('click', e => { if (name !== 'gather' || !e.detail) press(name); }); $('signs').append(b); cards[name] = { b, v: 0, w: 0 };
    if (name === 'gather') b.addEventListener('pointerdown', () => { down = true; press(name); });
  });
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { down = false; });
  // One fist, one card: it gathers chakra, until the nine tails can wake.
  const wakes = () => !!fight && (mode === 'learn' ? lesson() === 'cloak' : !fight.blocked(YOU, 'cloak')), fists = on => { if (cards.cloak.b.hidden === on) { cards.cloak.b.hidden = !on; cards.gather.b.hidden = on; } }; cards.cloak.b.hidden = true;
  const put = (e, name, v) => { v = v.toFixed(3); if (e['_' + name] !== v) { e['_' + name] = v; e.style.setProperty('--' + name, v); } };
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const pulse = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

  // What the rival is up to, and what helps against it.
  function threat() {
    const early = fight.fighters[YOU].eyes > 0 ? 0.02 : 0.2, { signs } = fight.fighters[RIVAL], shots = fight.shots.filter(s => s.who === RIVAL && s.p < 0.8 && s.name !== 'shuriken');
    const coming = [...HANDS.map(k => signs[k]).filter(s => s && s.name !== 'gather' && s.charge > early).sort((a, b) => b.charge - a.charge), ...shots]; if (!coming.length) return fight.fighters[RIVAL].gather ? { name: 'gather', v: 1, title: 'Gathers chakra', cards: ['shuriken'], calm: true } : null;
    const [first] = coming, hurts = coming.filter(s => COST[s.name].hurt), behind = shots.some(s => s.behind), flying = shots.find(s => COST[s.name].of), made = flying ? flying.name : coming.length > 1 ? comboOf(coming[0].name, coming[1].name) : null;
    if (made && !behind) return { name: made, title: JUTSU[made].name, v: 1, cards: COST[made].cuts ? ['swap'] : ['swap', 'wall'], combo: true };
    const two = !behind && hurts.length > 1, answer = behind || two || !COST[first.name].hurt ? null : answerTo(first.name);
    return { name: first.name, title: two ? `${JUTSU[hurts[0].name].short} and ${JUTSU[hurts[1].name].short}` : JUTSU[first.name].name, v: 'charge' in first ? first.charge : 1, answer, behind, two, cards: behind ? ['swap'] : two ? ['wall', 'swap'] : [answer], safe: behind ? '' : fight.fighters[YOU].toad > 0.6 ? 'Your toad will swallow it.' : fight.fighters[YOU].wall > 0.6 ? 'Your wall will stop it.' : '' };
  }
  let told = '';
  function tell(t) {
    const box = $('tell'), key = t ? `${t.name} ${t.answer} ${t.title} ${t.help}` : '';
    if (key !== told) {
      told = key; box.classList.toggle('in', !!t);
      if (t) { box.style.setProperty('--spot', `rgb(${JUTSU[t.name].rgb})`); box.querySelector('.art').innerHTML = t.pair ? t.pair.map(n => NJ.sealArt(n, true) || artOf(n)).join('') : artOf(t.name); box.classList.toggle('duo', !!t.pair); box.querySelector('b').textContent = t.title || JUTSU[t.name].name; box.querySelector('i').textContent = t.help || ''; }
    }
    if (t) put(box, 'v', t.v);
  }

  function board(gap) {
    if (!fight) { tell(null); advise(gap); return; }
    fight.fighters.forEach((f, who) => {
      const h = huds[who], bar = h.children[2], v = f.health / fight.rules.health;
      put(bar, 'v', v); bar.classList.toggle('low', v <= 0.35); bar.setAttribute('aria-valuenow', Math.round(f.health));
      put(h.children[3], 'v', f.chakra / fight.rules.chakra); h.children[3].setAttribute('aria-valuenow', Math.round(f.chakra / 10) * 10);
      const on = [['wall', 'wall', 'Wall'], ['toad', 'toad', 'Toad'], ['burn', 'black', 'Burning'], ['swap', 'swap', 'Dodge'], ['guards', 'clone', f.guards > 1 ? 'Clones ×2' : 'Clone'], ['behind', 'teleport', 'Behind'], ['eyes', 'sharingan', 'Sharingan'], ['cloak', 'cloak', 'Nine tails'], ['gather', 'gather', 'Chakra']].filter(([k]) => f[k] > 0), key = on.map(o => o[2]).join();
      if (h.key !== key) { h.key = key; h.children[4].replaceChildren(...on.map(([, n, t]) => { const s = el('span', '', t); s.style.setProperty('--spot', `rgb(${JUTSU[n].rgb})`); return s; })); }
    });
    const secs = Math.max(0, Math.ceil(fight.left)); text($('clock'), Number.isFinite(secs) ? String(secs) : '∞'); $('clock').parentElement.classList.toggle('late', secs <= 10 && fight.phase === 'fight');

    fists(wakes());
    const on = fight.phase === 'fight', me = fight.fighters[YOU], t = on && mode === 'fight' ? threat() : null, helps = net || level === 'easy' || me.eyes > 0;
    if (mode === 'intro') { const l = LESSONS[course.at]; tell(l && !course.done ? { name: l.show, pair: l.pair, v: l.pair ? 0 : chargeOf(l.show), title: `${course.at + 1} of ${LESSONS.length}: ${l.title}`, help: l.pair ? 'One finger, and an open palm' : howTo(l.show) } : null); }
    else if (mode === 'learn') { const n = lesson(); tell(n === TWICE ? { name: 'rasengan', v: 0, title: 'Two at once', help: 'One sign in each hand' } : n ? { name: n, v: chargeOf(n), title: JUTSU[n].name, help: howTo(n) } : null); }
    else tell(t && { ...t, help: t.calm ? 'A shuriken breaks that.' : t.behind ? 'From behind! Thumbs up to dodge.' : t.combo ? (fight.blocked(YOU, 'swap') && !COST[t.name].cuts ? 'Power combo! A wall takes half.' : 'Power combo! Thumbs up to dodge.') : t.safe ? t.safe : t.two ? (fight.blocked(YOU, 'wall') ? 'Two at once! Thumbs up to dodge.' : 'Two at once! Thumbs down for a wall.') : !t.answer ? '' : helps ? `${JUTSU[t.answer].name} beats it.` : '' });
    for (const n of NAMES) {
      const c = cards[n], why = on ? fight.blocked(YOU, n) : '', wait = COST[n].wait ? (me.wait[n] || 0) / COST[n].wait : 0;
      put(c.b, 'v', chargeOf(n)); put(c.b, 'w', mode === 'learn' ? 0 : wait);
      const poor = why === 'chakra' || why === 'health' || (n === 'cloak' && why === 'wait'), hint = mode === 'intro' ? !course.done && (LESSONS[course.at].pair || [LESSONS[course.at].show]).includes(n) : mode === 'learn' ? n === lesson() : !!t && (net || level !== 'hard' || me.eyes > 0) && !t.safe && t.cards.includes(n) && !why, done = mode === 'learn' && learned.has(n);
      if (c.poor !== poor) c.b.classList.toggle('poor', c.poor = poor); if (c.hint !== !!hint) c.b.classList.toggle('hint', c.hint = !!hint); if (c.done !== done) c.b.classList.toggle('done', c.done = done);
    }
    advise(gap);
  }

  // One line of advice at the bottom of your panel.
  let quiet = 0, saying = '';
  function say(html, secs) { if (html !== saying) { saying = html; if (html) $('coach').firstElementChild.innerHTML = html; $('coach').classList.toggle('off', !html); } quiet = secs; }
  let lost = 0;
  function advise(dt) {
    quiet = Math.max(0, quiet - dt); if (mode === 'menu') return say('', 0);
    lost = camera.matte.ready && !camera.someone ? lost + dt : 0;
    if (lost > 1.2) return say('<b>I can\'t see you.</b> Step in front of the camera.', 0.5);
    if (mode === 'copy') return say('<b>Move a little.</b> Your shadow is copying you.', 0.2);
    if (waits()) return say(away ? '<b>Your friend looked away.</b> The fight waits.' : '<b>The line is quiet.</b> The fight waits for your friend.', 0.3);
    if (quiet > 0) return;
    if (mode === 'intro') { const l = LESSONS[course.at]; return say(course.done ? `<b>Well done.</b> ${l.well}` : l.line + (course.t > 9 && $('signs').offsetWidth ? ` Or tap the bright ${l.pair ? 'cards' : 'card'}.` : ''), 0.2); }
    if (mode === 'fight' && fight && fight.phase === 'fight' && (net || level === 'easy') && fight.fighters[YOU].chakra < 20 && !fight.fighters[YOU].gather) return say('<b>Low on chakra.</b> Hold up a fist to gather some.', 0.5);
    if (mode === 'fight' && fight && fight.phase === 'fight' && (net || level === 'easy') && fight.fighters[RIVAL].toad > 0.4) return say('<b>That toad is hungry.</b> Wait, or it spits your attack back.', 0.3);
    if (mode === 'learn') { const n = lesson(); return say(n === TWICE ? `<b>Now two at once:</b> one sign in each hand${touch ? ', or tap two cards' : ''}.` : n ? `<b>${howTo(n)},</b> and hold it. ${learned.size} of ${NAMES.length} learned.` : '', 0.2); }
    if (fight && fight.phase === 'fight' && camera.hands.length === 2 && camera.hands.every(h => h.pose === 'two') && !all.some(h => h.seal)) return say('<b>Touch the tips</b> for a fireball, or cross them for clones.', 0.5);
    say('', 0);
  }
  // What just happened, in one line each: what beat what, and what saved whom. good: true for
  // you, false against you, null for neither.
  const mini = n => (n ? `<span class="art" style="--spot:rgb(${JUTSU[n].rgb})">${NJ.sealArt(n, true) || artOf(n)}</span>` : '');
  function tale(good, name, html, other) {
    if (mode !== 'fight' && mode !== 'intro') return; const box = $('tale'), line = el('p', good === null ? '' : good ? 'good' : 'bad', `${mini(name)}<span>${html}</span>${mini(other)}`);
    box.append(line); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => line.classList.add('old'), 2600); setTimeout(() => line.remove(), 3000);
  }
  function card(who, name) { const c = panels[who].querySelector('.card'), j = JUTSU[name]; c.querySelector('b').textContent = j.kanji; c.querySelector('span').textContent = j.short; c.style.setProperty('--spot', `rgb(${j.rgb})`); pulse(c, 'in'); }
  function shout(big, small, secs) { const s = $('shout'); s.querySelector('b').textContent = big; s.querySelector('span').textContent = small; s.style.setProperty('--secs', secs + 's'); pulse(s, 'in'); }

  /* ------------------------------------------------------------------ *
   *  Before, between and after
   * ------------------------------------------------------------------ */
  const PROBLEMS = {
    NotAllowedError: ['The camera is blocked.', touch ? 'Allow the camera for this page in your browser settings, then try again.' : 'Allow it from the icon in the address bar, then try again.'],
    NotFoundError: ['No camera found.', 'Plug one in, then try again.'],
    NotReadableError: ['Another app is using the camera.', 'Close it, then try again.'],
    Insecure: window.isSecureContext ? ['This browser cannot use the camera.', 'Open this page in Safari or Chrome instead.'] : ['This page cannot use the camera.', 'Browsers allow it on https pages, on localhost, or when you open index.html from your own computer.'],
    Ended: ['The camera stopped.', 'Check that it is plugged in, then try again.'],
    Download: ['The hand tracker did not download.', 'Check your connection, then try again.'],
    Engine: ['The hand tracker could not start here.', 'Try again in an up-to-date Chrome, Edge or Safari.']
  };
  const state = name => { document.body.dataset.state = name; };
  function fail(kind) { const [title, fix] = PROBLEMS[kind] || PROBLEMS.NotReadableError; running = false; camera.close(); hang(); menu(title, fix); }
  // The page before, between and after fights: a title, a line, and what can be pressed.
  const NOTE = 'Only a friend you fight sees your video.', PARTS = ['rivals', 'levels', 'fight', 'duel', 'accept', 'again', 'invite', 'intro', 'learn', 'help', 'back'];
  function menu(title, line, { won = false, parts, note = NOTE } = {}) {
    mode = 'menu'; fight = bot = null; clear(); sound.charge(0); sound.ambience(null); told = 'x'; tell(null); awake(false); say('', 0); $('shout').classList.remove('in');
    if (title) { $('title').textContent = title; $('pitch').textContent = line; } $('note').textContent = note; $('menu').classList.toggle('won', won); $('menu').classList.toggle('direct', note === DIRECT); state('menu');
    parts = parts || (invited() ? ['accept', 'intro', 'help', 'back'] : ['rivals', 'levels', 'fight', 'duel', 'intro', 'learn', 'help']); for (const id of PARTS) $(id).hidden = !parts.includes(id);
    fists(false); // whoever is new here starts with the introduction
    const fresh = !prefs.taught && !invited(); $('intro').className = fresh ? 'big' : 'plain'; $('intro').style.order = fresh ? -1 : ''; $('fight').classList.toggle('second', fresh);
  }
  const invited = () => !!code && !net;
  function home() {
    if (invited()) menu('A friend wants to fight you.', 'You see each other cut out of your rooms. The fight starts once you are both here.', { note: DIRECT });
    else menu(named() ? `Fight ${them().name}.` : 'Fight yourself.', named() ? them().line : 'Your hand signs throw jutsu across the page. Your rival is a dark copy of you.');
  }
  function over(winner, wins) {
    if (winner === YOU && !prefs.taught) { prefs.taught = true; keep(); } // whoever wins needs no introduction
    const score = `${wins[YOU]}:${wins[RIVAL]}`, up = LEVELS[LEVELS.findIndex(l => l[0] === level) + 1], won = winner === YOU, title = won ? `You win ${score}` : winner === null ? `A draw, ${score}` : `${rival()} wins ${wins[RIVAL]}:${wins[YOU]}`, tip = 'Watch the sign, then answer: dragon beats fire, fire beats Rasengan, Rasengan beats Chidori, Chidori beats dragon.';
    if (won) sound.play('learned');
    if (net) return menu(title, won ? 'Your friend may want revenge.' : tip, { won, parts: ['again', 'back'], note: DIRECT });
    menu(title, won ? `${them().win} ${up ? `${up[1]} is waiting for you.` : 'Try another rival.'}` : tip, { won });
    $('fight').firstElementChild.textContent = 'Fight again';
  }

  /* ------------------------------------------------------------------ *
   *  A friend. One of the two browsers is the judge: it runs the rules for both. The other
   *  one shows what the judge says.
   * ------------------------------------------------------------------ */
  const DIRECT = 'Your picture goes straight to your friend, without your room.';
  let code = codeIn(location.hash), friend = null, sender = null, again = [false, false], away = false, happened = [], sentAt = 0, spokeAt = 0, help = 0, lackedAt = -1e4, frames = 0, pictures = 0, singles = 0;
  const debug = /[#&]debug/.test(location.hash), gauge = /[#&]speed/.test(location.hash) ? document.body.appendChild(Object.assign(document.createElement('p'), { className: 'gauge' })) : null;
  // With #speed in the address: how fast this device and the line are.
  if (gauge) setInterval(async () => {
    const { hands, people } = camera.vision.cost, f = frames, n = friend ? friend.count : 0, one = friend ? friend.stills : 0, video = n - pictures, single = one - singles, r = v => Math.round(v || 0); frames = 0; pictures = n; singles = one;
    const line = net && net.met ? `, line ${r(await net.ping())} ms there and back, friend's video ${video} a second (${friend.video.videoWidth} by ${friend.video.videoHeight}${friend.video.paused ? ', stopped' : ''}), single pictures ${single}` : '';
    gauge.textContent = `${f} pictures a second, hands ${r(hands)} ms, outline ${r(people)} ms${line}`;
  }, 1000);
  const setHash = () => { try { history.replaceState(null, '', (code ? '#vs=' + code : '#') + (debug ? (code ? '&' : '') + 'debug' : '') + (gauge ? '&speed' : '')); } catch (e) { /* opened from a folder */ } };
  const waits = () => !!net && mode === 'fight' && (away || !net.met || net.silent > 2500);

  function goFriend() {
    const mine = !code; if (mine) { code = newCode(); setHash(); }
    friend = friend || new Friend(); sender = sender || new Sender();
    const line = (net = new Online({ met: () => { clearTimeout(help); goDuel(); }, left: () => lobby('Your friend left.', 'The link still works. The fight starts again when they come back.', true), full: () => part('This fight is full.', 'Two players are already in it. Ask your friend for a new link.'), old: () => part('Your pages do not match.', 'One of you has an older version of the game. Reload the page on both sides.'), stream: s => friend.watch(s), still: b => friend.still(b), sees: () => away || !friend.lacks, hear }));
    line.open(code, sender.stream).catch(e => { console.error(e); if (net === line) part('The connection did not start.', 'Reload the page, then try again.'); });
    if (mine) lobby('Send this link to a friend.', 'The fight starts as soon as they open it.', true); else lobby('Looking for your friend.', 'The fight starts by itself.', false);
  }
  function lobby(title, line, link) {
    menu(title, line, { parts: link ? ['invite', 'back'] : ['back'], note: DIRECT }); friend.watch(null);
    if (link) showLink(); clearTimeout(help);
    help = setTimeout(() => { if (net && !net.met) $('pitch').textContent = 'Still waiting. If both pages are open, try the same Wi-Fi: some networks do not allow direct connections.'; }, 25000);
  }
  function hang() { clearTimeout(help); if (net) net.close(); net = null; if (friend) friend.watch(null); foe = shadow; worlds[RIVAL] = shadow.world; }
  // Leaves the friend for good, and says why.
  function part(title, line) { hang(); code = ''; setHash(); if (title) menu(title, line); else home(); }

  function showLink() {
    const link = linkTo(code); $('link').textContent = link.replace('https://', ''); $('copy').firstElementChild.textContent = 'Copy link'; $('share').hidden = !navigator.share;
    script('js/lib/qr.js?v=1').then(() => {
      const dots = QR.make(link), n = dots.length + 4, k = Math.floor(320 / n), c = $('qr'), x = c.getContext('2d'); c.width = c.height = n * k;
      x.fillStyle = '#fff'; x.fillRect(0, 0, n * k, n * k); x.fillStyle = '#15131c'; dots.forEach((row, j) => row.forEach((on, i) => { if (on) x.fillRect((i + 2) * k, (j + 2) * k, k, k); }));
    }).catch(() => { $('qr').hidden = true; });
  }

  function goDuel() {
    clear(); again = [false, false]; away = false; happened = []; bot = null; foe = friend; worlds[RIVAL] = friend.world;
    fight = net.judge ? new Fight() : new Mirror(m => net.send(m));
    place = PLACES[0]; shows[RIVAL].scene = new NJ.places.Scene(place, shows[RIVAL].W, shows[RIVAL].H); mode = 'fight'; resetBoard(); state('live'); awake(true); if (document.hidden) net.send({ k: 'away', on: true });
  }
  // Ten times a second: the judge sends the fight, and both send where their hands are.
  function report(now, news) {
    if (net.judge) { happened.push(...news); if (happened.length || now - sentAt > 90) { net.send(pack(fight, happened), !happened.length); happened = []; sentAt = now; } }
    const { eyes } = camera.world, glow = !!eyes && (shows[YOU].wantsEyes || late[YOU] > 0), r = v => Math.round(v * 1e4) / 1e4, point = p => ({ x: r(p.x), y: r(p.y) });
    if (now - spokeAt < (glow ? 60 : 100)) return; spokeAt = now;
    net.send({ k: 'me', there: !!camera.matte.box, lacks: friend.lacks, hands: HANDS.map(k => places[k] && { ...point(places[k]), size: r(places[k].size) }), eyes: glow ? eyes.map(e => ({ ...point(e), r: r(e.r), lid: e.lid.map(point) })) : null }, true);
  }
  function hear(m) {
    if (m.k === 'me') { friend.about(m); if (m.lacks) lackedAt = performance.now(); }
    else if (m.k === 'away') { away = !!m.on; last = 0; }
    else if (m.k === 'again') { again[RIVAL] = true; if (mode === 'menu' && !again[YOU]) $('pitch').textContent = 'Your friend wants to fight again.'; both(); }
    else if (fight && net.judge) obey(fight, m);
    else if (fight && m.k === 'fight') fight.hear(m);
  }
  const both = () => { if (again[YOU] && again[RIVAL]) goDuel(); };
  function askAgain() { if (!net || !net.met) return; again[YOU] = true; net.send({ k: 'again' }); $('again').hidden = true; $('pitch').textContent = 'Waiting for your friend.'; both(); }

  async function begin(next) {
    if (starting) return; starting = true; sound.unlock(); setTimeout(() => sound.play('clap'), 60);
    try {
      if (!running) {
        const bar = document.querySelector('.load'), show = (p, waiting) => { const v = Math.round(p * 100); bar.style.setProperty('--p', p); bar.setAttribute('aria-valuenow', v); bar.querySelector('b').textContent = waiting ? 'Allow the camera to begin' : v < 100 ? `Loading the hand tracker, ${v}%` : 'Warming up'; };
        state('loading'); show(0); layout();
        await camera.start(show);
        const { vision } = camera; size = !vision.fast ? 2 : vision.pace < 30 ? 0 : vision.pace < 70 ? 1 : 2; lag = 0; // the start-up test showed how fast this device is
        running = true; last = 0; layout(); requestAnimationFrame(tick);
      }
      awake(true); next();
    } catch (e) { if (!e.kind) console.error(e); fail(e.kind); } finally { starting = false; }
  }

  // Your shadow takes shape: it needs a few seconds of you. The first time it waits a little
  // for the face tracker, which gives it red eyes in the right place.
  let copyFor = 0, waited = 0;
  function goRival() { if (!named()) return goCopy(); clear(); shadow.be(prefs.rival); state('live'); sound.play('surge'); resetBoard(); goFight(); }
  function goCopy() { clear(); shadow.be('shadow'); shadow.forget(); mode = 'copy'; copyFor = waited = 0; fight = bot = null; place = PLACES[0]; shows[RIVAL].scene = new NJ.places.Scene(place, shows[RIVAL].W, shows[RIVAL].H); state('live'); shadow.sink = 1; sound.play('surge'); resetBoard(); }
  function copying(dt) {
    const s = shows[RIVAL]; if (Math.random() < dt * 7) s.poof(s.W * (0.3 + 0.4 * Math.random()), s.H * (0.75 + 0.2 * Math.random()), s.U * 0.3, 1, true);
    waited += dt; if (camera.vision.faceModel || !camera.vision.faceLoading || waited > 6) copyFor += dt;
    if (copyFor > 2.8 && (shadow.frames.length >= 14 || copyFor > 5 && shadow.copied || copyFor > 9)) goFight();
  }
  function goFight() { mode = 'fight'; fight = new Fight(); bot = new Bot(fight, RIVAL, level, prefs.rival); letGo(); }
  function resetBoard() { huds[RIVAL].firstElementChild.textContent = net ? 'Friend' : them().name; huds.forEach(h => { h.key = null; h.querySelectorAll('.pips i').forEach(p => p.classList.remove('on')); put(h.children[2], 'v', 1); put(h.children[3], 'v', 0.6); h.children[4].replaceChildren(); h.children[2].classList.remove('low'); }); text($('clock'), '60'); $('clock').parentElement.classList.remove('late'); }

  // Practice: a log to hit, no clock, and one sign after the other.
  const TWICE = 'twice', learned = new Set(), ORDER = ['rasengan', 'gather', 'shuriken', 'swap', 'wall', 'dragon', 'chidori', 'fire', 'teleport', 'clone', 'sharingan', 'toad', 'cloak', TWICE], lesson = () => ORDER.find(n => !learned.has(n)); let gathered = 0;
  function know(name) { if (learned.has(name)) return; learned.add(name); if (!prefs.known.includes(name)) { prefs.known.push(name); keep(); } say(`<b>That was ${JUTSU[name].name}.</b> ${JUTSU[name].does || `It beats ${JUTSU[COST[name].beats].name}.`}`, 3); }
  function goLearn() {
    clear(); learned.clear(); mode = 'learn'; bot = null; resetBoard(); state('live');
    fight = new Fight({ round: Infinity, free: true, endless: true, start: 100, regen: 400, ready: 0.4 });
    const cast = fight.cast.bind(fight), before = { hand: '', t: -9 };
    fight.cast = (who, name, hand) => {
      const why = cast(who, name, hand), twice = !why && learned.size === NAMES.length && name !== 'shuriken' && before.hand !== hand && fight.t - before.t < 1.2; if (!why) Object.assign(before, { hand, t: fight.t });
      if (twice) { learned.add(TWICE); say('<b>That was two at once.</b> One attack cannot answer both.', 3); ending = setTimeout(() => menu('You know them all.', 'Dragon beats fire, fire beats Rasengan, Rasengan beats Chidori, Chidori beats dragon. Now use them in a fight.', { won: true }), 4200); }
      if (!why) know(name); fight.fighters[RIVAL].health = Math.max(40, fight.fighters[RIVAL].health); return why; };
  }

  // The introduction: six small things to do, one after the other. The rival waits for you,
  // so that an answer always meets what it is meant for.
  const LESSONS = [
    { show: 'rasengan', title: 'Attack', line: '<b>Show your open palm,</b> and hold it still.', well: 'It costs chakra, the blue bar.', prep: f => { f.chakra = 50; }, is: e => e.type === 'hit' && e.who === RIVAL },
    { show: 'gather', title: 'Chakra', line: '<b>Hold up a fist,</b> and watch the blue bar.', well: 'Chakra also comes back by itself, only slower.', prep: f => { f.chakra = 8; }, full: 72 },
    { show: 'shuriken', title: 'Shuriken', line: '<b>Push your fist at the camera,</b> fast.', well: 'A shuriken is weak, but it costs nothing.', is: e => e.type === 'cast' && e.who === YOU && e.name === 'shuriken' },
    { show: 'rasengan', title: 'Beat an attack', foe: 'chidori', line: '<b>Chidori is coming.</b> Rasengan beats it: open palm.', well: 'The arrows between the cards show what beats what.', is: e => e.type === 'beats' && e.who === YOU, met: f => f.shots.some(s => s.who === YOU && s.name === 'rasengan' && s.p < 0.4) },
    { show: 'wall', title: 'Defend', foe: 'dragon', line: '<b>A Water dragon is coming.</b> Thumbs down raises a wall.', well: 'Or dodge: thumbs up, just before it hits you.', is: e => (e.type === 'block' || e.type === 'dodge') && e.who === YOU && e.name === 'dragon', met: f => f.fighters[YOU].wall > 0 },
    { show: 'blaze', title: 'Power combo', pair: ['fire', 'rasengan'], line: '<b>One finger up, and your other palm open.</b> Both at once.', well: 'No single attack can stop that one.', prep: f => { f.chakra = 100; }, is: e => e.type === 'fuse' && e.who === YOU }
  ], course = { at: 0, t: 0, foe: 0, done: 0 };
  function goIntro() {
    clear(); mode = 'intro'; bot = null; shadow.be(named() ? prefs.rival : 'shadow'); resetBoard(); state('live'); fight = new Fight({ round: Infinity, endless: true, ready: 0.5 }); turnTo(0);
  }
  function turnTo(n) { Object.assign(course, { at: n, t: 0, foe: 0, done: 0 }); letGo(); const l = LESSONS[n], me = fight.fighters[YOU]; me.wait = {}; if (l.prep) l.prep(me); }
  function teach(e) {
    const l = LESSONS[course.at]; if (course.done) return;
    if (l.is && l.is(e)) { course.done = 0.001; sound.play('learned'); say('', 0); } else if (l.foe && e.type === 'hit' && e.who === YOU) say('<b>Too late.</b> Here it comes again.', 2);
  }
  function lecture(dt) {
    const l = LESSONS[course.at], [me, other] = fight.fighters; if (fight.phase !== 'fight') return; me.health = Math.max(70, me.health); other.health = Math.max(40, other.health); course.t += dt;
    if (l.full && !course.done && me.chakra >= l.full) { course.done = 0.001; sound.play('learned'); }
    if (course.done) {
      fight.tell(RIVAL, 'R', null); if ((course.done += dt) < 3.6) return;
      if (course.at + 1 < LESSONS.length) return turnTo(course.at + 1);
      prefs.taught = true; keep(); return menu('Now you can fight.', 'Keep an eye on your chakra, and on the sign your rival makes. Start with Easy.', { won: true });
    }
    if (!l.foe) return; me.chakra = Math.max(me.chakra, 60); other.chakra = 100; course.foe += dt; const t = course.foe - 1.3; if (t < 0) return;
    if (l.met(fight) || t > 8) { course.foe = -2.6; me.wait = {}; fight.cast(RIVAL, l.foe); } else fight.tell(RIVAL, 'R', l.foe, Math.min(0.96, t / 2.4));
  }

  // The page that explains everything: what beats what, and what saves you.
  function guide() {
    if ($('ring').children.length) return;
    const pic = n => { const e = el('span', 'art', artOf(n)); e.style.setProperty('--spot', `rgb(${JUTSU[n].rgb})`); return e; }, one = n => { const e = pic(n); e.innerHTML = NJ.sealArt(n, true) || artOf(n); return e; }, cell = (n, ...more) => { const e = el('div', 'who-' + n); e.append(pic(n), ...more); return e; };
    for (const n of [...ATTACKS].sort((a, b) => NAMES.indexOf(a) - NAMES.indexOf(b)).concat('dragon')) { if ($('ring').children.length) $('ring').append(el('i', '', 'beats')); $('ring').append(cell(n, el('b', '', JUTSU[n].short), el('small', '', howTo(n)))); }
    for (const n of COMBOS) { const e = el('div'); e.append(one(COST[n].of[0]), el('i', '', '+'), one(COST[n].of[1]), el('b', '', JUTSU[n].name), el('small', '', JUTSU[n].does)); $('combos').append(e); }
    for (const n of ['gather', 'shuriken']) { const w = el('div'); w.append(el('b', '', JUTSU[n].name), el('small', '', howTo(n)), el('p', '', n === 'gather' ? 'Your other hand has to rest. You get hurt more meanwhile, and any hit breaks your focus.' : 'Costs nothing. It does little harm, and every jutsu brushes it aside, but it breaks the focus of a rival who gathers chakra.')); $('basics').append(cell(n, w)); }
    const SAVES = { toad: ['Swallows the next attack from the front within three seconds, and spits it back. A power combo is too big for it.'], swap: ['Dodges everything for one second, from behind too.'], wall: ['Stops everything from the front for three seconds.'], clone: ['Your clones take the next two hits from the front. A dragon takes both at once.'], teleport: ['Dodges for a moment. Your next attack comes from behind, and only a dodge can stop it.'], sharingan: ['Shows the next sign early. Attacks on you are slower.'], cloak: ['Only at low health, once a round. You hit harder and get hurt less.'] };
    for (const [n, [text]] of Object.entries(SAVES).sort(([a], [b]) => NAMES.indexOf(a) - NAMES.indexOf(b))) { const w = el('div'); w.append(el('b', '', JUTSU[n].name), el('small', '', howTo(n)), el('p', '', text)); $('saves').append(cell(n, w)); }
  }

  let lock = null;
  async function awake(on) { try { if (!on) { if (lock) lock.release(); lock = null; } else if (navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { /* not now */ } }

  for (const [id, label] of LEVELS) {
    const b = el('button', '', `<span>${label}</span>`); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.level = id;
    b.addEventListener('click', () => choose(id)); $('levels').append(b);
    b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); choose(LEVELS[(LEVELS.findIndex(l => l[0] === level) + d + 3) % 3][0]); $('levels').querySelector('[aria-checked="true"]').focus(); } });
  }
  for (const r of RIVALS) {
    const b = el('button', '', `<canvas width="120" height="120"></canvas><span>${r.name}</span>`), x = b.firstChild.getContext('2d'), f = (NJ.rivals.frames(r.id) || shadow.ink)[0], k = r.id === 'shadow' ? 0.4 : 0.38; b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.rival = r.id; b.style.setProperty('--spot', r.color);
    x.fillStyle = r.color; x.fillRect(0, 0, 120, 120); x.drawImage(f.c, 60 - f.w * k / 2, 50 - (r.id === 'shadow' ? 170 : 232) * k, f.w * k, f.h * k); $('rivals').append(b);
    b.addEventListener('click', () => { pick(r.id); home(); });
    b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); pick(RIVALS[(RIVALS.findIndex(q => q.id === prefs.rival) + d + RIVALS.length) % RIVALS.length].id); home(); $('rivals').querySelector('[aria-checked="true"]').focus(); } });
  }
  // Who is on the cover is who you fight.
  function pick(id) {
    prefs.rival = NJ.rivals.by(id).id; keep(); for (const b of $('rivals').children) { const on = b.dataset.rival === prefs.rival; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
    const c = $('hero'), x = c.getContext('2d'), f = (NJ.rivals.frames(prefs.rival) || shadow.ink)[0], k = Math.min(c.width / f.w, c.height / f.h); x.clearRect(0, 0, c.width, c.height); x.drawImage(f.c, (c.width - f.w * k) / 2, c.height - f.h * k, f.w * k, f.h * k); $('menu').style.setProperty('--foe', them().color); if (!net) huds[RIVAL].firstElementChild.textContent = them().name; $('fight').firstElementChild.textContent = 'Fight';
  }
  function choose(id) { level = prefs.level = LEVELS.some(l => l[0] === id) ? id : 'easy'; keep(); for (const b of $('levels').children) { const on = b.dataset.level === level; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } }
  function mute(on) { prefs.muted = on; sound.mute(on); $('sound').setAttribute('aria-pressed', !on); keep(); }

  $('fight').addEventListener('click', () => begin(goRival)); $('intro').addEventListener('click', () => begin(goIntro)); $('learn').addEventListener('click', () => begin(goLearn));
  $('help').addEventListener('click', () => { guide(); $('guide').showModal(); }); $('close').addEventListener('click', () => $('guide').close()); $('guide').addEventListener('click', e => { if (e.target === $('guide')) $('guide').close(); });
  $('sound').addEventListener('click', () => { mute(!prefs.muted); sound.unlock(); });
  // On a phone the cards can lie on the sides of your picture, below it, or be gone.
  const WHERE = { side: 'Cards on the sides.', below: 'Cards below.', off: 'Cards hidden.' };
  function deal(where) { prefs.cards = WHERE[where] ? where : 'side'; document.body.dataset.cards = prefs.cards; $('cards').setAttribute('aria-label', `${WHERE[prefs.cards]} Press to change`); keep(); }
  $('cards').addEventListener('click', () => { const all = Object.keys(WHERE); deal(all[(all.indexOf(prefs.cards) + 1) % all.length]); say(`<b>${WHERE[prefs.cards]}</b>${prefs.cards === 'off' ? ' Your hands still work.' : ''}`, 1.6); });
  $('duel').addEventListener('click', () => begin(goFriend)); $('accept').addEventListener('click', () => begin(goFriend)); $('again').addEventListener('click', askAgain);
  for (const id of ['leave', 'back']) $(id).addEventListener('click', () => { if (net || (id === 'back' && code)) part(); else home(); });
  $('copy').addEventListener('click', async () => {
    const done = t => { $('copy').firstElementChild.textContent = t; };
    try { await navigator.clipboard.writeText(linkTo(code)); done('Copied'); } catch (e) { getSelection().selectAllChildren($('link')); done('Now press copy'); }
  });
  $('share').addEventListener('click', () => navigator.share({ title: 'Naruto Battle', text: 'Fight me!', url: linkTo(code) }).catch(() => {}));
  addEventListener('hashchange', () => { const c = codeIn(location.hash); if (c && c !== code && !net) { code = c; home(); } });
  addEventListener('pagehide', () => { if (net) net.close(); });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === 'Escape' && mode !== 'menu') return $('leave').click();
    if (e.key.toLowerCase() === 'm') return $('sound').click();
    if (e.key.toLowerCase() === 't') return press('toad');
    if (e.key === ' ' && mode !== 'menu') { e.preventDefault(); return press('shuriken'); }
    const n = /^\d$/.test(e.key) && KEYS[(+e.key + 9) % 10]; if (n) { if (n === 'gather') down = true; press(n === 'gather' && wakes() ? 'cloak' : n); }
  });
  addEventListener('keyup', () => { down = false; });
  document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); last = 0; if (net) net.send({ k: 'away', on: document.hidden }); if (!document.hidden && running) { camera.wake(); letGo(); sound.charge(0); if (mode !== 'menu') awake(true); } });

  choose(level); pick(prefs.rival); mute(prefs.muted); deal(prefs.cards); home(); layout();
  if (debug) window.debug = { camera, shadow, shows, worlds, air, sound, holds, letGo, press, tale, get fight() { return fight; }, get bot() { return bot; }, get mode() { return mode; }, get net() { return net; }, get friend() { return friend; }, get sender() { return sender; }, get size() { return size; }, set level(l) { choose(l); }, set rival(r) { pick(r); home(); }, course, punches, learned };
})();

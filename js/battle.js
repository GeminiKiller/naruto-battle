/*
 * battle.js: the game. Turns hands into signs and signs into casts, tells the panels what to
 * show when the rules say that something happened, and keeps the score on the page.
 */
(function () {
  'use strict';
  const { readSeal, SealHold, clamp } = NJ.seals, { Fight, JUTSU: COST, ATTACKS, answerTo } = NJ.rules, { Bot } = NJ.bot;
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
    swap: { tip: 'Thumbs up', name: 'Substitution', short: 'Swap', kanji: '変わり身の術', rgb: '73,190,103', how: 'Thumbs up', does: 'Dodges whatever hits you in the next second.' },
    clone: { tip: 'Cross your fingers', name: 'Shadow clone', short: 'Clones', kanji: '影分身の術', rgb: '255,142,46', how: 'Cross two fingers of each hand', one: 'Two fingers, sideways', does: 'Your clones take the next two hits.' },
    teleport: { tip: 'Two fingers', name: 'Teleport', short: 'Teleport', kanji: '飛雷神の術', rgb: '255,212,0', how: 'Two fingers up', does: 'You are behind your rival. Only a dodge can stop your next attack.' },
    sharingan: { tip: 'Make a ring', name: 'Sharingan', short: 'Sharingan', kanji: '写輪眼', rgb: '232,60,68', how: 'Thumb and index make a ring', does: 'You see the next sign early, and attacks on you are slower.' },
    cloak: { tip: 'Raise a fist', name: 'Nine tails', short: 'Nine tails', kanji: '九尾の衣', rgb: '255,110,50', how: 'Raise a fist', does: 'You hit harder and get hurt less.' }
  };
  const NAMES = Object.keys(JUTSU), howTo = n => (touch && JUTSU[n].one) || JUTSU[n].how, artOf = n => (touch && NJ.sealArt(n, true)) || NJ.sealArt(n);
  const LEVELS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];

  const KEEP = 'naruto_battle';
  const prefs = { muted: false, level: 'easy', known: [], ...(() => { try { return JSON.parse(localStorage.getItem(KEEP)); } catch (e) { return null; } })() };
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
  const camera = new Camera({ onHands: think, onLost: fail }), shadow = new Shadow(), hold = new SealHold({ clone: 0.45, fire: 0.45, swap: 0.4, teleport: 0.55, cloak: 0.7, rasengan: 0.5, chidori: 0.45, default: 0.5 });
  const shows = [new NJ.effects.Show($('you'), sound, { calm }), new NJ.effects.Show($('rival'), far, { calm, free: 0.27 })], worlds = [camera.world, shadow.world], air = new Air($('air'), sound, calm);
  const panels = [$('panel-0'), $('panel-1')], huds = [$('hud-0'), $('hud-1')];
  const upright = () => innerWidth <= innerHeight;
  let foe = shadow, net = null;                       // the rival's body, and the line to a friend
  const rival = () => (net ? 'Your friend' : 'Your shadow');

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
  const chest = who => { const { box } = worlds[who].matte; return spot(who, box ? clamp(box.cx, 0.15, 0.85) : 0.5, box ? clamp(box.top + 0.42 * (1 - box.top), 0.3, 0.75) : 0.6); };

  /* ------------------------------------------------------------------ *
   *  Your hands
   * ------------------------------------------------------------------ */
  const glimpse = { L: null, R: null }; let hand = null, pressed = null;
  function think({ hands, merged }, dt) {
    const w = camera.world, { seal, palms } = readSeal(hands, merged);
    // A power has to be seen twice in a row: on a slow device one bad look would last long
    // enough to light it.
    for (const k of ['L', 'R']) { const h = palms[k], was = glimpse[k]; glimpse[k] = h && h.power; if (h && was !== h.power) palms[k] = null; }
    const palm = palms.R || palms.L, name = seal || (palm && palm.power) || null;
    if (palm) hand = palm;
    if (hands.length) {
      const n = hands.length, to = { x: hands.reduce((t, h) => t + h.palm.x, 0) / n, y: hands.reduce((t, h) => t + h.palm.y, 0) / n, size: Math.max(...hands.map(h => h.size)) * (n > 1 ? 1.25 : 1) }, a = w.at;
      w.at = a ? { x: a.x + (to.x - a.x) * 0.5, y: a.y + (to.y - a.y) * 0.5, size: a.size + (to.size - a.size) * 0.5 } : to;
    } else if (!hold.seal) w.at = null;
    if (!fight || fight.phase !== 'fight') { hold.reset(); w.palms = { L: null, R: null }; w.held = null; w.charge = 0; sound.charge(0); return; }
    if (pressed) return; // a tapped sign is being held instead
    // The ball of light grows in the hand that calls it, and only if it can be thrown.
    const lit = !seal && palm && hold.spent !== palm.power && !fight.blocked(YOU, palm.power);
    w.palms = { L: lit && palms.L === palm ? palm : null, R: lit && palms.R === palm ? palm : null };
    w.held = name; charge(hold.update(name, dt));
  }
  function charge(ready) {
    const w = camera.world; w.charge = hold.charge; sound.charge(hold.charge);
    if (hold.seal) w.rgb = JUTSU[hold.seal].rgb;
    fight.tell(YOU, hold.seal, hold.charge);
    if (ready) { sound.play('seal', { step: ATTACKS.indexOf(ready) + 1 }); fight.cast(YOU, ready); }
  }
  // A click or a key makes the same sign for you, and takes just as long.
  function press(name) { if (!running || !fight || fight.phase !== 'fight' || pressed) return; sound.unlock(); hold.reset(); pressed = { name }; }
  function pressing(dt) {
    if (!pressed) return; const w = camera.world; w.at = w.at || { x: 0.5 * camera.aspect, y: 0.7, size: 0.12 };
    const ready = hold.update(pressed.name, dt); charge(ready); if (ready || fight.phase !== 'fight') { pressed = null; hold.spent = null; }
  }

  /* ------------------------------------------------------------------ *
   *  What the rules say, and how it looks
   * ------------------------------------------------------------------ */
  const CRY = { fire: 'ドカァン', rasengan: 'ギュドン', chidori: 'バチィッ', dragon: 'ザッパァン' };
  const guests = [null, null];                        // who stands behind whom after a teleport
  const HAPPENS = {
    ready({ round }) {
      clear(); place = PLACES[(round - 1) % PLACES.length]; shows[RIVAL].scene = new NJ.places.Scene(place, shows[RIVAL].W, shows[RIVAL].H);
      if (mode === 'fight') { shout(`Round ${round}`, '', 1.7); sound.play('gong', { level: 0.7 }); sound.ambience(place.sound || place.id); }
    },
    fight() { if (mode === 'fight') { shout('Fight!', '', 0.9); sound.play('gong', { pitch: 1.5 }); } },

    cast({ who, name, behind }) {
      const show = shows[who], w = worlds[who], j = COST[name];
      card(who, name);
      if (who === YOU && navigator.vibrate) navigator.vibrate(25);
      if (who === RIVAL) foe.strike();
      if (j.hurt) {
        if (name === 'fire') { w.lips = who === YOU ? camera.lips() : null; show.cast('fire', w); }
        else if (name === 'dragon') { if (w.matte.box) show.cast('dragon', w); }
        else palmOf(who).force(name, j.wind, who === RIVAL ? foe.spot : null);
        return;
      }
      if (!w.matte.box) { if (name === 'cloak' || name === 'swap') sound.play('poof'); if (name !== 'teleport') return; }
      if (name === 'clone') show.guard(4, w);
      else if (name === 'teleport') arrive(who);
      else if (name !== 'sharingan' || w.eyes) show.cast(name, w);
      else late[who] = who === YOU ? 0.8 : 4; // the rival may be away: once back, the eyes glow
      if (who === YOU && mode === 'fight') say(`<b>${JUTSU[name].name}.</b> ${JUTSU[name].does}`, 2.6);
      if (who === YOU && name === 'cloak') sound.play('roar');
    },

    beats({ who, id, lost, other }) {
      const at = air.finish(lost, 'clash'); if (!at) return;
      air.star(at.x, at.y, air.U * 0.3, SPOT[fight.shots.find(s => s.id === id)?.name || other]); air.say('ズバァッ', at.x, at.y - air.U * 0.2, 0.11, '#ffd400', { life: 0.7 }); sound.play('clash'); jolt(0.5); freeze(0.07);
      if (who === YOU) say('<b>Yours is stronger.</b> It goes straight through.', 1.6);
    },
    clash({ ids }) {
      const at = air.finish(ids[0], 'clash') || air.finish(ids[1], 'clash'); air.finish(ids[1], 'clash'); if (!at) return;
      air.star(at.x, at.y, air.U * 0.34, '#ffd400'); air.say('ガキィン', at.x, at.y - air.U * 0.22, 0.12, '#ffd400', { life: 0.8 }); sound.play('clash'); jolt(0.6); freeze(0.07);
    },

    hit({ who, name, id, hurt, strong }) {
      const show = shows[who], at = air.finish(id, 'hit') || chest(who), big = strong || hurt >= 24;
      air.star(at.x, at.y, air.U * (big ? 0.42 : 0.3), SPOT[name]); air.say(CRY[name], at.x, at.y - air.U * (big ? 0.3 : 0.22), big ? 0.15 : 0.115, SPOT[name], { life: 0.9, wait: 0.04 });
      sound.play('hit', { level: big ? 1.1 : 0.85, side: who === YOU ? -0.3 : 0.3 }); if (name === 'dragon') sound.play('splash'); if (name === 'chidori') sound.play('zap', { level: 0.7 }); if (name === 'fire') sound.play('ignite', { level: 0.7 });
      show.shake(big ? 1 : 0.75); show.focus((at.x - boxes[who].x) / boxes[who].w, (at.y - boxes[who].y) / boxes[who].h, 0.35, '#15131c');
      if (who === RIVAL) foe.struck(); else { if (navigator.vibrate) navigator.vibrate(big ? [60, 40, 60] : 60); }
      if (!calm) pulse(panels[who], 'hurt'); freeze(big ? 0.12 : 0.07);
    },
    guard({ who, id, left }) {
      const at = air.finish(id, 'guard') || chest(who); air.star(at.x, at.y, air.U * 0.22, '#dfe2ec'); air.poof(at.x, at.y, air.U * 0.2); sound.play('hit', { level: 0.45 }); shows[who].guard(left * 2, worlds[who]);
      if (who === YOU) say(left ? '<b>A clone took it.</b> One more hit covered.' : '<b>Your last clone is gone.</b>', 1.8);
    },
    dodge({ who, id, how }) { const at = air.finish(id, 'dodge') || chest(who); air.say('ヒュッ', at.x, at.y, 0.1, '#fff', { life: 0.6 }); sound.play('whoosh', { from: 2400, to: 300, dur: 0.3 }); if (who === YOU) say(how === 'swap' ? '<b>Dodged.</b> It hit a log.' : '<b>Dodged.</b> You were already gone.', 1.6); },

    refused({ who, name, why }) {
      if (who !== YOU) return; pulse(cards[name].b, 'no'); sound.play('knock', { level: 0.3, pitch: 1.5 });
      say(why === 'chakra' ? `<b>Not enough chakra</b> for ${JUTSU[name].name}. It comes back by itself.` : why === 'health' ? '<b>Nine tails only wakes</b> when your health is low.' : `<b>${JUTSU[name].name}</b> needs a moment before you can use it again.`, 1.8);
    },
    ends({ who, what }) { if (what === 'behind') leave(who); },

    round({ winner, why, wins }) {
      air.reset(); for (const w of [YOU, RIVAL]) { leave(w); for (const p of Object.values(shows[w].palms)) p.forced = 0; if (shows[w].fire) shows[w].fire.end(); shows[w].guard(0, worlds[w]); }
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
  const palmOf = who => { const { palms } = shows[who]; if (who === RIVAL) return palms.L; return palms.R.on ? palms.R : palms.L.on ? palms.L : hand && hand.side === 'L' ? palms.L : palms.R; };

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
    for (const s of fight.shots) {
      if (s.t < s.wind || air.has(s.id)) continue;
      const { who, name } = s, w = worlds[who], show = shows[who], m = w.matte.mouth, palm = palmOf(who); let from;
      if (guests[who]) { from = spot(1 - who, guests[who].side, 0.55); }
      else if (name === 'fire') from = spot(who, m ? m.x : 0.5, m ? m.y + 0.12 : 0.5);
      else if (name === 'dragon') from = spot(who, 0.5, 0.35);
      else from = palm.on ? spot(who, palm.x / show.W, palm.y / show.H) : chest(who);
      if (name === 'fire' && show.fire) show.fire.end();
      if (s.behind) { leave(who); from = from || chest(who); }
      for (const p of Object.values(show.palms)) p.forced = 0;
      air.launch(s, from, s.behind ? [0.5, 1.5] : who === YOU ? [1.15, 0.95] : [0.8, 1.35]);
      sound.play('whoosh', { from: who === YOU ? 500 : 1800, to: who === YOU ? 2600 : 400, dur: 0.45, level: 0.6, side: who === YOU ? 0 : 0.3 }); if (name === 'dragon') sound.play('roar', { pitch: 1.25, level: 0.7 });
    }
  }
  function clear() { clearTimeout(ending); shows.forEach(s => s.reset()); guests[0] = guests[1] = null; air.reset(); foe.reset(); late = [0, 0]; hold.reset(); pressed = null; slow = still = 0; panels.forEach(p => p.classList.remove('out')); for (const c of document.querySelectorAll('.card')) c.classList.remove('in'); }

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
      const show = shows[YOU], copying = mode === 'copy', cut = copying || show.layered, seen = !!net && mode === 'fight';
      if (!camera.step(now, { cut, matte: show.needsMatte || copying, always: seen, eyes: show.wantsEyes || late[YOU] > 0 || copying, look: copying ? DARK : show.look })) return;
      if (seen && camera.traced) sender.draw(camera.frame, camera.matte);
      if (copying && copyFor > 0 && camera.world.fresh && camera.someone) shadow.copy(camera.world.person, camera.matte, camera.world.eyes, now);
    }, () => camera.vision.rescue().catch(() => fail('Engine')));
    if (!running) return;
    guard('drawing', () => {
      if (mode === 'copy') copying(gap);
      late.forEach((t, who) => { if (t > 0) { late[who] = t - dt; if (worlds[who].eyes) { late[who] = 0; shows[who].cast('sharingan', worlds[who]); } } });
      if (fight) {
        pressing(dt); if (bot) bot.step(dt); if (!waits()) fight.step(dt);
        const news = fight.take(); if (net) report(now, news);
        for (const e of news) { HAPPENS[e.type](e); if (!fight) return; }
        launches(); rivalHands();
        for (const g of guests) if (g) g.t += dt;
      }
      const out = !!fight && ['pause', 'done'].includes(fight.phase) && panels[RIVAL].classList.contains('out');
      foe.step(dt, shows[RIVAL].W, shows[RIVAL].H, { log: mode === 'learn', down: out || mode === 'copy' && !shadow.copied, look: shows[RIVAL].look });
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
  // The rival signs: a ring fills in front of it, and a ball of light grows beside it.
  function rivalHands() {
    const { sign } = fight.fighters[RIVAL], w = worlds[RIVAL]; w.charge = sign && !foe.away ? sign.charge : 0;
    if (!sign) return; w.rgb = JUTSU[sign.name].rgb;
    if ((sign.name === 'rasengan' || sign.name === 'chidori') && sign.charge > 0.35) shows[RIVAL].palms.L.force(sign.name, 0.15, foe.spot);
  }

  /* ------------------------------------------------------------------ *
   *  Score, signs and advice
   * ------------------------------------------------------------------ */
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const cards = {};
  NAMES.forEach((name, i) => {
    if (i === ATTACKS.length) $('signs').append(el('span', 'beats'));
    const j = JUTSU[name], b = el('button', 'sign', `<span class="face"><span class="flood"></span><span class="art">${artOf(name)}</span><span class="how">${j.tip}</span><span class="name">${j.short}</span><span class="cost${COST[name].cost ? '' : ' free'}">${COST[name].cost || 'Low'}</span><span class="rest"></span></span>`);
    b.type = 'button'; b.style.setProperty('--spot', `rgb(${j.rgb})`); b.title = `${howTo(name)}. Or press ${i + 1}.`; b.setAttribute('aria-label', `${j.name}: ${howTo(name)}`);
    b.addEventListener('click', () => press(name)); $('signs').append(b); cards[name] = { b, v: 0, w: 0 };
  });
  const put = (e, name, v) => { v = v.toFixed(3); if (e['_' + name] !== v) { e['_' + name] = v; e.style.setProperty('--' + name, v); } };
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const pulse = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

  // What the rival is up to, and the attack that beats it.
  function threat() {
    const me = fight.fighters[YOU], { sign } = fight.fighters[RIVAL], shot = fight.shots.find(s => s.who === RIVAL && s.p < 0.8);
    const name = sign && sign.charge > (me.eyes > 0 ? 0.02 : 0.2) ? sign.name : shot ? shot.name : null; if (!name) return null;
    return { name, v: sign && sign.name === name ? sign.charge : 1, answer: COST[name].hurt && !(shot && shot.behind) ? answerTo(name) : null, behind: !!(shot && shot.behind) };
  }
  let told = '';
  function tell(t) {
    const box = $('tell'), key = t ? `${t.name} ${t.answer} ${t.help}` : '';
    if (key !== told) {
      told = key; box.classList.toggle('in', !!t);
      if (t) { box.style.setProperty('--spot', `rgb(${JUTSU[t.name].rgb})`); box.querySelector('.art').innerHTML = artOf(t.name); box.querySelector('b').textContent = t.title || JUTSU[t.name].name; box.querySelector('i').textContent = t.help || ''; }
    }
    if (t) put(box, 'v', t.v);
  }

  function board(gap) {
    if (!fight) { tell(null); advise(gap); return; }
    fight.fighters.forEach((f, who) => {
      const h = huds[who], bar = h.children[2], v = f.health / fight.rules.health;
      put(bar, 'v', v); bar.classList.toggle('low', v <= 0.35); bar.setAttribute('aria-valuenow', Math.round(f.health));
      put(h.children[3], 'v', f.chakra / fight.rules.chakra); h.children[3].setAttribute('aria-valuenow', Math.round(f.chakra / 10) * 10);
      const on = [['guards', 'clone', f.guards > 1 ? 'Clones ×2' : 'Clone'], ['behind', 'teleport', 'Behind'], ['eyes', 'sharingan', 'Sharingan'], ['cloak', 'cloak', 'Nine tails']].filter(([k]) => f[k] > 0), key = on.map(o => o[2]).join();
      if (h.key !== key) { h.key = key; h.children[4].replaceChildren(...on.map(([, n, t]) => { const s = el('span', '', t); s.style.setProperty('--spot', `rgb(${JUTSU[n].rgb})`); return s; })); }
    });
    const secs = Math.max(0, Math.ceil(fight.left)); text($('clock'), Number.isFinite(secs) ? String(secs) : '∞'); $('clock').parentElement.classList.toggle('late', secs <= 10 && fight.phase === 'fight');

    const on = fight.phase === 'fight', me = fight.fighters[YOU], t = on && mode === 'fight' ? threat() : null, helps = net || level === 'easy' || me.eyes > 0;
    if (mode === 'learn') { const n = lesson(); tell(n ? { name: n, v: hold.seal === n ? hold.charge : 0, title: JUTSU[n].name, help: howTo(n) } : null); }
    else tell(t && { ...t, help: t.behind ? 'From behind! Thumbs up to dodge.' : !t.answer ? '' : helps ? `${JUTSU[t.answer].name} beats it.` : '' });
    for (const n of NAMES) {
      const c = cards[n], why = on ? fight.blocked(YOU, n) : '', wait = COST[n].wait ? (me.wait[n] || 0) / COST[n].wait : 0;
      put(c.b, 'v', hold.seal === n ? hold.charge : 0); put(c.b, 'w', mode === 'learn' ? 0 : wait);
      const poor = why === 'chakra' || why === 'health' || (n === 'cloak' && why === 'wait'), hint = mode === 'learn' ? n === lesson() : !!t && (net || level !== 'hard' || me.eyes > 0) && (t.behind ? n === 'swap' : n === t.answer) && !why, done = mode === 'learn' && learned.has(n);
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
    if (mode === 'learn') { const n = lesson(); return say(n ? `<b>${howTo(n)},</b> and hold it. ${learned.size} of 9 learned.` : '', 0.2); }
    if (fight && fight.phase === 'fight' && camera.hands.length === 2 && camera.hands.every(h => h.pose === 'two') && !hold.seal) return say('<b>Touch the tips</b> for a fireball, or cross them for clones.', 0.5);
    say('', 0);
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
  const NOTE = 'Your video stays on this device, unless you fight a friend.', PARTS = ['levels', 'fight', 'duel', 'accept', 'again', 'invite', 'learn', 'back'];
  function menu(title, line, { won = false, parts, note = NOTE } = {}) {
    mode = 'menu'; fight = bot = null; clear(); sound.charge(0); sound.ambience(null); told = 'x'; tell(null); awake(false); say('', 0); $('shout').classList.remove('in');
    if (title) { $('title').textContent = title; $('pitch').textContent = line; } $('note').textContent = note; $('menu').classList.toggle('won', won); $('menu').classList.toggle('direct', note === DIRECT); state('menu');
    parts = parts || (invited() ? ['accept', 'learn', 'back'] : ['levels', 'fight', 'duel', 'learn']); for (const id of PARTS) $(id).hidden = !parts.includes(id);
  }
  const invited = () => !!code && !net;
  function home() {
    if (invited()) menu('A friend wants to fight you.', 'You see each other cut out of your rooms. The fight starts once you are both here.', { note: DIRECT });
    else menu('Fight your own shadow.', 'Make a hand sign at your camera and the jutsu flies across the page. Your rival is a dark copy of you.');
  }
  function over(winner, wins) {
    const score = `${wins[YOU]}:${wins[RIVAL]}`, up = LEVELS[LEVELS.findIndex(l => l[0] === level) + 1], won = winner === YOU, title = won ? `You win ${score}` : winner === null ? `A draw, ${score}` : `${rival()} wins ${wins[RIVAL]}:${wins[YOU]}`, tip = 'Watch the sign, then answer: dragon beats fire, fire beats Rasengan, Rasengan beats Chidori, Chidori beats dragon.';
    if (won) sound.play('learned');
    if (net) return menu(title, won ? 'Your friend may want revenge.' : tip, { won, parts: ['again', 'back'], note: DIRECT });
    menu(title, won ? (up ? `Your shadow fades. ${up[1]} is waiting for you.` : 'Your shadow fades. That was the strongest one.') : tip, { won });
    $('fight').firstElementChild.textContent = 'Fight again';
  }

  /* ------------------------------------------------------------------ *
   *  A friend. One of the two browsers is the judge: it runs the rules for both. The other
   *  one shows what the judge says.
   * ------------------------------------------------------------------ */
  const DIRECT = 'Your picture goes straight to your friend, without your room.';
  let code = codeIn(location.hash), friend = null, sender = null, again = [false, false], away = false, happened = [], sentAt = 0, spokeAt = 0, help = 0, frames = 0, pictures = 0;
  const debug = /[#&]debug/.test(location.hash), gauge = /[#&]speed/.test(location.hash) ? document.body.appendChild(Object.assign(document.createElement('p'), { className: 'gauge' })) : null;
  // With #speed in the address: how fast this device and the line are.
  if (gauge) setInterval(async () => {
    const { hands, people } = camera.vision.cost, f = frames, n = friend ? friend.count : 0, r = v => Math.round(v || 0), line = net && net.met ? `, line ${r(await net.ping())} ms there and back, friend's picture ${n - pictures} a second` : '';
    gauge.textContent = `${f} pictures a second, hands ${r(hands)} ms, outline ${r(people)} ms${line}`; frames -= f; pictures = n;
  }, 1000);
  const setHash = () => { try { history.replaceState(null, '', (code ? '#vs=' + code : '#') + (debug ? (code ? '&' : '') + 'debug' : '') + (gauge ? '&speed' : '')); } catch (e) { /* opened from a folder */ } };
  const waits = () => !!net && mode === 'fight' && (away || !net.met || net.silent > 2500);

  function goFriend() {
    const mine = !code; if (mine) { code = newCode(); setHash(); }
    friend = friend || new Friend(); sender = sender || new Sender();
    const line = (net = new Online({ met: () => { clearTimeout(help); goDuel(); }, left: () => lobby('Your friend left.', 'The link still works. The fight starts again when they come back.', true), full: () => part('This fight is full.', 'Two players are already in it. Ask your friend for a new link.'), old: () => part('Your pages do not match.', 'One of you has an older version of the game. Reload the page on both sides.'), stream: s => friend.watch(s), hear }));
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
    const { at, eyes } = camera.world, glow = !!eyes && (shows[YOU].wantsEyes || late[YOU] > 0), r = v => Math.round(v * 1e4) / 1e4, point = p => ({ x: r(p.x), y: r(p.y) });
    if (now - spokeAt < (glow ? 60 : 100)) return; spokeAt = now;
    net.send({ k: 'me', at: at && { ...point(at), size: r(at.size) }, eyes: glow ? eyes.map(e => ({ ...point(e), r: r(e.r), lid: e.lid.map(point) })) : null }, true);
  }
  function hear(m) {
    if (m.k === 'me') friend.about(m);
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
  function goCopy() { clear(); shadow.forget(); mode = 'copy'; copyFor = waited = 0; fight = bot = null; place = PLACES[0]; shows[RIVAL].scene = new NJ.places.Scene(place, shows[RIVAL].W, shows[RIVAL].H); state('live'); shadow.sink = 1; sound.play('surge'); resetBoard(); }
  function copying(dt) {
    const s = shows[RIVAL]; if (Math.random() < dt * 7) s.poof(s.W * (0.3 + 0.4 * Math.random()), s.H * (0.75 + 0.2 * Math.random()), s.U * 0.3, 1, true);
    waited += dt; if (camera.vision.faceModel || !camera.vision.faceLoading || waited > 6) copyFor += dt;
    if (copyFor > 2.8 && (shadow.frames.length >= 14 || copyFor > 5 && shadow.copied || copyFor > 9)) goFight();
  }
  function goFight() { mode = 'fight'; fight = new Fight(); bot = new Bot(fight, RIVAL, level); hold.reset(); }
  function resetBoard() { huds[RIVAL].firstElementChild.textContent = net ? 'Friend' : 'Shadow'; huds.forEach(h => { h.key = null; h.querySelectorAll('.pips i').forEach(p => p.classList.remove('on')); put(h.children[2], 'v', 1); put(h.children[3], 'v', 0.6); h.children[4].replaceChildren(); h.children[2].classList.remove('low'); }); text($('clock'), '60'); $('clock').parentElement.classList.remove('late'); }

  // Practice: a log to hit, no clock, and one sign after the other.
  const learned = new Set(), ORDER = ['rasengan', 'swap', 'dragon', 'chidori', 'fire', 'teleport', 'clone', 'sharingan', 'cloak'], lesson = () => ORDER.find(n => !learned.has(n));
  function goLearn() {
    clear(); learned.clear(); mode = 'learn'; bot = null; resetBoard(); state('live');
    fight = new Fight({ round: Infinity, free: true, endless: true, start: 100, regen: 400, ready: 0.4 });
    const cast = fight.cast.bind(fight); fight.cast = (who, name) => { const why = cast(who, name); if (!why && !learned.has(name)) { learned.add(name); if (!prefs.known.includes(name)) { prefs.known.push(name); keep(); } say(`<b>That was ${JUTSU[name].name}.</b> ${JUTSU[name].does || `It beats ${JUTSU[COST[name].beats].name}.`}`, 3); if (!lesson()) ending = setTimeout(() => { menu('You know all nine.', 'Dragon beats fire, fire beats Rasengan, Rasengan beats Chidori, Chidori beats dragon. Now use them in a fight.', { won: true }); }, 4200); } fight.fighters[RIVAL].health = Math.max(40, fight.fighters[RIVAL].health); return why; };
  }

  let lock = null;
  async function awake(on) { try { if (!on) { if (lock) lock.release(); lock = null; } else if (navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { /* not now */ } }

  for (const [id, label] of LEVELS) {
    const b = el('button', '', `<span>${label}</span>`); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.level = id;
    b.addEventListener('click', () => choose(id)); $('levels').append(b);
    b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); choose(LEVELS[(LEVELS.findIndex(l => l[0] === level) + d + 3) % 3][0]); $('levels').querySelector('[aria-checked="true"]').focus(); } });
  }
  function choose(id) { level = prefs.level = LEVELS.some(l => l[0] === id) ? id : 'easy'; keep(); for (const b of $('levels').children) { const on = b.dataset.level === level; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } }
  function mute(on) { prefs.muted = on; sound.mute(on); $('sound').setAttribute('aria-pressed', !on); keep(); }

  $('fight').addEventListener('click', () => begin(goCopy)); $('learn').addEventListener('click', () => begin(goLearn));
  $('sound').addEventListener('click', () => { mute(!prefs.muted); sound.unlock(); });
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
    if (NAMES[e.key - 1]) press(NAMES[e.key - 1]);
  });
  document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); last = 0; if (net) net.send({ k: 'away', on: document.hidden }); if (!document.hidden && running) { camera.wake(); hold.reset(); sound.charge(0); if (mode !== 'menu') awake(true); } });

  // The shadow on the cover.
  (() => { const c = $('hero'), x = c.getContext('2d'), f = shadow.ink[0]; x.drawImage(f.c, 0, 0, 840, 880); })();
  choose(level); mute(prefs.muted); home(); layout();
  if (debug) window.debug = { camera, shadow, shows, worlds, air, sound, hold, press, get fight() { return fight; }, get bot() { return bot; }, get mode() { return mode; }, get net() { return net; }, get friend() { return friend; }, get sender() { return sender; }, get size() { return size; }, set level(l) { choose(l); }, learned };
})();

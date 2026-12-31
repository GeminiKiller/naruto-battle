/*
 * online.js: the line between two browsers. They find each other through public relays,
 * which only see scrambled notes, and then talk directly. Nothing here knows the game.
 *
 * The link holds a code. Its first part names the room, the rest scrambles the notes.
 * It stands behind the #, a part that browsers never send to a server.
 */
(function (root) {
  'use strict';
  const NJ = (root.NJ = root.NJ || {});

  const APP = 'naruto-battle', VERSION = 1, HOME = 'https://geminikiller.github.io/naruto-battle/';
  const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', LENGTH = 18, ROOM = 6;
  const GONE = 4000;                                             // milliseconds without a word

  function newCode() {
    let out = '';
    while (out.length < LENGTH) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && out.length < LENGTH) out += LETTERS[b % 31]; // 248 is 8 times 31: no letter comes up more often
    return out;
  }
  const codeIn = hash => (/[#&]vs=([a-z2-9]{18})(?:&|$)/.exec(hash) || [])[1] || '';
  // A page opened from a folder has no address a friend could open.
  const linkTo = code => (location.protocol === 'https:' ? location.origin + location.pathname : HOME) + '#vs=' + code;

  const loaded = {};
  const script = src => (loaded[src] = loaded[src] || new Promise((done, fail) => { const s = document.createElement('script'); s.src = src; s.onload = done; s.onerror = () => { delete loaded[src]; fail(new Error(src)); }; document.head.append(s); }));

  class Online {
    // on: { met, left, full, old, stream, hear }
    constructor(on) { Object.assign(this, { on, peer: '', met: false, judge: false, heard: 0, waiting: 0, streams: {}, tries: 0 }); }

    async open(code, stream) {
      await script('js/lib/trystero.js?v=1'); if (this.closed) return;
      const { joinRoom, selfId } = root.Trystero; this.me = selfId; this.stream = stream;
      const room = (this.room = joinRoom({ appId: APP, password: code.slice(ROOM), relayConfig: { redundancy: 8, warnOnRelayFailure: false } }, code.slice(0, ROOM)));
      this.wire = room.makeAction('m'); this.wire.onMessage = (m, { peerId }) => { if (m && typeof m === 'object') this.hear(m, peerId); };
      room.onPeerJoin = id => this.greet(id);
      room.onPeerLeave = id => { delete this.streams[id]; if (id === this.peer) this.lose(); };
      room.onPeerStream = (s, id) => { this.streams[id] = s; if (id === this.peer && this.met) this.on.stream(s); };
      this.beat = setInterval(() => this.send({ k: 'here' }), 1000);
    }
    get silent() { return performance.now() - this.heard; }
    get taken() { return this.met && this.silent < GONE; }

    greet(id) { this.post(id, this.taken && id !== this.peer ? { k: 'busy' } : { k: 'hi', v: VERSION }); }
    hear(m, id) {
      if (m.k === 'busy') { // perhaps that is still your old self, before a reload: ask again
        if (this.met) return;
        if (++this.tries > 4) this.on.full(); else setTimeout(() => { if (!this.closed && !this.met) this.greet(id); }, 1800);
        return;
      }
      if (m.k === 'hi') {
        if (m.v !== VERSION) return this.on.old();
        if (id === this.peer && this.met) { this.heard = performance.now(); return; }
        if (this.taken) return this.greet(id);
        if (this.met) this.lose();
        Object.assign(this, { peer: id, met: true, judge: this.me < id, heard: performance.now(), tries: 0 });
        this.post(id, { k: 'hi', v: VERSION }); // if they had to ask twice
        for (const p of this.room.addStream(this.stream, { target: id })) p.catch(() => {});
        this.on.met(); if (this.streams[id]) this.on.stream(this.streams[id]);
        return;
      }
      if (id !== this.peer || !this.met) return;
      this.heard = performance.now(); if (m.k !== 'here') this.on.hear(m);
    }
    lose() { this.met = false; this.peer = ''; this.on.left(); }

    post(id, m) { this.waiting++; this.wire.send(m, { target: id }).catch(() => {}).then(() => { this.waiting--; }); }
    // soft: there will be a newer one soon, so it may be left out when the line is slow.
    send(m, soft) { if (this.met && !(soft && this.waiting > 3)) this.post(this.peer, m); }
    ping() { return this.met ? this.room.ping(this.peer).catch(() => NaN) : Promise.resolve(NaN); }
    close() { this.closed = true; this.met = false; clearInterval(this.beat); if (this.room) Promise.resolve(this.room.leave()).catch(() => {}); }
  }

  NJ.online = { Online, newCode, codeIn, linkTo, script };
})(window);

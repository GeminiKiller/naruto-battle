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

  const APP = 'naruto-battle', VERSION = 3, HOME = 'https://geminikiller.github.io/naruto-battle/';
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

  // The video travels on a line of its own. Only the judge makes an offer and the other one
  // answers, so the two never ask at the same time. When no picture arrives, it starts again.
  const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], PATIENCE = 7000;
  class Film {
    constructor(line) { Object.assign(this, { line, n: 0, pc: null, since: 0, tries: 0 }); }
    make(n) {
      this.stop(); this.n = n; this.since = performance.now(); const { line } = this, pc = (this.pc = new RTCPeerConnection({ iceServers: STUN }));
      pc.ontrack = e => { if (this.pc === pc) line.on.stream(e.streams[0] || new MediaStream([e.track])); };
      line.stream.getTracks().forEach(t => pc.addTrack(t, line.stream)); return pc;
    }
    // Sends one description with all the addresses in it, or those found within two seconds.
    async tell(pc, about) {
      await pc.setLocalDescription(about);
      await new Promise(done => { const look = () => { if (pc.iceGatheringState === 'complete') done(); }; setTimeout(done, 2000); pc.addEventListener('icegatheringstatechange', look); look(); });
      if (this.pc === pc) this.line.send({ k: 'film', n: this.n, type: about.type, sdp: pc.localDescription.sdp });
    }
    async offer() { const pc = this.make(this.n + 1); await this.tell(pc, await pc.createOffer()); }
    async hear({ n, type, sdp }) {
      const { judge } = this.line; if (type === 'ask') { if (judge && performance.now() - this.since > PATIENCE / 2) await this.offer(); return; }
      if (typeof sdp !== 'string' || sdp.length > 3e4 || !Number.isInteger(n)) return;
      if (type === 'offer' && !judge) { const pc = this.make(n); await pc.setRemoteDescription({ type, sdp }); await this.tell(pc, await pc.createAnswer()); }
      if (type === 'answer' && judge && n === this.n && this.pc && this.pc.signalingState === 'have-local-offer') await this.pc.setRemoteDescription({ type, sdp });
    }
    // Called once a second.
    check() {
      if (this.line.on.sees()) { this.tries = 0; return; }
      if (performance.now() - this.since < PATIENCE || this.tries >= 3) return;
      this.tries++; if (this.line.judge) return this.offer(); this.since = performance.now(); this.line.send({ k: 'film', type: 'ask' });
    }
    stop() { if (this.pc) this.pc.close(); this.pc = null; }
  }

  class Online {
    // on: { met, left, full, old, stream, still, sees, hear }
    constructor(on) { Object.assign(this, { on, peer: '', met: false, judge: false, heard: 0, waiting: 0, tries: 0, film: new Film(this) }); }

    async open(code, stream) {
      await script('js/lib/trystero.js?v=1'); if (this.closed) return;
      const { joinRoom, selfId } = root.Trystero; this.me = selfId; this.stream = stream;
      const room = (this.room = joinRoom({ appId: APP, password: code.slice(ROOM), relayConfig: { redundancy: 8, warnOnRelayFailure: false } }, code.slice(0, ROOM)));
      this.wire = room.makeAction('m'); this.wire.onMessage = (m, { peerId }) => { if (m && typeof m === 'object') this.hear(m, peerId); };
      room.onPeerJoin = id => this.greet(id);
      this.pages = room.makeAction('p'); this.pages.onMessage = (m, { peerId }) => { if (this.met && peerId === this.peer) this.on.still(m); };
      room.onPeerLeave = id => { if (id === this.peer) this.lose(); };
      this.beat = setInterval(() => { this.send({ k: 'here' }); if (this.met) this.filming(() => this.film.check()); }, 1000);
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
        this.on.met(); Object.assign(this.film, { n: 0, tries: 0, since: performance.now() }); if (this.judge) this.filming(() => this.film.offer());
        return;
      }
      if (id !== this.peer || !this.met) return;
      this.heard = performance.now(); if (m.k === 'film') return this.filming(() => this.film.hear(m)); if (m.k !== 'here') this.on.hear(m);
    }
    lose() { this.met = false; this.peer = ''; this.film.stop(); this.on.left(); }
    async filming(work) { try { await work(); } catch (e) { console.warn('The video line:', e.message); } }

    post(id, m) { this.waiting++; this.wire.send(m, { target: id }).catch(() => {}).then(() => { this.waiting--; }); }
    // soft: there will be a newer one soon, so it may be left out when the line is slow.
    send(m, soft) { if (this.met && !(soft && this.waiting > 3)) this.post(this.peer, m); }
    // One picture by itself. The next one has to wait until this one is on its way.
    page(bytes) { return this.met ? Promise.resolve(this.pages.send(bytes, { target: this.peer })).catch(() => {}) : Promise.resolve(); }
    ping() { return this.met ? this.room.ping(this.peer).catch(() => NaN) : Promise.resolve(NaN); }
    close() { this.closed = true; this.met = false; clearInterval(this.beat); this.film.stop(); if (this.room) Promise.resolve(this.room.leave()).catch(() => {}); }
  }

  NJ.online = { Online, newCode, codeIn, linkTo, script };
})(window);

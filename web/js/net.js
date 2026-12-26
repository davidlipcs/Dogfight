// Playing together over the internet, without a game server: WebRTC data channels between the players' browsers.
// A room is a star: every guest is linked to the host's browser only, and the host passes on what a guest sends
// to the others, stamped with the sender's id (so nobody can speak for somebody else).  Two ways into a room:
//  * a short room code: PeerJS (js/peerjs.min.js, MIT) and its free public broker introduce the browsers to each
//    other; the game data then goes straight between them, or through the PeerJS TURN relay when a network does
//    not allow a direct link,
//  * the old copy-paste codes (Link): an offer and an answer code copied by hand (Messenger, Discord...),
//    nothing but STUN - one friend per code pair.
// What the games say to each other is in session.js; this file only carries the messages.
import { cleanPaint } from './paint.js';
import { THREE } from './util.js';

export const MAX_PLAYERS = 8;
const PREFIX = 'dfplus-', CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE_LEN = 5;
const FAST_ID = 77;                         // the negotiated fast channel next to PeerJS's own reliable one
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
// what a guest may say (the host forwards it); the rest (welcome, roster, enemies, wave state) only the host says
const GUEST_SAYS = new Set(['s', 'hello', 'bye', 'launch', 'dmg', 'kill', 'start', 'prog', 'gd', 'cw']);
const FAST_TYPES = new Set(['s', 'en']);

// PeerJS is loaded only when a room is opened or joined (the one-file offline copy carries it inline)
let peerLib = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!peerLib) {
    peerLib = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS['peerjs.min.js']) || 'js/peerjs.min.js';
      s.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('a PeerJS nem indult el')));
      s.onerror = () => { peerLib = null; reject(new Error('a hálózati rész nem töltődött be (van internet?)')); };
      document.head.appendChild(s);
    });
  }
  return peerLib;
}
// window.DOGFIGHT_PEER: another broker (the tests run their own PeerServer)
const peerOpts = () => ({ debug: 0, ...(window.DOGFIGHT_PEER || {}) });
const newCode = () => Array.from({ length: CODE_LEN }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const PEER_ERRORS = {
  'browser-incompatible': 'ez a böngésző nem tud közvetlen kapcsolatot (WebRTC) – próbáld Chrome-mal, Edge-dzsel vagy Firefoxszal',
  'peer-unavailable': 'nincs ilyen szoba – nézd meg a kódot (vagy a szoba már bezárt)',
  network: 'nem érem el a szobaszervert – van internet?', 'server-error': 'a szobaszerver most nem elérhető – próbáld pár perc múlva',
  'socket-error': 'nem érem el a szobaszervert – van internet?', 'socket-closed': 'megszakadt a kapcsolat a szobaszerverrel',
  webrtc: 'nem sikerült a közvetlen kapcsolat', disconnected: 'megszakadt a kapcsolat a szobaszerverrel',
};
const errText = (e) => new Error((e && PEER_ERRORS[e.type]) || (e && e.message) || String(e));
const timeout = (ms, text) => new Promise((_res, rej) => setTimeout(() => rej(new Error(text)), ms));

// ------------------------------------------------------------------ one other machine
// a reliable channel and, once it is open, a fast one (unordered, nothing sent again: the next packet is newer)
class Pipe {
  constructor() { this.onmsg = null; this.onclose = null; this.closed = false; this.fast = null; }
  wireFast(dc) { this.fast = dc; dc.onmessage = (e) => this.got(e.data, true); }
  got(data, fast) { if (!this.closed && this.onmsg && typeof data === 'string' && data.length < 65536) this.onmsg(data, fast); }
  sendFast(s) {
    const f = this.fast;
    if (f && f.readyState === 'open' && f.bufferedAmount < 256 * 1024) { try { f.send(s); return; } catch (e) { /* the reliable one */ } }
    this.send(s);
  }
  ended() { if (this.closed) return; this.closed = true; if (this.onclose) this.onclose(); }
  watch(pc) {
    if (pc) pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.ended(); });
  }
}
class PeerPipe extends Pipe {
  constructor(conn) {
    super(); this.conn = conn;
    conn.on('data', (d) => this.got(d, false));
    conn.on('close', () => this.ended());
    conn.on('error', () => this.ended());
    const pc = conn.peerConnection;
    if (pc) { try { this.wireFast(pc.createDataChannel('fast', { negotiated: true, id: FAST_ID, ordered: false, maxRetransmits: 0 })); } catch (e) { /* everything on the reliable one */ } }
    this.watch(pc);
  }
  send(s) { if (this.conn.open) { try { this.conn.send(s); } catch (e) { /* closing */ } } }
  close() { try { this.conn.close(); } catch (e) { /* gone */ } this.ended(); }
}
class RtcPipe extends Pipe {
  constructor(pc, safe) {
    super(); this.pc = pc; this.safe = safe;
    safe.onmessage = (e) => this.got(e.data, false);
    safe.onclose = () => this.ended();
    this.watch(pc);
  }
  send(s) { if (this.safe.readyState === 'open') { try { this.safe.send(s); } catch (e) { /* closing */ } } }
  close() { try { this.pc.close(); } catch (e) { /* gone */ } this.ended(); }
}

// ------------------------------------------------------------------ copy-paste codes (two players, no broker)
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipeBytes = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
// the session description as a short text: deflated JSON when the browser can, plain otherwise
export async function pack(desc) {
  const raw = new TextEncoder().encode(JSON.stringify({ t: desc.type, s: desc.sdp }));
  if (typeof CompressionStream === 'function') return 'DF1-' + b64(await pipeBytes(raw, new CompressionStream('deflate-raw')));
  return 'DF0-' + b64(raw);
}
export async function unpack(code) {
  code = String(code || '').replace(/\s+/g, '');
  const m = /^DF([01])-([\w-]+)$/.exec(code);
  if (!m) throw new Error('ez nem egy meghívó kód');
  let bytes = unb64(m[2]);
  if (m[1] === '1') bytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
  const o = JSON.parse(new TextDecoder().decode(bytes));
  return { type: o.t, sdp: o.s };
}
export const isLinkCode = (s) => /^DF[01]-/.test(String(s || '').trim());

// One WebRTC link set up by hand: the host makes an offer code, the friend pastes it and gets an answer code back,
// the host pastes that.  When it opens, onpipe gets the link to put into the room.
export class Link {
  constructor() { this.pc = null; this.onpipe = null; this.pipe = null; this.fastDc = null; }
  make() {
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE });
    return pc;
  }
  wire(dc) {
    if (dc.label === 'fast') { this.fastDc = dc; if (this.pipe) this.pipe.wireFast(dc); return; }
    dc.onopen = () => {
      this.pipe = new RtcPipe(this.pc, dc);
      if (this.fastDc) this.pipe.wireFast(this.fastDc);
      if (this.onpipe) this.onpipe(this.pipe);
    };
  }
  gathered(pc) {
    return new Promise((res) => {
      if (pc.iceGatheringState === 'complete') { res(); return; }
      const done = () => { pc.removeEventListener('icegatheringstatechange', chk); res(); };
      const chk = () => { if (pc.iceGatheringState === 'complete') done(); };
      pc.addEventListener('icegatheringstatechange', chk);
      setTimeout(done, 6000);
    });
  }
  // host: the offer code for the friend
  async offer() {
    const pc = this.make();
    this.wire(pc.createDataChannel('safe'));
    this.wire(pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }));
    await pc.setLocalDescription(await pc.createOffer());
    await this.gathered(pc);
    return pack(pc.localDescription);
  }
  // friend: paste the offer, get the answer code
  async answer(offerCode) {
    const desc = await unpack(offerCode);
    if (desc.type !== 'offer') throw new Error('ez a válaszkód, nem a meghívó');
    const pc = this.make();
    pc.ondatachannel = (e) => this.wire(e.channel);
    await pc.setRemoteDescription(desc);
    await pc.setLocalDescription(await pc.createAnswer());
    await this.gathered(pc);
    return pack(pc.localDescription);
  }
  // host: paste the answer, the link opens
  async accept(answerCode) {
    const desc = await unpack(answerCode);
    if (desc.type !== 'answer') throw new Error('ez egy meghívó, nem a válaszkód');
    await this.pc.setRemoteDescription(desc);
  }
  close() { if (this.pipe) this.pipe.close(); else if (this.pc) { try { this.pc.close(); } catch (e) { /* gone */ } } this.pc = null; }
}

// ------------------------------------------------------------------ the room
// members: id -> { id, n: name, a: aircraft key, tm: team (0 / 1), sl: slot (the place in the start formation) }
class Room {
  constructor() { this.handlers = {}; this.onchange = null; this.peer = null; this.links = []; this.reset(); }
  reset() {
    this.status = 'idle'; this.role = null; this.myId = null; this.code = null; this.reason = '';
    this.pipes = new Map();                    // host: guest id -> pipe; guest: 'p0' -> the pipe to the host
    this.members = new Map();
    this.nextId = 1; this.match = null; this.welcome = null;
  }
  get open() { return this.status === 'open'; }
  get me() { return this.members.get(this.myId) || null; }
  get others() { return [...this.members.values()].filter((m) => m.id !== this.myId); }
  on(type, fn) { this.handlers[type] = fn; }
  changed() { if (this.onchange) { try { this.onchange(); } catch (e) { console.error(e); } } }
  setStatus(s, reason = '') { this.status = s; this.reason = reason; this.changed(); }
  deliver(m) {
    const h = this.handlers[m.t];
    if (h) { try { h(m, m.f); } catch (e) { console.error(e); } }
  }

  // ---- host
  async create(me) {
    this.leave();
    this.setStatus('connecting');
    try {
      const Peer = await loadPeer();
      for (let tries = 0; tries < 4; tries++) {
        const code = newCode(), peer = new Peer(PREFIX + code, peerOpts());
        let ok;
        try {
          ok = await Promise.race([new Promise((res, rej) => {
            peer.on('open', () => res(true));
            peer.on('error', (e) => (e.type === 'unavailable-id' ? res(false) : rej(errText(e))));
          }), timeout(15000, 'a szobaszerver nem válaszol – van internet?')]);
        } catch (e) { peer.destroy(); throw e; }
        if (!ok) { peer.destroy(); continue; }             // the code is taken: another one
        this.peer = peer;
        peer.on('connection', (conn) => conn.on('open', () => this.addGuest(new PeerPipe(conn))));
        // the broker is only needed for new friends: if it drops, the room goes on and it is called back
        peer.on('disconnected', () => setTimeout(() => { if (this.peer === peer && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* later */ } } }, 3000));
        this.startHost(me, code);
        return code;
      }
      throw new Error('nem sikerült szobát nyitni – próbáld újra');
    } catch (e) { this.leave(); throw e; }
  }
  startHost(me, code = null) {
    if (this.role === 'host') { if (code) this.code = code; this.changed(); return; }
    this.role = 'host'; this.myId = 'p0'; this.code = code;
    this.members.set('p0', { id: 'p0', n: clip(me.n, 'Pilóta'), a: clip(me.a, 'f16'), p: paintOf(me.p), tm: 0, sl: 0 });
    this.setStatus('open');
  }
  addGuest(pipe) {
    if (this.role !== 'host' || !this.open) { pipe.close(); return; }
    if (this.members.size >= MAX_PLAYERS) { pipe.send(JSON.stringify({ t: 'full' })); setTimeout(() => pipe.close(), 800); return; }
    const id = 'p' + this.nextId++, teams = [0, 0], used = new Set();
    for (const m of this.members.values()) { teams[m.tm]++; used.add(m.sl); }
    let sl = 0;
    while (used.has(sl)) sl++;
    this.members.set(id, { id, n: 'Pilóta', a: 'f16', tm: teams[1] < teams[0] ? 1 : 0, sl, fresh: true });
    this.pipes.set(id, pipe);
    pipe.onmsg = (s, fast) => this.fromGuest(id, s, fast);
    pipe.onclose = () => this.dropGuest(id);
    pipe.send(JSON.stringify({ t: 'welcome', f: 'p0', you: id, code: this.code }));
    this.roster();
    if (this.match) pipe.send(JSON.stringify({ ...this.match, dst: id }));      // a match is on: the newcomer flies it too
  }
  fromGuest(id, s, fast) {
    let m;
    try { m = JSON.parse(s); } catch (e) { return; }
    if (!m || typeof m !== 'object' || Array.isArray(m) || !GUEST_SAYS.has(m.t)) return;
    m.f = id;
    const mem = this.members.get(id);
    if (!mem) return;
    if (m.t === 'hello') {
      mem.n = clip(m.n, mem.n); mem.a = clip(m.a, mem.a); mem.p = paintOf(m.p);
      if (mem.fresh) { mem.fresh = false; this.deliver({ t: 'join', f: id, n: mem.n }); }
      this.roster();
      return;
    }
    if (m.t === 'bye') { this.dropGuest(id); return; }
    if (m.t === 'start') this.match = { t: 'start', f: id, scen: m.scen, place: m.place, quick: m.quick, war: m.war };
    const dst = typeof m.dst === 'string' ? m.dst : null, out = JSON.stringify(m), quick = fast && FAST_TYPES.has(m.t);
    if (dst && dst !== 'p0') { const p = this.pipes.get(dst); if (p) { if (quick) p.sendFast(out); else p.send(out); } return; }
    if (!dst) for (const [pid, p] of this.pipes) if (pid !== id) { if (quick) p.sendFast(out); else p.send(out); }
    this.deliver(m);
  }
  dropGuest(id) {
    const p = this.pipes.get(id), mem = this.members.get(id);
    this.pipes.delete(id); this.members.delete(id);
    if (p) p.close();
    if (mem) { this.roster(); this.deliver({ t: 'left', f: id, n: mem.n }); }
  }
  roster() {
    const list = [...this.members.values()].map(({ id, n, a, p, tm, sl }) => ({ id, n, a, p, tm, sl }));
    const s = JSON.stringify({ t: 'roster', f: 'p0', list });
    for (const p of this.pipes.values()) p.send(s);
    this.changed();
  }

  // ---- guest
  async join(code, me) {
    this.leave();
    code = cleanCode(code);
    if (code.length !== CODE_LEN) throw new Error(`a szobakód ${CODE_LEN} betű és szám`);
    this.setStatus('connecting');
    try {
      const Peer = await loadPeer();
      const peer = this.peer = new Peer(peerOpts());
      await Promise.race([new Promise((res, rej) => { peer.on('open', res); peer.on('error', (e) => rej(errText(e))); }),
        timeout(15000, 'a szobaszerver nem válaszol – van internet?')]);
      const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
      await Promise.race([new Promise((res, rej) => {
        conn.on('open', res);
        conn.on('error', (e) => rej(errText(e)));
        peer.on('error', (e) => rej(errText(e)));
      }), timeout(20000, 'a szoba nem válaszol – lehet, hogy valamelyikőtök hálózata nem enged közvetlen kapcsolatot')]);
      this.code = code;
      await this.startGuest(new PeerPipe(conn), me);
      return code;
    } catch (e) { this.leave(); throw e; }
  }
  startGuest(pipe, me) {
    this.role = 'guest';
    this.pipes.set('p0', pipe);
    pipe.onmsg = (s) => this.fromHost(s);
    pipe.onclose = () => {
      if (this.role !== 'guest') return;
      const was = this.open, w = this.welcome;
      this.shut();
      if (w) w.rej(new Error('megszakadt a kapcsolat a szobával'));
      this.setStatus('closed', 'a szoba bezárult');
      if (was) this.deliver({ t: 'closed' });
    };
    const welcome = new Promise((res, rej) => { this.welcome = { res, rej }; });
    pipe.send(JSON.stringify({ t: 'hello', n: clip(me.n, 'Pilóta'), a: clip(me.a, 'f16'), p: paintOf(me.p) }));
    return Promise.race([welcome, timeout(12000, 'a szoba nem fogadott – próbáld újra')]).finally(() => { this.welcome = null; });
  }
  fromHost(s) {
    let m;
    try { m = JSON.parse(s); } catch (e) { return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'welcome') {
      if (typeof m.you !== 'string') return;
      this.myId = m.you;
      if (!this.code && typeof m.code === 'string' && /^[A-Z0-9]{5}$/.test(m.code)) this.code = m.code;
      this.setStatus('open');
      if (this.welcome) this.welcome.res();
      return;
    }
    if (m.t === 'full') { if (this.welcome) this.welcome.rej(new Error(`a szoba megtelt (${MAX_PLAYERS} pilóta)`)); return; }
    if (m.t === 'roster') {
      if (!Array.isArray(m.list) || m.list.length > MAX_PLAYERS) return;
      this.members = new Map();
      for (const e of m.list) {
        if (!e || typeof e.id !== 'string') continue;
        this.members.set(e.id, { id: e.id, n: clip(e.n, 'Pilóta'), a: clip(e.a, 'f16'), p: paintOf(e.p), tm: e.tm === 1 ? 1 : 0, sl: Number.isInteger(e.sl) ? e.sl : 0 });
      }
      this.changed();
      this.deliver({ t: 'roster' });
      return;
    }
    if (typeof m.f !== 'string') return;
    this.deliver(m);
  }

  // ---- both
  // name and aircraft (sent again when a match starts: the jet may have changed in the menu)
  introduce(me) {
    if (!this.open) return;
    if (this.role === 'host') { const m = this.members.get('p0'); m.n = clip(me.n, m.n); m.a = clip(me.a, m.a); m.p = paintOf(me.p); this.roster(); }
    else this.send({ t: 'hello', n: clip(me.n, 'Pilóta'), a: clip(me.a, 'f16'), p: paintOf(me.p) });
  }
  send(o) { this.out(o, false); }
  sendFast(o) { this.out(o, true); }
  out(o, fast) {
    if (!this.open) return;
    if (this.role === 'host') {
      o.f = 'p0';
      if (o.t === 'start') this.match = { t: 'start', f: 'p0', scen: o.scen, place: o.place, quick: o.quick, war: o.war };
      const s = JSON.stringify(o);
      if (o.dst) { const p = this.pipes.get(o.dst); if (p) { if (fast) p.sendFast(s); else p.send(s); } return; }
      for (const p of this.pipes.values()) { if (fast) p.sendFast(s); else p.send(s); }
    } else {
      const p = this.pipes.get('p0');
      if (p) { const s = JSON.stringify(o); if (fast) p.sendFast(s); else p.send(s); }
    }
  }
  // the copy-paste way: the link becomes a guest of this room (host), or the way into the friend's room
  hostLink(link, me, pipe) {
    if (this.role === 'guest') { pipe.close(); return; }
    this.startHost(me, this.code);
    this.links.push(link);
    this.addGuest(pipe);
  }
  joinLink(link, me) {
    this.leave();
    this.setStatus('connecting');
    this.links.push(link);
    return new Promise((res, rej) => {
      link.onpipe = (pipe) => this.startGuest(pipe, me).then(res, (e) => { this.leave(); rej(e); });
    });
  }
  // everything closed; the state is cleared first, so the pipes' close handlers see that it was meant
  shut() {
    const pipes = [...this.pipes.values()], links = this.links, peer = this.peer;
    this.links = []; this.peer = null; this.reset();
    for (const p of pipes) p.close();
    for (const l of links) l.close();
    if (peer) { try { peer.destroy(); } catch (e) { /* gone */ } }
  }
  leave() {
    if (this.open) this.send({ t: 'bye' });
    const any = this.status !== 'idle';
    this.shut();
    if (any) this.changed();
  }
}
const clip = (s, dflt) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, 24) : dflt);
// a player's own paint scheme (paint.js): checked field by field, null when there is none
const paintOf = (p) => (p && typeof p === 'object' && p.on === true ? cleanPaint(p) : null);
export const room = new Room();

// ------------------------------------------------------------------ the other jets
// Another machine's jet as seen here: an aircraft whose position comes from its packets (dead reckoning plus
// smoothing).  sim.js leaves it alone (aircraft.ghost): no physics, no sensors.
export class NetPilot {
  constructor(ac) { this.ac = ac; ac.pilot = this; ac.ghost = true; this.snap = null; this.fresh = true; this.seq = -1; this.target = new THREE.Quaternion(); }
  receive(s) {
    if (typeof s.n === 'number') {                    // the fast channel can bring an older packet after a newer one
      if (s.n <= this.seq && this.seq - s.n < 1000) return false;
      this.seq = s.n;
    }
    this.target.set(s.q[0], s.q[1], s.q[2], s.q[3]);
    this.snap = { p: s.p, v: s.v, c: s.c, e: s.e, g: s.g, at: performance.now() };
    return true;
  }
  get seen() { return !!this.snap; }
  think() { /* nothing */ }
  fly(dt) {
    const s = this.snap, ac = this.ac, fm = ac.fm;
    if (!s) return;
    const age = Math.min((performance.now() - s.at) / 1000, 0.4);
    const tx = s.p[0] + s.v[0] * age, ty = s.p[1] + s.v[1] * age, tz = s.p[2] + s.v[2] * age;
    const far = Math.hypot(tx - fm.pos.x, ty - fm.pos.y, tz - fm.pos.z) > 300;
    const k = this.fresh || far ? 1 : 1 - Math.exp(-dt * 12);
    fm.pos.x += (tx - fm.pos.x) * k; fm.pos.y += (ty - fm.pos.y) * k; fm.pos.z += (tz - fm.pos.z) * k;
    fm.quat.slerp(this.target, k);
    fm.quat.normalize();
    fm.vel.set(s.v[0], s.v[1], s.v[2]);
    fm.engine = s.e; ac.controls.pitch = s.c[0]; ac.controls.roll = s.c[1]; ac.controls.yaw = s.c[2]; ac.controls.throttle = s.e;
    fm.gearDown = !!s.g; fm.gearPos = s.g ? 1 : 0; fm.onGround = false;
    this.fresh = false;
  }
}

const r1 = (n) => Math.round(n * 10) / 10, r3 = (n) => Math.round(n * 1000) / 1000;
// the jet's state as a packet (positions to the decimetre, the rest rounded); lock: the id of what its radar holds
export function snapshot(ac, seq = 0, lock = null) {
  const p = ac.pos, v = ac.vel, q = ac.quat, c = ac.controls;
  const s = { t: 's', n: seq, p: [r1(p.x), r1(p.y), r1(p.z)], v: [Math.round(v.x), Math.round(v.y), Math.round(v.z)],
    q: [r3(q.x), r3(q.y), r3(q.z), r3(q.w)], c: [r3(c.pitch), r3(c.roll), r3(c.yaw)], e: r3(ac.fm.engine), g: ac.fm.gearDown ? 1 : 0,
    hp: Math.round(ac.hp), al: ac.alive ? 1 : 0, bn: ac.burning ? 1 : 0, cr: ac.crashed ? 1 : 0, gn: ac.gun.firing && ac.alive ? 1 : 0 };
  if (lock) s.lk = lock;
  if (ac.gun.belt && ac.gun.belt.id !== 'mixed') s.bt = ac.gun.belt.id;     // the ammunition belt (its tracers)
  if (ac.dm && ac.dm.version > 1) Object.assign(s, ac.dm.toNet());          // damaged parts (damage.js)
  return s;
}

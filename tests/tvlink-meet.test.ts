import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';

/* The TV and the phone finding each other, with a make-believe meeting point (it answers like PeerJS's
   server does, and hangs up on anything that isn't an ordinary offer or answer, as the real one does) and make-believe direct lines, so no network is needed. */
interface On { state(s: string): void; words(m: { k: string }): void; quick(b: ArrayBuffer): void }
interface Side { words(m: object): void; quick(b: ArrayBuffer): void; isUp(): boolean; drop(): void; close(): void; connect(): void }
interface Link { secret(): string; host(code: string, on: On): Promise<Side>; guest(code: string, on: On): Promise<Side> }

const later = (f: () => void) => setTimeout(f, 1);
function world(between?: (sdp: string) => string) {
  const names = new Map<string, Socket>(), kept = new Map<string, string[]>(), passed: string[] = [], closed: number[] = [];
  class Socket {
    readyState = 0;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: ((e: { code: number }) => void) | null = null;
    onerror: (() => void) | null = null;
    id: string;
    constructor(url: string) {
      this.id = new URL(url).searchParams.get('id')!;
      later(() => {
        if (names.has(this.id)) { this.say({ type: 'ID-TAKEN' }); this.close(); return; }
        names.set(this.id, this);
        this.readyState = 1;
        this.say({ type: 'OPEN' });
        for (const m of kept.get(this.id) || []) this.say(JSON.parse(m));
        kept.delete(this.id);
      });
    }
    say(m: object) { later(() => this.onmessage && this.onmessage({ data: JSON.stringify(m) })); }
    send(text: string) {
      const m = JSON.parse(text);
      if (!['OFFER', 'ANSWER', 'CANDIDATE'].includes(m.type)) return;
      passed.push(text);
      const d = m.payload.sdp;
      if (m.type === 'CANDIDATE' || !/^v=0/.test(d?.sdp) || d.type !== m.type.toLowerCase() || m.payload.type !== 'data' || !/^dc_[a-z0-9]+$/.test(m.payload.connectionId)) { this.close(1008); return; }
      if (between) d.sdp = between(d.sdp);
      const out = { type: m.type, src: this.id, dst: m.dst, payload: m.payload }, to = names.get(m.dst);
      if (to) to.say(out); else kept.set(m.dst, [...(kept.get(m.dst) || []), JSON.stringify(out)]);
    }
    close(code = 1000) { if (this.readyState === 3) return; closed.push(code); this.readyState = 3; if (names.get(this.id) === this) names.delete(this.id); later(() => this.onclose && this.onclose({ code })); }
  }
  const lines = new Map<string, Pc>();
  class Channel {
    readyState = 'connecting'; bufferedAmount = 0; other: Channel | null = null;
    onopen: (() => void) | null = null; onclose: (() => void) | null = null; onmessage: ((e: { data: unknown }) => void) | null = null;
    constructor(public label: string) {}
    open() { this.readyState = 'open'; later(() => this.onopen && this.onopen()); }
    send(data: unknown) { const o = this.other; if (o) later(() => o.onmessage && o.onmessage({ data })); }
    shut() { if (this.readyState === 'closed') return; this.readyState = 'closed'; later(() => this.onclose && this.onclose()); }
  }
  class Pc {
    iceGatheringState = 'complete'; iceConnectionState = 'new'; signalingState = 'stable';
    localDescription: { sdp: string } | null = null; remoteDescription: { sdp: string } | null = null; channels: Channel[] = []; id = `line${lines.size}`; peer: Pc | null = null;
    ondatachannel: ((e: { channel: Channel }) => void) | null = null;
    constructor() { lines.set(this.id, this); }
    addEventListener() {}
    sdp() { return `v=0\r\na=mid:${this.id}\r\na=fingerprint:sha-256 ${this.id}\r\n`; }
    createDataChannel(label: string) { const c = new Channel(label); this.channels.push(c); return c; }
    async createOffer() { return { type: 'offer', sdp: this.sdp() }; }
    async createAnswer() { return { type: 'answer', sdp: this.sdp() }; }
    async setLocalDescription(d: { type: string; sdp: string }) { this.localDescription = d; if (d.type === 'offer') this.signalingState = 'have-local-offer'; }
    async setRemoteDescription(d: { type: string; sdp: string }) {
      this.remoteDescription = d;
      this.peer = lines.get(/a=mid:(\w+)/.exec(d.sdp)![1])!;
      if (d.type !== 'answer') return;
      this.signalingState = 'stable';
      for (const mine of this.channels) { const theirs = new Channel(mine.label); this.peer.channels.push(theirs); mine.other = theirs; theirs.other = mine; this.peer.ondatachannel!({ channel: theirs }); mine.open(); theirs.open(); }
    }
    close() { this.channels.forEach((c) => { c.shut(); if (c.other) c.other.shut(); }); }
  }
  const win = {} as { TvLink: Link };
  new Function('window', 'crypto', 'WebSocket', 'RTCPeerConnection', readFileSync(resolve(__dirname, '../public/tv-link/link.js'), 'utf8'))(win, webcrypto, Socket, Pc);
  return { L: win.TvLink, names, passed, closed };
}
const ear = () => { const got = { states: [] as string[], words: [] as { k: string }[], quick: [] as ArrayBuffer[] }; return { got, on: { state: (s: string) => { got.states.push(s); }, words: (m: { k: string }) => { got.words.push(m); }, quick: (b: ArrayBuffer) => { got.quick.push(b); } } }; };
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((ok) => setTimeout(ok, 10)); expect(f()).toBe(true); };

describe('TV and phone finding each other', () => {
  it('links after the code is scanned and the camera is on, talks both ways, and links again after a break', async () => {
    const { L, names, passed, closed } = world(), code = L.secret(), t = ear(), p = ear();
    const tv = await L.host(code, t.on);
    await until(() => t.got.states.includes('waiting'));
    const phone = await L.guest(code, p.on);
    await until(() => p.got.states.includes('found') && t.got.states.includes('found'));
    expect(phone.isUp()).toBe(false); // nothing is joined before the camera is on
    phone.connect();
    await until(() => tv.isUp() && phone.isUp());
    tv.words({ k: 'track' });
    phone.words({ k: 'phone' });
    phone.quick(new ArrayBuffer(4));
    await until(() => p.got.words.length === 1 && t.got.words.length === 1 && t.got.quick.length === 1);
    expect(JSON.stringify([t.got.words, p.got.words])).not.toContain('proof');
    expect(closed).not.toContain(1008);
    // the phone sleeps for a moment
    phone.drop();
    await until(() => t.got.states.includes('lost') && p.got.states.includes('lost'));
    await until(() => tv.isUp() && phone.isUp());
    // the meeting point goes away: the game must not notice, and both come back to it
    [...names.values()].forEach((s) => s.close());
    expect(tv.isUp() && phone.isUp()).toBe(true);
    await until(() => names.size === 2);
    await new Promise((ok) => setTimeout(ok, 50));
    for (const side of [t, p]) expect(side.got.states[side.got.states.length - 1]).toBe('linked');
    for (const note of passed) expect(note).not.toContain(code);
    tv.close();
    phone.close();
  });

  it('drops a line that somebody else is in the middle of', async () => {
    const { L } = world((sdp) => sdp.replace(/sha-256 .*/, 'sha-256 SOMEBODY')), code = L.secret(), t = ear(), p = ear();
    const tv = await L.host(code, t.on), phone = await L.guest(code, p.on);
    await until(() => p.got.states.includes('found'));
    phone.connect();
    await new Promise((ok) => setTimeout(ok, 400));
    expect(t.got.states.concat(p.got.states)).not.toContain('linked');
    expect(t.got.words.concat(p.got.words)).toHaveLength(0);
    tv.close();
    phone.close();
  });

  it('gives a phone with another code nothing', async () => {
    const { L } = world(), t = ear(), p = ear();
    const tv = await L.host(L.secret(), t.on), phone = await L.guest(L.secret(), p.on);
    phone.connect();
    await new Promise((ok) => setTimeout(ok, 300));
    expect(t.got.states).toEqual(['waiting']);
    expect(p.got.states).not.toContain('found');
    expect(tv.isUp() || phone.isUp()).toBe(false);
    tv.close();
    phone.close();
  });
});

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/lib/games';

const PUB = resolve(__dirname, '../public');
const read = (f: string) => readFileSync(resolve(PUB, f), 'utf8');
interface Kid { seen: number; pts: { x: number; y: number; score: number }[] }
interface Picture { seq: number; w: number; h: number; taken: number; sent: number; kids: Kid[] }
interface Link {
  secret(): string; isSecret(s: string): boolean;
  keysOf(code: string): Promise<{ name: string; key: CryptoKey }>;
  proof(key: CryptoKey, side: string, offer: { sdp: string }, answer: { sdp: string }): Promise<string>;
  packPicture(p: Picture): ArrayBuffer; packPing(t: number, back?: number): ArrayBuffer;
  unpack(b: ArrayBuffer): (Picture & { ping?: number; pong?: number; at?: number }) | null;
  newer(a: number, b: number): boolean;
  clock(): { pong(sent: number, theirs: number, now: number): void; ours(t: number): number; ready(): boolean };
}
const win = {} as { TvLink: Link; TvQr: { make(t: string): number[][] } };
for (const f of ['qr.js', 'link.js']) new Function('window', 'crypto', read(`tv-link/${f}`))(win, webcrypto);
const { TvLink: L, TvQr } = win;

describe('TV and phone', () => {
  it('sends body points small and whole', () => {
    const kid = (o: number): Kid => ({ seen: 1000.25 + o, pts: Array.from({ length: 17 }, (_, i) => ({ x: i * 40.5 - 60, y: i * 20.125, score: i / 17 })) });
    const p: Picture = { seq: 65535, w: 960, h: 720, taken: 900.5, sent: 1010.75, kids: [kid(0), kid(9)] };
    const buf = L.packPicture(p);
    expect(buf.byteLength).toBeLessThan(220); // a picture would be thousands of times bigger
    const q = L.unpack(buf)!;
    expect({ ...q, kids: 0 }).toEqual({ ...p, kids: 0 });
    expect(q.kids).toHaveLength(2);
    q.kids.forEach((k, i) => {
      expect(k.seen).toBe(p.kids[i].seen);
      k.pts.forEach((a, j) => { const b = p.kids[i].pts[j]; expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBeLessThan(0.13); expect(a.score).toBeCloseTo(b.score, 2); });
    });
    expect(L.unpack(L.packPing(12.5))).toEqual({ ping: 12.5 });
    expect(L.unpack(L.packPing(12.5, 99))).toEqual({ pong: 12.5, at: 99 });
    for (const bad of [new ArrayBuffer(0), new ArrayBuffer(3), buf.slice(0, 100), new Uint8Array([9, 9, 9]).buffer]) expect(L.unpack(bad)).toBeNull();
  });

  it('knows which picture is newer, also when the counter starts over', () => {
    expect(L.newer(5, 4)).toBe(true);
    expect(L.newer(4, 5)).toBe(false);
    expect(L.newer(4, 4)).toBe(false);
    expect(L.newer(2, 65534)).toBe(true);
    expect(L.newer(65534, 2)).toBe(false);
  });

  it('turns the phone\'s clock into the TV\'s, trusting the quickest ping', () => {
    const c = L.clock();
    expect(c.ready()).toBe(false);
    c.pong(1000, 51150, 1300); // 300 ms on the way, most of it back: misleading
    c.pong(2000, 52003, 2006); // 6 ms
    expect(c.ours(52103)).toBe(2103);
  });

  it('proves with the secret from the code who is at the other end of the line', async () => {
    const code = L.secret(), other = L.secret();
    expect(L.isSecret(code)).toBe(true);
    expect(code).not.toBe(other);
    for (const s of ['', 'abc', `${code}x`, '"><script>alert(1)</sc']) expect(L.isSecret(s)).toBe(false);
    const a = await L.keysOf(code), again = await L.keysOf(code), b = await L.keysOf(other);
    expect(a.name).toBe(again.name);
    expect(a.name).not.toContain(code);
    const sdp = (p: string) => ({ sdp: `v=0\r\na=fingerprint:sha-256 ${p}\r\na=mid:0\r\n` }), one = sdp('AA:01'), two = sdp('BB:02');
    const mine = await L.proof(a.key, 'phone', one, two);
    expect(await L.proof(again.key, 'phone', sdp('aa:01'), two)).toBe(mine);
    for (const no of [L.proof(b.key, 'phone', one, two), L.proof(a.key, 'tv', one, two), L.proof(a.key, 'phone', one, sdp('CC:03'))]) expect(await no).not.toBe(mine);
    await expect(L.proof(a.key, 'phone', one, { sdp: 'v=0' })).rejects.toBeTruthy();
  });

  it('draws the same code that two other readers could read', () => {
    // this exact code was read back by ZXing and OpenCV; the sum changes if a single square does
    const m = TvQr.make('https://games.ankityagi.online/cam#AAAAAAAAAAAAAAAAAAAAAA');
    expect(m).toHaveLength(33);
    expect(m.every((r) => r.length === 33 && r.every((v) => v === 0 || v === 1))).toBe(true);
    const sum = m.flat().reduce((h, v) => (Math.imul(h, 31) + v) >>> 0, 7);
    expect(sum).toMatchInlineSnapshot(`4173272713`);
  });

  it('keeps the camera picture on the phone', () => {
    const phone = read('tv-link/phone.js'), link = read('tv-link/link.js');
    // the only things that leave are words and packed points; nothing here can turn a picture into data
    for (const src of [phone, link]) expect(src).not.toMatch(/toDataURL|toBlob|getImageData|captureStream|MediaRecorder|addTrack|addTransceiver|fetch\(|XMLHttpRequest|sendBeacon|drawImage/);
    expect(phone.match(/link\.quick\(/g)).toHaveLength(2);
    expect(phone).toContain('audio: false');
    expect(link).toContain('iceServers: []');
  });

  it('has a page for the TV and one for the phone, with every file they ask for, and no link to them on the site', () => {
    for (const page of ['tv.html', 'cam.html']) {
      const html = read(page);
      expect(html).toContain('noindex');
      const files = [...html.matchAll(/(?:src|href)="([^"]+)"|url\("([^"]+)"\)/g)].map((m) => m[1] || m[2]);
      expect(files.length).toBeGreaterThan(3);
      for (const f of files.filter((q) => q !== '/')) { expect(f).toMatch(/^\/(fizzquake\/|tv-link\/|icon\.svg$)/); expect(existsSync(resolve(PUB, f.slice(1)))).toBe(true); }
    }
    expect(JSON.stringify(GAMES)).not.toMatch(/tv-link|\/tv\b|\/cam\b/);
  });

  it('runs on the older browsers that TVs have', () => {
    for (const f of ['tv-link/qr.js', 'tv-link/link.js', 'tv-link/tv.js', 'fizzquake/moves.js', 'fizzquake/engine.js', 'fizzquake/dancer.js', 'fizzquake/music.js', 'fizzquake/art.js', 'fizzquake/stream.js', 'fizzquake/game.js', 'fizzquake/tracker.js']) {
      expect(read(f), f).not.toMatch(/\?\.[a-zA-Z_[(]|\?\?|\|\|=|&&=|\.at\(|\.replaceAll\(|\.flat\(|fromEntries|replaceChildren|structuredClone/);
    }
  });

  it('has everything on the TV page that Fizzquake looks for', () => {
    const tv = read('tv.html'), game = read('fizzquake/game.js');
    const ids = [...game.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(30);
    for (const id of new Set(ids)) expect(tv, id).toContain(`id="${id}"`);
    expect(tv.indexOf('tv-link/tv.js')).toBeLessThan(tv.indexOf('fizzquake/game.js'));
  });
});

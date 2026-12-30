// test only: the built site as GitHub Pages serves it (/tv answers tv.html), plus a stand-in for the meeting point,
// written from PeerServer's published source: OPEN, ID-TAKEN, HEARTBEAT, notes passed on or kept, EXPIRE after 5 s, LEAVE
import http from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join, extname } from 'node:path';
const { WebSocketServer } = createRequire(process.cwd() + '/')('ws');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
export const log = [];
export const asked = [];
export const refused = []; // the real one hangs up (1008) on anything but genuine PeerJS messages
export function serve(port = 4173, root = 'dist') {
  const s = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); asked.push(p); let f = join(root, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f) && existsSync(f + '.html')) f += '.html'; if (!existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
  const wss = new WebSocketServer({ server: s, path: '/peerjs' }); const who = new Map(), kept = new Map();
  wss.on('connection', (ws, q) => { const u = new URL(q.url, 'http://x').searchParams, id = u.get('id'), token = u.get('token'); if (!id || !token || u.get('key') !== 'peerjs') { ws.send('{"type":"ERROR","payload":{"msg":"No id, token, or key supplied to websocket server"}}'); ws.close(); return; }
    const old = who.get(id); if (old && old.token !== token) { ws.send('{"type":"ID-TAKEN","payload":{"msg":"ID is taken"}}'); ws.close(); return; }
    who.set(id, { ws, token }); if (!old) ws.send('{"type":"OPEN"}'); for (const m of kept.get(id) || []) ws.send(m); kept.delete(id);
    ws.on('close', () => { if (who.get(id)?.ws === ws) who.delete(id); });
    ws.on('message', (d) => { const text = d.toString(); let m; try { m = JSON.parse(text); } catch { return; } if (!['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE'].includes(m.type)) return; log.push(text); const sd = m.payload?.sdp; if (m.type === 'OFFER' || m.type === 'ANSWER' ? !(/^v=0\r\n/.test(sd?.sdp) && /a=fingerprint:/.test(sd.sdp) && sd.type === m.type.toLowerCase() && m.payload.type === 'data' && /^dc_[a-z0-9]+$/.test(m.payload.connectionId)) : !m.payload?.candidate) { refused.push(text); ws.close(1008); return; } const out = JSON.stringify({ type: m.type, src: id, dst: m.dst, payload: m.payload }); const to = who.get(m.dst); if (to) to.ws.send(out); else { kept.set(m.dst, [...(kept.get(m.dst) || []), out]); setTimeout(() => { if (kept.has(m.dst)) { kept.delete(m.dst); ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: id })); } }, 5000); } }); });
  return new Promise((ok) => s.listen(port, () => ok({ close: () => { wss.close(); s.close(); }, dropAll: () => who.forEach((c) => c.ws.close()) })));
}
if (process.argv[1].endsWith('serve.mjs')) await serve();

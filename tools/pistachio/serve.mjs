// Tiny preview server for /pistachio/ with byte ranges (audio/video seeking needs them). node tools/pistachio/serve.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), port = +(process.argv[2] || 8066);
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p); if (!p.startsWith('/pistachio/') || p.includes('..') || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const n = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  const h = { 'Content-Type': TY[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'no-cache' };
  if (m) h['Content-Range'] = `bytes ${a}-${b}/${n}`;
  r.writeHead(m ? 206 : 200, h); if (b < a) return r.end(); const s = fs.createReadStream(f, { start: a, end: b }); s.pipe(r); r.on('close', () => s.destroy());
}).listen(port, () => console.log('http://localhost:' + port + '/pistachio/'));

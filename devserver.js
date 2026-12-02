// node devserver.js → serve o app (pasta www) em http://localhost:8080 para testes (só neste computador)
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, 'www');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2' };
const port = process.env.PORT || 8080;
http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, path.normalize(p));
  if (!f.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(b);
  });
}).listen(port, '127.0.0.1', () => console.log('Coin Quest em http://localhost:' + port));

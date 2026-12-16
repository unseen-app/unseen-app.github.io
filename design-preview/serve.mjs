import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.json':'application/json'};
const server = http.createServer(async(req,res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const segments = decodeURIComponent(url.pathname).replaceAll('\\','/').split('/');
    if (segments.some(s => s.startsWith('.') && s !== '.' && s !== '..')) {res.writeHead(403).end();return;}
    let path = resolve(root, '.' + segments.join('/'));
    if (!path.startsWith(root + sep) && path !== root) {res.writeHead(403).end();return;}
    if ((await stat(path)).isDirectory()) path = resolve(path, 'index.html');
    const data = await readFile(path);
    res.writeHead(200, {'Content-Type':mime[extname(path)] || 'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(data);
  } catch {res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}).end('Not found');}
});
server.listen(4173,'127.0.0.1',() => process.stdout.write('Local: http://127.0.0.1:4173/design-preview/\n'));

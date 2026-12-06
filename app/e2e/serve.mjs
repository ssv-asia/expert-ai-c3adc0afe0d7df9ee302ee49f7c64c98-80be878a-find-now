import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const root = process.argv[2], port = Number(process.argv[3] || 4173);
const types = { '.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.onnx':'application/octet-stream','.txt':'text/plain','.css':'text/css','.wasm':'application/wasm','.png':'image/png','.ico':'image/x-icon','.json':'application/json','.webmanifest':'application/manifest+json' };
http.createServer((req,res)=>{
  let p = decodeURIComponent(new URL(req.url,'http://x').pathname);
  let f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root,'index.html'); // SPA fallback
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
  const gz = /\.(js|css|html|json|wasm|svg|txt|webmanifest)$/.test(f) && /gzip/.test(req.headers['accept-encoding'] || '');
  if (gz) { res.setHeader('content-encoding', 'gzip'); fs.createReadStream(f).pipe(zlib.createGzip({ level: 6 })).pipe(res); } else fs.createReadStream(f).pipe(res);
}).listen(port, ()=>console.log('serving', root, port));

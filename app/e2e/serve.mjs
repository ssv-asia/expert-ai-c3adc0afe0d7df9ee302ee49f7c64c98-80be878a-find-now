import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2], port = Number(process.argv[3] || 4173);
const types = { '.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.onnx':'application/octet-stream','.txt':'text/plain','.css':'text/css','.wasm':'application/wasm','.png':'image/png','.ico':'image/x-icon','.json':'application/json','.webmanifest':'application/manifest+json' };
http.createServer((req,res)=>{
  let p = decodeURIComponent(new URL(req.url,'http://x').pathname);
  let f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root,'index.html'); // SPA fallback
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(port, ()=>console.log('serving', root, port));

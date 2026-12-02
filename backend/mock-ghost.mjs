// A stand-in for the Ghost membership site's public sign-in endpoints, for tests and local development.
// Every code is 123456. "bounce@..." addresses fail to send. Members are remembered in `members`.
import http from 'node:http';

export function startMockGhost(port = 8788) {
  const members = new Set(['member@example.com']);
  const refs = new Map();
  const sends = [];
  let n = 0;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
    if (req.method === 'GET' && url.pathname === '/members/api/integrity-token/') return send(200, 'integrity', 'text/plain');
    if (req.method === 'GET' && url.pathname === '/done') return send(200, 'ok', 'text/plain');
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      let b = {};
      try { b = JSON.parse(raw || '{}'); } catch { /* ignore */ }
      if (url.pathname === '/members/api/send-magic-link/') {
        const email = String(b.email || '').toLowerCase();
        sends.push({ email, type: b.emailType, name: b.name });
        if (email.startsWith('bounce')) return send(500, { errors: [{ message: 'mail down' }] });
        if (b.emailType === 'signin' && !members.has(email)) return send(400, { errors: [{ message: 'No member exists with this e-mail address. Please sign up first instead.' }] });
        if (b.emailType === 'signup') members.add(email);
        const ref = `ref-${++n}`;
        refs.set(ref, { email, code: '123456' });
        return send(201, { otcRef: ref });
      }
      if (url.pathname === '/members/api/verify-otc/') {
        const r = refs.get(b.otcRef);
        if (!r || b.otc !== r.code) return send(400, { errors: [{ message: 'Invalid code' }] });
        return send(200, { redirectUrl: `http://127.0.0.1:${port}/done` });
      }
      send(404, { error: 'nope' });
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, members, sends, close: () => server.close() })));
}

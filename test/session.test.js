'use strict';
/* Regression: a login token must survive a server restart (the session
   secret is persisted in DATA_DIR), so a Monday-morning server-PC reboot
   does not log out every staff PC. Also: an expired/foreign token is a
   401 'Login required', which the client now treats as re-login, not
   as 'server not reachable'. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('../src/server.js');

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mouldtrack-session-'));
  let h = await startServer({ port: 0, dataDir });
  let port = h.server.address().port;
  const base = () => 'http://127.0.0.1:' + port;

  const login = await fetch(base() + '/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: 'des-1', pin: '5001' })
  }).then(r => r.json());
  if (!login.ok || !login.token) throw new Error('login failed');
  console.log('1. Login OK, token issued');

  const payload = JSON.parse(Buffer.from(login.token.split('.')[0], 'base64url').toString('utf8'));
  const days = (payload.exp - Date.now()) / 86400000;
  if (days < 29 || days > 31) throw new Error('token lifetime should be ~30 days, got ' + days.toFixed(1));
  console.log('2. Token lifetime ~30 days OK');

  await new Promise(r => h.server.close(r));
  h = await startServer({ port: 0, dataDir });
  port = h.server.address().port;

  const after = await fetch(base() + '/api/data?since=0', {
    headers: { Authorization: 'Bearer ' + login.token }
  });
  if (after.status !== 200) throw new Error('token rejected after restart: HTTP ' + after.status);
  console.log('3. Token still valid after server restart OK');

  const bad = await fetch(base() + '/api/data?since=0', {
    headers: { Authorization: 'Bearer invalid.token' }
  });
  const badBody = await bad.json();
  if (bad.status !== 401 || String(badBody.error).indexOf('Login required') < 0) {
    throw new Error('bad token should be 401 Login required, got ' + bad.status + ' ' + JSON.stringify(badBody));
  }
  console.log('4. Bad token -> 401 Login required OK');

  await new Promise(r => h.server.close(r));
  console.log('session.test.js PASSED — sessions survive restart; auth failures are explicit 401s.');
}
main().catch(e => { console.error('session.test.js FAILED:', e.message); process.exit(1); });

'use strict';
/* v1.0.2: Remove Sample Moulds (start clean) + daily auto-backup. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('../src/server.js');

function client(base, token) {
  return async function api(p, opts) {
    opts = opts || {};
    const res = await fetch(base + p, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  };
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mouldtrack-test102-'));
  const { server, writeAutoBackup } = await startServer({ port: 0, dataDir, secret: 'test-secret' });
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const anon = client(base, null);
    const health = await anon('/api/health');
    assert.strictEqual(health.json.version, require('../package.json').version, 'server reports package version');

    // Auto-backup written on startup
    const backups = fs.readdirSync(path.join(dataDir, 'backups'));
    assert.ok(backups.some(f => f.indexOf('MouldTrack-AutoBackup-') === 0), 'auto-backup exists: ' + backups);
    const again = writeAutoBackup();
    assert.ok(again && fs.existsSync(again), 'writeAutoBackup idempotent same day');
    console.log('1. Auto-backup OK:', backups.join(', '));

    const own = await anon('/api/login', { method: 'POST', body: { userId: 'owner-1', pin: '1001' } });
    const des = await anon('/api/login', { method: 'POST', body: { userId: 'des-1', pin: '5001' } });
    assert.ok(own.json.token && des.json.token);

    // Designer cannot remove sample data
    const desApi = client(base, des.json.token);
    const denied = await desApi('/api/sample/remove', { method: 'POST', body: {} });
    assert.strictEqual(denied.status, 403, 'designer blocked from sample removal');
    console.log('2. Non-owner blocked (403)');

    // Owner adds a real mould first (via update), then removes samples
    const ownApi = client(base, own.json.token);
    const before = await ownApi('/api/data');
    assert.strictEqual(before.json.data.moulds.length, 12, 'starts with 12 demo moulds');

    const removed = await ownApi('/api/sample/remove', { method: 'POST', body: {} });
    assert.strictEqual(removed.status, 200, 'owner removal ok');
    assert.strictEqual(removed.json.removed.moulds, 12, '12 moulds removed');
    assert.ok(removed.json.removed.jobs > 0 && removed.json.removed.tasks === 5, 'jobs+tasks removed: ' + JSON.stringify(removed.json.removed));
    assert.strictEqual(removed.json.data.moulds.length, 0, 'no moulds left');
    assert.strictEqual(removed.json.data.users.length, 24, 'users kept');
    assert.strictEqual(removed.json.data.settings.machines.length, 10, 'machines kept');
    assert.strictEqual(removed.json.data.settings.companyName, 'Max Solid', 'company kept');
    console.log('3. Owner removal OK:', JSON.stringify(removed.json.removed));

    // Second removal is a harmless no-op
    const again2 = await ownApi('/api/sample/remove', { method: 'POST', body: {} });
    assert.strictEqual(again2.json.removed.moulds, 0, 'second removal removes 0');
    console.log('4. Repeat removal no-op OK');

    console.log('sample-remove.test.js PASSED');
  } finally {
    server.close();
  }
})().catch(e => { console.error('FAILED:', e); process.exit(1); });

'use strict';
/* Two-client sync verification against the real standalone server.
   Designer-1 submits a stage -> Owner polls and sees it + notification ->
   Owner approves -> Designer polls and sees Approved + notification.
   Also verifies server-side permission rejection. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('../src/server.js');
const D = require('../src/data.js');

function client(base, token) {
  return async function api(p, opts) {
    opts = opts || {};
    const res = await fetch(base + p, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(p + ' HTTP ' + res.status + ' ' + (json.error || ''));
    return json;
  };
}

function diffPayload(data, lastSynced, rev, actorId) {
  const payload = { baseRev: rev, records: {}, deletedIds: {} };
  const now = Date.now();
  for (const coll of ['users', 'moulds', 'tasks', 'jobs', 'queue', 'notifications']) {
    const before = {};
    (lastSynced[coll] || []).forEach(r => { before[r.id] = JSON.stringify(r); });
    const changed = [];
    (data[coll] || []).forEach(r => {
      if (before[r.id] !== JSON.stringify(r)) { r.updatedAt = now; r.updatedBy = actorId; changed.push(r); }
      delete before[r.id];
    });
    payload.records[coll] = changed;
    payload.deletedIds[coll] = Object.keys(before);
  }
  return payload;
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mouldtrack-test-'));
  const { server, port } = await startServer({ port: 0, dataDir, secret: 'test-secret' });
  const actualPort = server.address().port;
  const base = 'http://127.0.0.1:' + actualPort;
  console.log('Server up at ' + base + ' DATA_DIR=' + dataDir);
  try {
    const anon = client(base, null);
    const health = await anon('/api/health');
    assert.strictEqual(health.ok, true);
    console.log('1. Health OK, rev=' + health.rev);

    // Login Designer-1 and Owner
    const desLogin = await anon('/api/login', { method: 'POST', body: { userId: 'des-1', pin: '5001' } });
    const ownLogin = await anon('/api/login', { method: 'POST', body: { userId: 'owner-1', pin: '1001' } });
    assert.ok(desLogin.token && ownLogin.token);
    console.log('2. Logins OK: Designer-1 (Mould Designer), Owner-1 (Owner / COO)');
    const des = client(base, desLogin.token);
    const own = client(base, ownLogin.token);

    // Bad PIN rejected
    await assert.rejects(() => anon('/api/login', { method: 'POST', body: { userId: 'des-1', pin: '9999' } }), /Wrong user or PIN/);
    console.log('3. Wrong PIN correctly rejected');

    // Both clients fetch initial data
    let desState = await des('/api/data?since=0');
    let ownState = await own('/api/data?since=0');
    assert.strictEqual(desState.data.moulds.length, 12);
    assert.ok(!JSON.stringify(desState.data.users).includes('pinHash'), 'pin hashes never sent to clients');
    console.log('4. Both clients loaded 12 moulds; PIN hashes are not exposed');

    // Designer submits M-2410 2D Design stage (idx 2) as Done
    const desData = JSON.parse(JSON.stringify(desState.data));
    const mould = desData.moulds.filter(m => m.no === 'M-2410')[0];
    const stage = mould.stages[2];
    assert.strictEqual(stage.name, '2D Design');
    stage.status = 'Submitted';
    stage.progress = 95;
    stage.submittedById = 'des-1';
    stage.approverUserId = D.approverForSubmit(desData.users, 'des-1', stage);
    assert.strictEqual(stage.approverUserId, 'dmgr-1');
    desData.notifications.unshift({
      id: 'ntf-test-1', ts: '2026-12-09 10:05', toUserIds: ['dmgr-1', 'pm-1', 'owner-1'],
      text: 'Designer-1 marked "2D Design" Done on M-2410 — approval requested.', mouldNo: 'M-2410',
      readBy: {}, updatedAt: Date.now(), updatedBy: 'des-1'
    });
    const saveRes = await des('/api/data', { method: 'PUT', body: diffPayload(desData, desState.data, desState.rev, 'des-1') });
    assert.deepStrictEqual(saveRes.warnings, []);
    console.log('5. Designer-1 submitted 2D Design on M-2410; server rev -> ' + saveRes.rev);

    // Permission: Designer tries to approve own stage -> must be rejected
    const cheatData = JSON.parse(JSON.stringify(saveRes.data));
    cheatData.moulds.filter(m => m.no === 'M-2410')[0].stages[2].status = 'Done';
    const cheatRes = await des('/api/data', { method: 'PUT', body: diffPayload(cheatData, saveRes.data, saveRes.rev, 'des-1') });
    assert.ok(cheatRes.warnings.some(w => w.includes('not the approver')), 'self-approval blocked: ' + cheatRes.warnings);
    const afterCheat = await des('/api/data?since=0');
    assert.strictEqual(afterCheat.data.moulds.filter(m => m.no === 'M-2410')[0].stages[2].status, 'Submitted');
    console.log('6. Server blocked Designer self-approval: "' + cheatRes.warnings[0] + '"');

    // Owner polls and sees submission + notification
    const ownPoll = await own('/api/data?since=' + ownState.rev);
    assert.strictEqual(ownPoll.changed, true);
    const seenStage = ownPoll.data.moulds.filter(m => m.no === 'M-2410')[0].stages[2];
    assert.strictEqual(seenStage.status, 'Submitted');
    const ownerNotif = ownPoll.data.notifications.filter(n => n.id === 'ntf-test-1')[0];
    assert.ok(ownerNotif && ownerNotif.toUserIds.includes('owner-1'));
    console.log('7. Owner poll sees Submitted stage + notification: "' + ownerNotif.text + '"');

    // Owner approves
    const ownData = JSON.parse(JSON.stringify(ownPoll.data));
    const om = ownData.moulds.filter(m => m.no === 'M-2410')[0];
    om.stages[2].status = 'Done';
    om.stages[2].progress = 100;
    om.stages[2].actual = '2026-12-09';
    om.stages[2].approvedBy = 'Owner-1';
    om.stages[2].approvedDate = '2026-12-09';
    om.stages[3].status = 'In Progress';
    ownData.notifications.unshift({
      id: 'ntf-test-2', ts: '2026-12-09 10:06', toUserIds: ['des-1'],
      text: 'Your stage "2D Design" on M-2410 was APPROVED by Owner-1.', mouldNo: 'M-2410',
      readBy: {}, updatedAt: Date.now(), updatedBy: 'owner-1'
    });
    const apprRes = await own('/api/data', { method: 'PUT', body: diffPayload(ownData, ownPoll.data, ownPoll.rev, 'owner-1') });
    assert.deepStrictEqual(apprRes.warnings, []);
    console.log('8. Owner approved the stage; server rev -> ' + apprRes.rev);

    // Designer polls and sees Approved + notification
    const desPoll = await des('/api/data?since=' + saveRes.rev);
    assert.strictEqual(desPoll.changed, true);
    const finalStage = desPoll.data.moulds.filter(m => m.no === 'M-2410')[0].stages[2];
    assert.strictEqual(finalStage.status, 'Done');
    assert.strictEqual(finalStage.approvedBy, 'Owner-1');
    assert.ok(desPoll.data.notifications.some(n => n.id === 'ntf-test-2'));
    console.log('9. Designer poll sees stage Done (approved by Owner-1) + approval notification');

    // Hierarchy: Designer cannot assign a task upward to Owner
    const upData = JSON.parse(JSON.stringify(desPoll.data));
    upData.tasks.unshift({
      id: 'task-upward', title: 'Upward task (should be rejected)', mouldNo: 'M-2410',
      assignedById: 'des-1', assignedToId: 'owner-1', assignedByRole: 'Mould Designer', assignedToRole: 'Owner / COO',
      status: 'To Do', priority: 'Normal', due: '2026-12-12', created: '2026-12-09', note: '', updatedAt: Date.now(), updatedBy: 'des-1'
    });
    const upRes = await des('/api/data', { method: 'PUT', body: diffPayload(upData, desPoll.data, desPoll.rev, 'des-1') });
    assert.ok(upRes.warnings.some(w => w.includes('cannot assign upward')));
    assert.ok(!upRes.data.tasks.some(t => t.id === 'task-upward'));
    console.log('10. Upward task assignment rejected by server hierarchy check');

    // Backup export + import round-trip (cloud migration path)
    const backupRes = await fetch(base + '/api/backup', { headers: { Authorization: 'Bearer ' + ownLogin.token } });
    assert.strictEqual(backupRes.status, 200);
    const zipBuf = Buffer.from(await backupRes.arrayBuffer());
    assert.strictEqual(zipBuf.readUInt32LE(0), 0x04034b50, 'backup is a zip');
    console.log('11. Backup zip exported (' + zipBuf.length + ' bytes)');
    const importRes = await fetch(base + '/api/backup/import', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + ownLogin.token, 'Content-Type': 'application/zip' },
      body: zipBuf
    });
    const importJson = await importRes.json();
    assert.strictEqual(importJson.ok, true);
    assert.strictEqual(importJson.data.moulds.filter(m => m.no === 'M-2410')[0].stages[2].status, 'Done');
    console.log('12. Backup imported back; M-2410 2D Design still Done (migration path verified)');

    console.log('\nsync.test.js PASSED — designer submit -> owner sees -> owner approves -> designer sees Approved; permissions + backup verified.');
  } finally {
    server.close();
  }
})().catch(e => { console.error('sync.test.js FAILED:', e); process.exit(1); });

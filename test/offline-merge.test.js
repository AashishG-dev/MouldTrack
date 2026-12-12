/* Offline-merge regression test (v1.0.4).
   Bug fixed: a PC that queued changes while disconnected used to flush by
   diffing its old snapshot against fresh server data, which marked records
   other PCs created meanwhile as deletions — the server then deleted them.
   mergeOfflineChanges must apply only the offline PC's own adds/changes/
   deletes vs its base snapshot, and never touch meanwhile-created records. */
'use strict';
const assert = require('assert');
const D = require('../src/data.js');

function clone(x) { return JSON.parse(JSON.stringify(x)); }

// Base: what PC2 last synced before going offline.
const base = D.seedData();
const baseMouldCount = base.moulds.length;

// Pending: PC2 offline edits — change M-2410 2D progress, add a task, delete a seed task.
const pending = clone(base);
const m2410 = pending.moulds.find(m => m.no === 'M-2410');
m2410.stages[2].progress = 80;
pending.tasks.push({ id: 'task-offline-1', title: 'Offline task', mouldNo: 'M-2410', assignedById: 'des-1', assignedToId: 'des-1', status: 'To Do' });
pending.tasks = pending.tasks.filter(t => t.id !== 'task-3');

// Fresh: server state meanwhile — Owner created M-3001 and a notification; M-2410 untouched.
const fresh = clone(base);
fresh.moulds.push({ id: 'mould-m3001', no: 'M-3001', customer: 'Test Customer', stages: [] });
fresh.notifications.unshift({ id: 'ntf-new-1', text: 'New mould M-3001 created.', toUserIds: ['owner-1'] });

const merged = D.mergeOfflineChanges(fresh, base, pending);

// 1. Meanwhile-created mould survives (the bug deleted it).
assert.ok(merged.moulds.find(m => m.no === 'M-3001'), 'M-3001 created meanwhile must survive offline flush');
assert.strictEqual(merged.moulds.length, baseMouldCount + 1, 'mould count = base + M-3001');
// 2. Meanwhile-created notification survives.
assert.ok(merged.notifications.find(n => n.id === 'ntf-new-1'), 'meanwhile notification must survive');
// 3. Offline change applied.
assert.strictEqual(merged.moulds.find(m => m.no === 'M-2410').stages[2].progress, 80, 'offline progress change applied');
// 4. Offline add applied.
assert.ok(merged.tasks.find(t => t.id === 'task-offline-1'), 'offline task add applied');
// 5. Offline delete applied (task-3 was in base, removed in pending).
assert.ok(!merged.tasks.find(t => t.id === 'task-3'), 'offline task delete applied');
// 6. Untouched records identical to fresh.
assert.strictEqual(JSON.stringify(merged.moulds.find(m => m.no === 'M-2401')),
  JSON.stringify(fresh.moulds.find(m => m.no === 'M-2401')), 'untouched mould unchanged');
// 7. Settings: unchanged offline -> fresh settings kept; changed offline -> pending wins.
assert.strictEqual(JSON.stringify(merged.settings), JSON.stringify(fresh.settings), 'settings untouched when not changed offline');
const pending2 = clone(pending); pending2.settings.companyName = 'Max Solid Updated';
const merged2 = D.mergeOfflineChanges(fresh, base, pending2);
assert.strictEqual(merged2.settings.companyName, 'Max Solid Updated', 'offline settings change applied');

console.log('offline-merge.test.js PASSED — meanwhile records survive; offline adds/changes/deletes applied.');

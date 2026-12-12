'use strict';
const assert = require('assert');
const D = require('../src/data.js');

const now = new Date('2026-12-09T10:00:00');
const d = D.seedData(now);

// Users: 20 active + 4 inactive placeholders
assert.strictEqual(d.users.length, 24, '24 accounts');
assert.strictEqual(d.users.filter(u => u.active).length, 20, '20 active');
const des = d.users.filter(u => u.role === 'Mould Designer');
assert.deepStrictEqual(des.map(u => u.specialization), ['2D', '2D', '3D', '3D']);
assert.strictEqual(D.userById(d.users, 'pm-1').name, 'Project Manager');
assert.strictEqual(d.settings.companyName, 'Max Solid');
assert.strictEqual(d.settings.machines.length, 10);
assert.deepStrictEqual(d.settings.machines.map(m => m.name),
  ['VMC-1', 'VMC-2', 'VMC-3', 'VMC-4', 'EDM-1', 'EDM-2', 'EDM-3', 'Wire Cut-1', 'Surface Grinding-1', 'Fitting Bench']);

// Hierarchy chain + downward assignment
assert.deepStrictEqual(D.managerChain(d.users, 'des-1').map(u => u.id), ['dmgr-1', 'pm-1', 'owner-1']);
assert.strictEqual(D.canAssignTo(d.users, 'dmgr-1', 'des-1'), true);
assert.strictEqual(D.canAssignTo(d.users, 'owner-1', 'vmc-4'), true, 'owner can assign to anyone below');
assert.strictEqual(D.canAssignTo(d.users, 'des-1', 'owner-1'), false, 'no upward assignment');
assert.strictEqual(D.canAssignTo(d.users, 'plan-1', 'des-1'), false, 'planning cannot assign to designer (different branch)');
assert.strictEqual(D.approverForSubmit(d.users, 'des-1', { approverRole: 'Designer Manager' }), 'dmgr-1');

// Moulds: 17 stages, consistent M-2401
assert.strictEqual(d.moulds.length, 12);
d.moulds.forEach(m => assert.strictEqual(m.stages.length, 17, m.no + ' has 17 stages'));
const m2401 = d.moulds[0];
assert.strictEqual(D.currentStage(m2401).name, 'Machining');
assert.strictEqual(m2401.stages[10].status, 'Pending', 'HT pending for M-2401');
assert.strictEqual(D.mouldStatus(m2401, now), 'On Time');
const prog = D.mouldProgress(m2401);
assert.ok(prog >= 55 && prog <= 70, 'M-2401 progress ~61, got ' + prog);
assert.strictEqual(D.summaryStageStatus(m2401, 4).status, 'In Progress', 'Machining summary in progress');
assert.strictEqual(D.summaryStageStatus(m2401, 0).status, 'Completed', 'Design summary completed');

// Statuses across seed
const statuses = {};
d.moulds.forEach(m => { statuses[m.no] = D.mouldStatus(m, now); });
assert.strictEqual(statuses['M-2405'], 'Delayed');
assert.strictEqual(statuses['M-2403'], 'At Risk');
assert.strictEqual(statuses['M-2408'], 'At Risk');
const alerts = D.delayAlerts(d, now);
assert.ok(alerts.length >= 3, 'delay alerts generated: ' + alerts.length);

// Tasks + notifications seed
assert.strictEqual(d.tasks.filter(t => t.status === 'Submitted').length, 1);
assert.ok(d.notifications[0].toUserIds.includes('owner-1'));

console.log('data.test.js PASSED — users 20 active/24 total, M-2401 progress ' + prog + '%, statuses ' + JSON.stringify(statuses));

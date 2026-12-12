/* Power-cut recovery: corrupt settings fall back to .bak; corrupt database
   restores the newest auto-backup; corrupt database with no backup fails
   loudly and keeps the damaged file. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { readSettingsFile, writeSettingsFile } = require('../src/settings-store.js');
const { createStore } = require('../src/server-store.js');
const { zipStore } = require('../src/zip.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-recovery-'));

// 1. Settings: second write backs up the first; corrupting main reads .bak.
const settingsFile = path.join(tmp, 'app-settings.json');
writeSettingsFile(settingsFile, { mode: 'server', serverUrl: 'http://localhost:4310' });
writeSettingsFile(settingsFile, { mode: 'server', serverUrl: 'http://localhost:4310', pending: { data: { moulds: [] } } });
fs.writeFileSync(settingsFile, '{"mode":"ser'); // power cut mid-write
const recovered = readSettingsFile(settingsFile);
assert.strictEqual(recovered.mode, 'server', 'settings fallback keeps Server Mode');
console.log('1. Corrupt settings -> .bak fallback OK');

// 2. Database: corrupt db + auto-backup -> restored, corrupt file kept aside.
const dataDir = path.join(tmp, 'server-data');
let store = createStore(dataDir);
const seeded = store.load();
seeded.data.settings.companyName = 'Max Solid Test';
fs.mkdirSync(path.join(dataDir, 'backups'), { recursive: true });
fs.writeFileSync(
  path.join(dataDir, 'backups', 'MouldTrack-AutoBackup-2026-12-12.zip'),
  zipStore([{ name: 'mouldtrack-db.json', data: Buffer.from(JSON.stringify(seeded), 'utf8') }])
);
fs.writeFileSync(path.join(dataDir, 'mouldtrack-db.json'), '{"rev":9,"data":{"users":[');
store = createStore(dataDir);
const doc = store.load();
assert.strictEqual(doc.data.settings.companyName, 'Max Solid Test', 'db restored from auto-backup');
const aside = fs.readdirSync(dataDir).filter(f => f.indexOf('.corrupt-') >= 0);
assert.strictEqual(aside.length, 1, 'corrupt db kept aside');
console.log('2. Corrupt database -> auto-backup restore OK');

// 3. Corrupt database, no backup -> clear error, damaged file kept.
const dataDir2 = path.join(tmp, 'server-data-2');
fs.mkdirSync(dataDir2, { recursive: true });
fs.writeFileSync(path.join(dataDir2, 'mouldtrack-db.json'), 'not json');
assert.throws(() => createStore(dataDir2).load(), /database is damaged/);
assert.strictEqual(fs.readdirSync(dataDir2).filter(f => f.indexOf('.corrupt-') >= 0).length, 1);
console.log('3. Corrupt database, no backup -> loud error, file kept OK');

console.log('recovery.test.js PASSED — settings + database power-cut recovery verified.');

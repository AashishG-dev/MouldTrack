/* Local per-PC settings (mode, server URL, login token, offline queue).
   Writes are atomic (tmp + rename) with a .bak copy of the previous good
   file, so a power cut mid-write cannot wipe Server Mode or queued
   offline changes — read falls back to the backup. */
'use strict';
const fs = require('fs');
const path = require('path');

function readSettingsFile(file) {
  for (const candidate of [file, file + '.bak']) {
    try {
      if (fs.existsSync(candidate)) return JSON.parse(fs.readFileSync(candidate, 'utf8'));
    } catch (e) {
      console.error('settings read failed for ' + candidate, e);
    }
  }
  return {};
}

function writeSettingsFile(file, settings) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), 'utf8');
  try {
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
  } catch (e) { console.error('settings backup failed', e); }
  fs.renameSync(tmp, file);
  return true;
}

module.exports = { readSettingsFile, writeSettingsFile };

/* MouldTrack server data store.
   JSON file with atomic writes today; the store interface (load/applyUpdate/reset)
   is the data-access layer, so the JSON file can be swapped for PostgreSQL later
   without changing the API or clients. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const D = require('./data.js');
const { unzipEntries } = require('./zip.js');

const COLLECTIONS = ['users', 'moulds', 'tasks', 'jobs', 'queue', 'notifications'];

function hashPin(pin, salt) {
  return crypto.createHash('sha256').update(String(salt) + ':' + String(pin)).digest('hex');
}

function prepareForStorage(data) {
  const copy = JSON.parse(JSON.stringify(data));
  (copy.users || []).forEach(u => {
    if (u.pin !== undefined && u.pin !== null && u.pin !== '') {
      u.pinHash = hashPin(u.pin, u.id);
      delete u.pin;
    }
    if (u.newPin) {
      u.pinHash = hashPin(u.newPin, u.id);
      delete u.newPin;
    }
  });
  return copy;
}

function sanitizeForClient(data) {
  const copy = JSON.parse(JSON.stringify(data));
  (copy.users || []).forEach(u => { delete u.pinHash; delete u.pin; delete u.newPin; });
  return copy;
}

function createStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  const dbFile = path.join(dataDir, 'mouldtrack-db.json');
  let doc = null;

  function persist() {
    const tmp = dbFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2), 'utf8');
    fs.renameSync(tmp, dbFile);
  }

  function validDoc(d) {
    return !!d && !!d.data && Array.isArray(d.data.users) && Array.isArray(d.data.moulds);
  }

  /* Power-cut / disk-damage recovery: if the database file is unreadable,
     restore the newest daily auto-backup instead of refusing to start.
     The corrupt file is kept aside, never deleted. */
  function restoreFromAutoBackup() {
    const dir = path.join(dataDir, 'backups');
    if (!fs.existsSync(dir)) return null;
    const files = fs.readdirSync(dir)
      .filter(f => f.indexOf('MouldTrack-AutoBackup-') === 0 && f.slice(-4) === '.zip')
      .sort().reverse();
    for (const f of files) {
      try {
        const entries = unzipEntries(fs.readFileSync(path.join(dir, f)));
        const entry = entries.filter(e => e.name === 'mouldtrack-db.json')[0];
        if (!entry) continue;
        const restored = JSON.parse(entry.data.toString('utf8'));
        if (validDoc(restored)) return { doc: restored, from: f };
      } catch (e) { /* try the next older backup */ }
    }
    return null;
  }

  function load() {
    if (doc) return doc;
    if (fs.existsSync(dbFile)) {
      try {
        doc = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
        if (!validDoc(doc)) throw new Error('database shape invalid');
      } catch (e) {
        const aside = dbFile.replace(/\.json$/, '') + '.corrupt-' +
          new Date().toISOString().replace(/[:.]/g, '-') + '.json';
        try { fs.renameSync(dbFile, aside); } catch (e2) { /* keep going */ }
        const restored = restoreFromAutoBackup();
        if (!restored) {
          throw new Error('MouldTrack database is damaged (' + e.message + ') and no auto-backup ' +
            'could be restored. Damaged file kept at ' + aside + ' — restore a backup zip from Settings.');
        }
        console.error('Database damaged; restored from auto-backup ' + restored.from +
          '. Damaged file kept at ' + aside);
        doc = restored.doc;
        persist();
      }
    } else {
      doc = { rev: 1, data: prepareForStorage(D.seedData()) };
      persist();
    }
    return doc;
  }

  function getDoc() { return load(); }

  function verifyPin(user, pin) {
    if (!user) return false;
    if (user.pinHash) return user.pinHash === hashPin(pin, user.id);
    return false;
  }

  function findUser(userId) {
    return (load().data.users || []).filter(u => u.id === userId)[0] || null;
  }

  function publicUsers() {
    return (load().data.users || [])
      .filter(u => u.active !== false)
      .map(u => ({ id: u.id, name: u.name, role: u.role, specialization: u.specialization || '' }));
  }

  /* Validate + merge a client update. caller = authenticated user record.
     Returns { rev, data (sanitized), warnings[] }. */
  function applyUpdate(payload, caller) {
    const current = load();
    const warnings = [];
    const data = current.data;
    const now = Date.now();

    // --- settings (newer wins) ---
    if (payload.settings && (payload.settingsUpdatedAt || 0) >= (data.settingsUpdatedAt || 0)) {
      data.settings = payload.settings;
      data.settingsUpdatedAt = payload.settingsUpdatedAt || now;
    }

    const records = payload.records || {};
    const deletedIds = payload.deletedIds || {};

    for (const coll of COLLECTIONS) {
      const incoming = records[coll] || [];
      const storedById = new Map((data[coll] || []).map(r => [r.id, r]));

      for (let rec of incoming) {
        const stored = storedById.get(rec.id);

        // --- server-side permission checks ---
        if (coll === 'users') {
          const isSelfPinOnly = stored && rec.id === caller.id &&
            rec.name === stored.name && rec.role === stored.role &&
            (rec.reportsTo || null) === (stored.reportsTo || null) &&
            (rec.active !== false) === (stored.active !== false);
          if (!D.isOwner(caller) && !isSelfPinOnly) {
            warnings.push('User change rejected: only Owner / COO can edit users (' + rec.id + ').');
            continue;
          }
          rec = prepareForStorage({ users: [rec] }).users[0];
          if (!rec.pinHash && stored && stored.pinHash) rec.pinHash = stored.pinHash;
        }

        if (coll === 'tasks') {
          const isNew = !stored;
          const assignmentChanged = stored && (stored.assignedToId !== rec.assignedToId || stored.assignedById !== rec.assignedById);
          if ((isNew || assignmentChanged) && rec.assignedById === caller.id) {
            if (!D.canAssignTo(data.users, caller.id, rec.assignedToId)) {
              warnings.push('Task rejected: ' + caller.name + ' cannot assign upward to ' + rec.assignedToId + ' (hierarchy).');
              continue;
            }
          }
          if (isNew && rec.assignedById !== caller.id && !D.isOwner(caller)) {
            warnings.push('Task rejected: assignedBy must be the logged-in user.');
            continue;
          }
          // task approve/reject transitions: only assigner or Owner
          if (stored && stored.status === 'Submitted' && (rec.status === 'Done' || rec.status === 'In Progress')) {
            if (caller.id !== stored.assignedById && !D.isOwner(caller)) {
              warnings.push('Task approval rejected: only the assigner or Owner can approve.');
              continue;
            }
          }
        }

        if (coll === 'moulds' && stored) {
          // stage approval transitions: Submitted -> Done/Rejected only by approver or Owner
          let blocked = false;
          (rec.stages || []).forEach((s, i) => {
            const old = (stored.stages || [])[i];
            if (old && old.status === 'Submitted' && (s.status === 'Done' || s.status === 'Rejected')) {
              if (!D.canApproveStageUser(data.users, caller, old)) {
                warnings.push('Stage approval rejected: ' + caller.name + ' is not the approver for "' + old.name + '" on ' + stored.no + '.');
                blocked = true;
              }
            }
          });
          if (blocked) continue;
        }

        // last-write-wins per record
        if (!stored || (rec.updatedAt || 0) >= (stored.updatedAt || 0)) {
          storedById.set(rec.id, rec);
        }
      }

      for (const delId of (deletedIds[coll] || [])) {
        if (coll === 'users' && !D.isOwner(caller)) {
          warnings.push('User delete rejected: only Owner / COO can remove users.');
          continue;
        }
        storedById.delete(delId);
      }
      data[coll] = Array.from(storedById.values());
    }

    current.rev += 1;
    persist();
    return { rev: current.rev, data: sanitizeForClient(data), warnings };
  }

  function reset(data, caller) {
    if (!D.isOwner(caller)) return { ok: false, error: 'Only Owner / COO can reset data.' };
    const current = load();
    current.data = prepareForStorage(data);
    current.rev += 1;
    persist();
    return { ok: true, rev: current.rev, data: sanitizeForClient(current.data) };
  }

  /* Remove the 12 demo moulds (M-2401..M-2412) and everything tied to them,
     keeping users, machines, roles and settings — the "start clean with real
     data" path. Owner only. */
  function removeSampleData(caller) {
    if (!D.isOwner(caller)) return { ok: false, error: 'Only Owner / COO can remove sample data.' };
    const current = load();
    const data = current.data;
    const sampleNos = new Set(D.seedData().moulds.map(m => m.no));
    const counts = {};
    const before = (data.moulds || []).length;
    data.moulds = (data.moulds || []).filter(m => !sampleNos.has(m.no));
    counts.moulds = before - data.moulds.length;
    for (const coll of ['jobs', 'queue', 'tasks', 'notifications']) {
      const b = (data[coll] || []).length;
      data[coll] = (data[coll] || []).filter(r => !sampleNos.has(r.mouldNo));
      counts[coll] = b - data[coll].length;
    }
    current.rev += 1;
    persist();
    return { ok: true, rev: current.rev, data: sanitizeForClient(data), removed: counts };
  }

  function importData(data) {
    const current = load();
    // Imported data may already contain pinHash values (from /api/export); keep them.
    // Any plaintext pin fields are hashed by prepareForStorage.
    current.data = prepareForStorage(data);
    current.rev += 1;
    persist();
    return { rev: current.rev, data: sanitizeForClient(current.data) };
  }

  function setOwnPin(userId, pin) {
    const current = load();
    const user = (current.data.users || []).filter(u => u.id === userId)[0];
    if (!user) return false;
    user.pinHash = hashPin(pin, user.id);
    user.updatedAt = Date.now();
    current.rev += 1;
    persist();
    return true;
  }

  return { load, getDoc, applyUpdate, reset, removeSampleData, importData, setOwnPin, findUser, publicUsers, verifyPin, sanitizeForClient, dbFile, dataDir };
}

module.exports = { createStore, hashPin, COLLECTIONS };

/* MouldTrack standalone server.
   Runs three ways:
   1. Cloud:  node server.js   (env: PORT, DATA_DIR, SESSION_SECRET) — Oracle VM / Render / VPS
   2. LAN:    same command on a company PC
   3. Inside the Electron EXE "Server Mode" (main process requires this module)
   Plain Node http — no npm dependencies. HTTPS is terminated by Caddy/Render in production. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createStore } = require('./server-store.js');

const VERSION = '1.0.6';
const { zipStore, unzipEntries } = require('./zip.js');

function makeToken(user, secret) {
  const payload = Buffer.from(JSON.stringify({ uid: user.id, role: user.role, exp: Date.now() + 30 * 24 * 3600 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function verifyToken(token, secret) {
  if (!token || token.indexOf('.') < 0) return null;
  const [payload, sig] = token.split('.');
  const expect = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig !== expect) return null;
  try {
    const obj = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!obj.exp || obj.exp < Date.now()) return null;
    return obj;
  } catch (e) { return null; }
}

function startServer(opts) {
  opts = opts || {};
  const port = opts.port || Number(process.env.PORT || 4310);
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  let secret = opts.secret || process.env.SESSION_SECRET || '';
  if (!secret) {
    const secretFile = path.join(dataDir, 'session-secret.txt');
    fs.mkdirSync(dataDir, { recursive: true });
    if (fs.existsSync(secretFile)) secret = fs.readFileSync(secretFile, 'utf8').trim();
    else { secret = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(secretFile, secret, { mode: 0o600 }); }
  }
  const store = createStore(dataDir);
  store.load();

  function buildBackupZip() {
    const files = [{ name: 'mouldtrack-db.json', data: Buffer.from(JSON.stringify(store.getDoc(), null, 2), 'utf8') }];
    const upDir = path.join(dataDir, 'uploads');
    if (fs.existsSync(upDir)) {
      fs.readdirSync(upDir).forEach(fn => {
        files.push({ name: 'uploads/' + fn, data: fs.readFileSync(path.join(upDir, fn)) });
      });
    }
    return zipStore(files);
  }

  /* Daily auto-backup on the server PC: one zip per day in DATA_DIR/backups,
     last 7 kept. Protects the JSON database if the server PC disk fails;
     manual Export Backup remains the copy to keep off-PC. */
  function writeAutoBackup() {
    try {
      const dir = path.join(dataDir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().slice(0, 10);
      const file = path.join(dir, 'MouldTrack-AutoBackup-' + stamp + '.zip');
      if (!fs.existsSync(file)) fs.writeFileSync(file, buildBackupZip());
      const all = fs.readdirSync(dir).filter(f => f.indexOf('MouldTrack-AutoBackup-') === 0).sort();
      while (all.length > 7) fs.unlinkSync(path.join(dir, all.shift()));
      return file;
    } catch (e) {
      console.error('Auto-backup failed:', e);
      return null;
    }
  }

  function send(res, code, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(code, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS'
    });
    res.end(body);
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', c => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  }
  function authUser(req) {
    const header = req.headers.authorization || '';
    const token = header.replace(/^Bearer\s+/i, '');
    const payload = verifyToken(token, secret);
    if (!payload) return null;
    const user = store.findUser(payload.uid);
    if (!user || user.active === false) return null;
    return user;
  }
  function publicUser(u) {
    return { id: u.id, name: u.name, role: u.role, reportsTo: u.reportsTo, specialization: u.specialization || '', active: u.active !== false };
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      if (req.method === 'OPTIONS') { send(res, 204, {}); return; }

      if (p === '/api/health' && req.method === 'GET') {
        send(res, 200, { ok: true, name: 'MouldTrack Server', version: VERSION, rev: store.getDoc().rev, time: new Date().toISOString() });
        return;
      }
      if (p === '/api/users/public' && req.method === 'GET') {
        send(res, 200, { users: store.publicUsers() });
        return;
      }
      if (p === '/api/login' && req.method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        const user = store.findUser(body.userId);
        if (!user || user.active === false || !store.verifyPin(user, body.pin)) {
          send(res, 401, { ok: false, error: 'Wrong user or PIN.' });
          return;
        }
        send(res, 200, { ok: true, token: makeToken(user, secret), user: publicUser(user) });
        return;
      }

      // everything below requires auth
      const caller = authUser(req);
      if (!caller) { send(res, 401, { ok: false, error: 'Login required or session expired.' }); return; }

      if (p === '/api/data' && req.method === 'GET') {
        const since = Number(url.searchParams.get('since') || 0);
        const doc = store.getDoc();
        if (since === doc.rev) { send(res, 200, { ok: true, changed: false, rev: doc.rev }); return; }
        send(res, 200, { ok: true, changed: true, rev: doc.rev, data: store.sanitizeForClient(doc.data) });
        return;
      }
      if (p === '/api/data' && req.method === 'PUT') {
        const payload = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        const result = store.applyUpdate(payload, caller);
        send(res, 200, { ok: true, rev: result.rev, data: result.data, warnings: result.warnings });
        return;
      }
      if (p === '/api/export' && req.method === 'GET') {
        if (caller.role !== 'Owner / COO') { send(res, 403, { ok: false, error: 'Only Owner / COO can export the database.' }); return; }
        send(res, 200, { ok: true, rev: store.getDoc().rev, exportedAt: new Date().toISOString(), data: store.getDoc().data });
        return;
      }
      if (p === '/api/import' && req.method === 'POST') {
        if (caller.role !== 'Owner / COO') { send(res, 403, { ok: false, error: 'Only Owner / COO can import a database.' }); return; }
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        if (!body.data || !body.data.moulds || !body.data.users) { send(res, 400, { ok: false, error: 'Invalid database file.' }); return; }
        const result = store.importData(body.data);
        send(res, 200, { ok: true, rev: result.rev, data: result.data });
        return;
      }
      if (p === '/api/backup' && req.method === 'GET') {
        if (caller.role !== 'Owner / COO') { send(res, 403, { ok: false, error: 'Only Owner / COO can export a backup.' }); return; }
        const zip = buildBackupZip();
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="MouldTrack-Backup.zip"',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(zip);
        return;
      }
      if (p === '/api/backup/import' && req.method === 'POST') {
        if (caller.role !== 'Owner / COO') { send(res, 403, { ok: false, error: 'Only Owner / COO can import a backup.' }); return; }
        const buf = await readBody(req);
        const entries = unzipEntries(buf);
        const dbEntry = entries.filter(e => e.name === 'mouldtrack-db.json')[0];
        if (!dbEntry) { send(res, 400, { ok: false, error: 'Backup zip has no mouldtrack-db.json.' }); return; }
        const importedDoc = JSON.parse(dbEntry.data.toString('utf8'));
        if (!importedDoc.data || !importedDoc.data.moulds) { send(res, 400, { ok: false, error: 'Invalid backup database.' }); return; }
        const result = store.importData(importedDoc.data);
        const upDir = path.join(dataDir, 'uploads');
        fs.mkdirSync(upDir, { recursive: true });
        entries.filter(e => e.name.indexOf('uploads/') === 0).forEach(e => {
          fs.writeFileSync(path.join(upDir, path.basename(e.name)), e.data);
        });
        send(res, 200, { ok: true, rev: result.rev, data: result.data });
        return;
      }
      if (p === '/api/reset' && req.method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        const result = store.reset(body.data, caller);
        send(res, result.ok ? 200 : 403, result);
        return;
      }
      if (p === '/api/sample/remove' && req.method === 'POST') {
        await readBody(req);
        writeAutoBackup();
        const result = store.removeSampleData(caller);
        send(res, result.ok ? 200 : 403, result);
        return;
      }
      if (p === '/api/users/me/pin' && req.method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        if (!body.pin || String(body.pin).length < 4) { send(res, 400, { ok: false, error: 'PIN must be at least 4 characters.' }); return; }
        const ok = store.setOwnPin(caller.id, body.pin);
        send(res, ok ? 200 : 404, { ok, rev: store.getDoc().rev });
        return;
      }
      if (p === '/api/upload' && req.method === 'POST') {
        const name = path.basename(url.searchParams.get('name') || 'file.bin').replace(/[^\w.\- ]/g, '_');
        const buf = await readBody(req);
        const storedName = Date.now() + '-' + name;
        fs.writeFileSync(path.join(dataDir, 'uploads', storedName), buf);
        send(res, 200, { ok: true, storedName, size: buf.length });
        return;
      }
      if (p.indexOf('/api/files/') === 0 && req.method === 'GET') {
        const storedName = path.basename(decodeURIComponent(p.slice('/api/files/'.length)));
        const filePath = path.join(dataDir, 'uploads', storedName);
        if (!fs.existsSync(filePath)) { send(res, 404, { ok: false, error: 'File not found.' }); return; }
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      send(res, 404, { ok: false, error: 'Not found: ' + p });
    } catch (e) {
      console.error('Server error:', e);
      send(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      console.log('MouldTrack Server v' + VERSION + ' listening on port ' + port + ' (DATA_DIR=' + dataDir + ')');
      writeAutoBackup();
      const autoTimer = setInterval(writeAutoBackup, 6 * 3600 * 1000);
      if (autoTimer.unref) autoTimer.unref();
      server.on('close', () => clearInterval(autoTimer));
      resolve({ server, store, port, dataDir, writeAutoBackup });
    });
  });
}

if (require.main === module) {
  startServer().catch(e => { console.error(e); process.exit(1); });
}

module.exports = { startServer, VERSION };

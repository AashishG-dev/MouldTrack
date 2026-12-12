# MouldTrack — Max Solid (Phase 1, v1.0.0)

Windows desktop software for mould manufacturing: Dashboard, Mould Job Card,
17-stage Lifecycle with approval flow, Machine Loading, hierarchy tasks,
live notifications. Built for Max Solid; company name editable in Settings.

## How it works

- One central server holds all data. Every PC runs the same EXE and syncs
  through the server (3-second polling, per-record last-write-wins).
- **v1 primary path:** the Owner's PC runs the EXE in Server Mode
  (Electron main hosts the REST API on port 4310, JSON DB with atomic writes
  in that PC's app-data folder). Minimize-to-tray keeps it running.
- **Cloud path (later):** `server/` is the same server standalone
  (`node server.js`, env `PORT`/`DATA_DIR`/`SESSION_SECRET`) with Dockerfile
  and render.yaml. Deploy guide: `MouldTrack-cloud-deploy-guide.md`
  (Oracle Always Free primary).
- Migration PC → cloud: Settings → Export Backup (zip of DB + uploads) →
  deploy → Import Backup → change Server URL in clients.
- Auth: user + PIN login → HMAC session token; PINs stored as SHA-256
  hashes server-side; permissions (users, task hierarchy, stage approvals)
  enforced server-side in `src/server-store.js`.
- Offline: client shows a red banner and queues a pending snapshot locally,
  flushing it automatically when the server returns.

## Sample data

Moulds M-2401…M-2412, customers, and machine jobs are demo data.
Seed users: 20 active accounts (Owner-1/1001 … EDM-Op-3/8003) + 4 inactive
(Fitting/QC/Purchase/Dispatch). Full table in `MouldTrack-v1-test-guide.md`.
Roles, reporting lines, machines, and the Designer 2D/3D split are all
editable in the app (Users / Settings) — nothing is hardcoded beyond seed.

## Develop / build

```bash
npm install
npm start          # run the app (Electron)
npm test           # data + two-client sync tests (node test/*.test.js)
npm run pack:win   # Windows NSIS installer + portable (needs Wine on Linux)
```

Verification used for v1: `node --check` on all JS, `test/data.test.js`,
`test/sync.test.js` (Designer submits → Owner sees + notification → Owner
approves → Designer sees Approved; self-approval and upward assignment
blocked server-side; backup export/import round-trip), and an Electron
headless smoke run (`MOULDTRACK_SMOKE=1`) rendering Dashboard + Lifecycle.

## Layout

- `src/main.js` — Electron main: settings, Server Mode, tray, PDF/print IPC
- `src/server.js` — REST API (also the standalone cloud entry point)
- `src/server-store.js` — data-access layer + server-side permission rules
- `src/data.js` — seed data, stage definitions, shared business logic (UMD)
- `src/app.js` — renderer UI (all screens), sync client, notifications
- `server/` — standalone cloud server package

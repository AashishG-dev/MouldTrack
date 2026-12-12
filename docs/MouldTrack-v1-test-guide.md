# MouldTrack v1 — Test Guide (Max Solid)

MouldTrack is a Windows desktop software for mould manufacturing: Dashboard, Mould Job Card,
17-stage Lifecycle with approvals, Machine Loading, hierarchy tasks, live notifications.
Every PC connects to one central server, so when a designer marks work Done, the Owner
sees it on his PC within seconds.

**Current setup (v1): your own PC is the server.** Later you can move to the cloud
(Oracle Always Free) without losing data — see "Switch to Cloud" at the end.

**Version 1.0.6 (install this one):** everything in 1.0.5, plus
power-cut recovery — if a power cut or disk error damages the server
database file, MouldTrack now restores the newest daily auto-backup by
itself instead of refusing to start (the damaged file is kept aside),
and each PC's local settings (Server Mode, login, offline queue) are
written atomically with a backup copy, so a cut mid-write cannot wipe
them. 1.0.5 had a login-session fix found in a pre-rollout audit — logins now last 30 days
(was 7), and if a login ever does expire, the app asks for re-login
instead of wrongly showing "Server not reachable" forever while changes
queue unsynced. Changes queued offline also now merge in correctly when
the app is reopened, and an edit made while a save is in flight is no
longer overwritten by that save's response. 1.0.4 had fixed an
offline-sync safety issue — if a PC loses its
connection to the server, makes changes offline, and reconnects after
another PC has created new records meanwhile, 1.0.3 could have deleted
those meanwhile-created records while flushing its queued changes. 1.0.4
merges queued changes safely (only the offline PC's own edits are applied;
records created meanwhile are never touched). 1.0.4 also accepts a server
address typed without `http://` (e.g. `192.168.1.50:4310`). 1.0.3 had put
the **factory-LAN server address first** in Settings ("Factory PCs connect
to"); 1.0.2 had added **Settings → Remove Sample Moulds — Start Clean**
(deletes only the 12 demo moulds M-2401…M-2412 and their jobs/tasks after
your sync test, keeping users, machines and settings; an auto-backup is
saved first) and a **daily auto-backup** (last 7 zips in the server's
`backups` folder); 1.0.1 had fixed the double-open port clash and
server-PC sleep. If you already installed 1.0.0–1.0.5, quit MouldTrack
fully first (tray icon → Quit), then run the 1.0.6 Setup over it — your
data, users and settings are kept.

---

## 1. Install on the Server PC (do this first)

**Option A — Setup installer (recommended):**

1. Copy `MouldTrack-Setup-1.0.6.exe` to the server PC (the Owner's PC is a good choice).
2. Double-click it. Windows may show **"Windows protected your PC"** (the app is not
   code-signed yet). Click **More info → Run anyway**. This is normal for new in-house software.
3. Follow the installer (Next → Install → Finish). It installs for your Windows user
   (no admin password needed), creates Desktop and Start Menu shortcuts, and can start
   MouldTrack immediately. Uninstall later from Windows Settings → Apps.

**Option B — Portable zip (no install):**

1. Copy `MouldTrack-Windows-v1.0.6.zip` to the PC and extract it to a folder, e.g. `C:\MouldTrack`.
2. Run `MouldTrack.exe` inside that folder (More info → Run anyway if Windows asks).

Then, with either option:
4. First-run screen: choose **"This PC is the Server"** → Continue.
5. If Windows Firewall asks, click **Allow access** (needed so other PCs can
   connect). If you clicked Cancel or the prompt never appeared and other PCs
   cannot connect later: Windows Settings → Privacy & security → Windows
   Security → Firewall & network protection → **Allow an app through
   firewall** → tick **MouldTrack** (both Private and Public) → OK.
6. Login: select **Owner-1**, PIN **1001**.
7. Go to **Settings** and note the address labelled **"Factory PCs connect
   to"**, e.g. `http://192.168.1.50:4310`. You will enter this address on
   every other PC. (If Settings also lists "Other addresses" — Tailscale
   `100.x.x.x` or virtual-adapter addresses — ignore those for factory PCs;
   the `100.x` one is only for home access via Tailscale.)
8. In Settings, tick:
   - **Start MouldTrack automatically when Windows starts** (recommended)
   - **Minimize to tray** — closing the window keeps the server running in the background
     (look for the MouldTrack icon near the Windows clock; right-click → Quit stops it).

> The server PC must stay ON while the team works. If it is off or asleep, other PCs
> show "Server not reachable" and queue their changes until it returns.
>
> **Keep it awake:** while MouldTrack's server is running, the app itself prevents
> Windows sleep (the screen may still go dark — that is fine). Keep the PC plugged
> in. If the server is a laptop, closing the lid can still force sleep — either
> keep the lid open or set Windows Settings → Power → "Closing the lid" to
> **Do nothing** while plugged in.
>
> **Keep its address permanent:** the server address (e.g. `http://192.168.1.50:4310`)
> is assigned by your router and can change after a router restart, which would
> disconnect every other PC until they enter the new address. Best fix (2 minutes,
> once): in the router settings, reserve a fixed IP for the server PC (called
> "DHCP reservation" / "static lease"). If other PCs suddenly cannot connect after
> a power cut, check the address in Settings on the server PC first — it may have
> changed.

## 2. Install on a second PC (Designer PC)

1. Install the same way as the server PC: run `MouldTrack-Setup-1.0.6.exe`
   (More info → Run anyway if asked), or extract the portable zip and run
   `MouldTrack.exe`.
2. First-run screen: choose **"Connect to Server PC (Factory LAN)"**.
3. Enter the server address from step 7 above, e.g. `http://192.168.1.50:4310` → Continue.
4. Login as **Designer-1**, PIN **5001**.

## 3. The sync test (2 PCs, 2 minutes)

Do this exactly to verify live sync:

1. **Designer PC:** open **Moulds / Projects** → click **M-2410** → **Lifecycle (17 Stages)**.
2. Click stage **2D Design** → **Start Stage** (if not started) → move the progress slider →
   click **Mark Done — Request Approval**.
3. **Owner PC (within ~3 seconds):** the 🔔 bell shows a notification:
   *"Designer-1 marked 2D Design Done on M-2410 — approval requested."*
   Open **Approvals** → the stage is waiting.
4. **Owner PC:** click **Approve**.
5. **Designer PC:** a notification appears: *"Your stage 2D Design on M-2410 was APPROVED"*,
   and the stage shows Done. The next stage (3D Design) starts automatically.

If both PCs see each other's changes within seconds, sync is working.

## 4. Seed logins (20 accounts)

Rename users and change PINs in the **Users** screen (Owner login). Names below are
placeholders — replace them with your real team names.

| Login (select user) | Name | Role | PIN | Reports to |
|---|---|---|---|---|
| Owner-1 | Owner-1 | Owner / COO | 1001 | — |
| Project Manager | Project Manager | Project Manager | 2001 | Owner-1 |
| Planning-1 | Planning-1 | Planning Manager | 3001 | Project Manager |
| Planning-2 | Planning-2 | Planning Manager | 3002 | Project Manager |
| Planning-3 | Planning-3 | Planning Manager | 3003 | Project Manager |
| DesignMgr-1 | DesignMgr-1 | Designer Manager | 4001 | Project Manager |
| Designer-1 | Designer-1 | Mould Designer (2D) | 5001 | DesignMgr-1 |
| Designer-2 | Designer-2 | Mould Designer (2D) | 5002 | DesignMgr-1 |
| Designer-3 | Designer-3 | Mould Designer (3D) | 5003 | DesignMgr-1 |
| Designer-4 | Designer-4 | Mould Designer (3D) | 5004 | DesignMgr-1 |
| Programmer-1 | Programmer-1 | Programmer (CAM) | 6001 | Planning-1 |
| Programmer-2 | Programmer-2 | Programmer (CAM) | 6002 | Planning-1 |
| Programmer-3 | Programmer-3 | Programmer (CAM) | 6003 | Planning-1 |
| VMC-Op-1 | VMC-Op-1 | VMC Machine Operator | 7001 | Planning-1 |
| VMC-Op-2 | VMC-Op-2 | VMC Machine Operator | 7002 | Planning-1 |
| VMC-Op-3 | VMC-Op-3 | VMC Machine Operator | 7003 | Planning-1 |
| VMC-Op-4 | VMC-Op-4 | VMC Machine Operator | 7004 | Planning-1 |
| EDM-Op-1 | EDM-Op-1 | EDM Machine Operator | 8001 | Planning-1 |
| EDM-Op-2 | EDM-Op-2 | EDM Machine Operator | 8002 | Planning-1 |
| EDM-Op-3 | EDM-Op-3 | EDM Machine Operator | 8003 | Planning-1 |

Inactive placeholders (activate in Users when needed): Fitting-1 (9001), QC-1 (9002),
Purchase-1 (9003), Dispatch-1 (9004). Total workers 20–25: add the remaining people
in **Users → Add User**.

Notes:
- The 2D/3D designer split (Designer-1/2 = 2D, Designer-3/4 = 3D) is **tentative** —
  change any user's specialization in the Users screen.
- Roles, counts, and reporting lines are **fully editable** in Users (Owner only):
  rename, change role/manager, deactivate, add roles, add users.
- Machines are editable in **Settings / Master Data**: VMC-1…4, EDM-1…3, Wire Cut-1,
  Surface Grinding-1, Fitting Bench (rename/deactivate/add freely).

## 5. Role test steps

**Owner (Owner-1 / 1001)**
- Dashboard: 12 sample moulds, On Time / At Risk / Delayed, delay alerts.
- **New Mould (PO):** create `M-3001` for a test customer → 17 stages appear automatically.
- **Users:** rename Owner-1 to your real name, change PINs, activate QC-1.
- **Settings → Export Backup:** downloads `MouldTrack-Backup-….zip` (full database + files).

**Project Manager (2001)**
- **My Tasks → Create Task:** assign "M-3001 planning" to Planning-1.
- **Lifecycle:** approve a stage submitted by Planning.

**Planning-1 (3001)**
- **Machine Loading:** click **Load** on a queued job → it appears on the weekly grid.
- Assign a CAM task to Programmer-1 (you cannot assign upward — try assigning to the
  Owner: the option does not exist, by design).

**Designer-1 (5001, 2D)**
- **Lifecycle M-2410 → 2D Design:** Start → Mark Done — Request Approval.
- Watch DesignMgr-1 / Owner get the notification. Try approving your own stage:
  the Approve button is disabled, and the server also blocks it.

**DesignMgr-1 (4001)**
- **Approvals:** approve Designer-1's stage. Designer-1 gets the Approved notification.

**VMC-Op-1 (7001)**
- **Job Card M-2401 → Mould Parts:** set Core to Completed, save.
  Planning Manager, Project Manager, and Owner get a notification.

## 6. Home access while the PC is the server

Home PCs cannot reach a factory LAN address directly. Use a free secure tunnel
(the server PC must stay ON):

**Option A — Tailscale (recommended, free for small teams)**
1. Install Tailscale (tailscale.com) on the server PC and sign in (Google/Microsoft account).
2. Install Tailscale on the home PC, sign in with the **same account**.
3. In Tailscale, note the server PC's Tailscale IP (looks like `100.x.x.x`).
4. In MouldTrack at home: Settings → Server URL = `http://100.x.x.x:4310` → Save & Reconnect.
5. Login normally. Traffic is encrypted by Tailscale.

**Option B — Cloudflare Tunnel (free)**
1. Install `cloudflared` on the server PC, run a tunnel to `localhost:4310`.
2. Use the tunnel's `https://…` URL as the Server URL in the home EXE.
3. No port forwarding needed. Do **not** open router ports directly to the PC server.

## 7. Switch to Cloud later (Oracle Always Free)

When you are ready, the move takes ~15 minutes and loses nothing:

1. On the PC server: Owner login → **Settings → Export Backup** (save the zip).
2. Deploy the cloud server package on the Oracle VM (full steps in
   `MouldTrack-cloud-deploy-guide.md`).
3. Open the cloud server URL in the EXE once, login as Owner, **Settings → Import Backup**
   → choose the zip. All moulds, users, PINs, and files come across.
4. On every PC: **Settings → Server URL** = your cloud `https://…` address → Save & Reconnect.
5. The PC server can then be switched off (Server Mode OFF).

## 8. Known limitations (v1)

- Sample moulds M-2401…M-2412 and customers are demo data. After the sync test
  passes, **Settings → Remove Sample Moulds — Start Clean** (Owner only) deletes
  the demo moulds/jobs/tasks and keeps users, machines and settings, so the
  dashboard shows only real Max Solid moulds. **Reset Sample Data** brings the
  demo set back if you want it for staff training.
- The server keeps a daily auto-backup zip (last 7) in its `backups` folder, and
  saves one before sample removal. Still Export Backup to a pen drive/Drive
  regularly — auto-backups live on the same PC disk.
- One server at a time: while the PC is the server, that PC must stay on.
- If two people edit the **same mould** at the exact same moment, the later save wins
  for that mould (different moulds/tasks never clash). "Last updated by" is shown.
- PIN login is for trusted company use; use HTTPS (cloud/Caddy/Tailscale) before
  exposing the server to the internet. Change default PINs immediately.
- QR codes are printed labels with mould/stage text; camera scanning comes later.
- Costing screens from the screenshots are Phase 2; Cost & Hours data (plan vs actual
  hours) is already tracked per part.

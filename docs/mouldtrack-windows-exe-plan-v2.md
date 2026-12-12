# MouldTrack — Windows EXE Plan v2

Date: 2026-12-09
Replaces: v1 web/mobile plan
Reference: 4 screenshots supplied by the user on 2026-12-09
- Dashboard
- Mould Job Card (M-2401)
- Mould Lifecycle (M-2401, Heat Treatment stage)
- Machine Loading & Production Schedule

## 1. What you asked for — confirmed

A **proper Windows desktop software**, like companies install and use daily:

- A Windows **.exe** program, installed on company PCs
- Desktop icon + Start Menu entry, proper installer and uninstaller
- Opens as its own window (not a browser link, not a phone app)
- Works inside the company, department-wise login
- Looks like your screenshots: dark navy left menu, clean light working area, blue highlights, dense professional tables/cards — no AI-slop look

Product name in screenshots: **MouldTrack — Mould Manufacturing Management**

## 2. What the screenshots show (what we will build)

### A. Dashboard
- Cards: Running Moulds, On Time %, At Risk %, Delayed %
- Running Moulds table: Mould No., Customer, Current Stage, Progress bar, Delivery Date, Status (On Time / At Risk / Delayed)
- Delay Alerts panel (e.g. machining delayed, CAM at risk, material pending)
- Moulds by Stage chart (Design, CAM, Machining, Fitting, Trial, Dispatch)
- Top search: Mould No. / Customer / PO, notifications, user profile

### B. Mould Job Card — M-2401
- Header: Customer, PO Date, Delivery Date + days left, Overall Status
- Tabs: Overview | Parts & Operations | BOM & Purchase | Documents | Cost & Hours | Quality | Trial & Dispatch | History / Log
- 9-stage lifecycle strip: Design → Customer Approval → BOM & Purchase → CAM Programming → Machining → Heat Treatment (Outsourced) → Fitting & Assembly → Trial (T0/T1) → Dispatch, each with Plan vs Actual dates
- Mould Parts table: Part, Current Operation, Machine, Operator, Status, Hours Plan/Actual
- Attached Files: 3D STEP, 2D GA Drawing PDF, revisions (v2, Rev 2)
- Remarks & Photos with date/by

### C. Mould Lifecycle — detailed stage view
- 16 stages: PO & Registration, Project Planning, Design (3D), Customer Approval, BOM & Purchase, Inventory (Material), CAM Programming, Machine Loading, Machining, Heat Treatment (Outsourced), Fitting & Assembly, Trial (T0/T1), Quality Inspection, Corrections, Final Approval, Dispatch
- Stage table: Status, Planned, Actual
- Stage Details panel (example Heat Treatment): outsourcing vendor, process, parts sent, expected return, stage progress checklist
- Tabs: Stage Details | Parts & Operations | Documents | Approvals | Costing | Remarks & History
- Documents (stage-wise) with Upload, QR Tracking with Print QR, Approval Checkpoint (Request Approval / Approve)
- Actions: New Task, Print Job Card, Export PDF
- Related Actions: View 3D Model, View Drawing, BOM, Operation Sheet, Machine Plan, Job Card (Print), Cost Summary, Dispatch Plan

### D. Machine Loading & Production Schedule
- Weekly grid Mon–Sun by machine: VMC-1..4, EDM-1, Wire Cut, Surface Grinding, Fitting Bench
- Job blocks coloured by mould, with operation (Roughing, Finishing, EDM, Wire Cut, Grinding), delayed job marked red
- Filters: Date Range, Machine Type, Mould No., Job Status
- Queue — Waiting for Machine: Part/Mould, Operation, Required Machine, Est. Hours, CAM Ready flag
- Machine Utilization bars, Job Summary (In Progress / Planned / Completed / Delayed), Legend

### Left menu (from screenshots)
Dashboard, Moulds / Projects, New Mould (PO), Design & Approval, BOM & Purchase, Inventory, CAM Programming, Machine Loading, Production / Machining, Outsourcing, Fitting & Assembly, Trial (T0/T1), Quality & Inspection, Dispatch, Costing & Profitability, Reports, Users, Master Data, Settings

## 3. Hierarchy and task flow (your original requirement)

Max Solid team (given by the user 2026-12-09 — 20 named, 20–25 total):

| Role | Count | Reports to | Main work in MouldTrack |
|---|---|---|---|
| Owner / COO | 1 | — | Dashboard, all moulds, final approvals, reports |
| Project Manager (P. Manager) | 1 | Owner | Owns delivery dates, assigns Planning & Designer Manager, approvals |
| Planning Manager | 3 | Project Manager | Stage plan dates (17 stages), machine loading, queue, outsourcing follow-up |
| Designer Manager | 1 | Project Manager | Assigns mould designers, approves 2D/3D design |
| Mould Designer | 4 | Designer Manager | 2D design, 3D design, uploads drawings/models, submit for approval |
| Programmer (CAM) | 3 | Planning Manager | CAM programs per part/operation, CAM Ready release |
| VMC Machine Operator | 4 | Planning Manager | VMC job start/complete, actual hours, remarks/photos |
| EDM Machine Operator | 3 | Planning Manager | EDM/Wire Cut jobs, actual hours, remarks/photos |
| Other workers (fitting, QC, purchase, store, dispatch) | 0–5 (to reach 25) | Project/Planning Manager | Roles available in software, accounts added when names given |

Seed accounts are created for the 20 named roles (e.g. Designer-1…4,
Programmer-1…3, VMC-Op-1…4, EDM-Op-1…3) with editable names; real
names replace placeholders in the Users screen.

Rules built into the software:
- A user can assign tasks only to the level below them.
- A stage moves forward only when the responsible person submits and the approver above approves (Approval Checkpoint in screenshot C).
- Rejection creates a correction task automatically with the reviewer's remark.
- Every change is recorded in History / Log (who, what, when). Nothing is silently edited.

## 4. How a Windows company software works (architecture)

This is the important difference from a single-PC app:

```
[ CEO PC ]      \
[ Design PC ]    \
[ Planning PC ]   >-- MouldTrack.exe (installed on each PC)
[ Shop Floor PC ]/         |
                           v
                 [ Company Server PC ]
                 Database + Files (2D/3D/BOM/photos)
                 Daily auto-backup
```

- **One server PC** inside the company (any normal Windows PC on the LAN) holds the database and all files.
- **Every department PC** installs the same `MouldTrack-Setup.exe` and logs in with its role.
- All PCs see the same live data. No internet needed for daily work.
- Optional later: secure access from outside (CEO from home) — Phase 3 decision.

Why not one standalone EXE with data inside it? Because then Design PC and Production PC would have different data. Companies use the server model above (like Tally server / ERP).

Server requirement (confirmed by the user 2026-12-09): a server is
REQUIRED from the start, not optional. Example given by the user: a
designer finishes work and marks it Done — the CEO must immediately see
that on his PC. So Phase 1 includes Server Mode:

- **Server location — two steps (user 2026-12-09)**:
  - **Now: the user's own PC is the server.** The EXE's Server Mode runs
    the server on that PC (auto-start option, tray/background running,
    shows its LAN IP). Factory PCs connect over LAN; home access to
    this PC-server works through a free secure tunnel (Tailscale or
    Cloudflare Tunnel) while the PC stays ON — no LAN needed for home
    users, but the server PC must be running.
  - **Later: switch to cloud** (Oracle Always Free chosen). Migration =
    export database backup from the PC server → import on cloud server
    → change server URL in each client EXE. Build includes
    Export/Import backup for exactly this switch.
- P. Manager = **Project Manager** (confirmed by user 2026-12-09).
- Machines (user: names unknown, "take anything"): seed editable
  VMC-1, VMC-2, VMC-3, VMC-4, EDM-1, EDM-2, EDM-3, Wire Cut-1,
  Surface Grinding-1, Fitting Bench — rename anytime in Master Data.
- Sync flow: Designer clicks Submit/Mark Done → saved to cloud server →
  CEO/Manager screens auto-refresh within seconds + notification badge
  ("2D Design submitted — approval pending") → CEO approves →
  designer's screen shows Approved. No manual refresh, no WhatsApp.
- LAN/localhost mode remains for testing and as a factory-only fallback.
- Cloud hosting options (cost tradeoff stated up front):
  1. **Oracle Always Free VM** — free, always-on, full control; needs
     one-time VM setup (we provide step-by-step guide).
  2. **Small paid VPS** (approx ₹400–600/month) — simplest reliable
     always-on hosting, data on your server.
  3. Render free tier — free but sleeps when idle (slow first load,
     not recommended for daily company use); paid Render is an option.
  Recommendation: Oracle Always Free first (₹0, always-on); move to a
  paid VPS only if Oracle setup/capacity becomes a problem.
- Security: login with per-user PIN/password, server-issued session
  token, HTTPS only, role permissions enforced on the server (not just
  hidden buttons), daily database backup on the server.

## 5. Technology choice for the EXE

Recommended: **Electron desktop app** (same technology family as VS Code, Teams-class desktop apps):

- Produces a real Windows program: `MouldTrack.exe` + installer `MouldTrack-Setup.exe`
- UI can match your screenshots closely (tables, charts, weekly machine grid, print layouts)
- Runs on Windows 10/11, offline on LAN
- Database: SQLite for single-PC prototype → PostgreSQL on the server PC for multi-PC use (free)
- Files (STEP, PDF, DWG, photos) stored on the server PC in a MouldTrack folder, linked to mould/part/stage
- Printing: Job Card, QR labels, Operation Sheet, Dispatch documents to any Windows printer; Export PDF built in

Deliverables per release:
- `MouldTrack-Setup-<version>.exe` (installer: desktop icon, Start Menu, uninstaller)
- Server setup (one-time, on the server PC)
- User manual PDF (role-wise, with screenshots)
- Release notes: what changed

## 6. Build phases

### Phase 1 — Windows EXE prototype (build starting now)
Goal: installable Windows program you can open and click through, matching your 4 screenshots.

- App window, left menu, top search/profile as in screenshots
- Dashboard with sample running moulds (M-2401…M-2412 style sample data, clearly sample)
- Moulds list + New Mould (PO) form → auto-creates 16 stages
- Mould Job Card with 9-stage lifecycle, parts table, attached files, remarks
- Mould Lifecycle stage view with approvals, documents, QR print layout
- Machine Loading weekly grid + queue + utilization
- Hierarchy task assignment: create task, assign down, submit, approve/reject
- **Server Mode + LAN sync (required)**: server PC hosts the database;
  client PCs connect by server IP; designer Submit/Mark Done appears on
  CEO/Manager screens within seconds with a notification badge;
  approvals sync back the same way. Single-PC test uses localhost.
- Sample data reset button (server-side)
- Windows package: portable `MouldTrack.exe` folder zip first, installer EXE next

### Phase 2 — Real company use (multi-PC)
- Server PC database (PostgreSQL), all EXE clients connect over LAN
- Real user accounts per role, password login, permissions enforced
- File vault on server (2D/3D/BOM/trial photos) with versions
- BOM & Purchase, Inventory (material), Outsourcing (Heat Treatment dispatch/return)
- Notifications inside app (assigned, overdue, approval pending)
- Print Job Card / QR / Export PDF with your company name/logo
- Daily backup + restore

### Phase 3 — Full factory system
- CAM Programming module (program release per part/operation)
- Machine loading drag-and-drop reschedule, operator log, actual hours vs plan
- Fitting & Trial (T0/T1) reports, Quality inspection, correction loop
- Costing & Profitability per mould (material + machine hours + outsourcing)
- Reports: delay by stage/person, machine utilization, on-time delivery %
- Optional: outside access for CEO, WhatsApp/email alerts, client view-only login

## 7. Data structure (core tables)

- Users (role, reports_to), Customers, Moulds (PO, part, cavities, material, size, delivery date)
- Stages (16 per mould: planned/actual, owner, approver, status)
- Parts (Core, Cavity, Inserts, Plates…: material, qty, current operation, machine, operator, hours plan/actual)
- Operations / Machine Jobs (machine, start/end, status, CAM ready)
- Tasks (assigned_by, assigned_to, stage, due date, status, priority)
- Documents (mould/part/stage, type, version, file path)
- Approvals, Remarks, History Log
- Purchase/BOM items, Inventory, Outsourcing orders (Phase 2)
- Machines, Vendors, Master Data (materials, operations, stage templates)

## 8. Decisions needed from you

1. Company name: **Max Solid** (given by the user 2026-12-09) — used as the software/printout branding default, editable in Settings. Logo still to be supplied if available.
2. Server PC: which PC in the company will be the server? (Phase 2; prototype needs none)
3. Final role list and names of first users per role
4. Stage list: use the 16 stages from screenshot C exactly, or your company's stages?
5. Machines list: VMC/EDM/Wire Cut/Grinding as in screenshot D, plus your actual machine names
6. Print formats: your current Job Card / dispatch format, if any (photo/scan is enough)

## 9. Next step

Build APPROVED by the user on 2026-12-09 20:10 IST ("Yes") after the
screenshot analysis (`mouldtrack-screenshot-analysis.md`). Phase 1 build
started the same evening. Design is split into separate 2D Design and
3D Design stages per the user's original requirement. Company/machine
names remain editable sample placeholders until the user supplies theirs.

On approval you will get:
1. The Windows program to install/open and test on your PC
2. A short test guide: login roles to try, add a test mould, approve a stage, load a machine

After your feedback on Phase 1 screens, Phase 2 connects all company PCs to one server.

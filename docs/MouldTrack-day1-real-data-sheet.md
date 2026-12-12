# MouldTrack — Day-1 Real Data Sheet (Max Solid)

Fill this in while you test v1.0.6 (type here, or just tell Muse the names in
chat / send a photo of a written list). With this sheet filled, your real team
and real moulds can be set up in one sitting instead of typing everything
screen by screen. Nothing here is compulsory on day 1 — the sync test comes
first.

## 1. Real team names (replace the placeholder logins)

Keep the same login IDs; just give the real person's name. PINs can stay as
seeded for the test, then change them in Users.

| Login | Role | Real name | Keep PIN? (Y / new PIN) |
|---|---|---|---|
| Owner-1 | Owner / COO |  |  |
| Project Manager | Project Manager |  |  |
| Planning-1 | Planning Manager |  |  |
| Planning-2 | Planning Manager |  |  |
| Planning-3 | Planning Manager |  |  |
| DesignMgr-1 | Designer Manager |  |  |
| Designer-1 | Mould Designer (2D?) |  |  |
| Designer-2 | Mould Designer (2D?) |  |  |
| Designer-3 | Mould Designer (3D?) |  |  |
| Designer-4 | Mould Designer (3D?) |  |  |
| Programmer-1 | Programmer (CAM) |  |  |
| Programmer-2 | Programmer (CAM) |  |  |
| Programmer-3 | Programmer (CAM) |  |  |
| VMC-Op-1 | VMC Operator |  |  |
| VMC-Op-2 | VMC Operator |  |  |
| VMC-Op-3 | VMC Operator |  |  |
| VMC-Op-4 | VMC Operator |  |  |
| EDM-Op-1 | EDM Operator |  |  |
| EDM-Op-2 | EDM Operator |  |  |
| EDM-Op-3 | EDM Operator |  |  |

Extra people (total 20–25 — fitting, QC, purchase, dispatch…): name + role +
who they report to. The inactive Fitting-1 / QC-1 / Purchase-1 / Dispatch-1
logins can be switched on for them.

Also confirm: which designers do 2D and which do 3D? (Seeded split is
Designer-1/2 = 2D, Designer-3/4 = 3D — tentative.)

## 2. Machines (rename the seeded ones)

Seeded: VMC-1…VMC-4, EDM-1…EDM-3, Wire Cut-1, Surface Grinding-1,
Fitting Bench. Write your real machine names next to each, add or remove rows.

| Seeded name | Your machine name |
|---|---|
| VMC-1 |  |
| VMC-2 |  |
| VMC-3 |  |
| VMC-4 |  |
| EDM-1 |  |
| EDM-2 |  |
| EDM-3 |  |
| Wire Cut-1 |  |
| Surface Grinding-1 |  |
| Fitting Bench |  |

## 3. Real moulds to create first

One row per live mould. "Current stage" = where it actually is today
(e.g. 3D Design, CAM Programming, VMC Machining, Trial…) — earlier stages
can be marked Done so the dashboard shows true progress.

| Mould No. | Customer | Part / mould name | Due date | Current stage |
|---|---|---|---|---|
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |

## 4. Sample data decision

v1.0.6 ships with 12 demo moulds (M-2401…M-2412) for testing. After the sync
test passes, choose one:

- [ ] Keep demo moulds for staff training, add real moulds alongside
- [ ] Remove demo moulds and start clean with real data only

## 5. After setup — first backup

Once real names/moulds are in: Owner login → Settings → **Export Backup** and
keep the zip somewhere safe (pen drive / Google Drive). That one file is your
full database + uploads, and it is also what moves you to the Oracle cloud
server later.

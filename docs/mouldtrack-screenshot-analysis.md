# MouldTrack Screenshot Analysis

Date: 2026-12-09
Source: 4 screenshots supplied by the user (same images uploaded twice)
- Screenshot_2026-12-06_200723.png — Mould Lifecycle M-2401
- Screenshot_2026-12-06_200944.png — Machine Loading
- Screenshot_2026-12-06_200955.png — Dashboard
- Screenshot_2026-12-06_201006.png — Mould Job Card M-2401

Purpose: analyse first, build after user confirms this analysis.

---

## 1. Overall identity of the software

- Name: **MouldTrack**
- Tagline: **Mould Manufacturing Management**
- Sample company shown: **AB ENGINEERING — Moulds • Tools • Precision Components**, Vasai (E), Maharashtra (Job Card screenshot)
- Sample logged-in user: **Amol Bhosle — Administrator / Factory Admin**
- This is not a simple to-do app. It is a **factory ERP-lite for mould manufacturing**: PO → design → BOM/purchase → CAM → machining → heat treatment outsourcing → fitting → trial → quality → dispatch, with costing, documents, QR tracking, and machine scheduling.

Design language across all 4 screenshots:
- Dark navy left sidebar (fixed), white/light-grey content area, blue primary buttons/highlights
- Dense professional layout: KPI cards on top, tables with progress bars and status pills, right-side alert/document panels
- Status colours are consistent: green = Done/On Time, blue = In Progress, amber = At Risk/Pending approval, red = Delayed, grey = Pending/Planned
- Top bar: global search (Mould No. / Part / PO / Customer), notification bell with count, help, user avatar + role
- Every screen is information-dense and printable/operational, not marketing-style. This must be preserved in the Windows EXE: no AI-slop, no oversized hero sections, real data tables first.

---

## 2. Screenshot 1 — Dashboard

### What it shows
- Greeting: "Good Morning, Amol! Here's the real-time status of your mould manufacturing factory."
- 4 KPI cards:
  - Running Moulds: **12**
  - On Time: **8 (67%)**
  - At Risk: **3 (25%)**
  - Delayed: **1 (8%)**
- Running Moulds table (12 rows, M-2401 to M-2412):
  - Columns: Mould No., Customer, Current Stage, Progress %, Delivery Date, Status
  - Customers are automotive/industrial OEM-style sample names: Tata Autocomp Systems, Bharat Forge Ltd., Motherson Group, JBM Auto Ltd., Sona Comstar, Varroc Engineering, Eicher Tractors, SKF India, Mahindra & Mahindra, L&T Defence, Sundram Fasteners, Kirloskar Pneumatic
  - Current stages vary: Machining, Fitting & Assembly, CAM Programming, Trial (T0), Design, BOM & Purchase, Heat Treatment
  - Status logic visible: On Time (green), At Risk (amber), Delayed (red)
- Right panel — Delay Alerts (3):
  - M-2405 Sona Comstar — Machining delayed by 2 days (Due: 08 Dec 2026)
  - M-2403 Motherson Group — CAM programming at risk (11 days left)
  - M-2408 SKF India — Material (D2) pending from Purchase
- Right panel — Moulds by Stage bar chart: Design 2, CAM 2, Machining 3, Fitting 2, Trial 1, Dispatch 2
- Actions: "+ New Mould" button, "All Moulds" filter

### What this tells us (requirements)
1. Dashboard is the CEO/Manager home screen: one glance = factory health.
2. System must auto-calculate per mould: progress %, current stage, on-time/at-risk/delayed status from planned vs actual dates.
3. "At Risk" is a computed state (stage behind plan but delivery not yet missed), "Delayed" = delivery date crossed or stage overdue beyond threshold. Threshold rules must be defined with the user.
4. Delay alerts are generated from stage/task data, not typed manually.
5. Left menu on this screen: Dashboard, Moulds, Design, CAM Programming, Machining, Fitting & Trial, Dispatch, Purchase, Outsourcing, Inventory, Reports, Users, Master Data.

---

## 3. Screenshot 2 — Mould Job Card (M-2401)

### What it shows
- Breadcrumb: Moulds > M-2401 > Mould Job Card
- Header strip: Mould Job Card M-2401 | Customer: Tata Autocomp Systems Ltd. | PO Date: 10 Nov 2026 | Delivery Date: 20 Dec 2026 (16 Days Left) | Overall Status: On Time | Actions dropdown
- Tabs: Overview | Parts & Operations | BOM & Purchase | Documents | Cost & Hours | Quality | Trial & Dispatch | History / Log
- "Mould Progress — Manufacturing Lifecycle": 9 stages in a horizontal strip, each with Plan date, Actual date, status:
  1. Design — Completed
  2. Customer Approval — Completed
  3. BOM & Purchase — Completed
  4. CAM Programming — Completed
  5. Machining — In Progress (highlighted)
  6. Heat Treatment (Outsourced) — Pending
  7. Fitting & Assembly — Pending
  8. Trial (T0/T1) — Pending
  9. Dispatch — Pending
- "Mould Parts — Current Status" table, overall progress 67%:
  - Columns: #, Part, Current Operation, Machine, Operator, Status, Hours (Plan / Actual) with mini progress
  - Rows: Core (VMC Roughing, VMC-2, Rahul K., In Progress, 14.0/9.5), Cavity (EDM Roughing, EDM-1, Sandeep P., Completed, 20.0/19.8), Core Insert 1 (Wire Cut, Wire-1, Vikram D., Completed), Slider (VMC Finishing, VMC-3, Amit P., Queued), Ejector Plate (Grinding, SG-1, Mahesh K., In Queue)
- Attached Files (3): M-2401_Assembly.step (3D Model, v2), M-2401_GA_Drawing.pdf (2D Drawing, v2), M-2401_Rev2.pdf (Rev 2 Latest), each downloadable; mould 3D preview image on the right
- Remarks & Photos: timestamped remarks by operator initials (RK, SP, AB) + shop-floor photos

### What this tells us (requirements)
1. A mould is broken into **parts**, and each part has its own operation → machine → operator → hours tracking. Progress % is rolled up from parts/stages.
2. Plan vs Actual is tracked at three levels: stage dates, part hours, delivery date.
3. Documents are versioned (v2, Rev 2) and typed (3D model, 2D drawing). 3D preview image is shown per mould.
4. Remarks are an audit trail with photos — shop-floor updates, not just office updates.
5. Tabs show the full scope per mould: BOM, cost, quality, trial, history. History/Log tab = complete audit.

---

## 4. Screenshot 3 — Mould Lifecycle, detailed stage view (M-2401)

### What it shows
- Header: "Mould Lifecycle – M-2401" + Active badge; Customer, PO No. PO/TA/4521, PO Date 05 Nov 2026, Mould Type: Injection Mould (Auto Component)
- Actions: + New Task, Print Job Card, Export PDF
- Mould summary card: Part: Bumper Bracket, Cavities: 2, Material: P20 (1.2311), Mould Size: 450 × 400 × 520 mm, mould photo
- Overall Progress: 78%, Planned Delivery 20 Dec 2026, Actual Status: On Schedule (6 Days Left)
- KPI tiles: Total Parts 28, Completed 21, In Progress 5, Pending 2
- Responsible: Project Manager Rohit Patil, Design Lead Prasad Kulkarni, Production Lead Suresh Jadhav
- Manufacturing Process Flow (chevron strip, 16 stages):
  PO & Registration → Planning → Design → Approval → BOM & Purchase → Inventory → CAM Programming → Machine Loading → Machining → HT (Outsource) [current] → Fitting & Assembly → Trial (T0/T1) → Quality Inspection → Corrections → Final Approval → Dispatch
- Stage/Process table (16 rows): Stage, Status, Planned, Actual
  1 PO & Registration Done 05 Nov, 2 Project Planning Done 06 Nov, 3 Design (3D) Done 06–08 Nov, 4 Customer Approval Done 09–10 Nov, 5 BOM & Purchase Done, 6 Inventory (Material) Done, 7 CAM Programming Done, 8 Machine Loading Done, 9 Machining Done 13–25 Nov, **10 Heat Treatment (Outsourced) In Progress 25–27 Nov**, 11 Fitting & Assembly Pending, 12 Trial Pending, 13 Quality Inspection Pending, 14 Corrections Pending, 15 Final Approval Pending, 16 Dispatch Pending 20 Dec
- Centre panel — Stage Details for Heat Treatment (Outsourced):
  - Tabs: Stage Details | Parts & Operations | Documents | Approvals | Costing | Remarks & History
  - Outsourcing Details: Process Hardening + Tempering, Parts Core/Cavity/Core Insert 1, Hardness 48–52 HRC, PO No. PO/HT/1187, Dispatch Date 25 Nov 2026, Expected Return 27 Nov 2026, Vendor: Star Heat Treat Pvt. Ltd., status "In Process at Vendor"
  - Parts in Heat Treatment table: Part Name, Material P20, Qty, HT Status (Sent ✓), Expected Return
  - Stage Progress 70%: Parts Sent to Vendor ✓ 25 Nov 11:20 AM → Heat Treatment in Process 26 Nov 02:15 PM → Material Inward & Inspection 27 Nov (Planned) → Stage Complete
- Right column:
  - Documents (Stage): HT_PO_PO-HT-1187.pdf, HT_Specification.pdf, Parts_Dispatch_Photos.jpg, Upload button
  - QR Tracking: QR code for Mould M-2401 / Part Core / Process Heat Treatment + Print QR button
  - Approval Checkpoint: Stage Approval Pending, Approved By —, Approval Date —, buttons Request Approval / Approve
- Bottom: Related Actions (View 3D Model, View Drawing, BOM, Operation Sheet, Machine Plan, Job Card (Print), Cost Summary, Dispatch Plan) and Alerts & Updates (M-2405 machining delayed, M-2403 material expected, M-2404 trial planned)
- Left menu (fullest version): Dashboard, Moulds/Projects, New Mould (PO), Design & Approval, BOM & Purchase, Inventory, CAM Programming, Machine Loading, Production/Machining, Outsourcing, Fitting & Assembly, Trial (T0/T1), Quality & Inspection, Dispatch, Costing & Profitability, Reports, Master Data

### What this tells us (requirements)
1. The real workflow is **16 stages**, not the simplified 9 on the Job Card. The 9-stage strip is a summary; the 16-stage table is the working level. Software must support both views from the same data.
2. Stages have **sub-steps** (e.g. HT: sent → in process → inward/inspection → complete) with timestamps.
3. **Outsourcing is a first-class module**: vendor, outsourcing PO, dispatch/return dates, per-part status, hardness spec.
4. **Approvals gate every stage**: Request Approval → approver approves/rejects. This matches your hierarchy requirement (CEO → Manager → Planning → Design…).
5. **QR tracking per part/process**: print QR label, scan at each movement (dispatch to vendor, inward, machine, trial).
6. Documents attach at **stage level** (HT PO, HT spec, dispatch photos), not only mould level.
7. Print/export is core: Print Job Card, Export PDF, Print QR, Operation Sheet, Dispatch Plan.

---

## 5. Screenshot 4 — Machine Loading & Production Schedule

### What it shows
- Header KPIs: 8 Total Machines, 7 Running, 0 Idle, 32 Planned Jobs, 87% Machine Utilization
- Filters: Date Range 08–14 Dec 2026, Machine Type, Mould No., Job Status, Refresh
- Weekly grid: rows = machines, columns = Mon 08 to Sun 14 Dec, "Today" marker on Wed 10 Dec
  - Machines: VMC-1 (3-Axis), VMC-2, VMC-3, VMC-4, EDM-1 (Sinker), Wire Cut (WEDM), Surface Grinding, Fitting Bench
  - Job blocks coloured by mould (legend: M-2401 Tata Autocomp, M-2403 Motherson, M-2402 JBM Auto, M-2404 Sona Comstar, M-2405 Delphi TVS, M-2406 Jabil)
  - Each block: Mould + Part + Operation (Roughing, Finishing, EDM, Wire Cut, Detailing, Grinding, Milling)
  - Delayed job highlighted red with alert icon: M-2405 Core (Finishing) – Delayed on VMC-2
  - Completed jobs show ✓
- Right panel — Queue, Waiting for Machine (6):
  - Part/Mould, Operation, Required Machine, Est. Hours
  - Every queued job shows "CAM Ready ✓" — meaning a job can enter the queue only after CAM programming is released
  - Examples: M-2405 Cavity Roughing VMC 8.0 hrs, M-2406 Core Insert Finishing VMC 4.5 hrs, M-2402 Slider Profile Wire Cut 6.0 hrs
- Bottom: Machine Utilization (This Week) bars per machine (78–96%), Job Summary (16 In Progress, 11 Planned, 3 Completed, 1 Delayed), Legend (Completed, Running, Planned, Delayed, Maintenance/No Load)
- Left menu under Machining: Machine Loading, Job Progress, Machine Utilization, Operator Log

### What this tells us (requirements)
1. Machine loading is a **scheduling board**: Planning assigns part-operations to machines by date; conflicts and delays are visible.
2. Dependency rule: **CAM Ready → Queue → Machine**. No CAM, no loading. This is a hard workflow gate.
3. Utilization % is calculated from planned/actual machine hours per week.
4. Operator Log exists (who ran which job, actual hours) — feeds Cost & Hours and delay analysis.
5. Fitting Bench is treated as a "machine" resource in scheduling.

---

## 6. Cross-screenshot findings

### A. Core entities (database)
Customers, Moulds (PO, type, part, cavities, material, size, delivery), Parts (per mould), Stages (16), Stage Sub-steps, Tasks, Users/Roles, Machines, Operations, Machine Jobs, CAM Programs, BOM Items, Purchase Orders, Inventory/Material, Outsourcing Orders + Vendors, Documents (mould/part/stage, versioned), Approvals, Remarks/Photos, Trial Reports (T0/T1), Quality Inspections, Corrections, Dispatch, Costing (material/machine/outsourcing hours), Alerts, History Log, Master Data (materials P20/D2…, operations, machine types, stage templates).

### B. Computed values the software must calculate (not manual typing)
- Mould progress % (from stages/parts completed)
- On Time / At Risk / Delayed (planned vs actual + days left)
- Days left to delivery
- Part progress from hours Plan vs Actual
- Machine utilization % per week
- Stage progress % from sub-steps
- Delay alerts (stage overdue, material pending, machine job delayed)

### C. Inconsistencies in the sample screenshots (normal for mockups — our build must avoid them)
- Dashboard shows M-2401 at **67% / Machining**, Job Card shows **67% / Machining (stage 5)**, but Lifecycle shows **78% / Heat Treatment (stage 10 of 16)**. Same mould, three states — sample data was made per screen. In real software all screens read one database, so this cannot happen.
- Dashboard "Moulds by Stage" counts total 11 (2+2+3+2+1+2=12 with Dispatch 2 — actually sums to 12; fine).
- Job Card PO Date 10 Nov vs Lifecycle PO Date 05 Nov for M-2401. Again sample inconsistency.
- Names/customers/dates are sample data. Your real company name, users, machines, customers replace them.

### D. What is NOT in the screenshots (gaps to decide)
- Login screen and role permissions per menu (Users menu exists; permissions not shown)
- 2D design stage detail: Lifecycle stage 3 is "Design (3D)"; your original requirement also has 2D design/chart as its own step before 3D. Decision: split Design into 2D Design → 3D Design, or keep one Design stage with 2D+3D sub-steps?
- Customer approval flow detail (who sends drawing to customer, revision loop)
- Trial T0/T1 report format (parameters, shots, defects, correction actions)
- Costing screens (menu exists: Costing & Profitability; no screenshot)
- Reports list (menu exists; formats not shown)
- Mobile/shop-floor entry: operator updates (start/stop job, photos) — via shop-floor PC, tablet, or phone?
- Multi-PC/server setup (Windows EXE on each PC + one server PC — see plan v2)

### E. Hierarchy mapping to screens
- CEO/Owner: Dashboard, Reports, Costing, Approvals (final)
- Project Manager: Moulds, Lifecycle approvals, Delay Alerts, Dispatch Plan
- Planning: Machine Loading, stage plan dates, Queue
- Design Lead + Designers (2D/3D): Design & Approval, Documents (STEP/DWG/PDF versions), New Task submit/approve
- CAM: CAM Programming, CAM Ready release to Queue
- Production/Operators: Job Progress, Operator Log, part status, remarks/photos
- Purchase/Store: BOM & Purchase, Inventory, Outsourcing dispatch/return
- QC/Trial: Quality & Inspection, Trial T0/T1, Corrections
- Admin: Users, Master Data, Settings

---

## 7. Recommended build order (Windows EXE)

Phase 1 (screens from screenshots, single-PC prototype EXE):
Dashboard → Moulds list → New Mould (PO) → Job Card → Lifecycle (16 stages, approvals, documents) → Machine Loading → Tasks by hierarchy → Print Job Card/QR/PDF.

Phase 2 (company use): server PC + LAN clients, real logins/permissions, BOM & Purchase, Inventory, Outsourcing, file vault on server, backup.

Phase 3: CAM module detail, Operator Log actuals, Trial/QC formats, Costing & Profitability, Reports, alerts.

## 8. Questions for your confirmation

1. Is this analysis correct — especially the 16 stages and the part → operation → machine → operator tracking?
2. Design stage: separate **2D Design** and **3D Design** stages (17 stages), or one Design stage with 2D/3D sub-steps?
3. Replace sample company "AB ENGINEERING" and user "Amol Bhosle" with your company name and users?
4. Machine list: use VMC-1..4, EDM-1, Wire Cut, Surface Grinding, Fitting Bench as-is, or give your actual machines?
5. Shop-floor updates: operators use a shop-floor Windows PC, or do you also want phone entry later?
6. On confirmation, start Phase 1 Windows EXE build?

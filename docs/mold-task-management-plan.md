# Mold Company Task Management System — Plan

Date: 2026-12-09
Status: Plan v1 — for approval before build

## 1. What I understood

You want a task management system for a **mold-based company**.

- The company adds a **mold / project** to the system.
- Each mold moves through fixed stages:
  1. Mold design planning
  2. Design in software
  3. 2D drawing / 2D chart
  4. 3D design
  5. Review and approval
  6. Manufacturing / production follow-up
  7. Trial, correction, and delivery
- Tasks are given **by hierarchy**, not randomly:
  - CEO / Owner
  - Manager
  - Planning
  - Design Head
  - Designer (2D / 3D)
  - Production / QC

Example flow:

> CEO creates a mold order → assigns to Manager → Manager assigns to Planning → Planning makes the stage plan and dates → Design Head assigns 2D designer → 2D approved → 3D designer starts → Design Head / Manager approves → Production starts → QC / Trial → Delivery.

If "mold" is not the correct word, tell me the correct industry term and I will rename every stage. The structure below will still work.

---

## 2. Goal of the system

Replace WhatsApp / Excel / verbal follow-up with one place where everyone can see:

- Which molds are running
- Who owns the current task
- What is pending, delayed, or blocked
- Which file version is final (2D, 3D, BOM, etc.)
- Who approved what, and when
- Expected delivery date vs actual progress

Success = CEO can open one dashboard and know, in 10 seconds, which mold is late and who is holding it.

---

## 3. Users and hierarchy (roles)

| Role | Can do | Cannot do |
|---|---|---|
| **CEO / Owner** | See all molds, create mold, assign Manager, see delay reports, override any task | — |
| **Manager** | Create/assign tasks to Planning, Design Head, Production; approve final stages; change deadlines | Delete CEO-created records (optional) |
| **Planning** | Make stage plan, set start/end dates for each stage, assign stage owners, mark blocked/delay reasons | Approve design final |
| **Design Head** | Assign 2D/3D designers, review and approve/reject designs, upload final files | Change delivery date alone |
| **Designer — 2D** | See own tasks, upload 2D drawings, update progress, add comments | Approve own work |
| **Designer — 3D** | See own tasks, upload 3D models, update progress, add comments | Approve own work |
| **Production / Shop Floor** | Update machining, assembly, trial status, upload photos | Change design files |
| **QC** | Pass/fail trial, add correction tasks | Change design |
| **Client (optional, later)** | View-only progress of own mold | See internal comments/costs |

Rule: **A person can assign tasks only to people below them in the hierarchy, and can approve only work submitted from below.**

---

## 4. Mold workflow (stages)

Every mold follows the same stage template. Planning can add/remove stages per mold.

### Stage template v1

1. **Mold Added / Order Intake**
   - Mold name/code, client, part name, material, cavity, delivery date, reference files
2. **Design Planning**
   - Feasibility, mold type, steel/material plan, timeline, team assignment
3. **2D Design / 2D Chart**
   - Layout, 2D drawings, BOM draft
4. **2D Review & Approval**
   - Design Head / Manager approves or sends back with comments
5. **3D Design**
   - 3D modeling, core/cavity, electrodes if needed
6. **3D Review & Approval**
   - Final design freeze
7. **Manufacturing Planning**
   - CNC / EDM / machining plan, material ordering
8. **Production**
   - Machining, assembly, fitting
9. **Trial & QC**
   - Trial shots, inspection, correction list
10. **Correction (if needed)**
    - Loop back to Design or Production with a correction task
11. **Final Approval & Delivery**
    - Dispatch, client sign-off

### Stage rules

- Next stage cannot start until the previous stage is **Approved** (Planning can override with a reason, logged in history).
- Every stage has: Owner, Start date, Due date, Status, Files, Comments, Approver.
- Statuses: `Not Started → In Progress → Submitted for Review → Approved / Rejected → Completed`, plus `Blocked` and `On Hold` at any time with a mandatory reason.
- Rejected work automatically creates a correction task for the same designer with the reviewer's comments.

---

## 5. Main screens

1. **Login** — by role, mobile-friendly
2. **CEO / Manager Dashboard**
   - Total molds, running, delayed, completed this month
   - Delayed list (red), due today (amber), on track (green)
   - Workload per person
3. **Molds List**
   - Search by mold code/client, filter by stage/status/manager
4. **Add Mold**
   - Form + auto-create all stage tasks from the template
5. **Mold Detail Page** (most important screen)
   - Timeline of all stages
   - Current stage highlighted, owner, due date
   - Files per stage, comments, approval history
6. **My Tasks** (Designer/Planning/Production view)
   - Only my pending tasks, sorted by due date
   - Start / Submit / Blocked buttons, file upload
7. **Task Board (Kanban)**
   - Columns: To Do, In Progress, In Review, Blocked, Done
8. **Planning / Gantt View**
   - Calendar of all molds and stages, drag to reschedule (Manager/Planning only)
9. **Approvals Inbox**
   - Everything waiting for my approval, approve/reject with comment
10. **Files Vault**
    - All 2D (DWG/PDF), 3D (STEP/IGES/native), BOM (Excel), trial photos — with version number, uploader, date
11. **Reports**
    - Delay report by person/stage, average days per stage, on-time delivery %

---

## 6. Core features for MVP (Version 1)

Build only this first. Everything else is Version 2.

- [ ] Login with roles (CEO, Manager, Planning, Design Head, Designer, Production, QC)
- [ ] Add Mold with stage template auto-created
- [ ] Assign tasks down the hierarchy
- [ ] My Tasks page with Start / Submit / Blocked
- [ ] File upload per task with versions (v1, v2, final)
- [ ] Approval flow: Submit → Approve / Reject with comment
- [ ] Comments on every task
- [ ] Dashboard: running, delayed, due today
- [ ] Mold timeline page
- [ ] Notifications inside the app (task assigned, approved, rejected, overdue)
- [ ] Search and filters
- [ ] Mobile-responsive web app (works on phone browser, no app store needed)

### Not in MVP (Version 2)

- Android APK / Play Store app
- WhatsApp notifications
- Client login portal
- Cost / quotation / billing
- Machine scheduling (CNC/EDM booking)
- Barcode / QR on mold
- Auto BOM generation (can link later with your AutoBOM work)

---

## 7. Data structure (simple)

- **Users**: name, phone/email, password, role, reports_to (hierarchy)
- **Molds**: code, name, client, part, material, cavity, delivery_date, manager, status
- **Stages**: mold_id, stage_name, order, owner, approver, start_date, due_date, status
- **Tasks**: stage_id, title, assigned_by, assigned_to, due_date, status, priority
- **Files**: task_id, file_name, type (2D/3D/BOM/photo), version, uploaded_by, date
- **Approvals**: task_id, submitted_by, approved_by, decision, comment, date
- **Comments**: task_id, user, text, date
- **Activity Log**: who did what, when (never editable)

---

## 8. Recommended technology

Free / open-source first, no paid dependency for MVP:

- **Frontend**: Web app, mobile-responsive (React or plain HTML/CSS/JS)
- **Backend**: Node.js or Python (FastAPI)
- **Database**: PostgreSQL (free) or SQLite for a single-company local start
- **File storage**: Server folder first; move to object storage only if files grow large
- **Hosting options**:
  - Local company PC/server (full control, free) — good for internal use
  - Free/low-cost cloud later if the team needs outside access
- **Login**: Email/phone + password, role-based permissions

Decision needed from you: **local company server or cloud access from anywhere?**

---

## 9. Build roadmap

### Week 1 — Foundation
- Finalize roles, stage template, and mold form fields with you
- Login + roles + hierarchy (reports_to)
- Add Mold + auto stage creation

### Week 2 — Core workflow
- My Tasks, assign down hierarchy
- Start / Submit / Blocked, comments
- File upload with versions

### Week 3 — Approvals & dashboard
- Approve / Reject flow, correction tasks
- CEO dashboard, delayed list, mold timeline
- In-app notifications

### Week 4 — Polish & test
- Gantt/planning view (simple)
- Reports: delay by person/stage
- Test with 2–3 real molds, fix issues, train team

**MVP ready in ~4 weeks** for daily use. Version 2 after 2–3 weeks of real usage feedback.

---

## 10. Daily use example

1. **9:00 AM** — Designer opens My Tasks, sees "MOLD-104 — 2D Layout, due today"
2. Designer uploads `MOLD-104_2D_v2.pdf`, taps **Submit**
3. Design Head gets notification, opens Approvals, checks file, taps **Approve**
4. System auto-starts the 3D stage and notifies the 3D designer
5. If 3D is not submitted by due date, it turns red on the Manager/CEO dashboard
6. Manager adds a comment / reassigns — everything is recorded

No one needs to ask "what is the status?" on WhatsApp.

---

## 11. Decisions I need from you (5 only)

1. Is it **mold** company? Confirm the exact stage names you use today.
2. Hierarchy final list: CEO → Manager → Planning → Design Head → Designer → Production → QC. Add/remove anyone?
3. How many users total? (e.g., 5, 15, 50)
4. Access: **only inside company (local)** or **from anywhere (cloud)**?
5. First version: **web app on phone browser** (fast, no install) or **Android APK** (install like your other apps)?

---

## 12. Next step

Approve this plan (or correct the stages/roles), and I will:

1. Make the screen designs (dashboard, mold page, my tasks)
2. Build the MVP
3. Give you a test login for each role to try with a real mold

No build starts until you approve the stages and hierarchy above.

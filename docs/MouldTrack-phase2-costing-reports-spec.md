# MouldTrack Phase 2 — Costing & Profitability + Reports (Spec for approval)

Status: **spec only — nothing built yet.** Built after your approval, as one
v1.1.0 update installed over 1.0.6 (data kept). This follows your
analyze-first rule: approve or correct this page, then the build starts.

## Why this is Phase 2

Your screenshots show a **Costing & Profitability** menu, a **Cost & Hours**
tab on the Job Card, a **Costing** tab on the Lifecycle screen, and a
**Cost Summary** action — but no costing screen itself, so v1 shipped
without it. v1 already captures the raw inputs: plan vs actual hours per
part, operator, machine jobs, and stage dates. Phase 2 turns those into
rupees per mould.

## What v1 already has (no new data entry)

- Per part: planned hours, actual hours, operator, machine.
- Machine Loading jobs with dates (machine utilization source).
- Stage planned/actual dates and approvers (delay analysis source).
- Mould delivery date and completion (on-time % source).
- Job Card **Cost & Hours** data (plan vs actual hours per part).

## What Phase 2 adds

### 1. Cost inputs (Master Data, Owner/PM editable)
- **Machine hour rates** per machine (₹/hour for VMC-1…4, EDM-1…3, Wire
  Cut, Grinding, Fitting Bench) — one rate table, editable anytime.
- **Material cost** per mould: steel grade (P20/D2/…), weight kg, ₹/kg →
  material ₹. Entered on the mould (BOM & Purchase stage).
- **Outsourcing cost** per mould: vendor + amount (heat treatment etc.),
  entered at the Outsourcing stage.
- **PO value** per mould (₹) — entered at New Mould (PO). Owner/PM only.

### 2. Costing & Profitability screen (per mould + all-moulds table)
- Material ₹ + Machine ₹ (actual hours × machine rate, split by machine) +
  Outsourcing ₹ = **Total cost**.
- PO value − Total cost = **Profit ₹ and %**. Red if negative.
- Plan vs actual hours variance per stage (where time leaked).
- All-moulds table sorted by profit %; click a mould → its Cost Summary
  (printable, like the Job Card print).

### 3. Reports screen (real reports, replacing the v1 placeholder)
- **Delay by stage:** which of the 17 stages most often finish late, and by
  how many days (last 30/90 days).
- **Delay by person:** stages completed on time vs late per user — for
  reviews, visible to Owner/PM only.
- **Machine utilization:** loaded hours vs available hours per machine per
  week.
- **On-time delivery %:** moulds dispatched on/before delivery date.
- Each report prints / exports like the Job Card.

### 4. Trial & QC formats (from your screenshots' tabs)
- **Trial (T0/T1) report:** date, machine, material, shots, defects found,
  correction action → creates Correction stage tasks automatically.
- **Quality inspection:** checklist per mould (dimensions OK, finish,
  trial result) with pass/fail and inspector name.

## Visibility rules (proposed — confirm below)
- Costing & PO value: **Owner and Project Manager only.** Designers,
  programmers and operators never see ₹ figures.
- Delay-by-person: Owner/PM only. Other reports: Owner, PM, Planning.

## Decisions needed from you (reply with numbers)

1. **Machine rates:** give ₹/hour per machine type now, or build with
   editable placeholder rates (e.g. VMC ₹800/hr) that you correct in
   Master Data? *(Placeholder is fine — costing recalculates instantly.)*
2. **Material cost entry:** per mould as grade + kg + ₹/kg (proposed), or
   one total material ₹ per mould (simpler)?
3. **Who sees costing:** Owner only, or Owner + Project Manager (proposed)?
4. **Trial/QC formats:** build both in Phase 2 (proposed), or costing +
   reports first and Trial/QC as Phase 3?

## Build plan once approved

- v1.1.0: costing engine + screens, reports, Trial/QC forms, print Cost
  Summary. Verified the same way as v1: data tests (cost math on sample
  moulds), sync test unchanged, installer + portable zip.
- Your 1.0.6 data carries over — rates start as placeholders, existing
  moulds get PO value / material fields blank until you fill them.
- Nothing in Phase 2 needs the cloud move; it works on your PC server and
  migrates with the same Export/Import Backup.

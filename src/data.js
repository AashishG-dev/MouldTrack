/* MouldTrack data layer: seed data + computed logic.
   Works in the browser (window.MTData) and in Node (module.exports) for tests/server. */
(function (global) {
  'use strict';

  var SEED_ROLES = [
    'Owner / COO', 'Project Manager', 'Planning Manager', 'Designer Manager',
    'Mould Designer', 'Programmer (CAM)', 'VMC Machine Operator',
    'EDM Machine Operator', 'Fitting', 'QC', 'Purchase/Store', 'Dispatch'
  ];

  function seedUsers() {
    function u(id, name, role, pin, reportsTo, specialization, active) {
      return {
        id: id, username: id, name: name, role: role, pin: pin,
        reportsTo: reportsTo || null, specialization: specialization || '',
        active: active !== false, updatedAt: 1, updatedBy: 'seed'
      };
    }
    return [
      u('owner-1', 'Owner-1', 'Owner / COO', '1001', null),
      u('pm-1', 'Project Manager', 'Project Manager', '2001', 'owner-1'),
      u('plan-1', 'Planning-1', 'Planning Manager', '3001', 'pm-1'),
      u('plan-2', 'Planning-2', 'Planning Manager', '3002', 'pm-1'),
      u('plan-3', 'Planning-3', 'Planning Manager', '3003', 'pm-1'),
      u('dmgr-1', 'DesignMgr-1', 'Designer Manager', '4001', 'pm-1'),
      u('des-1', 'Designer-1', 'Mould Designer', '5001', 'dmgr-1', '2D'),
      u('des-2', 'Designer-2', 'Mould Designer', '5002', 'dmgr-1', '2D'),
      u('des-3', 'Designer-3', 'Mould Designer', '5003', 'dmgr-1', '3D'),
      u('des-4', 'Designer-4', 'Mould Designer', '5004', 'dmgr-1', '3D'),
      u('prog-1', 'Programmer-1', 'Programmer (CAM)', '6001', 'plan-1'),
      u('prog-2', 'Programmer-2', 'Programmer (CAM)', '6002', 'plan-1'),
      u('prog-3', 'Programmer-3', 'Programmer (CAM)', '6003', 'plan-1'),
      u('vmc-1', 'VMC-Op-1', 'VMC Machine Operator', '7001', 'plan-1'),
      u('vmc-2', 'VMC-Op-2', 'VMC Machine Operator', '7002', 'plan-1'),
      u('vmc-3', 'VMC-Op-3', 'VMC Machine Operator', '7003', 'plan-1'),
      u('vmc-4', 'VMC-Op-4', 'VMC Machine Operator', '7004', 'plan-1'),
      u('edm-1', 'EDM-Op-1', 'EDM Machine Operator', '8001', 'plan-1'),
      u('edm-2', 'EDM-Op-2', 'EDM Machine Operator', '8002', 'plan-1'),
      u('edm-3', 'EDM-Op-3', 'EDM Machine Operator', '8003', 'plan-1'),
      u('fit-1', 'Fitting-1', 'Fitting', '9001', 'plan-1', '', false),
      u('qc-1', 'QC-1', 'QC', '9002', 'pm-1', '', false),
      u('pur-1', 'Purchase-1', 'Purchase/Store', '9003', 'plan-1', '', false),
      u('disp-1', 'Dispatch-1', 'Dispatch', '9004', 'pm-1', '', false)
    ];
  }

  var STAGE_DEFS = [
    { name: 'PO & Registration', owner: 'Project Manager', approver: 'Owner / COO', weight: 2 },
    { name: 'Project Planning', owner: 'Planning Manager', approver: 'Project Manager', weight: 3 },
    { name: '2D Design', owner: 'Mould Designer', approver: 'Designer Manager', weight: 8 },
    { name: '3D Design', owner: 'Mould Designer', approver: 'Designer Manager', weight: 10 },
    { name: 'Customer Approval', owner: 'Designer Manager', approver: 'Project Manager', weight: 4 },
    { name: 'BOM & Purchase', owner: 'Planning Manager', approver: 'Project Manager', weight: 5 },
    { name: 'Inventory', owner: 'Purchase/Store', approver: 'Planning Manager', weight: 3 },
    { name: 'CAM Programming', owner: 'Programmer (CAM)', approver: 'Planning Manager', weight: 7 },
    { name: 'Machine Loading', owner: 'Planning Manager', approver: 'Project Manager', weight: 3 },
    { name: 'Machining', owner: 'VMC Machine Operator', approver: 'Planning Manager', weight: 20 },
    { name: 'Heat Treatment (Outsourced)', owner: 'Planning Manager', approver: 'Project Manager', weight: 7 },
    { name: 'Fitting & Assembly', owner: 'Fitting', approver: 'Planning Manager', weight: 10 },
    { name: 'Trial (T0/T1)', owner: 'QC', approver: 'Project Manager', weight: 7 },
    { name: 'Quality Inspection', owner: 'QC', approver: 'Project Manager', weight: 4 },
    { name: 'Corrections', owner: 'Planning Manager', approver: 'QC', weight: 3 },
    { name: 'Final Approval', owner: 'Project Manager', approver: 'Owner / COO', weight: 2 },
    { name: 'Dispatch', owner: 'Dispatch', approver: 'Project Manager', weight: 2 }
  ];

  var SUMMARY_STAGES = [
    { name: 'Design', stages: [2, 3] },
    { name: 'Customer Approval', stages: [4] },
    { name: 'BOM & Purchase', stages: [5, 6] },
    { name: 'CAM Programming', stages: [7] },
    { name: 'Machining', stages: [8, 9] },
    { name: 'Heat Treatment (Outsourced)', stages: [10] },
    { name: 'Fitting & Assembly', stages: [11] },
    { name: 'Trial (T0/T1)', stages: [12] },
    { name: 'Dispatch', stages: [13, 14, 15, 16] }
  ];

  var DEFAULT_MACHINES = [
    { name: 'VMC-1', type: 'VMC', active: true }, { name: 'VMC-2', type: 'VMC', active: true },
    { name: 'VMC-3', type: 'VMC', active: true }, { name: 'VMC-4', type: 'VMC', active: true },
    { name: 'EDM-1', type: 'EDM', active: true }, { name: 'EDM-2', type: 'EDM', active: true },
    { name: 'EDM-3', type: 'EDM', active: true }, { name: 'Wire Cut-1', type: 'WEDM', active: true },
    { name: 'Surface Grinding-1', type: 'GRIND', active: true }, { name: 'Fitting Bench', type: 'FIT', active: true }
  ];

  var PART_TEMPLATE = [
    { name: 'Core', operation: 'VMC Roughing', machine: 'VMC-2', operatorId: 'vmc-1', operator: 'VMC-Op-1', planHrs: 14 },
    { name: 'Cavity', operation: 'EDM Roughing', machine: 'EDM-1', operatorId: 'edm-1', operator: 'EDM-Op-1', planHrs: 20 },
    { name: 'Core Insert 1', operation: 'Wire Cut', machine: 'Wire Cut-1', operatorId: 'edm-2', operator: 'EDM-Op-2', planHrs: 6 },
    { name: 'Slider', operation: 'VMC Finishing', machine: 'VMC-3', operatorId: 'vmc-2', operator: 'VMC-Op-2', planHrs: 10 },
    { name: 'Ejector Plate', operation: 'Grinding', machine: 'Surface Grinding-1', operatorId: 'vmc-3', operator: 'VMC-Op-3', planHrs: 4 }
  ];

  function iso(d) { return d.toISOString().slice(0, 10); }
  function addDays(isoStr, n) {
    var d = new Date(isoStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  function daysBetween(a, b) {
    return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
  }
  function todayIso(now) { return iso(now || new Date()); }
  function uid(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 9); }

  function defaultSubsteps(stageName, status) {
    var map = {
      '2D Design': ['Layout draft', '2D drawings issued', 'Drawing check'],
      '3D Design': ['3D model draft', 'Core/cavity split', 'Design review'],
      'CAM Programming': ['Toolpath roughing', 'Toolpath finishing', 'Program released (CAM Ready)'],
      'Machining': ['Roughing', 'Semi-finishing', 'Finishing', 'Inspection'],
      'Heat Treatment (Outsourced)': ['Parts sent to vendor', 'Heat treatment in process', 'Material inward & inspection', 'Stage complete'],
      'Trial (T0/T1)': ['Mould mounting', 'Trial shots', 'Part inspection', 'Trial report']
    };
    var list = map[stageName] || ['Work started', 'Work in process', 'Ready for approval'];
    return list.map(function (label, i) {
      return { label: label, done: status === 'Done' ? true : (status === 'In Progress' && i === 0) };
    });
  }

  function buildStages(poDate, deliveryDate, doneThrough, currentProgress, currentPlannedOverride) {
    var totalDays = Math.max(17, daysBetween(poDate, deliveryDate));
    var per = totalDays / STAGE_DEFS.length;
    return STAGE_DEFS.map(function (def, i) {
      var planned = addDays(poDate, Math.round(per * (i + 1)));
      var status = 'Pending', actual = '', progress = 0;
      if (i < doneThrough) { status = 'Done'; actual = planned; progress = 100; }
      else if (i === doneThrough) {
        status = 'In Progress'; progress = currentProgress || 40;
        if (currentPlannedOverride) planned = currentPlannedOverride;
      }
      return {
        idx: i, name: def.name, ownerRole: def.owner, approverRole: def.approver,
        weight: def.weight, status: status, planned: planned, actual: actual,
        progress: progress, submittedById: '', approverUserId: '',
        approvedBy: status === 'Done' ? def.approver : '',
        approvedDate: status === 'Done' ? actual : '',
        docs: [], substeps: defaultSubsteps(def.name, status)
      };
    });
  }

  function buildParts(partStates) {
    return PART_TEMPLATE.map(function (p, i) {
      var s = (partStates && partStates[i]) || {};
      return {
        id: uid('part'), name: p.name, operation: p.operation, machine: p.machine,
        operatorId: p.operatorId, operator: p.operator,
        status: s.status || 'In Queue', planHrs: p.planHrs,
        actualHrs: typeof s.actualHrs === 'number' ? s.actualHrs : 0
      };
    });
  }

  function makeMould(cfg) {
    var stages = buildStages(cfg.poDate, cfg.delivery, cfg.doneThrough, cfg.currentProgress, cfg.currentPlanned);
    if (cfg.stageDocs) {
      Object.keys(cfg.stageDocs).forEach(function (k) { stages[Number(k)].docs = cfg.stageDocs[k]; });
    }
    return {
      id: uid('mould'), no: cfg.no, customer: cfg.customer,
      part: cfg.part || 'Auto Component', cavities: cfg.cavities || 2,
      material: cfg.material || 'P20 (1.2311)', size: cfg.size || '450 × 400 × 520 mm',
      mouldType: cfg.mouldType || 'Injection Mould (Auto Component)',
      poNo: cfg.poNo || ('PO/' + cfg.no.replace('M-', 'TA/')),
      poDate: cfg.poDate, delivery: cfg.delivery,
      pm: cfg.pm || 'Project Manager', designLead: cfg.designLead || 'DesignMgr-1', prodLead: cfg.prodLead || 'Planning-1',
      stages: stages, parts: buildParts(cfg.partStates),
      files: cfg.files || [], remarks: cfg.remarks || [],
      history: [{ date: cfg.poDate, by: cfg.pm || 'Project Manager', text: 'Mould created from PO ' + (cfg.poNo || '') }],
      updatedAt: 1, updatedBy: 'seed'
    };
  }

  function weekStartIso(isoStr) {
    var d = new Date(isoStr + 'T00:00:00');
    var dow = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dow);
    return iso(d);
  }

  function seedData(now) {
    var today = todayIso(now);
    var doneParts = [
      { status: 'Completed', actualHrs: 13.8 }, { status: 'Completed', actualHrs: 19.8 },
      { status: 'Completed', actualHrs: 5.9 }, { status: 'Completed', actualHrs: 9.6 },
      { status: 'Completed', actualHrs: 4.1 }
    ];
    var moulds = [
      makeMould({
        no: 'M-2401', customer: 'Tata Autocomp Systems', part: 'Bumper Bracket', poNo: 'PO/TA/4521',
        poDate: '2026-11-05', delivery: '2026-12-20', doneThrough: 9, currentProgress: 70, currentPlanned: '2026-12-12',
        partStates: [
          { status: 'In Progress', actualHrs: 9.5 }, { status: 'Completed', actualHrs: 19.8 },
          { status: 'Completed', actualHrs: 5.9 }, { status: 'Queued', actualHrs: 0 },
          { status: 'In Queue', actualHrs: 0 }
        ],
        files: [
          { name: 'M-2401_Assembly.step', type: '3D', version: 'v2', size: '48.2 MB' },
          { name: 'M-2401_GA_Drawing.pdf', type: '2D', version: 'v2', size: '5.8 MB' },
          { name: 'M-2401_Rev2.pdf', type: '2D', version: 'Rev 2', size: '1.2 MB' }
        ],
        remarks: [
          { date: '2026-12-08 10:30', by: 'VMC-Op-1', text: 'Core under VMC roughing, 70% completed.' },
          { date: '2026-12-07 17:15', by: 'Programmer-1', text: 'CAM program released for Core & Cavity.' },
          { date: '2026-12-06 11:20', by: 'Project Manager', text: 'BOM finalized and purchase PO released (PO-7845).' }
        ],
        stageDocs: {
          2: [{ name: 'M-2401_GA_Drawing.pdf', type: '2D', version: 'v2' }],
          3: [{ name: 'M-2401_Assembly.step', type: '3D', version: 'v2' }],
          10: [
            { name: 'HT_Specification.pdf', type: 'Document', version: 'v1' },
            { name: 'Parts_Dispatch_Photos.jpg', type: 'Photo', version: 'v1' }
          ]
        }
      }),
      makeMould({ no: 'M-2402', customer: 'Bharat Forge Ltd.', poDate: '2026-11-08', delivery: '2026-12-18', doneThrough: 11, currentProgress: 55, currentPlanned: '2026-12-13', partStates: doneParts }),
      makeMould({ no: 'M-2403', customer: 'Motherson Group', poDate: '2026-11-10', delivery: '2026-12-15', doneThrough: 7, currentProgress: 45, currentPlanned: addDays(today, -1) }),
      makeMould({ no: 'M-2404', customer: 'JBM Auto Ltd.', poDate: '2026-11-06', delivery: '2026-12-18', doneThrough: 12, currentProgress: 60, currentPlanned: '2026-12-14', partStates: doneParts }),
      makeMould({ no: 'M-2405', customer: 'Sona Comstar', poDate: '2026-11-02', delivery: '2026-12-08', doneThrough: 9, currentProgress: 58, currentPlanned: '2026-12-06' }),
      makeMould({ no: 'M-2406', customer: 'Varroc Engineering', poDate: '2026-11-18', delivery: '2026-12-28', doneThrough: 3, currentProgress: 35, currentPlanned: '2026-12-14' }),
      makeMould({ no: 'M-2407', customer: 'Eicher Tractors', poDate: '2026-11-09', delivery: '2026-12-22', doneThrough: 9, currentProgress: 76, currentPlanned: '2026-12-15' }),
      makeMould({ no: 'M-2408', customer: 'SKF India', poDate: '2026-11-20', delivery: '2026-12-29', doneThrough: 5, currentProgress: 40, currentPlanned: addDays(today, -1) }),
      makeMould({ no: 'M-2409', customer: 'Mahindra & Mahindra', poDate: '2026-11-11', delivery: '2026-12-24', doneThrough: 11, currentProgress: 68, currentPlanned: '2026-12-16', partStates: doneParts }),
      makeMould({ no: 'M-2410', customer: 'L&T Defence', poDate: '2026-11-25', delivery: '2027-01-05', doneThrough: 2, currentProgress: 30, currentPlanned: '2026-12-15' }),
      makeMould({ no: 'M-2411', customer: 'Sundram Fasteners', poDate: '2026-11-15', delivery: '2026-12-30', doneThrough: 7, currentProgress: 50, currentPlanned: '2026-12-14' }),
      makeMould({ no: 'M-2412', customer: 'Kirloskar Pneumatic', poDate: '2026-11-07', delivery: '2026-12-21', doneThrough: 10, currentProgress: 72, currentPlanned: '2026-12-13', partStates: doneParts })
    ];

    var weekStart = weekStartIso(today);
    var jobs = [
      ['VMC-1', 'M-2401', 'Cavity', 'Roughing', 0, 'Completed', 12], ['VMC-1', 'M-2403', 'Core Insert', 'Roughing', 3, 'Planned', 10],
      ['VMC-1', 'M-2404', 'Slider', 'Roughing', 5, 'Planned', 9], ['VMC-2', 'M-2403', 'Core Insert', 'Roughing', 1, 'In Progress', 14],
      ['VMC-2', 'M-2405', 'Core', 'Finishing', 3, 'Delayed', 11], ['VMC-2', 'M-2401', 'Core', 'Finishing', 5, 'Planned', 8],
      ['VMC-3', 'M-2404', 'Cavity', 'Roughing', 1, 'Completed', 13], ['VMC-3', 'M-2401', 'Core Insert', 'Finishing', 3, 'In Progress', 9],
      ['VMC-3', 'M-2406', 'Ejector Plate', 'Milling', 5, 'Planned', 7], ['VMC-4', 'M-2402', 'Cavity', 'Roughing', 1, 'In Progress', 12],
      ['VMC-4', 'M-2403', 'Slider', 'Finishing', 3, 'Planned', 8], ['VMC-4', 'M-2404', 'Core Insert', 'Detailing', 5, 'Planned', 9],
      ['EDM-1', 'M-2401', 'Insert-1', 'EDM', 1, 'In Progress', 15], ['EDM-2', 'M-2403', 'Insert-2', 'EDM', 4, 'Planned', 11],
      ['Wire Cut-1', 'M-2403', 'Profile Insert', 'Wire Cut', 1, 'In Progress', 16], ['Wire Cut-1', 'M-2402', 'Slider', 'Wire Cut', 5, 'Planned', 10],
      ['Surface Grinding-1', 'M-2404', 'Plates (Top & Bottom)', 'Grinding', 1, 'In Progress', 13],
      ['Surface Grinding-1', 'M-2401', 'Ejector Plate', 'Grinding', 3, 'Planned', 9],
      ['Surface Grinding-1', 'M-2406', 'Spacer', 'Grinding', 5, 'Planned', 8],
      ['Fitting Bench', 'M-2401', 'Fitting & Assembly', 'Fitting', 1, 'In Progress', 18],
      ['Fitting Bench', 'M-2403', 'Fitting', 'Fitting', 4, 'Planned', 12],
      ['Fitting Bench', 'M-2404', 'Trial Prep', 'Fitting', 6, 'Planned', 6]
    ].map(function (j, i) {
      return { id: 'job-' + (i + 1), machine: j[0], mouldNo: j[1], part: j[2], operation: j[3], day: j[4], span: 2, status: j[5], estHrs: j[6], weekStart: weekStart, updatedAt: 1, updatedBy: 'seed' };
    });

    var queue = [
      { id: 'q-1', mouldNo: 'M-2405', part: 'Cavity', operation: 'Roughing', machine: 'VMC', estHrs: 8.0, camReady: true, updatedAt: 1, updatedBy: 'seed' },
      { id: 'q-2', mouldNo: 'M-2406', part: 'Core Insert', operation: 'Finishing', machine: 'VMC', estHrs: 4.5, camReady: true, updatedAt: 1, updatedBy: 'seed' },
      { id: 'q-3', mouldNo: 'M-2402', part: 'Slider', operation: 'Profile', machine: 'Wire Cut-1', estHrs: 6.0, camReady: true, updatedAt: 1, updatedBy: 'seed' },
      { id: 'q-4', mouldNo: 'M-2404', part: 'Ejector Pin Hole', operation: 'EDM', machine: 'EDM', estHrs: 3.0, camReady: true, updatedAt: 1, updatedBy: 'seed' },
      { id: 'q-5', mouldNo: 'M-2406', part: 'Side Insert', operation: 'Grinding', machine: 'Surface Grinding-1', estHrs: 2.5, camReady: true, updatedAt: 1, updatedBy: 'seed' },
      { id: 'q-6', mouldNo: 'M-2405', part: 'Return Plate', operation: 'Milling', machine: 'VMC', estHrs: 5.0, camReady: true, updatedAt: 1, updatedBy: 'seed' }
    ];

    var tasks = [
      { id: 'task-1', title: 'M-2401 Core VMC roughing — complete remaining 30%', mouldNo: 'M-2401', assignedById: 'plan-1', assignedToId: 'vmc-1', assignedByRole: 'Planning Manager', assignedToRole: 'VMC Machine Operator', status: 'In Progress', priority: 'High', due: addDays(today, 2), created: today, note: '', updatedAt: 1, updatedBy: 'seed' },
      { id: 'task-2', title: 'M-2406 3D design — core/cavity split review', mouldNo: 'M-2406', assignedById: 'dmgr-1', assignedToId: 'des-2', assignedByRole: 'Designer Manager', assignedToRole: 'Mould Designer', status: 'To Do', priority: 'Normal', due: addDays(today, 3), created: today, note: '', updatedAt: 1, updatedBy: 'seed' },
      { id: 'task-3', title: 'M-2410 2D layout drawing issue', mouldNo: 'M-2410', assignedById: 'dmgr-1', assignedToId: 'des-1', assignedByRole: 'Designer Manager', assignedToRole: 'Mould Designer', status: 'Submitted', priority: 'Normal', due: addDays(today, 1), created: addDays(today, -2), note: 'GA drawing v1 attached for review', updatedAt: 1, updatedBy: 'seed' },
      { id: 'task-4', title: 'M-2403 CAM finishing program release', mouldNo: 'M-2403', assignedById: 'plan-1', assignedToId: 'prog-1', assignedByRole: 'Planning Manager', assignedToRole: 'Programmer (CAM)', status: 'In Progress', priority: 'High', due: addDays(today, 1), created: addDays(today, -1), note: '', updatedAt: 1, updatedBy: 'seed' },
      { id: 'task-5', title: 'Weekly machine loading plan update', mouldNo: 'M-2401', assignedById: 'pm-1', assignedToId: 'plan-1', assignedByRole: 'Project Manager', assignedToRole: 'Planning Manager', status: 'To Do', priority: 'Normal', due: addDays(today, 2), created: today, note: '', updatedAt: 1, updatedBy: 'seed' }
    ];

    var notifications = [
      { id: 'ntf-seed-1', ts: today + ' 09:00', toUserIds: ['dmgr-1', 'owner-1'], text: 'Designer-1 submitted "M-2410 2D layout drawing issue" for approval.', mouldNo: 'M-2410', readBy: {}, updatedAt: 1, updatedBy: 'seed' }
    ];

    return {
      version: 2,
      seededAt: today,
      settings: {
        companyName: 'Max Solid',
        companyTagline: 'Moulds • Tools • Precision Components',
        machines: DEFAULT_MACHINES.slice(),
        roles: SEED_ROLES.slice()
      },
      settingsUpdatedAt: 1,
      users: seedUsers(),
      notifications: notifications,
      moulds: moulds,
      jobs: jobs,
      queue: queue,
      tasks: tasks
    };
  }

  /* ---------- hierarchy helpers (all driven by editable users.reportsTo) ---------- */
  function userById(users, id) {
    return (users || []).filter(function (u) { return u.id === id; })[0] || null;
  }
  function managerChain(users, userId) {
    var chain = [], seen = {};
    var cur = userById(users, userId);
    while (cur && cur.reportsTo && !seen[cur.reportsTo]) {
      seen[cur.reportsTo] = true;
      var mgr = userById(users, cur.reportsTo);
      if (!mgr) break;
      chain.push(mgr);
      cur = mgr;
    }
    return chain;
  }
  function descendants(users, userId) {
    return (users || []).filter(function (u) {
      if (u.id === userId) return false;
      return managerChain(users, u.id).some(function (m) { return m.id === userId; });
    });
  }
  function canAssignTo(users, fromUserId, toUserId) {
    return descendants(users, fromUserId).some(function (u) { return u.id === toUserId; });
  }
  function firstActiveWithRole(users, role) {
    return (users || []).filter(function (u) { return u.role === role && u.active !== false; })[0] || null;
  }
  function ownerUser(users) {
    return firstActiveWithRole(users, 'Owner / COO') ||
      (users || []).filter(function (u) { return !u.reportsTo && u.active !== false; })[0] || null;
  }
  function approverForSubmit(users, submitterId, stage) {
    var submitter = userById(users, submitterId);
    if (submitter && submitter.reportsTo) {
      var mgr = userById(users, submitter.reportsTo);
      if (mgr && mgr.active !== false) return mgr.id;
    }
    var byRole = stage ? firstActiveWithRole(users, stage.approverRole) : null;
    if (byRole) return byRole.id;
    var pm = firstActiveWithRole(users, 'Project Manager');
    if (pm) return pm.id;
    var own = ownerUser(users);
    return own ? own.id : submitterId;
  }
  function canApproveStageUser(users, user, stage) {
    if (!user || !stage) return false;
    if (user.role === 'Owner / COO') return true;
    if (stage.approverUserId) return stage.approverUserId === user.id;
    return user.role === stage.approverRole;
  }
  function isOwner(user) { return !!user && user.role === 'Owner / COO'; }

  /* ---------- mould computed logic ---------- */
  function currentStage(mould) {
    for (var i = 0; i < mould.stages.length; i++) {
      if (mould.stages[i].status !== 'Done') return mould.stages[i];
    }
    return mould.stages[mould.stages.length - 1];
  }
  function stageProgress(mould) {
    var total = 0, done = 0;
    mould.stages.forEach(function (s) {
      total += s.weight;
      if (s.status === 'Done') done += s.weight;
      else if (s.status === 'In Progress' || s.status === 'Submitted') done += s.weight * (s.progress / 100);
    });
    return total ? (done / total) * 100 : 0;
  }
  function partsProgress(mould) {
    var plan = 0, actual = 0;
    mould.parts.forEach(function (p) { plan += p.planHrs; actual += Math.min(p.actualHrs, p.planHrs); });
    return plan ? (actual / plan) * 100 : 0;
  }
  function mouldProgress(mould) {
    var sp = stageProgress(mould), pp = partsProgress(mould);
    var v = mould.parts && mould.parts.length ? (0.6 * sp + 0.4 * pp) : sp;
    return Math.max(0, Math.min(100, Math.round(v)));
  }
  function mouldStatus(mould, now) {
    var today = todayIso(now);
    if (mould.stages.every(function (s) { return s.status === 'Done'; })) return 'On Time';
    if (mould.delivery < today) return 'Delayed';
    var cur = currentStage(mould);
    if (cur.planned < today) return daysBetween(cur.planned, today) > 3 ? 'Delayed' : 'At Risk';
    if (daysBetween(today, mould.delivery) <= 5 && mouldProgress(mould) < 80) return 'At Risk';
    return 'On Time';
  }
  function summaryStageStatus(mould, summaryIdx) {
    var def = SUMMARY_STAGES[summaryIdx];
    var stages = def.stages.map(function (i) { return mould.stages[i]; });
    if (stages.every(function (s) { return s.status === 'Done'; })) {
      return { status: 'Completed', plan: stages[stages.length - 1].planned, actual: stages[stages.length - 1].actual };
    }
    var active = stages.some(function (s) { return s.status === 'In Progress' || s.status === 'Submitted' || s.status === 'Rejected'; });
    var anyDone = stages.some(function (s) { return s.status === 'Done'; });
    var lastActual = stages.filter(function (s) { return s.actual; }).pop();
    return { status: active || anyDone ? 'In Progress' : 'Pending', plan: stages[0].planned, actual: lastActual ? lastActual.actual : '' };
  }
  function delayAlerts(data, now) {
    var today = todayIso(now), alerts = [];
    data.moulds.forEach(function (m) {
      var st = mouldStatus(m, now), cur = currentStage(m);
      if (st === 'Delayed') alerts.push({ mouldNo: m.no, customer: m.customer, level: 'Delayed', text: cur.name + ' delayed (Delivery: ' + m.delivery + ')' });
      else if (st === 'At Risk') alerts.push({ mouldNo: m.no, customer: m.customer, level: 'At Risk', text: cur.name + ' at risk (' + daysBetween(today, m.delivery) + ' days left)' });
    });
    return alerts.slice(0, 6);
  }
  function machineUtilization(data) {
    var byMachine = {};
    data.settings.machines.forEach(function (m) { byMachine[m.name] = 0; });
    data.jobs.forEach(function (j) { if (byMachine[j.machine] !== undefined) byMachine[j.machine] += j.estHrs; });
    return data.settings.machines.map(function (m) {
      return { name: m.name, type: m.type, pct: Math.min(98, Math.round((byMachine[m.name] / 34) * 100)) };
    });
  }

  /* Merge changes queued while offline onto fresh server data.
     fresh = latest server data; base = snapshot the offline PC last synced;
     pending = the offline PC's local data (base + its offline edits).
     Only records the offline PC actually added/changed vs base are applied,
     and only records it actually deleted vs base are removed — records other
     PCs created meanwhile are never touched. */
  var MERGE_COLLECTIONS = ['users', 'moulds', 'tasks', 'jobs', 'queue', 'notifications'];
  function mergeOfflineChanges(fresh, base, pending) {
    var merged = JSON.parse(JSON.stringify(fresh));
    MERGE_COLLECTIONS.forEach(function (coll) {
      var baseById = {};
      (base[coll] || []).forEach(function (r) { baseById[r.id] = JSON.stringify(r); });
      var pendingIds = {};
      var mergedById = {};
      (merged[coll] || []).forEach(function (r) { mergedById[r.id] = r; });
      (pending[coll] || []).forEach(function (r) {
        pendingIds[r.id] = true;
        if (baseById[r.id] !== JSON.stringify(r)) mergedById[r.id] = r; // added or changed offline
      });
      Object.keys(baseById).forEach(function (id) {
        if (!pendingIds[id]) delete mergedById[id]; // deleted offline
      });
      merged[coll] = Object.keys(mergedById).map(function (id) { return mergedById[id]; });
    });
    if (JSON.stringify(pending.settings) !== JSON.stringify(base.settings)) {
      merged.settings = JSON.parse(JSON.stringify(pending.settings));
      merged.settingsUpdatedAt = Date.now();
    }
    return merged;
  }

  var api = {
    SEED_ROLES: SEED_ROLES, seedUsers: seedUsers, STAGE_DEFS: STAGE_DEFS,
    mergeOfflineChanges: mergeOfflineChanges,
    SUMMARY_STAGES: SUMMARY_STAGES, DEFAULT_MACHINES: DEFAULT_MACHINES, PART_TEMPLATE: PART_TEMPLATE,
    seedData: seedData, makeMould: makeMould, buildStages: buildStages, buildParts: buildParts,
    userById: userById, managerChain: managerChain, descendants: descendants, canAssignTo: canAssignTo,
    approverForSubmit: approverForSubmit, canApproveStageUser: canApproveStageUser,
    firstActiveWithRole: firstActiveWithRole, ownerUser: ownerUser, isOwner: isOwner,
    currentStage: currentStage, mouldProgress: mouldProgress, mouldStatus: mouldStatus,
    summaryStageStatus: summaryStageStatus, delayAlerts: delayAlerts, machineUtilization: machineUtilization,
    weekStartIso: weekStartIso, addDays: addDays, daysBetween: daysBetween, todayIso: todayIso, uid: uid
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.MTData = api;
})(typeof window !== 'undefined' ? window : globalThis);

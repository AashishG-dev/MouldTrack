/* MouldTrack renderer — client-server synced (PC server now, cloud-ready). */
(function () {
  'use strict';
  var D = window.MTData;
  var COLLECTIONS = ['users', 'moulds', 'tasks', 'jobs', 'queue', 'notifications'];

  var state = {
    settings: {},          // {mode:'server'|'client', serverUrl, token, userId, autoStart, minimizeToTray, pending}
    data: null,            // synced company data (server is source of truth)
    rev: 0,
    lastSynced: null,      // deep copy of last server-confirmed data
    currentUser: null,
    online: false,
    lastSyncAt: null,
    saving: false,
    screen: 'dashboard',
    selectedMouldId: null,
    selectedStageIdx: 9,
    mouldFilter: 'All'
  };

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDate(isoStr) {
    if (!isoStr) return '—';
    return new Date(isoStr + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    setTimeout(function () { t.classList.add('hidden'); }, 3200);
  }
  function pillFor(status) {
    var map = {
      'On Time': 'pill-green', 'Done': 'pill-green', 'Completed': 'pill-green',
      'In Progress': 'pill-blue', 'Submitted': 'pill-amber', 'At Risk': 'pill-amber',
      'Pending': 'pill-grey', 'Planned': 'pill-grey', 'Delayed': 'pill-red',
      'Rejected': 'pill-red', 'Blocked': 'pill-red', 'To Do': 'pill-grey',
      'Queued': 'pill-blue', 'In Queue': 'pill-amber', 'High': 'pill-red', 'Normal': 'pill-grey'
    };
    return '<span class="pill ' + (map[status] || 'pill-grey') + '">' + esc(status) + '</span>';
  }
  function progressBar(pct, cls) {
    return '<div class="progress ' + (cls || '') + '"><div style="width:' + pct + '%"></div></div>';
  }
  function initials(name) {
    return String(name || '?').split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase();
  }
  function deepCopy(o) { return JSON.parse(JSON.stringify(o)); }
  function userName(id) {
    if (!id || id === 'seed') return 'Sample data';
    var u = D.userById(state.data.users, id);
    return u ? u.name : id;
  }

  /* ---------- settings persistence (local to this PC only) ---------- */
  function persistSettings() {
    if (window.mouldtrack && window.mouldtrack.setSettings) {
      window.mouldtrack.setSettings(state.settings).catch(function () {});
    } else {
      try { localStorage.setItem('mouldtrack-settings', JSON.stringify(state.settings)); } catch (e) {}
    }
  }
  function loadSettings() {
    if (window.mouldtrack && window.mouldtrack.getSettings) return window.mouldtrack.getSettings();
    try { return Promise.resolve(JSON.parse(localStorage.getItem('mouldtrack-settings') || '{}')); }
    catch (e) { return Promise.resolve({}); }
  }
  function normalizeServerUrl(u) {
    var s = String(u || '').trim().replace(/\/+$/, '');
    if (s && !/^https?:\/\//i.test(s)) s = 'http://' + s; // "192.168.1.50:4310" typed without http://
    return s;
  }
  function serverUrl() {
    return normalizeServerUrl(state.settings.serverUrl || 'http://localhost:4310');
  }

  /* ---------- API ---------- */
  function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (state.settings.token) headers.Authorization = 'Bearer ' + state.settings.token;
    return fetch(serverUrl() + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body !== undefined ? (typeof opts.body === 'string' || opts.body instanceof ArrayBuffer || opts.body instanceof Blob ? opts.body : JSON.stringify(opts.body)) : undefined
    }).then(function (res) {
      if (opts.raw) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res;
      }
      return res.json().then(function (json) {
        if (!res.ok) throw new Error((json && json.error) || ('HTTP ' + res.status));
        return json;
      });
    });
  }

  /* ---------- sync engine ---------- */
  function setSyncUi() {
    var el = $('#syncStatus');
    var banner = $('#offlineBanner');
    if (!el) return;
    if (state.online) {
      el.textContent = '● Synced (rev ' + state.rev + ')' + (state.lastSyncAt ? ' ' + state.lastSyncAt : '');
      el.className = 'sync-status';
      banner.classList.add('hidden');
    } else {
      el.textContent = '● Offline';
      el.className = 'sync-status offline';
      banner.textContent = 'Server not reachable — check internet / server PC is ON. Your changes are kept on this PC and will sync automatically when the server is back.';
      banner.classList.remove('hidden');
    }
  }

  function diffPayload() {
    var payload = { baseRev: state.rev, records: {}, deletedIds: {} };
    var now = Date.now();
    var actor = state.currentUser ? state.currentUser.id : 'unknown';
    COLLECTIONS.forEach(function (coll) {
      var before = {};
      (state.lastSynced[coll] || []).forEach(function (r) { before[r.id] = JSON.stringify(r); });
      var changed = [];
      (state.data[coll] || []).forEach(function (r) {
        var beforeJson = before[r.id];
        var curJson = JSON.stringify(r);
        if (beforeJson !== curJson) {
          r.updatedAt = now;
          r.updatedBy = actor;
          changed.push(r);
        }
        delete before[r.id];
      });
      payload.records[coll] = changed;
      payload.deletedIds[coll] = Object.keys(before);
    });
    if (JSON.stringify(state.data.settings) !== JSON.stringify(state.lastSynced.settings)) {
      state.data.settingsUpdatedAt = now;
      payload.settings = state.data.settings;
      payload.settingsUpdatedAt = now;
    }
    return payload;
  }

  function hasChanges(payload) {
    var any = !!payload.settings;
    COLLECTIONS.forEach(function (coll) {
      if (payload.records[coll].length || payload.deletedIds[coll].length) any = true;
    });
    return any;
  }

  function isAuthError(e) {
    var m = String((e && e.message) || '');
    return m.indexOf('Login required') >= 0 || m.indexOf('session expired') >= 0;
  }
  function handleSessionExpired() {
    // A 401 is not "server down": the login token expired (or the account
    // was deactivated). Queued changes stay in settings.pending and merge
    // back in after re-login (see mergePendingAndSave).
    delete state.settings.token;
    persistSettings();
    state.currentUser = null;
    state.online = true;
    showLogin(state.settings.pending
      ? 'Session expired. Please login again — your queued changes are kept on this PC and will sync right after login.'
      : 'Session expired. Please login again.');
  }
  function mergePendingAndSave() {
    if (!state.settings.pending || !state.settings.pending.data) return;
    // Merge queued offline changes onto the fresh server data just loaded,
    // so records other PCs created meanwhile are never deleted.
    var pendBase = state.settings.pending.base || state.settings.pending.data;
    state.data = D.mergeOfflineChanges(state.lastSynced, pendBase, state.settings.pending.data);
    save().then(function () { render(); toast('Offline changes synced.'); });
  }

  function save() {
    if (!state.data || !state.currentUser) return Promise.resolve();
    var payload = diffPayload();
    if (!hasChanges(payload)) return Promise.resolve();
    var sentSnapshot = JSON.stringify(state.data);
    state.saving = true;
    return api('/api/data', { method: 'PUT', body: payload }).then(function (res) {
      state.saving = false;
      state.online = true;
      state.rev = res.rev;
      state.lastSyncAt = new Date().toTimeString().slice(0, 8);
      state.lastSynced = deepCopy(res.data);
      refreshCurrentUser();
      delete state.settings.pending;
      persistSettings();
      if (res.warnings && res.warnings.length) toast(res.warnings[0]);
      setSyncUi();
      renderChrome();
      if (JSON.stringify(state.data) !== sentSnapshot) {
        // The user edited something while this save was in flight. Keep
        // those edits: merge them onto the server's fresh data and save
        // again, instead of overwriting them with the response.
        state.data = D.mergeOfflineChanges(res.data, JSON.parse(sentSnapshot), state.data);
        return save().then(function () { render(); });
      }
      state.data = res.data;
    }).catch(function (e) {
      state.saving = false;
      state.online = false;
      // Queue: keep the unsynced local snapshot; it flushes on reconnect.
      state.settings.pending = { baseRev: state.rev, base: deepCopy(state.lastSynced), data: state.data };
      persistSettings();
      setSyncUi();
      console.error('save failed (queued):', e);
      if (isAuthError(e)) handleSessionExpired();
    });
  }

  function poll() {
    if (!state.currentUser || state.saving) return;
    var prevLastSynced = state.lastSynced;
    api('/api/data?since=' + state.rev).then(function (res) {
      var wasOffline = !state.online;
      state.online = true;
      state.lastSyncAt = new Date().toTimeString().slice(0, 8);
      if (res.changed) {
        var ae = document.activeElement;
        var typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && ae.type !== 'checkbox' && ae.type !== 'range';
        if (!typing) {
          state.data = res.data;
          state.rev = res.rev;
          state.lastSynced = deepCopy(res.data);
          refreshCurrentUser();
          render();
        }
      }
      setSyncUi();
      if (wasOffline && state.settings.pending) {
        // Flush queued offline changes by merging them onto fresh server data.
        // Merging (instead of diffing the old snapshot against fresh data)
        // ensures records other PCs created meanwhile are never deleted.
        var fresh = res.changed ? res.data : state.lastSynced;
        var base = state.settings.pending.base || prevLastSynced || state.settings.pending.data;
        state.lastSynced = deepCopy(fresh);
        state.rev = res.rev;
        state.data = D.mergeOfflineChanges(fresh, base, state.settings.pending.data);
        save().then(function () { render(); });
      }
    }).catch(function (e) {
      if (isAuthError(e)) { handleSessionExpired(); return; }
      state.online = false;
      setSyncUi();
    });
  }

  function refreshCurrentUser() {
    if (!state.currentUser || !state.data) return;
    var fresh = D.userById(state.data.users, state.currentUser.id);
    if (fresh) state.currentUser = fresh;
  }

  function notify(toUserIds, text, mouldNo) {
    var ids = [];
    (toUserIds || []).forEach(function (id) { if (id && ids.indexOf(id) < 0) ids.push(id); });
    if (!ids.length) return;
    state.data.notifications.unshift({
      id: D.uid('ntf'), ts: D.todayIso() + ' ' + new Date().toTimeString().slice(0, 5),
      toUserIds: ids, text: text, mouldNo: mouldNo || '', readBy: {},
      updatedAt: Date.now(), updatedBy: state.currentUser.id
    });
  }
  function approverNotifyIds(approverId) {
    var ids = [approverId];
    var pm = D.firstActiveWithRole(state.data.users, 'Project Manager');
    var own = D.ownerUser(state.data.users);
    if (pm) ids.push(pm.id);
    if (own) ids.push(own.id);
    return ids;
  }
  function unreadNotifications() {
    if (!state.currentUser) return [];
    return (state.data.notifications || []).filter(function (n) {
      return n.toUserIds.indexOf(state.currentUser.id) >= 0 && !(n.readBy && n.readBy[state.currentUser.id]);
    });
  }

  function mouldById(id) { return state.data.moulds.filter(function (m) { return m.id === id; })[0]; }
  function mouldByNo(no) { return state.data.moulds.filter(function (m) { return m.no === no; })[0]; }
  function selectedMould() { return mouldById(state.selectedMouldId) || state.data.moulds[0]; }
  function addHistory(mould, text) {
    mould.history.unshift({
      date: D.todayIso() + ' ' + new Date().toTimeString().slice(0, 5),
      by: state.currentUser.name + ' (' + state.currentUser.role + ')', text: text
    });
  }
  function approvalsPending() {
    var n = 0, me = state.currentUser;
    state.data.tasks.forEach(function (t) { if (t.status === 'Submitted' && t.assignedById === me.id) n++; });
    state.data.moulds.forEach(function (m) {
      m.stages.forEach(function (s) { if (s.status === 'Submitted' && D.canApproveStageUser(state.data.users, me, s)) n++; });
    });
    return n;
  }

  /* ---------- chrome ---------- */
  function renderChrome() {
    if (!state.data || !state.currentUser) return;
    $('#sidebarCompany').textContent = state.data.settings.companyName;
    $('#sidebarTagline').textContent = state.data.settings.companyTagline;
    $('#userLabel').textContent = state.currentUser.name;
    $('#userRole').textContent = state.currentUser.role + (state.currentUser.specialization ? ' • ' + state.currentUser.specialization : '');
    $('#userAvatar').textContent = initials(state.currentUser.name);
    var badge = approvalsPending();
    $('#approvalBadge').textContent = badge ? String(badge) : '';
    var unread = unreadNotifications().length;
    var bb = $('#bellBadge');
    bb.textContent = unread;
    bb.classList.toggle('hidden', !unread);
    $$('#sideNav .nav-item').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-nav') === state.screen);
    });
    var titles = {
      dashboard: 'Dashboard', moulds: 'Moulds / Projects', newmould: 'New Mould (PO)',
      jobcard: 'Mould Job Card', lifecycle: 'Mould Lifecycle', machines: 'Machine Loading',
      tasks: 'My Tasks', approvals: 'Approvals', users: 'Users', reports: 'Reports', settings: 'Settings / Master Data'
    };
    $('#screenTitle').textContent = titles[state.screen] || 'MouldTrack';
    setSyncUi();
  }

  function go(screen, mouldId) {
    state.screen = screen;
    if (mouldId) state.selectedMouldId = mouldId;
    render();
  }
  function render() {
    renderChrome();
    var screens = {
      dashboard: renderDashboard, moulds: renderMoulds, newmould: renderNewMould,
      jobcard: renderJobCard, lifecycle: renderLifecycle, machines: renderMachines,
      tasks: renderTasks, approvals: renderApprovals, users: renderUsers,
      reports: renderReports, settings: renderSettings
    };
    (screens[state.screen] || renderDashboard)($('#content'));
    $('#content').scrollTop = 0;
  }

  /* ---------- Dashboard ---------- */
  function renderDashboard(c) {
    var moulds = state.data.moulds;
    var counts = { 'On Time': 0, 'At Risk': 0, 'Delayed': 0 };
    moulds.forEach(function (m) { counts[D.mouldStatus(m)]++; });
    var total = moulds.length || 1;
    var pct = function (n) { return Math.round((n / total) * 100); };
    var alerts = D.delayAlerts(state.data);
    var stageGroups = [
      { label: 'Design', stages: ['2D Design', '3D Design'] },
      { label: 'CAM', stages: ['CAM Programming'] },
      { label: 'Machining', stages: ['Machine Loading', 'Machining'] },
      { label: 'Fitting', stages: ['Fitting & Assembly'] },
      { label: 'Trial', stages: ['Trial (T0/T1)'] },
      { label: 'Dispatch', stages: ['Final Approval', 'Dispatch'] }
    ];
    var groupCounts = stageGroups.map(function (g) {
      return moulds.filter(function (m) { return g.stages.indexOf(D.currentStage(m).name) >= 0; }).length;
    });
    var maxGroup = Math.max.apply(null, groupCounts.concat([1]));
    var hour = new Date().getHours();
    var greet = hour < 12 ? 'Good Morning' : (hour < 17 ? 'Good Afternoon' : 'Good Evening');

    var rows = moulds.map(function (m) {
      var st = D.mouldStatus(m), cur = D.currentStage(m), prog = D.mouldProgress(m);
      return '<tr class="clickable" data-mould-row="' + m.id + '">' +
        '<td class="mould-no">' + esc(m.no) + '</td><td>' + esc(m.customer) + '</td><td>' + esc(cur.name) + '</td>' +
        '<td><div style="display:flex;gap:8px;align-items:center">' + progressBar(prog, st === 'Delayed' ? 'red' : '') + '<span>' + prog + '%</span></div></td>' +
        '<td>' + fmtDate(m.delivery) + '</td><td>' + pillFor(st) + '</td></tr>';
    }).join('');

    c.innerHTML =
      '<h1 class="page">' + greet + ', ' + esc(state.currentUser.name) + '!</h1>' +
      '<div class="sub">Here\'s the real-time status of the ' + esc(state.data.settings.companyName) + ' mould factory. Updates from every PC appear here within seconds.</div>' +
      '<div class="grid grid-kpi">' +
        '<div class="kpi-card kpi-blue"><div class="k-label">Running Moulds</div><div class="k-value">' + moulds.length + '</div></div>' +
        '<div class="kpi-card kpi-green"><div class="k-label">On Time</div><span class="k-pct">' + pct(counts['On Time']) + '%</span><div class="k-value">' + counts['On Time'] + '</div></div>' +
        '<div class="kpi-card kpi-amber"><div class="k-label">At Risk</div><span class="k-pct">' + pct(counts['At Risk']) + '%</span><div class="k-value">' + counts['At Risk'] + '</div></div>' +
        '<div class="kpi-card kpi-red"><div class="k-label">Delayed</div><span class="k-pct">' + pct(counts['Delayed']) + '%</span><div class="k-value">' + counts['Delayed'] + '</div></div>' +
      '</div>' +
      '<div class="grid grid-2"><div class="card"><h3>Running Moulds (' + moulds.length + ') <button class="btn btn-primary btn-sm" data-act="new-mould">+ New Mould</button></h3>' +
        '<table><thead><tr><th>Mould No.</th><th>Customer</th><th>Current Stage</th><th>Progress</th><th>Delivery Date</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div><div class="card mb"><h3>Delay Alerts (' + alerts.length + ')</h3>' +
        (alerts.length ? alerts.map(function (a) {
          return '<div class="alert-item ' + (a.level === 'Delayed' ? 'alert-red' : 'alert-amber') + '"><div><b>' + esc(a.mouldNo) + ' — ' + esc(a.customer) + '</b>' + esc(a.text) + '</div></div>';
        }).join('') : '<p class="muted">No delay alerts. All moulds are on schedule.</p>') +
      '</div><div class="card"><h3>Moulds by Stage</h3><div class="bar-chart">' +
        stageGroups.map(function (g, i) {
          var h = Math.round((groupCounts[i] / maxGroup) * 105);
          return '<div class="bar-col"><div class="b-val">' + groupCounts[i] + '</div><div class="bar' + (g.label === 'Dispatch' ? ' green' : '') + '" style="height:' + h + 'px"></div><div class="b-label">' + g.label + '</div></div>';
        }).join('') +
      '</div></div></div></div>';
    $$('[data-mould-row]', c).forEach(function (r) { r.addEventListener('click', function () { go('jobcard', r.getAttribute('data-mould-row')); }); });
    $('[data-act="new-mould"]', c).addEventListener('click', function () { go('newmould'); });
  }

  /* ---------- Moulds list ---------- */
  function renderMoulds(c) {
    var filters = ['All', 'On Time', 'At Risk', 'Delayed'];
    var list = state.data.moulds.filter(function (m) { return state.mouldFilter === 'All' || D.mouldStatus(m) === state.mouldFilter; });
    c.innerHTML =
      '<h1 class="page">Moulds / Projects</h1><div class="sub">All moulds in the factory. Click a mould to open its Job Card.</div>' +
      '<div class="toolbar"><label>Status <select id="mouldFilter">' + filters.map(function (f) { return '<option' + (f === state.mouldFilter ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '</select></label>' +
      '<span class="spacer"></span><button class="btn btn-primary" data-act="new-mould">+ New Mould (PO)</button></div>' +
      '<div class="card"><table><thead><tr><th>Mould No.</th><th>Customer</th><th>Part</th><th>PO No.</th><th>Current Stage</th><th>Progress</th><th>Delivery</th><th>Status</th><th>Last Updated</th><th></th></tr></thead><tbody>' +
      list.map(function (m) {
        return '<tr class="clickable" data-mould-row="' + m.id + '"><td class="mould-no">' + esc(m.no) + '</td><td>' + esc(m.customer) + '</td><td>' + esc(m.part) + '</td><td>' + esc(m.poNo) + '</td><td>' + esc(D.currentStage(m).name) + '</td><td>' + D.mouldProgress(m) + '%</td><td>' + fmtDate(m.delivery) + '</td><td>' + pillFor(D.mouldStatus(m)) + '</td><td class="small muted">' + esc(userName(m.updatedBy)) + '</td><td><button class="btn btn-sm" data-lifecycle="' + m.id + '">Lifecycle</button></td></tr>';
      }).join('') +
      '</tbody></table>' + (list.length ? '' : '<p class="muted mt">No moulds match this filter.</p>') + '</div>';
    $('#mouldFilter', c).addEventListener('change', function (e) { state.mouldFilter = e.target.value; render(); });
    $('[data-act="new-mould"]', c).addEventListener('click', function () { go('newmould'); });
    $$('[data-mould-row]', c).forEach(function (r) { r.addEventListener('click', function () { go('jobcard', r.getAttribute('data-mould-row')); }); });
    $$('[data-lifecycle]', c).forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); go('lifecycle', b.getAttribute('data-lifecycle')); }); });
  }

  /* ---------- New Mould ---------- */
  function field(label, name, value, type, required) {
    return '<div class="field"><label>' + label + (required ? ' *' : '') + '</label><input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(value || '') + '"' + (required ? ' required' : '') + '></div>';
  }
  function renderNewMould(c) {
    var today = D.todayIso();
    var maxNo = 2412;
    state.data.moulds.forEach(function (mm) { var n = parseInt(String(mm.no).replace(/\D/g, ''), 10); if (n > maxNo) maxNo = n; });
    var nextNo = 'M-' + (maxNo + 1);
    var pm = D.firstActiveWithRole(state.data.users, 'Project Manager');
    var dm = D.firstActiveWithRole(state.data.users, 'Designer Manager');
    var pl = D.firstActiveWithRole(state.data.users, 'Planning Manager');
    c.innerHTML =
      '<h1 class="page">New Mould (PO)</h1><div class="sub">Creating a mould auto-creates all 17 stages and the standard parts template. It appears on every PC within seconds.</div>' +
      '<form id="newMouldForm" class="card"><div class="form-grid">' +
      field('Mould No.', 'no', nextNo, 'text', true) + field('Customer', 'customer', '', 'text', true) +
      field('Part Name', 'part', 'Auto Component', 'text') + field('PO No.', 'poNo', '', 'text') +
      field('PO Date', 'poDate', today, 'date', true) + field('Delivery Date', 'delivery', D.addDays(today, 45), 'date', true) +
      field('Cavities', 'cavities', '2', 'number') + field('Material', 'material', 'P20 (1.2311)', 'text') +
      field('Mould Size', 'size', '450 × 400 × 520 mm', 'text') + field('Mould Type', 'mouldType', 'Injection Mould (Auto Component)', 'text') +
      field('Project Manager', 'pm', pm ? pm.name : '', 'text') + field('Design Lead', 'designLead', dm ? dm.name : '', 'text') +
      field('Production Lead', 'prodLead', pl ? pl.name : '', 'text') +
      '</div><div class="toolbar mt"><button type="submit" class="btn btn-primary">Create Mould</button><button type="button" class="btn" data-act="cancel">Cancel</button></div></form>';
    $('[data-act="cancel"]', c).addEventListener('click', function () { go('moulds'); });
    $('#newMouldForm', c).addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var no = String(fd.get('no')).trim();
      if (mouldByNo(no)) { toast('Mould ' + no + ' already exists. Use a different mould number.'); return; }
      var mould = D.makeMould({
        no: no, customer: String(fd.get('customer')).trim(), part: String(fd.get('part')).trim(),
        poNo: String(fd.get('poNo')).trim(), poDate: String(fd.get('poDate')), delivery: String(fd.get('delivery')),
        cavities: Number(fd.get('cavities')) || 1, material: String(fd.get('material')).trim(),
        size: String(fd.get('size')).trim(), mouldType: String(fd.get('mouldType')).trim(),
        pm: String(fd.get('pm')).trim(), designLead: String(fd.get('designLead')).trim(), prodLead: String(fd.get('prodLead')).trim(),
        doneThrough: 1, currentProgress: 20
      });
      mould.stages[0].status = 'Done'; mould.stages[0].actual = mould.poDate; mould.stages[0].progress = 100;
      mould.stages[1].status = 'In Progress'; mould.stages[1].progress = 20;
      state.data.moulds.unshift(mould);
      addHistory(mould, 'Mould created by ' + state.currentUser.name);
      notify(approverNotifyIds(pm ? pm.id : null), 'New mould ' + no + ' created for ' + mould.customer + '.', no);
      save().then(function () { toast('Mould ' + no + ' created with 17 stages.'); go('jobcard', mould.id); });
    });
  }

  /* ---------- Job Card ---------- */
  function operatorUsers() {
    return state.data.users.filter(function (u) {
      return u.active !== false && ['VMC Machine Operator', 'EDM Machine Operator', 'Fitting'].indexOf(u.role) >= 0;
    });
  }
  function renderJobCard(c) {
    var m = selectedMould();
    if (!m) { c.innerHTML = '<p class="muted">No moulds yet. Create one from New Mould (PO).</p>'; return; }
    var st = D.mouldStatus(m);
    var daysLeft = D.daysBetween(D.todayIso(), m.delivery);
    var prog = D.mouldProgress(m);
    var ops = operatorUsers();

    var summary = D.SUMMARY_STAGES.map(function (s, i) {
      var info = D.summaryStageStatus(m, i);
      var cls = info.status === 'Completed' ? 'done' : (info.status === 'In Progress' ? 'active' : '');
      return '<div class="sum-stage ' + cls + '"><div class="s-num">' + (info.status === 'Completed' ? '✓' : (i + 1)) + '</div>' +
        '<div class="s-name">' + esc(s.name) + '</div>' +
        '<div class="s-date">Plan: ' + fmtDate(info.plan) + '<br>Actual: ' + (info.actual ? fmtDate(info.actual) : '—') + '</div>' +
        '<div style="margin-top:4px">' + pillFor(info.status) + '</div></div>';
    }).join('');

    var partRows = m.parts.map(function (p, i) {
      var ppct = p.planHrs ? Math.min(100, Math.round((p.actualHrs / p.planHrs) * 100)) : 0;
      var statuses = ['In Queue', 'Queued', 'In Progress', 'Completed'];
      var opOptions = ops.map(function (u) { return '<option value="' + u.id + '"' + (u.id === p.operatorId ? ' selected' : '') + '>' + esc(u.name) + '</option>'; }).join('');
      return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.operation) + '</td><td>' + esc(p.machine) + '</td>' +
        '<td><select class="inline-sel" data-part-operator="' + i + '">' + opOptions + '</select></td>' +
        '<td><select class="inline-sel" data-part-status="' + i + '">' + statuses.map(function (s) { return '<option' + (s === p.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td>' +
        '<td>' + p.planHrs.toFixed(1) + ' / <input class="inline-num" type="number" step="0.1" min="0" value="' + p.actualHrs + '" data-part-hrs="' + i + '"> ' + progressBar(ppct, ppct >= 100 ? 'green' : '') + '<span class="small muted">' + ppct + '%</span></td></tr>';
    }).join('');

    c.innerHTML =
      '<div class="sub" style="margin-bottom:6px">Moulds &gt; ' + esc(m.no) + ' &gt; Mould Job Card &nbsp;•&nbsp; Last updated by ' + esc(userName(m.updatedBy)) + '</div>' +
      '<div class="card mb"><div class="header-strip">' +
        '<div><div class="muted small">Mould Job Card</div><div class="h-big">' + esc(m.no) + '</div></div>' +
        '<div class="h-item"><span>Customer</span><b>' + esc(m.customer) + '</b></div>' +
        '<div class="h-item"><span>PO Date</span><b>' + fmtDate(m.poDate) + '</b></div>' +
        '<div class="h-item"><span>Delivery Date</span><b>' + fmtDate(m.delivery) + ' (' + (daysLeft >= 0 ? daysLeft + ' Days Left' : Math.abs(daysLeft) + ' Days Overdue') + ')</b></div>' +
        '<div class="h-item"><span>Overall Status</span><b>' + pillFor(st) + '</b></div>' +
        '<span style="flex:1"></span>' +
        '<button class="btn" data-act="lifecycle">Lifecycle (17 Stages)</button>' +
        '<button class="btn" data-act="print">Print Job Card</button>' +
        '<button class="btn btn-primary" data-act="pdf">Export PDF</button>' +
      '</div>' +
      '<div class="tabs"><button class="tab active">Overview</button><button class="tab" data-act="lifecycle">Parts &amp; Operations</button><button class="tab" data-act="lifecycle">Documents</button><button class="tab" data-act="history">History / Log</button></div>' +
      '<h3>Mould Progress — Manufacturing Lifecycle <span class="muted small">Overall: ' + prog + '%</span></h3>' + progressBar(prog, st === 'Delayed' ? 'red' : '') +
      '<div class="summary-strip">' + summary + '</div></div>' +

      '<div class="grid" style="grid-template-columns:1.7fr 1fr;align-items:start">' +
      '<div class="card"><h3>Mould Parts — Current Status</h3>' +
        '<table><thead><tr><th>#</th><th>Part</th><th>Current Operation</th><th>Machine</th><th>Operator</th><th>Status</th><th>Hours (Plan / Actual)</th></tr></thead><tbody>' + partRows + '</tbody></table>' +
        '<div class="toolbar mt"><button class="btn btn-primary" data-act="save-parts">Save Part Updates</button><span class="muted small">Marking a part Completed notifies Planning Manager + Project Manager + Owner.</span></div>' +
        '<h3 class="mt">Remarks &amp; Photos</h3>' +
        (m.remarks.length ? m.remarks.map(function (r) { return '<div class="doc-item"><div><b>' + esc(r.by) + '</b> <span class="muted small">' + esc(r.date) + '</span><div>' + esc(r.text) + '</div></div></div>'; }).join('') : '<p class="muted">No remarks yet.</p>') +
        '<form id="remarkForm" class="toolbar mt"><input name="text" placeholder="Add a remark..." style="flex:1" required><button class="btn btn-primary" type="submit">Add Remark</button></form>' +
      '</div>' +
      '<div><div class="card mb"><h3>Attached Files (' + m.files.length + ')</h3>' +
        (m.files.length ? m.files.map(function (f) {
          return '<div class="doc-item"><div><b>' + esc(f.name) + '</b><div class="muted small">' + esc(f.type) + (f.size ? ' • ' + esc(f.size) : '') + (f.storedName ? ' • stored on server' : '') + '</div></div>' +
            (f.storedName ? '<button class="btn btn-sm" data-download="' + esc(f.storedName) + '" data-name="' + esc(f.name) + '">Download</button>' : pillFor(f.version || 'v1')) + '</div>';
        }).join('') : '<p class="muted">No files attached yet.</p>') +
        '<form id="fileForm" class="mt"><div class="form-grid" style="grid-template-columns:1fr 1fr">' +
          '<div class="field"><label>Upload file (optional)</label><input name="file" type="file"></div>' +
          '<div class="field"><label>File name</label><input name="name" placeholder="M-2401_Drawing.pdf"></div>' +
          '<div class="field"><label>Type</label><select name="type"><option>2D</option><option>3D</option><option>BOM</option><option>Photo</option><option>Document</option></select></div>' +
          '<div class="field"><label>Version</label><input name="version" value="v1"></div>' +
        '</div><button class="btn btn-primary mt" type="submit">Add File</button><div class="muted small mt">Uploaded files are stored on the server and downloadable from every PC.</div></form>' +
      '</div>' +
      '<div class="card"><h3>Mould Details</h3><dl class="kv">' +
        '<dt>Part</dt><dd>' + esc(m.part) + '</dd><dt>Cavities</dt><dd>' + m.cavities + '</dd>' +
        '<dt>Material</dt><dd>' + esc(m.material) + '</dd><dt>Mould Size</dt><dd>' + esc(m.size) + '</dd>' +
        '<dt>Mould Type</dt><dd>' + esc(m.mouldType) + '</dd><dt>PO No.</dt><dd>' + esc(m.poNo) + '</dd>' +
        '<dt>Project Manager</dt><dd>' + esc(m.pm) + '</dd><dt>Design Lead</dt><dd>' + esc(m.designLead) + '</dd>' +
        '<dt>Production Lead</dt><dd>' + esc(m.prodLead) + '</dd></dl></div></div></div>' +
      '<div class="card mt" id="historyCard"><h3>History / Log</h3>' +
        (m.history.length ? m.history.map(function (h) { return '<div class="doc-item"><div>' + esc(h.text) + '<div class="muted small">' + esc(h.date) + ' • ' + esc(h.by) + '</div></div></div>'; }).join('') : '<p class="muted">No history yet.</p>') +
      '</div>';

    $$('[data-act="lifecycle"]', c).forEach(function (b) { b.addEventListener('click', function () { go('lifecycle', m.id); }); });
    $('[data-act="history"]', c).addEventListener('click', function () { $('#historyCard', c).scrollIntoView({ behavior: 'smooth' }); });
    $('[data-act="save-parts"]', c).addEventListener('click', function () {
      var newlyCompleted = [];
      $$('[data-part-status]', c).forEach(function (s) {
        var i = Number(s.getAttribute('data-part-status'));
        if (s.value === 'Completed' && m.parts[i].status !== 'Completed') newlyCompleted.push(m.parts[i].name);
        m.parts[i].status = s.value;
      });
      $$('[data-part-hrs]', c).forEach(function (s) { m.parts[Number(s.getAttribute('data-part-hrs'))].actualHrs = Math.max(0, Number(s.value) || 0); });
      $$('[data-part-operator]', c).forEach(function (s) {
        var i = Number(s.getAttribute('data-part-operator'));
        m.parts[i].operatorId = s.value;
        m.parts[i].operator = userName(s.value);
      });
      addHistory(m, 'Part status/hours updated by ' + state.currentUser.name + (newlyCompleted.length ? ' (Completed: ' + newlyCompleted.join(', ') + ')' : ''));
      if (newlyCompleted.length) {
        var plan = D.firstActiveWithRole(state.data.users, 'Planning Manager');
        notify(approverNotifyIds(plan ? plan.id : null),
          state.currentUser.name + ' marked part(s) Completed on ' + m.no + ': ' + newlyCompleted.join(', ') + '.', m.no);
      }
      save().then(function () { toast('Part updates saved and synced.'); render(); });
    });
    $('#remarkForm', c).addEventListener('submit', function (e) {
      e.preventDefault();
      var text = String(new FormData(e.target).get('text')).trim();
      if (!text) return;
      m.remarks.unshift({ date: D.todayIso() + ' ' + new Date().toTimeString().slice(0, 5), by: state.currentUser.name, text: text });
      addHistory(m, 'Remark added: ' + text);
      save().then(function () { render(); });
    });
    $('#fileForm', c).addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var fileInput = e.target.querySelector('input[type="file"]');
      var file = fileInput && fileInput.files && fileInput.files[0];
      var name = String(fd.get('name') || '').trim() || (file ? file.name : '');
      if (!name) { toast('Choose a file or enter a file name.'); return; }
      var record = { name: name, type: String(fd.get('type')), version: String(fd.get('version')).trim() || 'v1', size: file ? Math.round(file.size / 1024) + ' KB' : '' };
      var finish = function () {
        m.files.unshift(record);
        addHistory(m, 'File added: ' + name + ' (' + record.type + ' ' + record.version + ')');
        save().then(function () { toast('File added.'); render(); });
      };
      if (file) {
        api('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream' } })
          .then(function (r) { record.storedName = r.storedName; finish(); })
          .catch(function () { toast('Upload failed — server not reachable. File record not added.'); });
      } else finish();
    });
    $$('[data-download]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        api('/api/files/' + encodeURIComponent(b.getAttribute('data-download')), { raw: true }).then(function (res) {
          return res.blob();
        }).then(function (blob) {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = b.getAttribute('data-name');
          a.click();
          URL.revokeObjectURL(a.href);
        }).catch(function () { toast('Download failed — server not reachable.'); });
      });
    });
    $('[data-act="print"]', c).addEventListener('click', function () { printJobCard(m); });
    $('[data-act="pdf"]', c).addEventListener('click', function () { exportPdf(m); });
  }

  function jobCardPrintHtml(m) {
    return '<div class="print-head"><h1>' + esc(state.data.settings.companyName) + '</h1><div>MouldTrack — Mould Job Card</div></div>' +
      '<h2>Mould ' + esc(m.no) + ' — ' + esc(m.customer) + '</h2>' +
      '<table><tr><th>Part</th><td>' + esc(m.part) + '</td><th>PO No.</th><td>' + esc(m.poNo) + '</td></tr>' +
      '<tr><th>PO Date</th><td>' + fmtDate(m.poDate) + '</td><th>Delivery</th><td>' + fmtDate(m.delivery) + '</td></tr>' +
      '<tr><th>Material</th><td>' + esc(m.material) + '</td><th>Progress</th><td>' + D.mouldProgress(m) + '% (' + esc(D.mouldStatus(m)) + ')</td></tr></table>' +
      '<h2>Stages (17)</h2><table><tr><th>#</th><th>Stage</th><th>Status</th><th>Planned</th><th>Actual</th><th>Approved By</th></tr>' +
      m.stages.map(function (s, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(s.name) + '</td><td>' + esc(s.status) + '</td><td>' + fmtDate(s.planned) + '</td><td>' + fmtDate(s.actual) + '</td><td>' + esc(s.approvedBy || '—') + '</td></tr>'; }).join('') + '</table>' +
      '<h2>Parts</h2><table><tr><th>Part</th><th>Operation</th><th>Machine</th><th>Operator</th><th>Status</th><th>Hours Plan/Actual</th></tr>' +
      m.parts.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.operation) + '</td><td>' + esc(p.machine) + '</td><td>' + esc(p.operator) + '</td><td>' + esc(p.status) + '</td><td>' + p.planHrs + ' / ' + p.actualHrs + '</td></tr>'; }).join('') + '</table>' +
      '<p style="margin-top:14px;font-size:11px;color:#555">Printed from MouldTrack • ' + esc(state.data.settings.companyName) + ' • ' + fmtDate(D.todayIso()) + ' • Printed by ' + esc(state.currentUser.name) + '</p>';
  }
  function printJobCard(m) {
    $('#printArea').innerHTML = jobCardPrintHtml(m);
    if (window.mouldtrack && window.mouldtrack.printCurrent) window.mouldtrack.printCurrent();
    else window.print();
  }
  function exportPdf(m) {
    $('#printArea').innerHTML = jobCardPrintHtml(m);
    if (window.mouldtrack && window.mouldtrack.exportPdf) {
      window.mouldtrack.exportPdf().then(function (r) {
        if (r && r.ok) toast('PDF saved: ' + r.filePath);
        else if (r && r.canceled) toast('PDF export cancelled.');
        else toast('PDF export failed. Use Print Job Card and choose Save as PDF.');
      });
    } else { toast('Opening print dialog — choose Save as PDF.'); window.print(); }
  }

  /* ---------- Lifecycle ---------- */
  function stageApprove(m, sel) {
    sel.status = 'Done'; sel.progress = 100; sel.actual = D.todayIso();
    sel.approvedBy = state.currentUser.name; sel.approvedDate = D.todayIso();
    sel.substeps.forEach(function (s) { s.done = true; });
    var next = m.stages[sel.idx + 1];
    if (next && next.status === 'Pending') { next.status = 'In Progress'; next.progress = 10; state.selectedStageIdx = next.idx; }
    addHistory(m, 'Stage approved: ' + sel.name + ' by ' + state.currentUser.name);
    if (sel.submittedById) notify([sel.submittedById], 'Your stage "' + sel.name + '" on ' + m.no + ' was APPROVED by ' + state.currentUser.name + '.', m.no);
  }
  function stageReject(m, sel) {
    sel.status = 'Rejected'; sel.progress = Math.min(sel.progress, 50);
    state.data.tasks.unshift({
      id: D.uid('task'), title: 'Correction: ' + m.no + ' — ' + sel.name + ' rejected, rework required',
      mouldNo: m.no, assignedById: state.currentUser.id, assignedToId: sel.submittedById || state.currentUser.id,
      assignedByRole: state.currentUser.role, assignedToRole: sel.ownerRole,
      status: 'To Do', priority: 'High', due: D.addDays(D.todayIso(), 2), created: D.todayIso(),
      note: 'Created automatically on stage rejection.', updatedAt: Date.now(), updatedBy: state.currentUser.id
    });
    addHistory(m, 'Stage rejected: ' + sel.name + ' by ' + state.currentUser.name + '. Correction task created.');
    if (sel.submittedById) notify([sel.submittedById], 'Your stage "' + sel.name + '" on ' + m.no + ' was REJECTED by ' + state.currentUser.name + '. A correction task was created for you.', m.no);
  }

  function renderLifecycle(c) {
    var m = selectedMould();
    if (!m) { c.innerHTML = '<p class="muted">No moulds yet.</p>'; return; }
    var selIdx = Math.min(state.selectedStageIdx, m.stages.length - 1);
    var sel = m.stages[selIdx];
    var prog = D.mouldProgress(m);
    var doneParts = m.parts.filter(function (p) { return p.status === 'Completed'; }).length;
    var canApprove = D.canApproveStageUser(state.data.users, state.currentUser, sel);
    var roles = state.data.settings.roles || D.SEED_ROLES;
    var canEditStageRoles = D.isOwner(state.currentUser) || state.currentUser.role === 'Project Manager';

    var chev = m.stages.map(function (s, i) {
      var cls = s.status === 'Done' ? 'done' : (i === selIdx ? 'active' : '');
      return '<div class="chev ' + cls + '">' + esc(s.name.replace(' (Outsourced)', '')) + '</div>';
    }).join('');
    var stageRows = m.stages.map(function (s, i) {
      return '<tr class="stage-row' + (i === selIdx ? ' selected' : '') + '" data-stage-row="' + i + '"><td>' + (i + 1) + '</td><td><b>' + esc(s.name) + '</b></td><td>' + pillFor(s.status) + '</td><td>' + fmtDate(s.planned) + '</td><td>' + fmtDate(s.actual) + '</td></tr>';
    }).join('');

    var approvalBtns = '';
    if (sel.status === 'Pending' || sel.status === 'Rejected') {
      approvalBtns = '<button class="btn btn-primary btn-sm" data-act="start-stage">Start Stage</button>';
    } else if (sel.status === 'In Progress') {
      approvalBtns = '<button class="btn btn-primary btn-sm" data-act="request-approval">Mark Done — Request Approval</button>';
    } else if (sel.status === 'Submitted') {
      approvalBtns = '<button class="btn btn-green btn-sm" data-act="approve-stage"' + (canApprove ? '' : ' disabled') + '>Approve</button> ' +
        '<button class="btn btn-danger btn-sm" data-act="reject-stage"' + (canApprove ? '' : ' disabled') + '>Reject</button>' +
        (canApprove ? '' : '<div class="muted small mt">Waiting for approver: ' + esc(userName(sel.approverUserId)) + ' (' + esc(sel.approverRole) + ').</div>');
    } else if (sel.status === 'Done') {
      approvalBtns = '<span class="pill pill-green">Approved by ' + esc(sel.approvedBy || '—') + ' • ' + fmtDate(sel.approvedDate) + '</span>';
    }

    var htPanel = '';
    if (sel.name.indexOf('Heat Treatment') === 0) {
      htPanel = '<h3 class="mt">Outsourcing Details</h3><dl class="kv">' +
        '<dt>Process</dt><dd>Hardening + Tempering</dd><dt>Hardness</dt><dd>48 – 52 HRC</dd>' +
        '<dt>Vendor</dt><dd>Star Heat Treat Pvt. Ltd. (Sample)</dd><dt>Outsource PO</dt><dd>PO/HT/1187</dd>' +
        '<dt>Status</dt><dd>' + (sel.status === 'Done' ? 'Returned &amp; Inspected' : 'In Process at Vendor') + '</dd></dl>' +
        '<table class="mt"><thead><tr><th>Part</th><th>Material</th><th>Qty</th><th>HT Status</th><th>Expected Return</th></tr></thead><tbody>' +
        '<tr><td>Core</td><td>P20</td><td>1</td><td>' + pillFor(sel.status === 'Done' ? 'Done' : 'In Progress') + '</td><td>' + fmtDate(sel.planned) + '</td></tr>' +
        '<tr><td>Cavity</td><td>P20</td><td>1</td><td>' + pillFor(sel.status === 'Done' ? 'Done' : 'In Progress') + '</td><td>' + fmtDate(sel.planned) + '</td></tr>' +
        '<tr><td>Core Insert 1</td><td>P20</td><td>2</td><td>' + pillFor(sel.status === 'Done' ? 'Done' : 'In Progress') + '</td><td>' + fmtDate(sel.planned) + '</td></tr>' +
        '</tbody></table>';
    }

    c.innerHTML =
      '<div class="sub" style="margin-bottom:6px">Moulds / ' + esc(m.no) + ' &nbsp;•&nbsp; Last updated by ' + esc(userName(m.updatedBy)) + '</div>' +
      '<h1 class="page">Mould Lifecycle – ' + esc(m.no) + ' ' + pillFor('In Progress').replace('In Progress', 'Active') + '</h1>' +
      '<div class="sub">Customer: ' + esc(m.customer) + ' &nbsp;|&nbsp; PO No: ' + esc(m.poNo) + ' &nbsp;|&nbsp; PO Date: ' + fmtDate(m.poDate) + ' &nbsp;|&nbsp; Mould Type: ' + esc(m.mouldType) + '</div>' +
      '<div class="toolbar"><label>Mould <select id="lcMouldSelect">' + state.data.moulds.map(function (x) { return '<option value="' + x.id + '"' + (x.id === m.id ? ' selected' : '') + '>' + esc(x.no) + ' — ' + esc(x.customer) + '</option>'; }).join('') + '</select></label>' +
      '<span class="spacer"></span><button class="btn" data-act="jobcard">Job Card</button><button class="btn" data-act="print">Print Job Card</button><button class="btn btn-primary" data-act="pdf">Export PDF</button></div>' +
      '<div class="grid grid-kpi">' +
        '<div class="kpi-card"><div class="k-label">Overall Progress</div><div class="k-value">' + prog + '%</div>' + progressBar(prog) + '<div class="small muted mt">Planned Delivery: ' + fmtDate(m.delivery) + '</div></div>' +
        '<div class="kpi-card"><div class="k-label">Total Parts</div><div class="k-value">' + m.parts.length + '</div><div class="small muted">Template parts tracked</div></div>' +
        '<div class="kpi-card kpi-green"><div class="k-label">Parts Completed</div><div class="k-value">' + doneParts + '</div></div>' +
        '<div class="kpi-card"><div class="k-label">Responsible</div><div class="small" style="margin-top:6px">Project Manager: <b>' + esc(m.pm) + '</b><br>Design Lead: <b>' + esc(m.designLead) + '</b><br>Production Lead: <b>' + esc(m.prodLead) + '</b></div></div>' +
      '</div>' +
      '<div class="card mb"><h3>Manufacturing Process Flow (End-to-End Mould Lifecycle)</h3><div class="chevron">' + chev + '</div></div>' +
      '<div class="lifecycle-grid">' +
      '<div class="card"><h3>Stage / Process (17)</h3><table><thead><tr><th>#</th><th>Stage</th><th>Status</th><th>Planned</th><th>Actual</th></tr></thead><tbody>' + stageRows + '</tbody></table></div>' +
      '<div class="card"><h3>' + esc(sel.name) + ' ' + pillFor(sel.status) + '</h3>' +
        '<dl class="kv"><dt>Owner Role</dt><dd>' + esc(sel.ownerRole) + '</dd>' +
        '<dt>Approver</dt><dd>' + (sel.approverUserId ? esc(userName(sel.approverUserId)) + ' (' + esc(sel.approverRole) + ')' : esc(sel.approverRole) + ' (set on submit)') + '</dd>' +
        '<dt>Submitted By</dt><dd>' + (sel.submittedById ? esc(userName(sel.submittedById)) : '—') + '</dd>' +
        '<dt>Planned</dt><dd>' + fmtDate(sel.planned) + '</dd><dt>Actual</dt><dd>' + fmtDate(sel.actual) + '</dd>' +
        '<dt>Stage Progress</dt><dd>' + sel.progress + '%</dd></dl>' +
        (canEditStageRoles ? '<div class="form-grid mt" style="grid-template-columns:1fr 1fr"><div class="field"><label>Owner Role (editable)</label><select data-stage-owner>' + roles.map(function (r) { return '<option' + (r === sel.ownerRole ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Approver Role (editable)</label><select data-stage-approver>' + roles.map(function (r) { return '<option' + (r === sel.approverRole ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></div></div>' : '') +
        '<div class="toolbar mt"><input type="range" min="0" max="100" value="' + sel.progress + '" data-stage-progress style="flex:1"><span class="small muted">Stage progress %</span></div>' +
        '<h3 class="mt">Sub-steps</h3>' +
        sel.substeps.map(function (ss, i) { return '<label class="substep"><input type="checkbox" data-substep="' + i + '"' + (ss.done ? ' checked' : '') + '> ' + esc(ss.label) + '</label>'; }).join('') +
        htPanel +
        '<h3 class="mt">Stage Documents</h3>' +
        (sel.docs.length ? sel.docs.map(function (d) { return '<div class="doc-item"><div><b>' + esc(d.name) + '</b><div class="muted small">' + esc(d.type) + '</div></div>' + pillFor(d.version || 'v1') + '</div>'; }).join('') : '<p class="muted">No documents for this stage yet.</p>') +
        '<form id="stageDocForm" class="toolbar mt"><input name="name" placeholder="Document name (e.g. HT_Specification.pdf)" style="flex:1" required><button class="btn btn-primary btn-sm" type="submit">+ Add</button></form>' +
      '</div>' +
      '<div><div class="card mb"><h3>QR Tracking</h3><div class="qr-box"><canvas id="qrCanvas" width="150" height="150"></canvas>' +
        '<div class="small mt"><b>Mould:</b> ' + esc(m.no) + '<br><b>Stage:</b> ' + esc(sel.name) + '<br><b>Company:</b> ' + esc(state.data.settings.companyName) + '</div>' +
        '<button class="btn btn-sm mt" data-act="print">Print QR / Job Card</button></div></div>' +
      '<div class="card"><h3>Approval Checkpoint</h3><dl class="kv">' +
        '<dt>Stage Approval</dt><dd>' + pillFor(sel.status === 'Done' ? 'Done' : (sel.status === 'Submitted' ? 'Submitted' : 'Pending')) + '</dd>' +
        '<dt>Approved By</dt><dd>' + esc(sel.approvedBy || '—') + '</dd><dt>Approval Date</dt><dd>' + fmtDate(sel.approvedDate) + '</dd></dl>' +
        '<div class="row-actions mt">' + approvalBtns + '</div>' +
        '<div class="muted small mt">Flow: Start Stage → Mark Done (Request Approval) → your manager approves. The Owner sees every submission in notifications within seconds.</div></div></div>' +
      '</div>';

    drawQr('MOULDTRACK|' + state.data.settings.companyName + '|' + m.no + '|' + sel.name + '|' + m.customer);
    $('#lcMouldSelect', c).addEventListener('change', function (e) { state.selectedMouldId = e.target.value; state.selectedStageIdx = D.currentStage(selectedMould()).idx; render(); });
    $$('[data-stage-row]', c).forEach(function (r) { r.addEventListener('click', function () { state.selectedStageIdx = Number(r.getAttribute('data-stage-row')); render(); }); });
    $('[data-act="jobcard"]', c).addEventListener('click', function () { go('jobcard', m.id); });
    $$('[data-act="print"]', c).forEach(function (b) { b.addEventListener('click', function () { printJobCard(m); }); });
    $('[data-act="pdf"]', c).addEventListener('click', function () { exportPdf(m); });
    var ownerSel = $('[data-stage-owner]', c);
    if (ownerSel) ownerSel.addEventListener('change', function () { sel.ownerRole = ownerSel.value; save().then(render); });
    var apprSel = $('[data-stage-approver]', c);
    if (apprSel) apprSel.addEventListener('change', function () { sel.approverRole = apprSel.value; save().then(render); });
    var progInput = $('[data-stage-progress]', c);
    if (progInput) progInput.addEventListener('change', function () {
      sel.progress = Number(progInput.value);
      if (sel.status === 'Pending' && sel.progress > 0) sel.status = 'In Progress';
      save().then(render);
    });
    $$('[data-substep]', c).forEach(function (cb) {
      cb.addEventListener('change', function () {
        sel.substeps[Number(cb.getAttribute('data-substep'))].done = cb.checked;
        var doneCount = sel.substeps.filter(function (s) { return s.done; }).length;
        sel.progress = Math.round((doneCount / sel.substeps.length) * 100);
        if (sel.status === 'Pending') sel.status = 'In Progress';
        save().then(render);
      });
    });
    $('#stageDocForm', c).addEventListener('submit', function (e) {
      e.preventDefault();
      var name = String(new FormData(e.target).get('name')).trim();
      if (!name) return;
      sel.docs.unshift({ name: name, type: 'Document', version: 'v1' });
      addHistory(m, 'Stage document added (' + sel.name + '): ' + name);
      save().then(render);
    });
    var startBtn = $('[data-act="start-stage"]', c);
    if (startBtn) startBtn.addEventListener('click', function () {
      sel.status = 'In Progress'; if (!sel.progress) sel.progress = 10;
      addHistory(m, 'Stage started: ' + sel.name + ' by ' + state.currentUser.name);
      save().then(function () { toast(sel.name + ' started.'); render(); });
    });
    var reqBtn = $('[data-act="request-approval"]', c);
    if (reqBtn) reqBtn.addEventListener('click', function () {
      sel.status = 'Submitted'; sel.progress = Math.max(sel.progress, 90);
      sel.submittedById = state.currentUser.id;
      sel.approverUserId = D.approverForSubmit(state.data.users, state.currentUser.id, sel);
      addHistory(m, state.currentUser.name + ' marked ' + sel.name + ' Done — approval requested from ' + userName(sel.approverUserId));
      notify(approverNotifyIds(sel.approverUserId),
        state.currentUser.name + ' marked "' + sel.name + '" Done on ' + m.no + ' — approval requested.', m.no);
      save().then(function () { toast('Submitted. ' + userName(sel.approverUserId) + ' and Owner notified.'); render(); });
    });
    var apprBtn = $('[data-act="approve-stage"]', c);
    if (apprBtn) apprBtn.addEventListener('click', function () {
      stageApprove(m, sel);
      save().then(function () { toast(sel.name + ' approved. Next stage started.'); render(); });
    });
    var rejBtn = $('[data-act="reject-stage"]', c);
    if (rejBtn) rejBtn.addEventListener('click', function () {
      stageReject(m, sel);
      save().then(function () { toast('Stage rejected. Correction task created.'); render(); });
    });
  }

  function drawQr(text) {
    var canvas = document.getElementById('qrCanvas');
    if (!canvas) return;
    if (window.QRCode && window.QRCode.toCanvas) {
      window.QRCode.toCanvas(canvas, text, { width: 150, margin: 1 }, function () {});
      return;
    }
    var ctx = canvas.getContext('2d');
    var n = 25, cell = 150 / n, hash = 0, i, x, y;
    for (i = 0; i < text.length; i++) hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 150, 150);
    ctx.fillStyle = '#111';
    function finder(fx, fy) {
      ctx.fillRect(fx * cell, fy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#fff'; ctx.fillRect((fx + 1) * cell, (fy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#111'; ctx.fillRect((fx + 2) * cell, (fy + 2) * cell, 3 * cell, 3 * cell);
    }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      hash = (hash * 1103515245 + 12345) & 0x7fffffff;
      if (hash % 3 === 0) ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
  }

  /* ---------- Machine Loading ---------- */
  var MOULD_COLORS = ['#c9ecd6', '#cfe4fb', '#fdf1d7', '#e8defc', '#fde8e5', '#d8f3f0', '#ffe9c9', '#e3efff'];
  function mouldColor(no) {
    var n = parseInt(String(no).replace(/\D/g, ''), 10) || 0;
    return MOULD_COLORS[n % MOULD_COLORS.length];
  }
  function activeMachines() {
    return state.data.settings.machines.filter(function (m) { return m.active !== false; });
  }
  function renderMachines(c) {
    var machines = activeMachines();
    var today = D.todayIso();
    var weekStart = D.weekStartIso(today);
    var dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var todayIdx = D.daysBetween(weekStart, today);
    var jobs = state.data.jobs;
    var running = machines.filter(function (mc) { return jobs.some(function (j) { return j.machine === mc.name && j.status === 'In Progress'; }); }).length;
    var util = D.machineUtilization(state.data).filter(function (u) { return machines.some(function (m) { return m.name === u.name; }); });
    var avgUtil = util.length ? Math.round(util.reduce(function (a, u) { return a + u.pct; }, 0) / util.length) : 0;
    var summary = { 'In Progress': 0, 'Planned': 0, 'Completed': 0, 'Delayed': 0 };
    jobs.forEach(function (j) { if (summary[j.status] !== undefined) summary[j.status]++; });

    var grid = '<div class="machine-grid"><div class="mg-head">Machine</div>' + dayNames.map(function (d, i) {
      return '<div class="mg-head' + (i === todayIdx ? ' today' : '') + '">' + d + '<br>' + fmtDate(D.addDays(weekStart, i)).slice(0, 6) + (i === todayIdx ? '<br>Today' : '') + '</div>';
    }).join('');
    machines.forEach(function (mc) {
      grid += '<div class="mg-machine">' + esc(mc.name) + '<small>' + esc(mc.type) + '</small></div>';
      for (var day = 0; day < 7; day++) {
        var cellJobs = jobs.filter(function (j) { return j.machine === mc.name && j.day === day; });
        grid += '<div class="mg-cell">' + cellJobs.map(function (j) {
          var cls = j.status === 'Delayed' ? 'job-block job-delayed' : 'job-block';
          var icon = j.status === 'Completed' ? '✓ ' : (j.status === 'Delayed' ? '⚠ ' : '');
          return '<div class="' + cls + '" style="background:' + mouldColor(j.mouldNo) + '">' + icon + esc(j.mouldNo) + ' ' + esc(j.part) + '<small>(' + esc(j.operation) + (j.status === 'Delayed' ? ') – Delayed' : ')') + ' • ' + j.estHrs + ' hrs</small></div>';
        }).join('') + '</div>';
      }
    });
    grid += '</div>';

    var queueRows = state.data.queue.map(function (q, i) {
      return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(q.mouldNo) + ' — ' + esc(q.part) + '</b><div class="small" style="color:var(--green)">(CAM Ready ✓)</div></td><td>' + esc(q.operation) + '</td><td>' + esc(q.machine) + '</td><td>' + q.estHrs.toFixed(1) + '</td>' +
        '<td><button class="btn btn-sm btn-primary" data-queue-load="' + q.id + '">Load</button></td></tr>';
    }).join('');
    var legendMoulds = [];
    jobs.forEach(function (j) { if (legendMoulds.indexOf(j.mouldNo) < 0) legendMoulds.push(j.mouldNo); });

    c.innerHTML =
      '<h1 class="page">Machine Loading &amp; Production Schedule</h1><div class="sub">Plan, allocate and monitor machining jobs across all machines. Week of ' + fmtDate(weekStart) + ' – ' + fmtDate(D.addDays(weekStart, 6)) + '.</div>' +
      '<div class="grid grid-kpi">' +
        '<div class="kpi-card"><div class="k-label">Total Machines</div><div class="k-value">' + machines.length + '</div></div>' +
        '<div class="kpi-card kpi-green"><div class="k-label">Running</div><div class="k-value">' + running + '</div></div>' +
        '<div class="kpi-card"><div class="k-label">Planned Jobs</div><div class="k-value">' + jobs.length + '</div></div>' +
        '<div class="kpi-card kpi-blue"><div class="k-label">Machine Utilization</div><div class="k-value">' + avgUtil + '%</div></div>' +
      '</div>' +
      '<div class="grid" style="grid-template-columns:2.6fr 1fr;align-items:start"><div>' + grid +
      '<div class="grid grid-3 mt"><div class="card"><h3>Machine Utilization (This Week)</h3>' +
        util.map(function (u) { return '<div class="util-row"><span>' + esc(u.name) + '</span>' + progressBar(u.pct) + '<b>' + u.pct + '%</b></div>'; }).join('') +
      '</div><div class="card"><h3>Job Summary (This Week)</h3><div class="grid" style="grid-template-columns:1fr 1fr;text-align:center">' +
        '<div><div style="font-size:26px;font-weight:800;color:var(--blue-d)">' + summary['In Progress'] + '</div><div class="small muted">In Progress</div></div>' +
        '<div><div style="font-size:26px;font-weight:800">' + summary['Planned'] + '</div><div class="small muted">Planned</div></div>' +
        '<div><div style="font-size:26px;font-weight:800;color:var(--green)">' + summary['Completed'] + '</div><div class="small muted">Completed</div></div>' +
        '<div><div style="font-size:26px;font-weight:800;color:var(--red)">' + summary['Delayed'] + '</div><div class="small muted">Delayed</div></div>' +
      '</div></div><div class="card"><h3>Legend</h3>' +
        legendMoulds.map(function (no) { var m = mouldByNo(no); return '<div class="small" style="padding:2px 0"><span class="legend-dot" style="background:' + mouldColor(no) + '"></span>' + esc(no) + (m ? ' (' + esc(m.customer) + ')' : '') + '</div>'; }).join('') +
        '<div class="small mt">✓ Completed &nbsp; ⚠ Delayed</div></div></div></div>' +
      '<div class="card"><h3>Queue — Waiting for Machine (' + state.data.queue.length + ')</h3>' +
        '<table><thead><tr><th>#</th><th>Part / Mould</th><th>Operation</th><th>Req. Machine</th><th>Est. Hrs</th><th></th></tr></thead><tbody>' + queueRows + '</tbody></table>' +
        '<p class="muted small mt">Only CAM Ready jobs can be loaded. Click Load to schedule the job tomorrow on a matching machine.</p></div></div>';

    $$('[data-queue-load]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var qid = b.getAttribute('data-queue-load');
        var q = state.data.queue.filter(function (x) { return x.id === qid; })[0];
        if (!q) return;
        var match = machines.filter(function (mc) { return mc.name === q.machine || mc.type === q.machine || mc.name.indexOf(q.machine) === 0; })[0];
        var targetMachine = match ? match.name : machines[0].name;
        state.data.jobs.push({
          id: D.uid('job'), machine: targetMachine, mouldNo: q.mouldNo, part: q.part,
          operation: q.operation, day: Math.min(6, todayIdx + 1), span: 1, status: 'Planned', estHrs: q.estHrs, weekStart: weekStart,
          updatedAt: Date.now(), updatedBy: state.currentUser.id
        });
        state.data.queue = state.data.queue.filter(function (x) { return x.id !== qid; });
        var m = mouldByNo(q.mouldNo);
        if (m) addHistory(m, 'Machine job loaded from queue: ' + q.part + ' on ' + targetMachine);
        save().then(function () { toast('Job loaded on ' + targetMachine + '.'); render(); });
      });
    });
  }

  /* ---------- Tasks ---------- */
  function taskRow(t, mode) {
    var actions = '';
    if (mode === 'mine') {
      if (t.status === 'To Do') actions = '<button class="btn btn-sm btn-primary" data-task-start="' + t.id + '">Start</button>';
      else if (t.status === 'In Progress') actions = '<button class="btn btn-sm btn-primary" data-task-submit="' + t.id + '">Mark Done — Submit</button>';
      else if (t.status === 'Submitted') actions = '<span class="muted small">Waiting for ' + esc(userName(t.assignedById)) + '</span>';
      else if (t.status === 'Done') actions = pillFor('Completed');
    } else if (mode === 'approve') {
      actions = '<button class="btn btn-sm btn-green" data-task-approve="' + t.id + '">Approve</button> <button class="btn btn-sm btn-danger" data-task-reject="' + t.id + '">Reject</button>';
    }
    return '<tr><td><b>' + esc(t.title) + '</b>' + (t.note ? '<div class="muted small">' + esc(t.note) + '</div>' : '') + '</td>' +
      '<td>' + esc(t.mouldNo || '—') + '</td><td>' + esc(userName(t.assignedById)) + ' → ' + esc(userName(t.assignedToId)) + '</td>' +
      '<td>' + fmtDate(t.due) + '</td><td>' + pillFor(t.priority) + '</td>' +
      '<td>' + pillFor(t.status === 'Done' ? 'Completed' : t.status) + '</td><td><div class="row-actions">' + actions + '</div></td></tr>';
  }
  function bindTaskActions(c) {
    function find(id) { return state.data.tasks.filter(function (t) { return t.id === id; })[0]; }
    $$('[data-task-start]', c).forEach(function (b) { b.addEventListener('click', function () { var t = find(b.getAttribute('data-task-start')); t.status = 'In Progress'; save().then(render); }); });
    $$('[data-task-submit]', c).forEach(function (b) { b.addEventListener('click', function () {
      var t = find(b.getAttribute('data-task-submit'));
      t.status = 'Submitted';
      notify(approverNotifyIds(t.assignedById), state.currentUser.name + ' marked task Done: "' + t.title + '" — approval requested.', t.mouldNo);
      save().then(function () { toast('Submitted. ' + userName(t.assignedById) + ' and Owner notified.'); render(); });
    }); });
    $$('[data-task-approve]', c).forEach(function (b) { b.addEventListener('click', function () {
      var t = find(b.getAttribute('data-task-approve'));
      t.status = 'Done';
      notify([t.assignedToId], 'Your task "' + t.title + '" was APPROVED by ' + state.currentUser.name + '.', t.mouldNo);
      var m = mouldByNo(t.mouldNo); if (m) addHistory(m, 'Task approved: ' + t.title);
      save().then(function () { toast('Task approved.'); render(); });
    }); });
    $$('[data-task-reject]', c).forEach(function (b) { b.addEventListener('click', function () {
      var t = find(b.getAttribute('data-task-reject'));
      t.status = 'In Progress'; t.note = 'Rejected by ' + state.currentUser.name + ' — please rework and resubmit.';
      notify([t.assignedToId], 'Your task "' + t.title + '" was sent back for rework by ' + state.currentUser.name + '.', t.mouldNo);
      save().then(function () { toast('Task sent back for rework.'); render(); });
    }); });
  }
  function renderTasks(c) {
    var me = state.currentUser;
    var assignable = D.descendants(state.data.users, me.id).filter(function (u) { return u.active !== false; });
    var mine = state.data.tasks.filter(function (t) { return t.assignedToId === me.id; });
    var given = state.data.tasks.filter(function (t) { return t.assignedById === me.id; });
    c.innerHTML =
      '<h1 class="page">My Tasks</h1><div class="sub">Logged in as <b>' + esc(me.name) + '</b> (' + esc(me.role) + '). You can assign tasks only downward in your hierarchy: Owner → Project Manager → Planning / Designer Manager → Designers / Programmers / Operators.</div>' +
      '<div class="card mb"><h3>Create Task</h3>' +
      (assignable.length ?
        '<form id="taskForm"><div class="form-grid">' +
        '<div class="field"><label>Task Title *</label><input name="title" placeholder="e.g. M-2401 2D drawing revision" required></div>' +
        '<div class="field"><label>Mould</label><select name="mouldNo">' + state.data.moulds.map(function (m) { return '<option>' + esc(m.no) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Assign To (below you)</label><select name="assignedToId">' + assignable.map(function (u) { return '<option value="' + u.id + '">' + esc(u.name) + ' — ' + esc(u.role) + (u.specialization ? ' (' + esc(u.specialization) + ')' : '') + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Due Date</label><input name="due" type="date" value="' + D.addDays(D.todayIso(), 2) + '"></div>' +
        '<div class="field"><label>Priority</label><select name="priority"><option>Normal</option><option>High</option></select></div>' +
        '<div class="field"><label>Note</label><input name="note" placeholder="Optional note"></div>' +
        '</div><button class="btn btn-primary mt" type="submit">Assign Task</button></form>' :
        '<p class="muted">No team members report to you, so there is nobody below you to assign to.</p>') +
      '</div>' +
      '<div class="card mb"><h3>Tasks Assigned To Me (' + mine.length + ')</h3>' +
        (mine.length ? '<table><thead><tr><th>Task</th><th>Mould</th><th>From → To</th><th>Due</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead><tbody>' + mine.map(function (t) { return taskRow(t, 'mine'); }).join('') + '</tbody></table>' : '<p class="muted">No tasks assigned to you.</p>') +
      '</div>' +
      '<div class="card"><h3>Tasks I Assigned (' + given.length + ')</h3>' +
        (given.length ? '<table><thead><tr><th>Task</th><th>Mould</th><th>From → To</th><th>Due</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead><tbody>' + given.map(function (t) { return taskRow(t, t.status === 'Submitted' ? 'approve' : 'view'); }).join('') + '</tbody></table>' : '<p class="muted">You have not assigned any tasks.</p>') +
      '</div>';
    var form = $('#taskForm', c);
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var toId = String(fd.get('assignedToId'));
      if (!D.canAssignTo(state.data.users, me.id, toId)) { toast('You can assign only downward in the hierarchy.'); return; }
      var toUser = D.userById(state.data.users, toId);
      var t = {
        id: D.uid('task'), title: String(fd.get('title')).trim(), mouldNo: String(fd.get('mouldNo')),
        assignedById: me.id, assignedToId: toId, assignedByRole: me.role, assignedToRole: toUser.role,
        status: 'To Do', priority: String(fd.get('priority')), due: String(fd.get('due')), created: D.todayIso(),
        note: String(fd.get('note') || '').trim(), updatedAt: Date.now(), updatedBy: me.id
      };
      state.data.tasks.unshift(t);
      notify([toId], me.name + ' assigned you a task: "' + t.title + '" (due ' + fmtDate(t.due) + ').', t.mouldNo);
      var m = mouldByNo(t.mouldNo);
      if (m) addHistory(m, 'Task assigned by ' + me.name + ' to ' + toUser.name + ': ' + t.title);
      save().then(function () { toast('Task assigned to ' + toUser.name + '.'); render(); });
    });
    bindTaskActions(c);
  }

  /* ---------- Approvals ---------- */
  function renderApprovals(c) {
    var me = state.currentUser;
    var taskApprovals = state.data.tasks.filter(function (t) { return t.status === 'Submitted' && (t.assignedById === me.id || D.isOwner(me)); });
    var stageApprovals = [];
    state.data.moulds.forEach(function (m) {
      m.stages.forEach(function (s) { if (s.status === 'Submitted' && D.canApproveStageUser(state.data.users, me, s)) stageApprovals.push({ mould: m, stage: s }); });
    });
    c.innerHTML =
      '<h1 class="page">Approvals Inbox</h1><div class="sub">Everything waiting for approval from <b>' + esc(me.name) + '</b> (' + esc(me.role) + '). New submissions appear here within seconds.</div>' +
      '<div class="card mb"><h3>Stage Approvals (' + stageApprovals.length + ')</h3>' +
      (stageApprovals.length ? '<table><thead><tr><th>Mould</th><th>Stage</th><th>Submitted By</th><th>Planned</th><th>Action</th></tr></thead><tbody>' +
        stageApprovals.map(function (x) {
          return '<tr><td class="mould-no">' + esc(x.mould.no) + '</td><td>' + esc(x.stage.name) + '</td><td>' + esc(userName(x.stage.submittedById)) + '</td><td>' + fmtDate(x.stage.planned) + '</td>' +
            '<td><div class="row-actions"><button class="btn btn-sm" data-open-stage="' + x.mould.id + ':' + x.stage.idx + '">Open</button>' +
            '<button class="btn btn-sm btn-green" data-stage-approve="' + x.mould.id + ':' + x.stage.idx + '">Approve</button>' +
            '<button class="btn btn-sm btn-danger" data-stage-reject="' + x.mould.id + ':' + x.stage.idx + '">Reject</button></div></td></tr>';
        }).join('') + '</tbody></table>' : '<p class="muted">No stage approvals waiting. Stages appear here after a team member marks a stage Done.</p>') +
      '</div>' +
      '<div class="card"><h3>Task Approvals (' + taskApprovals.length + ')</h3>' +
      (taskApprovals.length ? '<table><thead><tr><th>Task</th><th>Mould</th><th>From → To</th><th>Due</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead><tbody>' + taskApprovals.map(function (t) { return taskRow(t, 'approve'); }).join('') + '</tbody></table>' : '<p class="muted">No task approvals waiting for you.</p>') +
      '</div>';
    function parseRef(ref) { var p = ref.split(':'); var mould = mouldById(p[0]); return { mould: mould, stage: mould.stages[Number(p[1])] }; }
    $$('[data-open-stage]', c).forEach(function (b) { b.addEventListener('click', function () { var r = parseRef(b.getAttribute('data-open-stage')); state.selectedStageIdx = r.stage.idx; go('lifecycle', r.mould.id); }); });
    $$('[data-stage-approve]', c).forEach(function (b) { b.addEventListener('click', function () {
      var r = parseRef(b.getAttribute('data-stage-approve'));
      stageApprove(r.mould, r.stage);
      save().then(function () { toast(r.stage.name + ' approved.'); render(); });
    }); });
    $$('[data-stage-reject]', c).forEach(function (b) { b.addEventListener('click', function () {
      var r = parseRef(b.getAttribute('data-stage-reject'));
      stageReject(r.mould, r.stage);
      save().then(function () { toast('Stage rejected. Correction task created.'); render(); });
    }); });
    bindTaskActions(c);
  }

  /* ---------- Users (fully editable hierarchy) ---------- */
  function renderUsers(c) {
    var me = state.currentUser;
    var isOwner = D.isOwner(me);
    var roles = state.data.settings.roles || D.SEED_ROLES;
    var users = state.data.users;
    function managerOptions(selectedId, selfId) {
      var opts = '<option value="">— Top (no manager) —</option>';
      users.filter(function (u) { return u.id !== selfId; }).forEach(function (u) {
        opts += '<option value="' + u.id + '"' + (u.id === selectedId ? ' selected' : '') + '>' + esc(u.name) + ' (' + esc(u.role) + ')</option>';
      });
      return opts;
    }
    var rows = users.map(function (u) {
      var dis = isOwner ? '' : ' disabled';
      return '<tr class="user-row" data-user-row="' + u.id + '">' +
        '<td><input type="text" data-u-name value="' + esc(u.name) + '"' + dis + '><div class="muted small">login: ' + esc(u.username || u.id) + '</div></td>' +
        '<td><select data-u-role' + dis + '>' + roles.map(function (r) { return '<option' + (r === u.role ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></td>' +
        '<td><select data-u-manager' + dis + '>' + managerOptions(u.reportsTo, u.id) + '</select></td>' +
        '<td><input type="text" data-u-spec value="' + esc(u.specialization || '') + '" placeholder="2D / 3D"' + dis + '></td>' +
        '<td><input type="text" data-u-pin placeholder="New PIN"' + dis + '></td>' +
        '<td><label class="small"><input type="checkbox" data-u-active' + (u.active !== false ? ' checked' : '') + dis + '> Active</label></td>' +
        '<td>' + (isOwner ? '<button class="btn btn-sm btn-primary" data-u-save="' + u.id + '">Save</button>' : pillFor(u.active !== false ? 'Completed' : 'Pending').replace('Completed', 'Active').replace('Pending', 'Inactive')) + '</td></tr>';
    }).join('');

    c.innerHTML =
      '<h1 class="page">Users &amp; Hierarchy</h1><div class="sub">Max Solid team: ' + users.filter(function (u) { return u.active !== false; }).length + ' active accounts. Roles, counts, and reporting lines are fully editable — nothing is hardcoded. ' + (isOwner ? 'As Owner you can edit everything.' : 'Only the Owner can edit users; you can change your own PIN below.') + '</div>' +
      '<div class="card mb"><h3>Team (' + users.length + ' accounts)</h3>' +
      '<table><thead><tr><th>Name</th><th>Role</th><th>Reports To</th><th>Specialization</th><th>Reset PIN</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (isOwner ?
        '<div class="grid" style="grid-template-columns:1fr 1fr;align-items:start">' +
        '<div class="card"><h3>Add User</h3><form id="addUserForm"><div class="form-grid" style="grid-template-columns:1fr 1fr">' +
          '<div class="field"><label>Name *</label><input name="name" placeholder="e.g. Ramesh Kumar" required></div>' +
          '<div class="field"><label>Login ID *</label><input name="username" placeholder="e.g. ramesh-1" required></div>' +
          '<div class="field"><label>Role</label><select name="role">' + roles.map(function (r) { return '<option>' + esc(r) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>Reports To</label><select name="reportsTo">' + managerOptions('', '') + '</select></div>' +
          '<div class="field"><label>Specialization</label><input name="specialization" placeholder="2D / 3D / VMC..."></div>' +
          '<div class="field"><label>PIN *</label><input name="pin" placeholder="4+ digits" required></div>' +
        '</div><button class="btn btn-primary mt" type="submit">Add User</button></form></div>' +
        '<div class="card"><h3>Roles</h3><p class="small muted">Current roles: ' + roles.map(esc).join(' • ') + '</p>' +
        '<form id="addRoleForm" class="toolbar mt"><input name="role" placeholder="New role name" required style="flex:1"><button class="btn btn-primary" type="submit">Add Role</button></form></div></div>' :
        '<div class="card"><h3>Change My PIN</h3><form id="myPinForm" class="toolbar"><input name="pin" placeholder="New PIN (4+ characters)" required><button class="btn btn-primary" type="submit">Change PIN</button></form></div>');

    if (isOwner) {
      $$('[data-u-save]', c).forEach(function (b) {
        b.addEventListener('click', function () {
          var row = b.closest('[data-user-row]');
          var u = D.userById(users, b.getAttribute('data-u-save'));
          u.name = row.querySelector('[data-u-name]').value.trim() || u.name;
          u.role = row.querySelector('[data-u-role]').value;
          u.reportsTo = row.querySelector('[data-u-manager]').value || null;
          u.specialization = row.querySelector('[data-u-spec]').value.trim();
          u.active = row.querySelector('[data-u-active]').checked;
          var newPin = row.querySelector('[data-u-pin]').value.trim();
          if (newPin) u.newPin = newPin;
          save().then(function () { toast('User ' + u.name + ' saved.'); render(); });
        });
      });
      $('#addUserForm', c).addEventListener('submit', function (e) {
        e.preventDefault();
        var fd = new FormData(e.target);
        var username = String(fd.get('username')).trim().toLowerCase().replace(/\s+/g, '-');
        if (users.some(function (u) { return u.id === username || u.username === username; })) { toast('Login ID already exists.'); return; }
        users.push({
          id: username, username: username, name: String(fd.get('name')).trim(),
          role: String(fd.get('role')), pin: String(fd.get('pin')).trim(),
          reportsTo: String(fd.get('reportsTo')) || null, specialization: String(fd.get('specialization') || '').trim(),
          active: true, updatedAt: Date.now(), updatedBy: me.id
        });
        save().then(function () { toast('User added.'); render(); });
      });
      $('#addRoleForm', c).addEventListener('submit', function (e) {
        e.preventDefault();
        var role = String(new FormData(e.target).get('role')).trim();
        if (role && roles.indexOf(role) < 0) { state.data.settings.roles.push(role); save().then(render); }
      });
    } else {
      var pinForm = $('#myPinForm', c);
      if (pinForm) pinForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var pin = String(new FormData(e.target).get('pin')).trim();
        api('/api/users/me/pin', { method: 'POST', body: { pin: pin } })
          .then(function () { toast('Your PIN was changed.'); })
          .catch(function (err) { toast('PIN change failed: ' + err.message); });
      });
    }
  }

  /* ---------- Reports ---------- */
  function renderReports(c) {
    var today = D.todayIso();
    var rows = state.data.moulds.map(function (m) {
      var cur = D.currentStage(m);
      var overdue = cur.status !== 'Done' && cur.planned < today ? D.daysBetween(cur.planned, today) : 0;
      return '<tr><td class="mould-no">' + esc(m.no) + '</td><td>' + esc(m.customer) + '</td><td>' + esc(cur.name) + '</td><td>' + fmtDate(cur.planned) + '</td><td>' + (overdue ? '<span class="pill pill-red">' + overdue + ' days</span>' : '<span class="pill pill-green">On plan</span>') + '</td><td>' + D.mouldProgress(m) + '%</td><td>' + pillFor(D.mouldStatus(m)) + '</td><td class="small muted">' + esc(userName(m.updatedBy)) + '</td></tr>';
    }).join('');
    var util = D.machineUtilization(state.data).filter(function (u) { return activeMachines().some(function (m) { return m.name === u.name; }); });
    c.innerHTML =
      '<h1 class="page">Reports</h1><div class="sub">Delay report and machine utilization, calculated from live synced data.</div>' +
      '<div class="card mb"><h3>Delay Report — Current Stage vs Plan</h3><table><thead><tr><th>Mould</th><th>Customer</th><th>Current Stage</th><th>Stage Planned</th><th>Overdue</th><th>Progress</th><th>Status</th><th>Last Updated By</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="card"><h3>Machine Utilization (This Week)</h3>' + util.map(function (u) { return '<div class="util-row"><span>' + esc(u.name) + '</span>' + progressBar(u.pct) + '<b>' + u.pct + '%</b></div>'; }).join('') + '</div>';
  }

  /* ---------- Settings ---------- */
  function renderSettings(c) {
    var s = state.data.settings;
    var me = state.currentUser;
    var isOwner = D.isOwner(me);
    var isServerPc = state.settings.mode === 'server';
    c.innerHTML =
      '<h1 class="page">Settings / Master Data</h1><div class="sub">Company branding, machines, server connection, and backups.</div>' +
      '<div class="grid" style="grid-template-columns:1fr 1fr;align-items:start">' +
      '<div><div class="card mb"><h3>Company</h3><form id="companyForm"><div class="field mb"><label>Company Name</label><input name="companyName" value="' + esc(s.companyName) + '" required></div>' +
      '<div class="field mb"><label>Tagline</label><input name="companyTagline" value="' + esc(s.companyTagline) + '"></div>' +
      '<button class="btn btn-primary" type="submit">Save Company Details</button></form></div>' +
      '<div class="card"><h3>Server &amp; Sync</h3><div class="server-box">' +
        '<div>Mode: <b>' + (isServerPc ? 'This PC is the Server' : 'Client (connects to server)') + '</b></div>' +
        '<div class="mt">Server URL: <code>' + esc(serverUrl()) + '</code></div>' +
        '<div class="mt" id="serverStatusBox">Checking server status…</div>' +
        '<div class="mt">Sync: <b>' + (state.online ? 'Connected (rev ' + state.rev + ')' : 'Offline') + '</b>' + (state.lastSyncAt ? ' • Last sync ' + state.lastSyncAt : '') + '</div>' +
      '</div>' +
      '<form id="serverUrlForm" class="mt"><div class="field mb"><label>Server URL (cloud https://… or LAN http://192.168.x.x:4310)</label><input name="serverUrl" value="' + esc(serverUrl()) + '"></div>' +
      '<div class="row-actions"><button class="btn btn-primary" type="submit">Save &amp; Reconnect</button><button class="btn" type="button" data-act="test-conn">Test Connection</button></div></form>' +
      '<div class="mt">' +
        '<label class="substep"><input type="checkbox" data-set-servermode' + (isServerPc ? ' checked' : '') + '> <b>Server Mode ON</b> — this PC hosts the database for all PCs</label>' +
        '<label class="substep"><input type="checkbox" data-set-autostart' + (state.settings.autoStart ? ' checked' : '') + '> Start MouldTrack automatically when Windows starts (recommended on the server PC)</label>' +
        '<label class="substep"><input type="checkbox" data-set-tray' + (state.settings.minimizeToTray !== false ? ' checked' : '') + '> Minimize to tray — keep server running in background when window is closed</label>' +
      '</div>' +
      '<div class="muted small mt">On the server PC, allow MouldTrack through Windows Firewall when Windows asks. Other PCs connect using this PC\'s LAN IP shown above, e.g. <code>http://192.168.1.50:4310</code>. For home access, install Tailscale on the server PC and home PC and use the Tailscale IP — the server PC must stay ON. See the test guide.</div>' +
      '</div></div>' +
      '<div><div class="card mb"><h3>Machines (' + s.machines.length + ')</h3>' +
      s.machines.map(function (mc, i) {
        return '<div class="doc-item"><div style="flex:1"><input type="text" value="' + esc(mc.name) + '" data-machine-name="' + i + '" style="width:45%;padding:5px;border:1px solid var(--line);border-radius:6px"> ' +
          '<input type="text" value="' + esc(mc.type) + '" data-machine-type="' + i + '" style="width:30%;padding:5px;border:1px solid var(--line);border-radius:6px"> ' +
          '<label class="small"><input type="checkbox" data-machine-active="' + i + '"' + (mc.active !== false ? ' checked' : '') + '> Active</label></div>' +
          '<button class="btn btn-sm" data-machine-save="' + i + '">Save</button></div>';
      }).join('') +
      '<form id="machineForm" class="mt"><div class="form-grid" style="grid-template-columns:1fr 1fr"><div class="field"><label>Machine Name</label><input name="name" placeholder="VMC-5" required></div><div class="field"><label>Type</label><input name="type" placeholder="VMC" required></div></div>' +
      '<button class="btn btn-primary mt" type="submit">Add Machine</button></form></div>' +
      '<div class="card"><h3>Backup &amp; Cloud Migration</h3>' +
      '<p class="small muted">Export Backup downloads one zip with the full database + uploaded files. Use it for safety backups and later to move from this PC to the cloud server: export here → import on the cloud server → change the Server URL on each PC. ' + (isOwner ? '' : '<b>Only the Owner can export/import backups.</b>') + '</p>' +
      '<div class="row-actions mt"><button class="btn btn-primary" data-act="export-backup"' + (isOwner ? '' : ' disabled') + '>Export Backup (.zip)</button>' +
      '<label class="btn' + (isOwner ? '' : '" style="opacity:.45;pointer-events:none') + '">Import Backup<input type="file" accept=".zip" data-import-backup style="display:none"' + (isOwner ? '' : ' disabled') + '></label></div>' +
      '<h3 class="mt">Sample Data</h3><p class="muted small">Moulds M-2401…M-2412, their jobs, tasks and notifications are sample data. <b>Remove Sample Moulds</b> deletes only those demo records on the server for all PCs and keeps your users, machines and settings — use it after the sync test to start clean with real moulds. <b>Reset Sample Data</b> restores the demo set (Owner only). An auto-backup is saved before removal.</p>' +
      '<div class="row-actions mt"><button class="btn btn-primary" data-act="remove-sample"' + (isOwner ? '' : ' disabled') + '>Remove Sample Moulds — Start Clean</button>' +
      '<button class="btn btn-danger" data-act="reset-data"' + (isOwner ? '' : ' disabled') + '>Reset Sample Data</button></div></div></div></div>' +
      '<div class="card mt"><h3>About This Build</h3><p class="small">MouldTrack v1.0.6 for <b>' + esc(s.companyName) + '</b>. Server: ' + (isServerPc ? 'this PC (Server Mode)' : esc(serverUrl())) + '. All PCs sync through the server every few seconds; approvals and notifications are live. The server also keeps a daily auto-backup (last 7) in its backups folder — still Export Backup regularly to a pen drive or Drive.</p></div>';

    $('#companyForm', c).addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      s.companyName = String(fd.get('companyName')).trim();
      s.companyTagline = String(fd.get('companyTagline')).trim();
      save().then(function () { toast('Company details saved and synced.'); render(); });
    });
    $('#machineForm', c).addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      s.machines.push({ name: String(fd.get('name')).trim(), type: String(fd.get('type')).trim(), active: true });
      save().then(function () { toast('Machine added.'); render(); });
    });
    $$('[data-machine-save]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.getAttribute('data-machine-save'));
        s.machines[i].name = $('[data-machine-name="' + i + '"]', c).value.trim();
        s.machines[i].type = $('[data-machine-type="' + i + '"]', c).value.trim();
        s.machines[i].active = $('[data-machine-active="' + i + '"]', c).checked;
        save().then(function () { toast('Machine saved.'); render(); });
      });
    });
    $('#serverUrlForm', c).addEventListener('submit', function (e) {
      e.preventDefault();
      state.settings.serverUrl = normalizeServerUrl(new FormData(e.target).get('serverUrl'));
      state.settings.mode = state.settings.serverUrl.indexOf('localhost') >= 0 && state.settings.mode === 'server' ? 'server' : 'client';
      persistSettings();
      toast('Server URL saved. Reconnecting…');
      setTimeout(function () { location.reload(); }, 600);
    });
    $('[data-act="test-conn"]', c).addEventListener('click', function () {
      api('/api/health').then(function (r) { toast('Connected: ' + r.name + ' v' + r.version + ' (rev ' + r.rev + ')'); })
        .catch(function () { toast('Cannot reach server at ' + serverUrl()); });
    });
    $('[data-set-servermode]', c).addEventListener('change', function (e) {
      var on = e.target.checked;
      state.settings.mode = on ? 'server' : 'client';
      if (on) state.settings.serverUrl = 'http://localhost:4310';
      persistSettings();
      if (window.mouldtrack && window.mouldtrack.serverStart) {
        (on ? window.mouldtrack.serverStart() : window.mouldtrack.serverStop()).then(function () {
          toast(on ? 'Server Mode ON. Other PCs can now connect to this PC.' : 'Server Mode OFF.');
          setTimeout(function () { location.reload(); }, 700);
        });
      }
    });
    $('[data-set-autostart]', c).addEventListener('change', function (e) {
      state.settings.autoStart = e.target.checked; persistSettings();
      toast(e.target.checked ? 'MouldTrack will start with Windows.' : 'Auto-start off.');
    });
    $('[data-set-tray]', c).addEventListener('change', function (e) {
      state.settings.minimizeToTray = e.target.checked; persistSettings();
      toast(e.target.checked ? 'Closing the window will keep the server running in the tray.' : 'Tray mode off.');
    });
    if (window.mouldtrack && window.mouldtrack.serverStatus) {
      window.mouldtrack.serverStatus().then(function (st) {
        var box = $('#serverStatusBox', c);
        if (!box) return;
        box.innerHTML = st.running
          ? 'Local server: <b>RUNNING</b> on port ' + st.port + (st.lanIps && st.lanIps.length ? '<br><b>Factory PCs connect to:</b> <code>http://' + st.lanIps[0] + ':' + st.port + '</code>' + (st.lanIps.length > 1 ? '<br><span class="muted">Other addresses on this PC (Tailscale / virtual adapters — not for factory PCs): ' + st.lanIps.slice(1).map(function (ip) { return '<code>http://' + ip + ':' + st.port + '</code>'; }).join(' ') + '</span>' : '') : '')
          : 'Local server: <b>OFF</b> (this PC is a client)';
      }).catch(function () {});
    } else {
      var box2 = $('#serverStatusBox', c);
      if (box2) box2.textContent = 'Server status available in the Windows app.';
    }
    $('[data-act="export-backup"]', c).addEventListener('click', function () {
      api('/api/backup', { raw: true }).then(function (res) { return res.blob(); }).then(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'MouldTrack-Backup-' + D.todayIso() + '.zip';
        a.click();
        URL.revokeObjectURL(a.href);
        toast('Backup downloaded. Keep it safe — it contains the full database.');
      }).catch(function (err) { toast('Backup failed: ' + err.message); });
    });
    var importInput = $('[data-import-backup]', c);
    if (importInput) importInput.addEventListener('change', function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      if (!confirm('Import this backup? It REPLACES the current server database for all PCs.')) return;
      api('/api/backup/import', { method: 'POST', body: file, headers: { 'Content-Type': 'application/zip' } }).then(function (r) {
        state.data = r.data; state.rev = r.rev; state.lastSynced = deepCopy(r.data);
        refreshCurrentUser();
        toast('Backup imported. All PCs will sync to it.');
        render();
      }).catch(function (err) { toast('Import failed: ' + err.message); });
    });
    $('[data-act="remove-sample"]', c).addEventListener('click', function () {
      if (!confirm('Remove the 12 sample moulds (M-2401…M-2412) and their jobs/tasks from the SERVER for all PCs?\n\nYour users, machines and settings are kept. Real moulds you created are kept. An auto-backup is saved on the server first.')) return;
      api('/api/sample/remove', { method: 'POST', body: {} }).then(function (r) {
        state.data = r.data; state.rev = r.rev; state.lastSynced = deepCopy(r.data);
        state.selectedMouldId = state.data.moulds[0] ? state.data.moulds[0].id : null;
        refreshCurrentUser();
        var rm = r.removed || {};
        toast('Sample data removed: ' + (rm.moulds || 0) + ' moulds, ' + (rm.jobs || 0) + ' jobs, ' + (rm.tasks || 0) + ' tasks. Ready for real moulds.');
        render();
      }).catch(function (err) { toast('Remove failed: ' + err.message); });
    });
    $('[data-act="reset-data"]', c).addEventListener('click', function () {
      if (!confirm('Reset the SERVER database to the original sample set? This affects all PCs and removes test changes.')) return;
      api('/api/reset', { method: 'POST', body: { data: D.seedData() } }).then(function (r) {
        state.data = r.data; state.rev = r.rev; state.lastSynced = deepCopy(r.data);
        state.selectedMouldId = state.data.moulds[0].id;
        refreshCurrentUser();
        toast('Sample data restored on the server.');
        render();
      }).catch(function (err) { toast('Reset failed: ' + err.message); });
    });
  }

  /* ---------- notifications panel ---------- */
  function renderNotifPanel() {
    var panel = $('#notifPanel');
    var mine = (state.data.notifications || []).filter(function (n) { return n.toUserIds.indexOf(state.currentUser.id) >= 0; }).slice(0, 30);
    panel.innerHTML = '<h3 style="font-size:14px;margin-bottom:8px">Notifications</h3>' +
      (mine.length ? mine.map(function (n) {
        var unread = !(n.readBy && n.readBy[state.currentUser.id]);
        return '<div class="notif-item' + (unread ? ' unread' : '') + '" data-notif="' + n.id + '">' + esc(n.text) + '<div class="n-time">' + esc(n.ts) + (n.mouldNo ? ' • ' + esc(n.mouldNo) : '') + '</div></div>';
      }).join('') : '<p class="muted small">No notifications yet. Submissions and approvals will appear here.</p>');
    $$('[data-notif]', panel).forEach(function (el) {
      el.addEventListener('click', function () {
        var n = state.data.notifications.filter(function (x) { return x.id === el.getAttribute('data-notif'); })[0];
        if (n) {
          n.readBy = n.readBy || {};
          n.readBy[state.currentUser.id] = true;
          save().then(function () { renderChrome(); renderNotifPanel(); });
          if (n.mouldNo && mouldByNo(n.mouldNo)) { panel.classList.add('hidden'); go('lifecycle', mouldByNo(n.mouldNo).id); }
        }
      });
    });
  }

  /* ---------- setup & login ---------- */
  function showSetup(errorMsg) {
    var root = $('#setupRoot');
    root.classList.remove('hidden');
    $('#appRoot').classList.add('hidden');
    var currentUrl = state.settings.serverUrl || 'http://localhost:4310';
    root.innerHTML =
      '<div class="setup-card"><div class="brand-line">MOULDTRACK</div><h1>Welcome to MouldTrack</h1>' +
      '<p class="muted">Mould Manufacturing Management for <b>Max Solid</b>. First, tell this PC how it connects to the server.</p>' +
      (errorMsg ? '<div class="setup-error">' + esc(errorMsg) + '</div>' : '') +
      '<div class="setup-option" data-setup="server"><b>This PC is the Server</b><div class="muted small">For now, this PC hosts the database. Other factory PCs and home PCs connect to it. Keep this PC ON while the team works.</div></div>' +
      '<div class="setup-option" data-setup="lan"><b>Connect to Server PC (Factory LAN)</b><div class="muted small">Enter the server PC address shown in its Settings, e.g. http://192.168.1.50:4310</div></div>' +
      '<div class="setup-option" data-setup="cloud"><b>Connect to Cloud Server</b><div class="muted small">For the future Oracle cloud server, e.g. https://mouldtrack.maxsolid.example — works from factory and home.</div></div>' +
      '<div class="field mt"><label>Server URL</label><input id="setupUrl" value="' + esc(currentUrl) + '"></div>' +
      '<button class="btn btn-primary mt" id="setupContinue" style="width:100%">Continue</button>' +
      '<p class="muted small mt">Single-PC testing: choose "This PC is the Server" — everything runs on this computer.</p></div>';
    var chosen = state.settings.mode === 'server' ? 'server' : 'lan';
    function mark() {
      $$('[data-setup]', root).forEach(function (el) { el.classList.toggle('selected', el.getAttribute('data-setup') === chosen); });
    }
    mark();
    $$('[data-setup]', root).forEach(function (el) {
      el.addEventListener('click', function () {
        chosen = el.getAttribute('data-setup');
        var urlInput = $('#setupUrl', root);
        if (chosen === 'server') urlInput.value = 'http://localhost:4310';
        else if (chosen === 'cloud') urlInput.value = 'https://mouldtrack.maxsolid.example';
        else if (urlInput.value.indexOf('localhost') >= 0 || urlInput.value.indexOf('example') >= 0) urlInput.value = 'http://192.168.1.50:4310';
        mark();
      });
    });
    $('#setupContinue', root).addEventListener('click', function () {
      state.settings.mode = chosen === 'server' ? 'server' : 'client';
      state.settings.serverUrl = normalizeServerUrl($('#setupUrl', root).value);
      persistSettings();
      var start = (chosen === 'server' && window.mouldtrack && window.mouldtrack.serverStart)
        ? window.mouldtrack.serverStart() : Promise.resolve();
      start.then(function () { connectAndLogin(); }).catch(function () { connectAndLogin(); });
    });
  }

  function showLogin(errorMsg) {
    var root = $('#setupRoot');
    root.classList.remove('hidden');
    $('#appRoot').classList.add('hidden');
    root.innerHTML =
      '<div class="setup-card"><div class="brand-line">MOULDTRACK • MAX SOLID</div><h1>Login</h1>' +
      '<p class="muted">Server: <code>' + esc(serverUrl()) + '</code></p>' +
      (errorMsg ? '<div class="setup-error">' + esc(errorMsg) + '</div>' : '') +
      '<div class="field mt"><label>Select User</label><select id="loginUser"><option>Loading users…</option></select></div>' +
      '<div class="field mt"><label>PIN</label><input id="loginPin" type="password" inputmode="numeric" placeholder="Enter PIN"></div>' +
      '<button class="btn btn-primary mt" id="loginBtn" style="width:100%">Login</button>' +
      '<div class="row-actions mt"><button class="btn btn-sm" id="changeServer">Change Server</button></div>' +
      '<p class="muted small mt">First time? Owner login: <b>Owner-1</b>, PIN <b>1001</b>. All 20 seed logins are in the test guide. Change PINs after first login (Users screen).</p></div>';
    api('/api/users/public').then(function (r) {
      var sel = $('#loginUser', root);
      sel.innerHTML = r.users.map(function (u) {
        return '<option value="' + u.id + '">' + esc(u.name) + ' — ' + esc(u.role) + (u.specialization ? ' (' + esc(u.specialization) + ')' : '') + '</option>';
      }).join('');
      if (state.settings.userId) sel.value = state.settings.userId;
    }).catch(function () {
      showSetup('Server not reachable at ' + serverUrl() + '. Check the server PC is ON and the address is correct, then try again.');
    });
    $('#changeServer', root).addEventListener('click', function () { showSetup(); });
    function doLogin() {
      var userId = $('#loginUser', root).value;
      var pin = $('#loginPin', root).value.trim();
      api('/api/login', { method: 'POST', body: { userId: userId, pin: pin } }).then(function (r) {
        state.settings.token = r.token;
        state.settings.userId = r.user.id;
        persistSettings();
        state.currentUser = r.user;
        loadInitialData();
      }).catch(function (e) { showLogin(e.message || 'Login failed.'); });
    }
    $('#loginBtn', root).addEventListener('click', doLogin);
    $('#loginPin', root).addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  }

  function loadInitialData() {
    api('/api/data?since=0').then(function (res) {
      state.data = res.data;
      state.rev = res.rev;
      state.lastSynced = deepCopy(res.data);
      state.online = true;
      state.lastSyncAt = new Date().toTimeString().slice(0, 8);
      refreshCurrentUser();
      if (!state.currentUser || state.currentUser.active === false) {
        showLogin('Your account is inactive. Ask the Owner to activate it.');
        return;
      }
      state.selectedMouldId = state.data.moulds[0] && state.data.moulds[0].id;
      state.selectedStageIdx = state.data.moulds[0] ? D.currentStage(state.data.moulds[0]).idx : 9;
      $('#setupRoot').classList.add('hidden');
      $('#appRoot').classList.remove('hidden');
      render();
      mergePendingAndSave();
    }).catch(function (e) {
      if (String(e.message).indexOf('Login required') >= 0) {
        delete state.settings.token;
        persistSettings();
        showLogin('Session expired. Please login again.');
      } else {
        showSetup('Server not reachable at ' + serverUrl() + '. Check internet / server PC is ON, then try again.');
      }
    });
  }

  function connectAndLogin() {
    api('/api/health').then(function () {
      state.online = true;
      if (state.settings.token) {
        api('/api/data?since=0').then(function (res) {
          var me = D.userById(res.data.users, state.settings.userId);
          if (me && me.active !== false) {
            state.currentUser = me;
            state.data = res.data; state.rev = res.rev; state.lastSynced = deepCopy(res.data);
            state.selectedMouldId = state.data.moulds[0] && state.data.moulds[0].id;
            state.selectedStageIdx = state.data.moulds[0] ? D.currentStage(state.data.moulds[0]).idx : 9;
            $('#setupRoot').classList.add('hidden');
            $('#appRoot').classList.remove('hidden');
            render();
            // Changes queued offline in a previous session must merge in
            // here too — otherwise the next save would silently drop them.
            mergePendingAndSave();
            return;
          }
          showLogin();
        }).catch(function () { showLogin(); });
      } else if (state.settings.smokeLogin) {
        api('/api/login', { method: 'POST', body: state.settings.smokeLogin }).then(function (r) {
          state.settings.token = r.token; state.settings.userId = r.user.id; state.currentUser = r.user;
          persistSettings();
          loadInitialData();
        }).catch(function () { showLogin(); });
      } else {
        showLogin();
      }
    }).catch(function () {
      showSetup('Server not reachable at ' + serverUrl() + '. Check the server PC is ON and the address is correct, then try again.');
    });
  }

  /* ---------- init ---------- */
  function initChrome() {
    $$('#sideNav .nav-item').forEach(function (b) {
      b.addEventListener('click', function () { go(b.getAttribute('data-nav')); });
    });
    $('#logoutBtn').addEventListener('click', function () {
      delete state.settings.token;
      persistSettings();
      state.currentUser = null;
      showLogin();
    });
    var bell = $('#bellBtn'), panel = $('#notifPanel');
    bell.addEventListener('click', function (e) {
      e.stopPropagation();
      renderNotifPanel();
      panel.classList.toggle('hidden');
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.bell-wrap')) panel.classList.add('hidden');
      if (!e.target.closest('.search-wrap')) $('#searchResults').classList.add('hidden');
    });
    var search = $('#globalSearch'), results = $('#searchResults');
    search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase();
      if (!q || !state.data) { results.classList.add('hidden'); results.innerHTML = ''; return; }
      var hits = state.data.moulds.filter(function (m) {
        return (m.no + ' ' + m.customer + ' ' + m.part + ' ' + m.poNo).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 8);
      results.innerHTML = hits.length ? hits.map(function (m) { return '<button data-search-hit="' + m.id + '"><b>' + esc(m.no) + '</b> — ' + esc(m.customer) + ' • ' + esc(m.part) + '</button>'; }).join('') : '<button disabled>No moulds found</button>';
      results.classList.remove('hidden');
      $$('[data-search-hit]', results).forEach(function (b) {
        b.addEventListener('click', function () { results.classList.add('hidden'); search.value = ''; go('jobcard', b.getAttribute('data-search-hit')); });
      });
    });
    setInterval(poll, 3000);
  }

  loadSettings().then(function (settings) {
    state.settings = settings || {};
    initChrome();
    if (!state.settings.mode) {
      showSetup();
    } else {
      var start = (state.settings.mode === 'server' && window.mouldtrack && window.mouldtrack.serverStart)
        ? window.mouldtrack.serverStart() : Promise.resolve();
      start.then(function () { connectAndLogin(); }).catch(function () { connectAndLogin(); });
    }
  }).catch(function (e) {
    console.error(e);
    state.settings = {};
    initChrome();
    showSetup();
  });
})();

const user = requireAuth('admin');
if (user) init();

function init() {
  document.getElementById('navName').textContent = user.name;
  document.getElementById('sidebarName').textContent = user.name;
  document.getElementById('avatarInitial').textContent = user.name.charAt(0).toUpperCase();
  loadOverview();
}

function showSection(name, ev) {
  ['overview','users','outpasses','gate'].forEach(s => document.getElementById(`sec-${s}`).classList.add('hidden'));
  document.getElementById(`sec-${name}`).classList.remove('hidden');
  document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
  const trigger = ev?.currentTarget || ev?.srcElement || window.event?.currentTarget;
  if (trigger) trigger.classList.add('active');

  if (name === 'users') loadUsers();
  if (name === 'outpasses') loadOutpasses();
  if (name === 'gate') loadGate();
}

async function loadOverview() {
  try {
    const [students, outpasses, logs] = await Promise.all([
      API.get('/allocation/students'),
      API.get('/outpass/all'),
      API.get('/gate/logs'),
    ]);
    document.getElementById('statStudents').textContent  = students.students.length;
    document.getElementById('statOutpasses').textContent = outpasses.outpasses.length;
    document.getElementById('statApproved').textContent  = outpasses.outpasses.filter(o => o.status === 'fully_approved').length;
    document.getElementById('statOutside').textContent   = logs.logs.filter(o => o.exitTime && !o.entryTime).length;
  } catch {}
}

async function loadUsers() {
  try {
    const data = await API.get('/allocation/students');
    const tbody = document.getElementById('usersTable');
    tbody.innerHTML = data.students.map(u => `
      <tr>
        <td>${u.name}</td>
        <td>${u.email}</td>
        <td><span class="badge badge-full">${u.role}</span></td>
        <td>${u.rollNumber || '—'} / ${u.room || '—'}</td>
        <td>${formatDate(u.createdAt)}</td>
      </tr>
    `).join('') || `<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--text-muted)">No users</td></tr>`;
  } catch (err) {
    toast('Failed to load users', 'error');
  }
}

async function loadOutpasses() {
  try {
    const data = await API.get('/outpass/all');
    const tbody = document.getElementById('outpassesTable');
    tbody.innerHTML = data.outpasses.map(o => `
      <tr>
        <td>${o.student?.name || '—'}</td>
        <td>${capitalize(o.leaveType)}</td>
        <td>${o.destination}</td>
        <td>${formatDate(o.fromDate)}</td>
        <td>${formatDate(o.toDate)}</td>
        <td>${statusBadge(o.status)}</td>
        <td>${o.exitTime ? formatDateTime(o.exitTime) : '—'}</td>
        <td>${o.entryTime ? formatDateTime(o.entryTime) : '—'}</td>
      </tr>
    `).join('') || `<tr><td colspan="8" style="text-align:center;padding:40px;color:var(--text-muted)">No outpasses</td></tr>`;
  } catch (err) {
    toast('Failed to load outpasses', 'error');
  }
}

async function loadGate() {
  try {
    const data = await API.get('/gate/logs');
    const tbody = document.getElementById('gateTable');
    tbody.innerHTML = data.logs.map(o => `
      <tr>
        <td>${o.student?.name || '—'}</td>
        <td>${o.student?.room || '—'}</td>
        <td>${o.exitTime ? formatDateTime(o.exitTime) : '—'}</td>
        <td>${o.entryTime ? formatDateTime(o.entryTime) : '<span style="color:var(--warning)">Not returned</span>'}</td>
        <td>${o.entryTime ? '<span class="badge badge-approved">Returned</span>' : '<span class="badge badge-pending">Outside</span>'}</td>
      </tr>
    `).join('') || `<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--text-muted)">No logs today</td></tr>`;
  } catch (err) {
    toast('Failed to load logs', 'error');
  }
}

function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

function statusBadge(status) {
  const map = {
    pending:        '<span class="badge badge-pending">⏳ Pending</span>',
    staff_approved: '<span class="badge badge-pending">👨‍💼 Staff OK</span>',
    fully_approved: '<span class="badge badge-approved">✅ Approved</span>',
    rejected:       '<span class="badge badge-rejected">❌ Rejected</span>',
  };
  return map[status] || status;
}
const user = requireAuth('staff', 'admin');
if (user) init();

let allRequests = [];
let pendingRequests = [];
let currentOutpassId = null;

function init() {
  document.getElementById('navName').textContent = user.name;
  document.getElementById('sidebarName').textContent = user.name;
  document.getElementById('avatarInitial').textContent = user.name.charAt(0).toUpperCase();

  loadAll();
  loadPending();

  // Real-time: new request comes in
  connectSocket({
    new_request: (data) => {
      toast(data.message, 'info', 6000);
      showNotificationBanner(data.message);
      loadPending();
      loadAll();
    }
  });
}

function showSection(name, ev) {
  ev?.preventDefault?.();

  ['dashboard','pending','all','students'].forEach(s => {
    const el = document.getElementById(`sec-${s}`);
    el.classList.add('hidden');
    el.classList.remove('active');
  });

  const target = document.getElementById(`sec-${name}`);
  if (target) {
    target.classList.remove('hidden');
    target.classList.add('active');
  }

  document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
  const trigger = ev?.currentTarget || ev?.srcElement || window.event?.currentTarget;
  if (trigger) trigger.classList.add('active');

  if (name === 'all') renderAllTable();
  if (name === 'students') loadStudents();
}

// ── Load data ─────────────────────────────────────────────────────────────────
async function loadPending() {
  try {
    const data = await API.get('/outpass/pending');
    pendingRequests = data.outpasses || [];
    renderPendingBadge();
    renderPendingList('dashPendingList', pendingRequests.slice(0,5));
    renderPendingList('pendingList', pendingRequests);
    document.getElementById('statPending').textContent = pendingRequests.length;
  } catch (err) {
    toast('Failed to load pending requests', 'error');
  }
}

async function loadAll() {
  try {
    const data = await API.get('/outpass/all');
    allRequests = data.outpasses || [];
    document.getElementById('statTotal').textContent = allRequests.length;

    const today = new Date().toDateString();
    document.getElementById('statApproved').textContent =
      allRequests.filter(o => o.staffStatus === 'approved' && new Date(o.reviewedAt).toDateString() === today).length;
    document.getElementById('statRejected').textContent =
      allRequests.filter(o => o.staffStatus === 'rejected' && new Date(o.reviewedAt).toDateString() === today).length;
  } catch {}
}

async function loadStudents() {
  try {
    const data = await API.get('/allocation/students');
    const tbody = document.getElementById('studentsTable');
    if (!data.students.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--text-muted)">No students found</td></tr>`;
      return;
    }
    tbody.innerHTML = data.students.map(s => `
      <tr>
        <td>${s.name}</td>
        <td>${s.rollNumber || '—'}</td>
        <td>${s.room || '—'}</td>
        <td>${s.email}</td>
        <td>${s.parentEmail || '—'}</td>
      </tr>
    `).join('');
  } catch (err) {
    toast('Failed to load students', 'error');
  }
}

// ── Render ────────────────────────────────────────────────────────────────────
function renderPendingBadge() {
  const badge = document.getElementById('pendingBadge');
  badge.textContent = pendingRequests.length;
  badge.style.display = pendingRequests.length ? 'inline' : 'none';
}

function renderPendingList(containerId, list) {
  const el = document.getElementById(containerId);
  if (!list.length) {
    el.innerHTML = `<div class="empty-state"><div class="icon">✅</div><p>No pending requests</p></div>`;
    return;
  }
  el.innerHTML = list.map(o => `
    <div class="outpass-item">
      <div class="info">
        <h4>${o.student?.name} — ${capitalize(o.leaveType)} Leave</h4>
        <p>Room: ${o.student?.room || '—'} &nbsp;|&nbsp; Roll: ${o.student?.rollNumber || '—'}</p>
        <p style="margin-top:4px">${o.reason}</p>
        <p style="margin-top:4px;font-size:0.8rem;color:var(--text-muted)">${formatDate(o.fromDate)} → ${formatDate(o.toDate)}</p>
      </div>
      <div class="meta">
        <span class="badge badge-pending">⏳ Pending</span>
        <div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end;">
          <button class="btn btn-primary btn-sm" onclick="openReview('${o._id}')">Review</button>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-success btn-sm" onclick="submitReviewDirect('${o._id}','approve')">Approve</button>
            <button class="btn btn-danger btn-sm" onclick="submitReviewDirect('${o._id}','reject')">Reject</button>
          </div>
        </div>
      </div>
    </div>
  `).join('');
}

function renderAllTable() {
  const tbody = document.getElementById('allTable');
  if (!allRequests.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:40px;color:var(--text-muted)">No requests found</td></tr>`;
    return;
  }
  tbody.innerHTML = allRequests.map(o => `
    <tr>
      <td>${o.student?.name || '—'}</td>
      <td>${o.student?.room || '—'}</td>
      <td>${capitalize(o.leaveType)}</td>
      <td>${o.destination}</td>
      <td>${formatDate(o.fromDate)}</td>
      <td>${formatDate(o.toDate)}</td>
      <td>${statusBadge(o.status)}</td>
      <td>
        ${o.staffStatus === 'pending' ? `
          <button class="btn btn-success btn-sm" onclick="submitReviewDirect('${o._id}','approve')">Approve</button>
          <button class="btn btn-danger btn-sm" onclick="submitReviewDirect('${o._id}','reject')">Reject</button>
        ` : '&#8212;'}
      </td>
    </tr>
  `).join('');
}

// ── Review modal ──────────────────────────────────────────────────────────────
function openReview(outpassId) {
  currentOutpassId = outpassId;
  const o = pendingRequests.find(r => r._id === outpassId);
  if (!o) return;

  document.getElementById('reviewDetails').innerHTML = `
    <strong>Student:</strong> ${o.student?.name} (${o.student?.rollNumber || '—'})<br>
    <strong>Room:</strong> ${o.student?.room || '—'}<br>
    <strong>Leave Type:</strong> ${capitalize(o.leaveType)}<br>
    <strong>Reason:</strong> ${o.reason}<br>
    <strong>Destination:</strong> ${o.destination}<br>
    <strong>From:</strong> ${formatDate(o.fromDate)} &nbsp;→&nbsp; <strong>To:</strong> ${formatDate(o.toDate)}<br>
    <strong>Submitted:</strong> ${formatDateTime(o.createdAt)}
  `;
  document.getElementById('reviewRemarks').value = '';
  document.getElementById('reviewModal').classList.remove('hidden');
}

function closeReview() {
  document.getElementById('reviewModal').classList.add('hidden');
  currentOutpassId = null;
}

async function submitReview(action) {
  if (!currentOutpassId) return;
  const remarks = document.getElementById('reviewRemarks').value.trim();

  try {
    await API.patch(`/outpass/${currentOutpassId}/staff-review`, { action, remarks });
    toast(
      action === 'approve' ? '✅ Request approved! Parent notification sent.' : '❌ Request rejected.',
      action === 'approve' ? 'success' : 'error'
    );
    closeReview();
    loadPending();
    loadAll();
  } catch (err) {
    toast(err.message || 'Review failed', 'error');
  }
}

async function submitReviewDirect(outpassId, action) {
  if (!outpassId) return;
  if (!confirm(`Are you sure you want to ${action} this request?`)) return;
  try {
    await API.patch(`/outpass/${outpassId}/staff-review`, { action, remarks: '' });
    toast(
      action === 'approve' ? '✅ Request approved! Parent notification sent.' : '❌ Request rejected.',
      action === 'approve' ? 'success' : 'error'
    );
    if (currentOutpassId === outpassId) closeReview();
    loadPending();
    loadAll();
  } catch (err) {
    toast(err.message || 'Review failed', 'error');
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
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

function showNotificationBanner(message) {
  const banner = document.getElementById('notificationBanner');
  if (!banner) return;
  banner.textContent = `New student request received: ${message}`;
  banner.classList.remove('hidden');
  setTimeout(() => banner.classList.add('hidden'), 10000);
}
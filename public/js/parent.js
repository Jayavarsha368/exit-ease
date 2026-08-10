const user = requireAuth('parent');
if (user) init();

let allRequests = [];
let pendingRequests = [];
let currentOutpassId = null;

function init() {
  document.getElementById('navName').textContent = user.name;
  document.getElementById('sidebarName').textContent = user.name;
  document.getElementById('avatarInitial').textContent = user.name.charAt(0).toUpperCase();

  loadAll();

  // Real-time: staff approved a request -> parent action needed now
  connectSocket({
    parent_approval_needed: (data) => {
      toast(data.message, 'warning', 8000);
      showNotificationBanner(data.message);
      loadAll();
    },
    outpass_update: () => {
      // covers rejections / other status changes so lists stay fresh
      loadAll();
    }
  });
}

function showSection(name, ev) {
  ev?.preventDefault?.();

  ['dashboard', 'pending', 'all'].forEach(s => {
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
}

// ── Load data ─────────────────────────────────────────────────────────────────
async function loadAll() {
  try {
    const data = await API.get('/outpass/parent-requests');
    allRequests = data.requests || [];
    pendingRequests = allRequests.filter(o => o.staffStatus === 'approved' && o.parentStatus === 'pending');

    renderPendingBadge();
    renderPendingList('dashPendingList', pendingRequests.slice(0, 5));
    renderPendingList('pendingList', pendingRequests);
    renderAllTable();

    const approved = allRequests.filter(o => o.parentStatus === 'approved');
    const rejected = allRequests.filter(o => o.parentStatus === 'rejected');

    document.getElementById('statPending').textContent = pendingRequests.length;
    document.getElementById('statTotal').textContent = allRequests.length;
    document.getElementById('statApproved').textContent = approved.length;
    document.getElementById('statRejected').textContent = rejected.length;
  } catch (err) {
    toast('Failed to load requests: ' + err.message, 'error');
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
    el.innerHTML = `<div class="empty-state"><div class="icon">✅</div><p>No requests need your approval right now</p></div>`;
    return;
  }
  el.innerHTML = list.map(o => `
    <div class="outpass-item">
      <div class="info">
        <h4>${o.studentName || '—'} — ${capitalize(o.leaveType)} Leave</h4>
        <p>Room: ${o.studentRoom || '—'} &nbsp;|&nbsp; Roll: ${o.studentRollNumber || '—'}</p>
        <p style="margin-top:4px">${o.reason}</p>
        <p style="margin-top:4px;font-size:0.8rem;color:var(--text-muted)">${formatDate(o.fromDate)} → ${formatDate(o.toDate)}</p>
      </div>
      <div class="meta">
        <span class="badge badge-pending">👨‍💼 Staff Approved</span>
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
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:40px;color:var(--text-muted)">No requests found</td></tr>`;
    return;
  }
  tbody.innerHTML = allRequests.map(o => `
    <tr>
      <td>${o.studentName || '—'}</td>
      <td>${o.studentRoom || '—'}</td>
      <td>${capitalize(o.leaveType)}</td>
      <td>${o.destination}</td>
      <td>${formatDate(o.fromDate)}</td>
      <td>${formatDate(o.toDate)}</td>
      <td>${staffBadge(o.staffStatus)}</td>
      <td>${parentBadge(o.parentStatus, o.staffStatus)}</td>
      <td>${actionCell(o)}</td>
    </tr>
  `).join('');
}

function actionCell(o) {
  if (o.staffStatus === 'approved' && o.parentStatus === 'pending') {
    return `
      <button class="btn btn-success btn-sm" onclick="submitReviewDirect('${o._id}','approve')">Approve</button>
      <button class="btn btn-danger btn-sm" onclick="submitReviewDirect('${o._id}','reject')">Reject</button>
    `;
  }
  if (o.status === 'fully_approved') {
    return `<button class="btn btn-outline btn-sm" onclick="viewQr('${o._id}')">View QR</button>`;
  }
  return '&#8212;';
}

// ── Review modal (approve / reject) ─────────────────────────────────────────
function openReview(outpassId) {
  currentOutpassId = outpassId;
  const o = allRequests.find(r => r._id === outpassId);
  if (!o) return;

  document.getElementById('reviewDetails').innerHTML = `
    <strong>Student:</strong> ${o.studentName || '—'} (${o.studentRollNumber || '—'})<br>
    <strong>Room:</strong> ${o.studentRoom || '—'}<br>
    <strong>Leave Type:</strong> ${capitalize(o.leaveType)}<br>
    <strong>Reason:</strong> ${o.reason}<br>
    <strong>Destination:</strong> ${o.destination}<br>
    <strong>From:</strong> ${formatDate(o.fromDate)} &nbsp;→&nbsp; <strong>To:</strong> ${formatDate(o.toDate)}<br>
    <strong>Staff Remarks:</strong> ${o.staffRemarks || 'None'}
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
  await doReview(currentOutpassId, action, remarks, true);
}

async function submitReviewDirect(outpassId, action) {
  if (!outpassId) return;
  if (!confirm(`Are you sure you want to ${action} this request?`)) return;
  await doReview(outpassId, action, '', currentOutpassId === outpassId);
}

async function doReview(outpassId, action, remarks, wasModalOpen) {
  try {
    const data = await API.patch(`/outpass/${outpassId}/parent-review`, { action, remarks });
    toast(
      action === 'approve' ? '🎉 Approved! QR code generated for your ward.' : '❌ Request rejected.',
      action === 'approve' ? 'success' : 'error'
    );
    if (wasModalOpen) closeReview();
    await loadAll();

    if (action === 'approve' && data.outpass?.qrCode) {
      showQr(data.outpass);
    }
  } catch (err) {
    toast(err.message || 'Review failed', 'error');
  }
}

// ── QR view modal ─────────────────────────────────────────────────────────────
async function viewQr(outpassId) {
  try {
    const data = await API.get(`/outpass/${outpassId}`);
    showQr(data.outpass);
  } catch (err) {
    toast('Failed to load QR code: ' + err.message, 'error');
  }
}

function showQr(o) {
  document.getElementById('qrDetails').innerHTML = `
    <strong>Student:</strong> ${o.student?.name || o.studentName || '—'}<br>
    <strong>Destination:</strong> ${o.destination}<br>
    <strong>Valid:</strong> ${formatDate(o.fromDate)} – ${formatDate(o.toDate)}
  `;
  document.getElementById('qrWrap').innerHTML = o.qrCode
    ? `<img src="${o.qrCode}" alt="QR Code"/><br><code>${o.qrToken || ''}</code>`
    : `<p style="color:var(--text-muted)">QR code not available yet.</p>`;
  document.getElementById('qrModal').classList.remove('hidden');
}

function closeQr() {
  document.getElementById('qrModal').classList.add('hidden');
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

function staffBadge(status) {
  const map = {
    pending:  '<span class="badge badge-pending">⏳ Pending</span>',
    approved: '<span class="badge badge-approved">✅ Approved</span>',
    rejected: '<span class="badge badge-rejected">❌ Rejected</span>',
  };
  return map[status] || status || '—';
}

function parentBadge(status, staffStatus) {
  if (staffStatus !== 'approved') {
    return '<span style="color:var(--text-muted);font-size:0.85rem;">Awaiting staff</span>';
  }
  const map = {
    pending:  '<span class="badge badge-pending">⏳ Awaiting You</span>',
    approved: '<span class="badge badge-approved">✅ Approved</span>',
    rejected: '<span class="badge badge-rejected">❌ Rejected</span>',
  };
  return map[status] || status || '—';
}

function showNotificationBanner(message) {
  const banner = document.getElementById('notificationBanner');
  if (!banner) return;
  banner.textContent = message;
  banner.classList.remove('hidden');
  setTimeout(() => banner.classList.add('hidden'), 10000);
}
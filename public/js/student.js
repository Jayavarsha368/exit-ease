const user = requireAuth('student');
if (user) init();

function init() {
  document.getElementById('welcomeName').textContent = user.name.split(' ')[0];
  document.getElementById('navName').textContent = user.name;
  document.getElementById('sidebarName').textContent = user.name;
  document.getElementById('avatarInitial').textContent = user.name.charAt(0).toUpperCase();

  // Fill student detail placeholders in the request form
  const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value || '—'; };
  setText('stuNameDisplay', user.name);
  setText('stuRollDisplay', user.rollNumber || '—');
  setText('stuRoomDisplay', user.room || '—');
  setText('stuParentEmailDisplay', user.parentEmail || '—');
  setText('stuParentPhoneDisplay', user.parentPhone || '—');

  // Set min date to today
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('fromDate').min = today;
  document.getElementById('toDate').min = today;

  loadMyRequests();

  // Real-time notifications
  connectSocket({
    outpass_update: (data) => {
      toast(data.message, data.status === 'rejected' ? 'error' : 'success', 6000);
      loadMyRequests();
    },
    gate_scan: (data) => {
      toast(data.message, 'info', 5000);
    }
  });
}

// ── Section navigation ────────────────────────────────────────────────────────
function showSection(name, ev) {
  ev?.preventDefault?.();
  ['dashboard','request','myRequests','qrcode'].forEach(s => {
    const section = document.getElementById(`sec-${s}`);
    section.classList.add('hidden');
    section.classList.remove('active');
  });

  const target = document.getElementById(`sec-${name}`);
  if (target) {
    target.classList.remove('hidden');
    target.classList.add('active');
  }

  document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
  const trigger = ev?.currentTarget || ev?.srcElement || window.event?.currentTarget;
  if (trigger) trigger.classList.add('active');

  if (name === 'myRequests') renderTable();
  if (name === 'qrcode') renderQR();
}

// ── Load requests ─────────────────────────────────────────────────────────────
let allRequests = [];

async function loadMyRequests() {
  try {
    const data = await API.get('/outpass/my');
    allRequests = data.outpasses || [];
    renderStats();
    renderRecent();
  } catch (err) {
    toast('Failed to load requests', 'error');
  }
}

function renderStats() {
  document.getElementById('statTotal').textContent   = allRequests.length;
  document.getElementById('statPending').textContent = allRequests.filter(o => o.status === 'pending' || o.status === 'staff_approved').length;
  document.getElementById('statApproved').textContent = allRequests.filter(o => o.status === 'fully_approved').length;
  document.getElementById('statRejected').textContent = allRequests.filter(o => o.status === 'rejected').length;
}

function renderRecent() {
  const list = document.getElementById('recentList');
  const recent = allRequests.slice(0, 5);
  if (!recent.length) {
    list.innerHTML = `<div class="empty-state"><div class="icon">📭</div><p>No requests yet. <a href="#" onclick="showSection('request')">Create one</a></p></div>`;
    return;
  }
  list.innerHTML = recent.map(o => `
    <div class="outpass-item">
      <div class="info">
        <h4>${capitalize(o.leaveType)} Leave — ${o.destination}</h4>
        <p>${o.reason}</p>
        <p style="margin-top:4px">${formatDate(o.fromDate)} → ${formatDate(o.toDate)}</p>
      </div>
      <div class="meta">
        ${statusBadge(o.status)}
        <span class="date">${formatDate(o.createdAt)}</span>
      </div>
    </div>
  `).join('');
}

function renderTable() {
  const tbody = document.getElementById('requestsTable');
  if (!allRequests.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:40px">No requests found</td></tr>`;
    return;
  }
  tbody.innerHTML = allRequests.map(o => `
    <tr>
      <td>${capitalize(o.leaveType)}</td>
      <td>${o.reason.substring(0,40)}...</td>
      <td>${o.destination}</td>
      <td>${formatDate(o.fromDate)}</td>
      <td>${formatDate(o.toDate)}</td>
      <td>${staffBadge(o.staffStatus)}</td>
      <td>${parentBadge(o.parentStatus, o.staffStatus)}</td>
      <td>${statusBadge(o.status)}</td>
    </tr>
  `).join('');
}

function renderQR() {
  const list = document.getElementById('qrList');
  const approved = allRequests.filter(o => o.status === 'fully_approved' && o.qrCode);
  if (!approved.length) {
    list.innerHTML = `<div class="empty-state"><div class="icon">📱</div><p>No approved outpass with QR code yet</p></div>`;
    return;
  }
  list.innerHTML = approved.map(o => `
    <div class="outpass-item" style="flex-direction:column;align-items:center;text-align:center">
      <h4>${capitalize(o.leaveType)} Leave — ${o.destination}</h4>
      <p style="color:var(--text-muted);font-size:0.85rem">${formatDate(o.fromDate)} → ${formatDate(o.toDate)}</p>
      <div class="qr-box">
        <img src="${o.qrCode}" alt="QR Code"/>
      </div>
      <div style="margin-top:14px;text-align:left;max-width:420px;word-break:break-all;">
        <p style="margin:0;font-size:0.82rem;color:var(--text-muted)"><strong>Outpass ID:</strong> <code>${o._id}</code></p>
        <p style="margin:6px 0 0;font-size:0.82rem;color:var(--text-muted)"><strong>QR Token:</strong> <code>${o.qrToken || 'Unavailable'}</code></p>
      </div>
      <p style="font-size:0.8rem;color:var(--text-muted);margin-top:12px;">Show this QR at the gate when leaving and returning</p>
    </div>
  `).join('');
}

// ── Submit request ────────────────────────────────────────────────────────────
async function submitRequest() {
  const leaveType   = document.getElementById('leaveType').value;
  const reason      = document.getElementById('reason').value.trim();
  const destination = document.getElementById('destination').value.trim();
  const fromDate    = document.getElementById('fromDate').value;
  const toDate      = document.getElementById('toDate').value;

  if (!reason || !destination || !fromDate || !toDate) {
    toast('Please fill all fields', 'error'); return;
  }
  if (new Date(toDate) < new Date(fromDate)) {
    toast('To date must be after From date', 'error'); return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = 'Submitting...';

  try {
    await API.post('/outpass', {
      leaveType, reason, destination, fromDate, toDate,
      studentName: user.name,
      studentRollNumber: user.rollNumber,
      studentRoom: user.room,
      studentEmail: user.email,
      studentPhone: user.phone,
      studentParentEmail: user.parentEmail,
      studentParentPhone: user.parentPhone,
    });
    toast('Request submitted successfully! Staff will review it.', 'success');
    document.getElementById('reason').value = '';
    document.getElementById('destination').value = '';
    document.getElementById('fromDate').value = '';
    document.getElementById('toDate').value = '';
    loadMyRequests();
    setTimeout(() => showSection('myRequests'), 1500);
  } catch (err) {
    toast(err.message || 'Submission failed', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit Request';
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

function statusBadge(status) {
  const map = {
    pending:        '<span class="badge badge-pending">⏳ Pending</span>',
    staff_approved: '<span class="badge badge-pending">👨‍💼 Staff Approved</span>',
    fully_approved: '<span class="badge badge-approved">✅ Approved</span>',
    rejected:       '<span class="badge badge-rejected">❌ Rejected</span>',
  };
  return map[status] || status;
}

function staffBadge(status) {
  const map = {
    pending:  '<span class="badge badge-pending">⏳</span>',
    approved: '<span class="badge badge-approved">✅</span>',
    rejected: '<span class="badge badge-rejected">❌</span>',
  };
  return map[status] || status;
}

function parentBadge(status, staffStatus) {
  if (staffStatus !== 'approved') return '<span style="color:var(--text-muted);font-size:0.8rem">—</span>';
  const map = {
    pending:  '<span class="badge badge-pending">⏳</span>',
    approved: '<span class="badge badge-approved">✅</span>',
    rejected: '<span class="badge badge-rejected">❌</span>',
  };
  return map[status] || status;
}

// ── Manual QR Scan (Student) ──────────────────────────────────────────────────
async function studentManualScan() {
  const outpassId = document.getElementById('manualOutpassId').value.trim();
  const token = document.getElementById('manualQrToken').value.trim();
  const resultDiv = document.getElementById('manualScanResult');
  resultDiv.classList.add('hidden');

  if (!outpassId || !token) {
    toast('Please enter both Outpass ID and QR Token', 'error');
    return;
  }

  try {
    const data = await API.post('/gate/scan', { outpassId, token });
    resultDiv.innerHTML = `
      <div style="background:rgba(0,230,118,0.1);border-left:4px solid #00e676;padding:12px;border-radius:6px;">
        <strong style="color:#00e676;">${data.action === 'exit' ? '🚪 EXIT Recorded' : '🏠 ENTRY Recorded'}</strong>
        <p style="margin-top:6px;color:var(--text-muted);font-size:0.9rem;">${data.message}</p>
        <p style="margin-top:4px;font-size:0.85rem;color:var(--text-muted);">Time: ${new Date(data.time).toLocaleTimeString()}</p>
      </div>
    `;
    resultDiv.classList.remove('hidden');
    document.getElementById('manualOutpassId').value = '';
    document.getElementById('manualQrToken').value = '';
    toast('✅ Scan recorded successfully', 'success');
    loadMyRequests();
  } catch (err) {
    resultDiv.innerHTML = `
      <div style="background:rgba(255,50,50,0.1);border-left:4px solid var(--danger);padding:12px;border-radius:6px;">
        <strong style="color:var(--danger);">❌ Scan Failed</strong>
        <p style="margin-top:6px;color:var(--text-muted);font-size:0.9rem;">${err.message || 'Invalid ID or token'}</p>
      </div>
    `;
    resultDiv.classList.remove('hidden');
    toast(err.message || 'Scan failed', 'error');
  }
}


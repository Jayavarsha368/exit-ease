const user = requireAuth('security', 'admin');
if (user) init();

let html5QrCode = null;

function init() {
  document.getElementById('navName').textContent = user.name;
  document.getElementById('sidebarName').textContent = user.name;
  document.getElementById('avatarInitial').textContent = user.name.charAt(0).toUpperCase();
}

function showSection(name, ev) {
  ['scan','logs'].forEach(s => document.getElementById(`sec-${s}`).classList.add('hidden'));
  document.getElementById(`sec-${name}`).classList.remove('hidden');
  document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
  const trigger = ev?.currentTarget || ev?.srcElement || window.event?.currentTarget;
  if (trigger) trigger.classList.add('active');
  if (name === 'logs') loadLogs();
}

// ── Camera QR Scanner ─────────────────────────────────────────────────────────
function startCamera() {
  html5QrCode = new Html5Qrcode('qr-reader');
  setCameraStatus('Starting camera…', '');
  html5QrCode.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 250, height: 250 } },
    async (decodedText) => {
      await stopCamera();
      try {
        const parsed = JSON.parse(decodedText);
        await processScan(parsed.outpassId, parsed.token);
      } catch {
        showScanError('Invalid QR code format');
      }
    },
    () => {}
  ).then(() => setCameraStatus('Camera started. Point the QR code to the box.', 'success'))
    .catch(err => {
      setCameraStatus('Camera error: ' + err.message || err, 'error');
      toast('Camera error: ' + err.message || err, 'error');
    });
}

async function stopCamera() {
  if (html5QrCode) {
    await html5QrCode.stop().catch(() => {});
    html5QrCode = null;
  }
  setCameraStatus('Camera stopped. Click Start Camera to try again.', '');
}

function setCameraStatus(message, type) {
  const status = document.getElementById('cameraStatus');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('error', type === 'error');
  status.classList.toggle('success', type === 'success');
}

// ── Manual scan ───────────────────────────────────────────────────────────────
async function manualScan() {
  const outpassId = document.getElementById('manualOutpassId').value.trim();
  const token     = document.getElementById('manualToken').value.trim();
  if (!outpassId || !token) { toast('Enter both Outpass ID and Token', 'error'); return; }
  await processScan(outpassId, token);
}

// ── Process scan ──────────────────────────────────────────────────────────────
async function processScan(outpassId, token) {
  try {
    const data = await API.post('/gate/scan', { outpassId, token });
    showScanSuccess(data);
    loadLogs();
  } catch (err) {
    showScanError(err.message || 'Scan failed');
  }
}

function showScanSuccess(data) {
  const result = document.getElementById('scanResult');
  result.classList.remove('hidden');
  result.style.borderLeft = '4px solid #22c55e';

  document.getElementById('scanIcon').textContent = '✅';
  document.getElementById('scanTitle').textContent = data.action === 'exit' ? 'Exit Approved' : 'Entry Approved';
  document.getElementById('scanMsg').textContent = data.message;
  document.getElementById('scanStudentInfo').innerHTML = `
    <strong>Student:</strong> ${data.student?.name}<br>
    <strong>Roll No:</strong> ${data.student?.rollNumber || '—'}<br>
    <strong>Room:</strong> ${data.student?.room || '—'}<br>
    <strong>Time:</strong> ${new Date(data.time).toLocaleTimeString()}
  `;
  toast(data.message, 'success', 5000);
}

function showScanError(message) {
  const result = document.getElementById('scanResult');
  result.classList.remove('hidden');
  result.style.borderLeft = '4px solid var(--danger)';

  document.getElementById('scanIcon').textContent = '❌';
  document.getElementById('scanTitle').textContent = 'Access Denied';
  document.getElementById('scanMsg').textContent = message;
  document.getElementById('scanStudentInfo').innerHTML = '';
  toast(message, 'error', 5000);
}

function resetScan() {
  document.getElementById('scanResult').classList.add('hidden');
  document.getElementById('manualOutpassId').value = '';
  document.getElementById('manualToken').value = '';
}

// ── Logs ──────────────────────────────────────────────────────────────────────
async function loadLogs() {
  try {
    const data = await API.get('/gate/logs');
    const tbody = document.getElementById('logsTable');
    if (!data.logs.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--text-muted)">No exits/entries today</td></tr>`;
      return;
    }
    tbody.innerHTML = data.logs.map(o => `
      <tr>
        <td>${o.student?.name || '—'}</td>
        <td>${o.student?.room || '—'}</td>
        <td>${o.student?.rollNumber || '—'}</td>
        <td>${o.exitTime ? formatDateTime(o.exitTime) : '—'}</td>
        <td>${o.entryTime ? formatDateTime(o.entryTime) : '<span style="color:var(--warning)">Not returned</span>'}</td>
        <td>${o.entryTime
          ? '<span class="badge badge-approved">Returned</span>'
          : '<span class="badge badge-pending">Outside</span>'}</td>
      </tr>
    `).join('');
  } catch (err) {
    toast('Failed to load logs', 'error');
  }
}




// ── API Helper ─────────────────────────────────────────────────────────────────
const API = {
  base: '/api',

  getToken() { return localStorage.getItem('ee_token'); },
  getUser()  { return JSON.parse(localStorage.getItem('ee_user') || 'null'); },

  setAuth(token, user) {
    localStorage.setItem('ee_token', token);
    localStorage.setItem('ee_user', JSON.stringify(user));
  },

  clearAuth() {
    localStorage.removeItem('ee_token');
    localStorage.removeItem('ee_user');
  },

  async request(method, path, body = null) {
    const token = this.getToken();
    const opts = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(this.base + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  },

  get: (p)       => API.request('GET', p),
  post: (p, b)   => API.request('POST', p, b),
  patch: (p, b)  => API.request('PATCH', p, b),
  delete: (p)    => API.request('DELETE', p),
};

// ── Toast ─────────────────────────────────────────────────────────────────────
function toast(message, type = 'info', duration = 4000) {
  const container = document.getElementById('toast-container') || (() => {
    const el = document.createElement('div');
    el.id = 'toast-container';
    document.body.appendChild(el);
    return el;
  })();

  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), duration);
}

// ── Auth guard ────────────────────────────────────────────────────────────────
function requireAuth(...allowedRoles) {
  const user = API.getUser();
  const token = API.getToken();

  if (!user || !token) {
    window.location.href = '/index.html';
    return null;
  }
  if (allowedRoles.length && !allowedRoles.includes(user.role)) {
    toast('Access denied for your role', 'error');
    window.location.href = '/index.html';
    return null;
  }
  return user;
}

// ── Date helpers ─────────────────────────────────────────────────────────────
function formatDate(d) {
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function formatDateTime(d) {
  return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// ── Socket.io connection ───────────────────────────────────────────────────────
function connectSocket(onEvents = {}) {
  const user = API.getUser();
  if (!user || typeof io === 'undefined') return null;

  const socket = io();
  socket.emit('join', { userId: user._id, role: user.role });

  Object.entries(onEvents).forEach(([event, handler]) => {
    socket.on(event, handler);
  });

  return socket;
}

// ── Logout ────────────────────────────────────────────────────────────────────
function logout() {
  API.clearAuth();
  window.location.href = '/index.html';
}
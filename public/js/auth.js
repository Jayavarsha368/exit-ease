// Validate stored token with server and redirect only if token is valid
async function checkAuthAndRedirect() {
  const existingUser = API.getUser();
  const existingToken = API.getToken();
  if (!existingUser || !existingToken) return;
  try {
    const res = await API.get('/auth/me');
    const user = res.user;
    API.setAuth(existingToken, user);
    redirectByRole(user.role);
  } catch (err) {
    // token invalid or expired — clear stale auth
    API.clearAuth();
  }
}
checkAuthAndRedirect();

function redirectByRole(role) {
  const pages = {
    student:  '/student.html',
    staff:    '/staff.html',
    security: '/security.html',
    parent:   '/parent.html',
    admin:    '/admin.html',
  };
  window.location.href = pages[role] || '/index.html';
}

async function handleLogin() {
  const email    = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value.trim();
  const errorMsg = document.getElementById('errorMsg');
  const btn      = document.getElementById('loginBtn');

  errorMsg.style.display = 'none';

  if (!email || !password) {
    errorMsg.textContent = 'Please enter both email and password.';
    errorMsg.style.display = 'block';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Signing in...';

  try {
    const data = await API.post('/auth/login', { email, password });
    API.setAuth(data.token, data.user);
    toast('Login successful! Redirecting...', 'success');
    setTimeout(() => redirectByRole(data.user.role), 800);
  } catch (err) {
    errorMsg.textContent = err.message || 'Invalid email or password.';
    errorMsg.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Sign In';
  }
}

function showRegister() {
  document.getElementById('registerModal').classList.remove('hidden');
}

function closeRegister() {
  document.getElementById('registerModal').classList.add('hidden');
}

function toggleRoleFields() {
  const role = document.getElementById('reg_role').value;
  document.getElementById('studentFields').style.display =
    role === 'student' ? 'block' : 'none';
}

async function handleRegister() {
  const body = {
    name:        document.getElementById('reg_name').value.trim(),
    email:       document.getElementById('reg_email').value.trim(),
    password:    document.getElementById('reg_password').value.trim(),
    role:        document.getElementById('reg_role').value,
    rollNumber:  document.getElementById('reg_roll')?.value.trim(),
    room:        document.getElementById('reg_room')?.value.trim(),
    parentEmail: document.getElementById('reg_parentEmail')?.value.trim(),
    parentPhone: document.getElementById('reg_parentPhone')?.value.trim(),
  };

  if (!body.name || !body.email || !body.password) {
    toast('Please fill all required fields', 'error');
    return;
  }

  try {
    const data = await API.post('/auth/register', body);
    API.setAuth(data.token, data.user);
    toast('Account created! Redirecting...', 'success');
    setTimeout(() => redirectByRole(data.user.role), 800);
  } catch (err) {
    toast(err.message || 'Registration failed', 'error');
  }
}

// Allow Enter key to login
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleLogin();
});
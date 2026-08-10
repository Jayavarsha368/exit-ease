require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const connectDB = require('./src/config/db');

// ─── App Setup ────────────────────────────────────────────────────────────────
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
});

// Make io accessible in routes
app.set('io', io);

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── Database ─────────────────────────────────────────────────────────────────
connectDB();

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',       require('./src/routes/auth'));
app.use('/api/outpass',    require('./src/routes/outpass'));
app.use('/api/gate',       require('./src/routes/gate'));
app.use('/api/allocation', require('./src/routes/allocation'));

// ─── Socket.io Rooms ─────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`🔌 Socket connected: ${socket.id}`);

  // Client sends their userId or role to join a room
  socket.on('join', ({ userId, role }) => {
    if (userId) socket.join(userId);
    if (role) socket.join(role);
    console.log(`👤 Socket joined room: ${userId || role}`);
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Socket disconnected: ${socket.id}`);
  });
});

// ─── Serve HTML pages ────────────────────────────────────────────────────────
const pages = ['index', 'student', 'staff', 'parent', 'security', 'admin'];
pages.forEach((page) => {
  app.get(`/${page === 'index' ? '' : page}`, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', `${page}.html`));
  });
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'EXIT-EASE running ✅' }));

// ─── Start (resilient) ───────────────────────────────────────────────────────
const BASE_PORT = parseInt(process.env.PORT, 10) || 3000;
function startServer(port, attempts = 0) {
  server.listen(port)
    .once('listening', () => {
      console.log(`🚀 EXIT-EASE server running on http://localhost:${port}`);
    })
    .once('error', (err) => {
      if (err && err.code === 'EADDRINUSE' && attempts < 5) {
        const next = port + 1;
        console.warn(`Port ${port} in use — trying ${next} (attempt ${attempts + 1})`);
        setTimeout(() => startServer(next, attempts + 1), 300);
        return;
      }
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}

startServer(BASE_PORT);
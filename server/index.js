const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
require('dotenv').config();

const pool = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const projectRoutes = require('./routes/projectRoutes');
const taskRoutes = require('./routes/taskRoutes');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  },
});

// Make io accessible in route handlers
app.set('io', io);

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

// Health check + DB connection check
app.get('/api/health', async (req, res) => {
  try {
    const dbCheck = await pool.query('SELECT NOW()');
    res.json({ status: 'ok', dbTime: dbCheck.rows[0].now });
  } catch (err) {
    console.error('Health check failed:', err);
    res.status(500).json({ status: 'error', message: 'Database connection failed' });
  }
});
app.get('/', (req, res) => {
  res.json({ message: 'ProjectFlow API is running' });
});
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);

// Socket.IO real-time rooms & chat
io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  socket.on('join_project', (projectId) => {
    socket.join(`project_${projectId}`);
  });

  socket.on('leave_project', (projectId) => {
    socket.leave(`project_${projectId}`);
  });

  socket.on('send_message', async ({ projectId, userId, content }) => {
    if (!projectId || !userId || !content || !content.trim()) return;

    try {
      const saved = await pool.query(
        `INSERT INTO messages (project_id, user_id, content)
         VALUES ($1, $2, $3)
         RETURNING id, project_id, user_id, content, created_at`,
        [projectId, userId, content.trim()]
      );

      const userRes = await pool.query('SELECT name FROM users WHERE id = $1', [userId]);
      const message = {
        ...saved.rows[0],
        sender_name: userRes.rows[0]?.name || 'Member',
      };

      io.to(`project_${projectId}`).emit('receive_message', message);
    } catch (err) {
      console.error('Socket send_message error:', err);
    }
  });

  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
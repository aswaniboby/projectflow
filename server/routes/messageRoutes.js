const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();
router.use(authMiddleware);

router.post('/', async (req, res) => {
  const { project_id, content } = req.body;
  const projectId = Number(project_id);

  if (!Number.isInteger(projectId) || !content || !content.trim()) {
    return res.status(400).json({ error: 'project_id and content are required.' });
  }

  try {
    const memberCheck = await pool.query(
      'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
      [projectId, req.user.id]
    );

    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ error: 'You do not have access to this project.' });
    }

    const inserted = await pool.query(
      `INSERT INTO messages (project_id, user_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, project_id, user_id, content, created_at`,
      [projectId, req.user.id, content.trim()]
    );

    const userRes = await pool.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
    const message = {
      ...inserted.rows[0],
      sender_name: userRes.rows[0]?.name || 'Teammate',
    };

    const io = req.app.get('io');
    if (io) {
      io.to(`project_${projectId}`).emit('new_message', message);
    }

    res.status(201).json({ message });
  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

module.exports = router;
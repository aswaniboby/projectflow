const pool = require('../config/db');

async function recordActivity(req, { projectId, actorId, actionType, summary }) {
  try {
    const inserted = await pool.query(
      `INSERT INTO project_activities (project_id, actor_id, action_type, summary)
       VALUES ($1, $2, $3, $4)
       RETURNING id, project_id, actor_id, action_type, summary, created_at`,
      [projectId, actorId, actionType, summary]
    );

    let actorName = 'Teammate';
    if (actorId) {
      const userRes = await pool.query('SELECT name FROM users WHERE id = $1', [actorId]);
      if (userRes.rows[0]?.name) {
        actorName = userRes.rows[0].name;
      }
    }

    const activity = {
      ...inserted.rows[0],
      actor_name: actorName,
    };

    const io = req.app.get('io');
    if (io) {
      io.to(`project_${projectId}`).emit('activity_logged', activity);
    }

    return activity;
  } catch (err) {
    console.error('Record activity error:', err);
    return null;
  }
}

module.exports = { recordActivity };
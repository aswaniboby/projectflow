const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { recordActivity } = require('../utils/activityLogger');

const router = express.Router();

router.use(authMiddleware);

// GET /api/projects - Projects owned by or shared with the user + task counts
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         p.id,
         p.name,
         p.description,
         p.owner_id,
         p.created_at,
         COUNT(t.id)::int AS total_tasks,
         COUNT(t.id) FILTER (WHERE t.status = 'done')::int AS completed_tasks
       FROM projects p
       JOIN project_members pm ON pm.project_id = p.id
       LEFT JOIN tasks t ON t.project_id = p.id
       WHERE pm.user_id = $1
       GROUP BY p.id
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );

    res.json({ projects: result.rows });
  } catch (err) {
    console.error('Get projects error:', err);
    res.status(500).json({ error: 'Failed to load projects.' });
  }
});

// POST /api/projects - Create a new project & add owner to project_members
router.post('/', async (req, res) => {
  const { name, description } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Project name is required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO projects (name, description, owner_id)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name.trim(), description ? description.trim() : '', req.user.id]
    );

    await client.query(
      `INSERT INTO project_members (project_id, user_id, role)
       VALUES ($1, $2, 'owner')
       ON CONFLICT (project_id, user_id) DO NOTHING`,
      [result.rows[0].id, req.user.id]
    );

    await client.query('COMMIT');

    const project = {
      ...result.rows[0],
      total_tasks: 0,
      completed_tasks: 0,
    };

    res.status(201).json({ project });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create project error:', err);
    res.status(500).json({ error: 'Failed to create project.' });
  } finally {
    client.release();
  }
});

// POST /api/projects/:id/members - Invite a registered user by email
router.post('/:id/members', async (req, res) => {
  const projectId = Number(req.params.id);
  const { email } = req.body;

  if (!Number.isInteger(projectId)) {
    return res.status(400).json({ error: 'Invalid project ID.' });
  }

  if (!email || !email.trim()) {
    return res.status(400).json({ error: 'Member email is required.' });
  }

  try {
    const memberCheck = await pool.query(
      'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
      [projectId, req.user.id]
    );

    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ error: 'You do not have access to this project.' });
    }

    const userRes = await pool.query(
      'SELECT id, name, email FROM users WHERE LOWER(email) = LOWER($1)',
      [email.trim()]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'No registered user found with that email.' });
    }

    const invitedUser = userRes.rows[0];

    const insertMember = await pool.query(
      `INSERT INTO project_members (project_id, user_id, role)
       VALUES ($1, $2, 'member')
       ON CONFLICT (project_id, user_id) DO NOTHING
       RETURNING id`,
      [projectId, invitedUser.id]
    );

    if (insertMember.rowCount > 0) {
      await recordActivity(req, {
        projectId,
        actorId: req.user.id,
        actionType: 'member_invited',
        summary: `invited ${invitedUser.name} (${invitedUser.email}) to the project`,
      });
    }

    const membersRes = await pool.query(
      `SELECT u.id, u.name, u.email, pm.role
       FROM project_members pm
       JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = $1
       ORDER BY pm.id ASC`,
      [projectId]
    );

    res.status(201).json({ member: invitedUser, members: membersRes.rows });
  } catch (err) {
    console.error('Invite member error:', err);
    res.status(500).json({ error: 'Failed to add team member.' });
  }
});

// DELETE /api/projects/:id - Delete a project (owner only)
router.delete('/:id', async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId)) {
    return res.status(400).json({ error: 'Invalid project ID.' });
  }

  try {
    const deleted = await pool.query(
      'DELETE FROM projects WHERE id = $1 AND owner_id = $2 RETURNING id',
      [projectId, req.user.id]
    );

    if (deleted.rows.length === 0) {
      return res
        .status(404)
        .json({ error: 'Project not found or only the owner can delete it.' });
    }

    res.json({ deletedId: deleted.rows[0].id });
  } catch (err) {
    console.error('Delete project error:', err);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

// GET /api/projects/:id - Single project + members + tasks + messages + activities
router.get('/:id', async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId)) {
    return res.status(400).json({ error: 'Invalid project ID.' });
  }

  try {
    const projectRes = await pool.query(
      `SELECT p.*
       FROM projects p
       JOIN project_members pm ON pm.project_id = p.id
       WHERE p.id = $1 AND pm.user_id = $2`,
      [projectId, req.user.id]
    );

    if (projectRes.rows.length === 0) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    const membersRes = await pool.query(
      `SELECT u.id, u.name, u.email, pm.role
       FROM project_members pm
       JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = $1
       ORDER BY pm.id ASC`,
      [projectId]
    );

    const tasksRes = await pool.query(
      `SELECT t.*, u.name AS assignee_name
       FROM tasks t
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.project_id = $1
       ORDER BY t.position ASC, t.id ASC`,
      [projectId]
    );

    const messagesRes = await pool.query(
      `SELECT m.id, m.project_id, m.user_id, m.content, m.created_at, u.name AS sender_name
       FROM messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.project_id = $1
       ORDER BY m.created_at ASC
       LIMIT 100`,
      [projectId]
    );

    const activitiesRes = await pool.query(
      `SELECT a.id, a.project_id, a.actor_id, a.action_type, a.summary, a.created_at,
              COALESCE(u.name, 'Teammate') AS actor_name
       FROM project_activities a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.project_id = $1
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 40`,
      [projectId]
    );

    res.json({
      project: projectRes.rows[0],
      members: membersRes.rows,
      tasks: tasksRes.rows,
      messages: messagesRes.rows,
      activities: activitiesRes.rows,
    });
  } catch (err) {
    console.error('Get project detail error:', err);
    res.status(500).json({ error: 'Failed to fetch project details.' });
  }
});

module.exports = router;
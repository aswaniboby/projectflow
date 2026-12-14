const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { recordActivity } = require('../utils/activityLogger');

const router = express.Router();

router.use(authMiddleware);

const VALID_STATUSES = ['todo', 'in_progress', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];

const STATUS_LABELS = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

async function getTaskWithAssignee(taskId) {
  const res = await pool.query(
    `SELECT t.*, u.name AS assignee_name
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     WHERE t.id = $1`,
    [taskId]
  );
  return res.rows[0];
}

// POST /api/tasks - Create a task
router.post('/', async (req, res) => {
  const { project_id, title, description, status, priority, due_date, assignee_id } = req.body;

  if (!project_id || !title || !title.trim()) {
    return res.status(400).json({ error: 'project_id and title are required.' });
  }

  const taskStatus = VALID_STATUSES.includes(status) ? status : 'todo';
  const taskPriority = VALID_PRIORITIES.includes(priority) ? priority : 'medium';

  try {
    const memberCheck = await pool.query(
      'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
      [project_id, req.user.id]
    );

    if (memberCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Project not found or unauthorized.' });
    }

    const posRes = await pool.query(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM tasks WHERE project_id = $1 AND status = $2',
      [project_id, taskStatus]
    );

    const resolvedAssignee =
      assignee_id === '' || assignee_id === undefined ? req.user.id : assignee_id || null;

    const inserted = await pool.query(
      `INSERT INTO tasks (project_id, title, description, status, priority, assignee_id, due_date, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        project_id,
        title.trim(),
        description ? description.trim() : '',
        taskStatus,
        taskPriority,
        resolvedAssignee,
        due_date || null,
        posRes.rows[0].next_pos,
      ]
    );

    const task = await getTaskWithAssignee(inserted.rows[0].id);

    await recordActivity(req, {
      projectId: project_id,
      actorId: req.user.id,
      actionType: 'task_created',
      summary: `created task "${task.title}" in ${STATUS_LABELS[task.status]}`,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`project_${project_id}`).emit('task_created', task);
    }

    res.status(201).json({ task });
  } catch (err) {
    console.error('Create task error:', err);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

// PATCH /api/tasks/:id - Update a task
router.patch('/:id', async (req, res) => {
  const taskId = Number(req.params.id);
  const { title, description, status, priority, due_date, assignee_id, position } = req.body;

  if (!Number.isInteger(taskId)) {
    return res.status(400).json({ error: 'Invalid task ID.' });
  }

  try {
    const existingRes = await pool.query(
      `SELECT t.*
       FROM tasks t
       JOIN project_members pm ON pm.project_id = t.project_id
       WHERE t.id = $1 AND pm.user_id = $2`,
      [taskId, req.user.id]
    );

    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const current = existingRes.rows[0];
    const nextTitle = title !== undefined ? title.trim() : current.title;
    const nextDescription = description !== undefined ? description.trim() : current.description;
    const nextStatus = status && VALID_STATUSES.includes(status) ? status : current.status;
    const nextPriority = priority && VALID_PRIORITIES.includes(priority) ? priority : current.priority;
    const nextDueDate = due_date !== undefined ? due_date || null : current.due_date;
    const nextAssignee =
      assignee_id !== undefined ? (assignee_id ? Number(assignee_id) : null) : current.assignee_id;
    const nextPosition = position !== undefined ? Number(position) : current.position;

    await pool.query(
      `UPDATE tasks
       SET title = $1,
           description = $2,
           status = $3,
           priority = $4,
           due_date = $5,
           assignee_id = $6,
           position = $7
       WHERE id = $8`,
      [
        nextTitle,
        nextDescription,
        nextStatus,
        nextPriority,
        nextDueDate,
        nextAssignee,
        nextPosition,
        taskId,
      ]
    );

    const updatedTask = await getTaskWithAssignee(taskId);
    const statusChanged = nextStatus !== current.status;
    const detailsChanged =
      nextTitle !== current.title ||
      nextDescription !== current.description ||
      nextPriority !== current.priority ||
      String(nextDueDate || '') !== String(current.due_date || '') ||
      String(nextAssignee || '') !== String(current.assignee_id || '');

    if (statusChanged) {
      await recordActivity(req, {
        projectId: updatedTask.project_id,
        actorId: req.user.id,
        actionType: 'task_moved',
        summary: `moved "${updatedTask.title}" from ${STATUS_LABELS[current.status]} to ${STATUS_LABELS[nextStatus]}`,
      });
    } else if (detailsChanged) {
      await recordActivity(req, {
        projectId: updatedTask.project_id,
        actorId: req.user.id,
        actionType: 'task_updated',
        summary: `updated task "${updatedTask.title}"`,
      });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`project_${updatedTask.project_id}`).emit('task_updated', updatedTask);
    }

    res.json({ task: updatedTask });
  } catch (err) {
    console.error('Update task error:', err);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

// DELETE /api/tasks/:id - Delete a task
router.delete('/:id', async (req, res) => {
  const taskId = Number(req.params.id);

  if (!Number.isInteger(taskId)) {
    return res.status(400).json({ error: 'Invalid task ID.' });
  }

  try {
    const deletedRes = await pool.query(
      `DELETE FROM tasks t
       USING project_members pm
       WHERE t.id = $1 AND pm.project_id = t.project_id AND pm.user_id = $2
       RETURNING t.id, t.project_id`,
      [taskId, req.user.id]
    );

    if (deletedRes.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const deleted = deletedRes.rows[0];
    const io = req.app.get('io');
    if (io) {
      io.to(`project_${deleted.project_id}`).emit('task_deleted', { id: deleted.id });
    }

    res.json({ deletedId: deleted.id });
  } catch (err) {
    console.error('Delete task error:', err);
    res.status(500).json({ error: 'Failed to delete task.' });
  }
});

module.exports = router;
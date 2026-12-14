# ProjectFlow

A full-stack collaborative project management workspace built with **React (Vite + Tailwind CSS)**, **Node.js/Express**, **PostgreSQL**, and **Socket.IO**. ProjectFlow supports multi-user project collaboration, a drag-and-drop Kanban board, rich task modals, search and priority filtering, real-time team chat, and a live activity feed.

## Features

- **Authentication & Authorization:** User registration and login secured with password hashing and JSON Web Tokens (JWT).
- **Project Dashboard:** Create projects, track task completion progress bars, and delete owned projects with cascading cleanup.
- **Team Collaboration:** Invite registered users by email to share projects and assign tasks to specific team members.
- **Drag-and-Drop Kanban Board:** Move tasks across **To Do**, **In Progress**, and **Done** columns with optimistic UI updates and database persistence.
- **Task Edit Modal:** Update task titles, descriptions, priorities (`low`, `medium`, `high`), statuses, due dates (with overdue highlighting), and assignees.
- **Search & Priority Filtering:** Filter board tasks by keyword (title, description, or assignee) and priority level.
- **Real-Time Team Chat & Activity Feed:** Room-based Socket.IO broadcasts for chat messages and project events (task creation, moves, edits, and member invites).

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, React Router, `@hello-pangea/dnd`, `socket.io-client`, Axios, `lucide-react`
- **Backend:** Node.js, Express, Socket.IO, JWT, `pg`
- **Database:** PostgreSQL

## Database Schema

- `users`: Account credentials and profile details (`id`, `name`, `email`, `password_hash`, `created_at`).
- `projects`: Project metadata and owner reference (`id`, `name`, `description`, `owner_id`, `created_at`).
- `project_members`: Maps users to projects with roles (`owner` or `member`) for access control.
- `tasks`: Kanban items with status, priority, due date, position, and optional `assignee_id`.
- `messages`: Persistent project chat messages linked to `projects` and `users`.
- `project_activities`: Audit/activity events (`task_created`, `task_moved`, `task_updated`, `member_invited`).

## Real-Time Socket.IO Events

- **Client -> Server:** `join_project`, `leave_project`, `send_message`
- **Server -> Client:** `task_created`, `task_updated`, `task_deleted`, `receive_message`, `activity_logged`

## Local Setup

### 1. Database Setup (PostgreSQL)

Create the database (`projectflow_db`) and ensure your tables (`users`, `projects`, `project_members`, `tasks`, `messages`, `project_activities`) and foreign-key constraints are created.

### 2. Backend Server

```bash
cd server
npm install
cp .env.example .env
# Fill in your PostgreSQL credentials and JWT_SECRET in server/.env
npm run dev

Frontend Client
Bash
cd client
npm install
cp .env.example .env
npm run dev
API Server: http://localhost:5000

Client App: http://localhost:5173

Future Improvements
Refresh token rotation and stricter role-based permissions (owner vs. member).

Pagination or cursor loading for large chat histories and activity feeds.

Cloud deployment with managed PostgreSQL and production environment configuration.
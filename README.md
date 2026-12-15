# ProjectFlow

A full-stack collaborative project management application built with **React (Vite)**, **Node.js**, **Express**, **Socket.IO**, and **PostgreSQL**. ProjectFlow enables teams to create projects, invite collaborators, manage Kanban tasks across workflow stages, track live activity feeds, and communicate in real time.

## Live Demo

- **Frontend (Vercel):** https://projectflow-eta-sooty.vercel.app
- **Backend API (Render):** https://projectflow-api-c978.onrender.com

## Key Features

- **Authentication & Authorization:** JWT-based user registration, login, and protected routes with `bcryptjs` password hashing.
- **Project Management:** Create projects, view task progress counts (`total_tasks` and `completed_tasks`), invite registered users by email, and delete owned projects.
- **Kanban Task Board:** Organize tasks across **To Do**, **In Progress**, and **Done** columns with priorities (`low`, `medium`, `high`), due dates, assignees, ordering (`position`), search/filtering, and drag-and-drop updates.
- **Real-Time Collaboration:** Socket.IO project rooms (`project_<id>`) for live task updates and real-time team chat alongside persistent database history.
- **Activity Feed:** Automatic logging of project events such as member invitations, task creation, status transitions, and task edits.

## Tech Stack

- **Frontend:** React, Vite, React Router, Tailwind CSS, Socket.IO Client
- **Backend:** Node.js, Express, Socket.IO, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `cors`, `dotenv`
- **Database:** PostgreSQL (`pg`)
- **Deployment:** Vercel (Frontend), Render (Backend API & PostgreSQL)

## Project Structure

```text
projectflow/
├── client/                 # React + Vite frontend
│   ├── public/
│   ├── src/
│   └── vercel.json         # SPA fallback rewrite rules for direct route access
├── server/                 # Node.js + Express + Socket.IO backend
│   ├── config/             # PostgreSQL pool configuration
│   ├── middleware/         # JWT authentication middleware
│   ├── routes/             # authRoutes, projectRoutes, taskRoutes, messageRoutes
│   ├── utils/              # Activity logging helper
│   ├── schema.sql          # PostgreSQL database schema
│   └── index.js            # Express & Socket.IO server entry point
└── README.md




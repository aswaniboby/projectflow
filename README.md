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

Local Setup
1. Clone the Repository
Bash
git clone [https://github.com/](https://github.com/)<your-username>/<your-repo-name>.git
cd <your-repo-name>
2. Configure & Start the Backend
Bash
cd server
npm install
Create a server/.env file (do not commit this file):

Code snippet
PORT=5000
DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<database>
JWT_SECRET=your_strong_jwt_secret
CLIENT_URL=http://localhost:5173
Initialize the database tables using server/schema.sql, then start the API server:

Bash
npm start
3. Configure & Start the Frontend
Open a new terminal in the client directory:

Bash
cd client
npm install
Set your backend API and Socket.IO URLs in your client environment configuration (e.g., VITE_API_URL=http://localhost:5000), then start Vite:

Bash
npm run dev

Deployment Notes
Vercel SPA Routing: client/vercel.json rewrites all routes (/(.*)) to /index.html so direct visits and page refreshes on routes like /dashboard or /projects/1 do not return 404.

Render CORS & Sockets: Set CLIENT_URL in Render environment variables to https://projectflow-eta-sooty.vercel.app so both HTTP requests and Socket.IO connections are allowed.

Author
Built and deployed as a full-stack project management application.


### 3. Commit & Push to GitHub
Run these commands from `C:\Users\aswan\projectflow`:

```powershell
git add README.md
git commit -m "Add project README with live deployment URLs"
git push

require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const pool = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const projectRoutes = require("./routes/projectRoutes");
const taskRoutes = require("./routes/taskRoutes");
const messageRoutes = require("./routes/messageRoutes");

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  "http://localhost:5173",
  process.env.CLIENT_URL?.replace(/\/$/, ""),
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  },
});

app.set("io", io);

io.on("connection", (socket) => {
  socket.on("join_project", (projectId) => {
    socket.join(`project_${Number(projectId)}`);
  });

  socket.on("leave_project", (projectId) => {
    socket.leave(`project_${Number(projectId)}`);
  });

  socket.on("send_message", async ({ projectId, userId, content }) => {
    const pid = Number(projectId);
    const uid = Number(userId);
    const cleanContent = typeof content === "string" ? content.trim() : "";

    if (!Number.isInteger(pid) || !Number.isInteger(uid) || !cleanContent) {
      return;
    }

    try {
      const memberCheck = await pool.query(
        "SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2",
        [pid, uid]
      );
      if (memberCheck.rows.length === 0) return;

      const inserted = await pool.query(
        `INSERT INTO messages (project_id, user_id, content)
         VALUES ($1, $2, $3)
         RETURNING id, project_id, user_id, content, created_at`,
        [pid, uid, cleanContent]
      );

      const userRes = await pool.query("SELECT name FROM users WHERE id = $1", [uid]);
      const message = {
        ...inserted.rows[0],
        sender_name: userRes.rows[0]?.name || "Teammate",
      };

      io.to(`project_${pid}`).emit("receive_message", message);
    } catch (err) {
      console.error("Socket send_message error:", err);
    }
  });
});

app.get("/", (req, res) => {
  res.json({ status: "ProjectFlow API is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/messages", messageRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: "Internal server error" });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
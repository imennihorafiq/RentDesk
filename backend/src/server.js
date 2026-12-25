import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { pool } from "./db.js";
import authRoutes from "./routes/auth.js";
import rentdeskRoutes from "./routes/rentdesk.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDist = path.resolve(__dirname, "../../rentdesk-ui/dist");

const DEFAULT_PASSWORDS = {
  admin: "admin123",
  manager: "manager123",
};

async function ensurePendingUsersHashed() {
  try {
    const { rows } = await pool.query(
      "SELECT user_id, username FROM app_users WHERE password_hash = 'PENDING_HASH' ORDER BY user_id",
    );
    if (rows.length === 0) return;

    for (const user of rows) {
      const plain = DEFAULT_PASSWORDS[user.username] ?? "user123";
      const hash = await bcrypt.hash(plain, 10);
      await pool.query(
        "UPDATE app_users SET password_hash = $1 WHERE user_id = $2",
        [hash, user.user_id],
      );
    }
    console.log(`Auto-hashed ${rows.length} pending user(s) in app_users.`);
  } catch (err) {
    console.warn("Could not auto-hash app_users yet:", err.message);
  }
}

const app = express();
const PORT = Number(process.env.PORT ?? 4000);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  }),
);
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT current_database() AS db, current_user AS db_user, NOW() AS server_time",
    );
    res.json({ status: "ok", ...rows[0] });
  } catch (err) {
    res.status(500).json({ status: "error", error: err.message });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api", rentdeskRoutes);

// Serve built React app from the same server (single-URL mode!)
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(frontendDist, "index.html"));
  });
}

async function start() {
  await ensurePendingUsersHashed();
  app.listen(PORT, () => {
    console.log(`RentDesk running on http://localhost:${PORT}`);
    if (fs.existsSync(frontendDist)) {
      console.log(`Serving React frontend from ${frontendDist}`);
    } else {
      console.log("Frontend dist/ not built yet (run: cd rentdesk-ui && npm run build).");
    }
  });
}

start();
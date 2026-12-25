import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { pool } from "./db.js";
import authRoutes from "./routes/auth.js";
import rentdeskRoutes from "./routes/rentdesk.js";

dotenv.config();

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

app.listen(PORT, () => {
  console.log(`RentDesk API running on http://localhost:${PORT}`);
});
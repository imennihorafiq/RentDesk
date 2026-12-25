import bcrypt from "bcryptjs";
import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, signToken } from "../middleware/auth.js";

const router = Router();

router.post("/login", async (req, res) => {
  const username = String(req.body?.username ?? "").trim();
  const password = String(req.body?.password ?? "");

  if (!username || !password) {
    return res.status(400).json({ error: "Kullanıcı adı ve şifre zorunludur." });
  }

  try {
    const { rows } = await pool.query(
      "SELECT user_id, username, full_name, role, password_hash FROM app_users WHERE username = $1",
      [username],
    );
    const user = rows[0];
    if (!user || user.password_hash === "PENDING_HASH") {
      return res.status(401).json({ error: "Kullanıcı adı veya şifre hatalı." });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: "Kullanıcı adı veya şifre hatalı." });
    }

    const token = signToken(user);
    return res.json({
      data: {
        token,
        user: {
          userId: Number(user.user_id),
          username: user.username,
          fullName: user.full_name,
          role: user.role,
        },
      },
      notices: [],
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ data: req.user, notices: [] });
});

export default router;
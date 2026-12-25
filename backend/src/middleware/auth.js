import jwt from "jsonwebtoken";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is required.");
  }
  return secret;
}

export function signToken(user) {
  return jwt.sign(
    {
      userId: user.user_id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: "8h" },
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Oturum gerekli. Lütfen giriş yapın." });
  }
  try {
    req.user = jwt.verify(header.slice(7), getJwtSecret());
    return next();
  } catch {
    return res.status(401).json({ error: "Geçersiz veya süresi dolmuş oturum." });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({
      error: "Yetkisiz işlem: Bu işlem için admin rolü gereklidir.",
    });
  }
  return next();
}
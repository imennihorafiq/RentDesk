import bcrypt from "bcryptjs";
import { pool } from "../db.js";

const DEFAULT_PASSWORDS = {
  admin: "admin123",
  manager: "manager123",
};

async function main() {
  const { rows } = await pool.query("SELECT user_id, username, role FROM app_users ORDER BY user_id");

  for (const user of rows) {
    const plain = DEFAULT_PASSWORDS[user.username] ?? "user123";
    const hash = await bcrypt.hash(plain, 10);
    await pool.query("UPDATE app_users SET password_hash = $1 WHERE user_id = $2", [
      hash,
      user.user_id,
    ]);
  }

  console.log(`Updated bcrypt hashes for ${rows.length} users in app_users.`);
  console.log("Demo accounts: admin/admin123 (admin), manager/manager123 (admin), user/user123 (user)");
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
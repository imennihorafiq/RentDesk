import dotenv from "dotenv";
import pg from "pg";

dotenv.config();

// Keep PostgreSQL DATE columns as exact 'YYYY-MM-DD' strings (no UTC+3 shift!)
pg.types.setTypeParser(1082, (val) => val);

export const pool = new pg.Pool({
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME ?? "rentdesk",
  user: process.env.DB_USER ?? "postgres",
  password: process.env.DB_PASSWORD,
});

function toTriggerNotice(msg) {
  const text = msg.message ?? "PostgreSQL notification";
  let triggerName = "POSTGRESQL NOTICE";
  let severity = "info";

  if (text.toLowerCase().includes("cursor")) {
    triggerName = "fn_calculate_overdue_summary";
    severity = "info";
  } else if (text.toLowerCase().includes("alert logged") || text.includes("OVERDUE")) {
    triggerName = "trg_payment_overdue_alert";
    severity = "error";
  } else if (text.includes("PAID")) {
    triggerName = "trg_payment_overdue_alert";
    severity = "success";
  } else if (text.toLowerCase().includes("closed") || text.includes("AVAILABLE")) {
    triggerName = "trg_lease_apartment_status";
    severity = "warning";
  } else if (text.includes("OCCUPIED") || text.toLowerCase().includes("sequence")) {
    triggerName = "trg_lease_apartment_status";
    severity = "success";
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    triggerName,
    severity,
    message: `RAISE NOTICE: ${text}`,
    timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
  };
}

/**
 * Checks out a single DB client, captures any RAISE NOTICE emitted by
 * triggers or PL/pgSQL functions, and always releases the client safely.
 */
export async function runQueryWithNotices(text, params = []) {
  const client = await pool.connect();
  const notices = [];
  const onNotice = (msg) => notices.push(toTriggerNotice(msg));

  client.on("notice", onNotice);
  try {
    const result = await client.query(text, params);
    return { result, notices };
  } finally {
    client.removeListener("notice", onNotice);
    client.release();
  }
}

export function mapPgError(err) {
  switch (err?.code) {
    case "23503":
      return {
        status: 409,
        message:
          "ON DELETE RESTRICT kısıtı: Bu kayıt başka tabloda kullanıldığı için silinemiyor (önce ilişkili sözleşmeleri kontrol edin).",
      };
    case "23505":
      return {
        status: 409,
        message: `UNIQUE kısıtı ihlali: ${err.detail ?? "Bu değer zaten kayıtlı."}`,
      };
    case "23514":
      return {
        status: 400,
        message: `CHECK kısıtı ihlali (${err.constraint ?? "sayı/durum kısıtı"}): Girilen değer kurallara uymuyor.`,
      };
    default:
      return {
        status: 500,
        message: err?.message ?? "Veritabanı hatası oluştu.",
      };
  }
}
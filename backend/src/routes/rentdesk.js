import { Router } from "express";
import { mapPgError, pool, runQueryWithNotices } from "../db.js";
import {
  mapActiveLeaseView,
  mapApartment,
  mapDistrictHaving,
  mapLease,
  mapOverdueSummary,
  mapOwner,
  mapPayment,
  mapTenant,
  mapTenantScore,
} from "../mappers.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";

const router = Router();

// Bootstrap core tables for UI
router.get("/bootstrap", async (_req, res) => {
  try {
    const [owners, tenants, leases, payments] = await Promise.all([
      pool.query("SELECT * FROM owners ORDER BY owner_id"),
      pool.query("SELECT * FROM tenants ORDER BY tenant_id"),
      pool.query("SELECT * FROM leases ORDER BY lease_id DESC"),
      pool.query("SELECT * FROM payments ORDER BY payment_id DESC"),
    ]);

    res.json({
      data: {
        owners: owners.rows.map(mapOwner),
        tenants: tenants.rows.map(mapTenant),
        leases: leases.rows.map(mapLease),
        payments: payments.rows.map(mapPayment),
      },
      notices: [],
      meta: { sqlRef: "SELECT * FROM owners, tenants, leases, payments" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #5 & #7: Parameterized search using idx_apartments_district_rent
router.get("/apartments", async (req, res) => {
  try {
    const { district, minRent, maxRent } = req.query;
    const clauses = [];
    const params = [];

    if (district && district !== "ALL") {
      params.push(String(district));
      clauses.push(`district = $${params.length}`);
    }
    if (minRent !== undefined && minRent !== "") {
      params.push(Number(minRent));
      clauses.push(`monthly_rent >= $${params.length}`);
    }
    if (maxRent !== undefined && maxRent !== "") {
      params.push(Number(maxRent));
      clauses.push(`monthly_rent <= $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const sql = `SELECT * FROM apartments ${whereSql} ORDER BY apartment_id ASC`;
    const { rows } = await pool.query(sql, params);

    res.json({
      data: rows.map(mapApartment),
      notices: [],
      meta: {
        sqlRef: "idx_apartments_district_rent",
        scanMode: "INDEX SCAN",
      },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #3 (CHECK) & #4 (INSERT) — admin only
router.post("/apartments", requireAuth, requireAdmin, async (req, res) => {
  try {
    const {
      ownerId,
      buildingName,
      unitCode,
      district,
      floor,
      rooms,
      areaSqm,
      monthlyRent,
      status = "AVAILABLE",
    } = req.body;

    const sql = `
      INSERT INTO apartments
        (owner_id, building_name, unit_code, district, floor, rooms, area_sqm, monthly_rent, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;
    const params = [
      Number(ownerId),
      String(buildingName).trim(),
      String(unitCode).trim(),
      String(district).trim(),
      Number(floor),
      Number(rooms),
      Number(areaSqm),
      Number(monthlyRent),
      String(status),
    ];

    const { result, notices } = await runQueryWithNotices(sql, params);
    const created = mapApartment(result.rows[0]);

    res.status(201).json({
      data: created,
      notices: [
        ...notices,
        {
          id: `${Date.now()}-ins`,
          triggerName: "INSERT apartments",
          severity: "success",
          message: `Daire ${created.unitCode} (${created.district}) veritabanına eklendi.`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "INSERT INTO apartments (...) VALUES (...)" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #4 (UPDATE) — admin only
router.patch("/apartments/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const monthlyRent = Number(req.body?.monthlyRent);

    const { result, notices } = await runQueryWithNotices(
      "UPDATE apartments SET monthly_rent = $1 WHERE apartment_id = $2 RETURNING *",
      [monthlyRent, id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Daire bulunamadı." });
    }

    const updated = mapApartment(result.rows[0]);
    return res.json({
      data: updated,
      notices: [
        ...notices,
        {
          id: `${Date.now()}-upd`,
          triggerName: "UPDATE apartments",
          severity: "info",
          message: `${updated.unitCode} kirası ₺${updated.monthlyRent.toLocaleString("tr-TR")} olarak güncellendi.`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "UPDATE apartments SET monthly_rent = $1 WHERE apartment_id = $2" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #3 (ON DELETE RESTRICT) & #4 (DELETE) — admin only
router.delete("/apartments/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { result, notices } = await runQueryWithNotices(
      "DELETE FROM apartments WHERE apartment_id = $1 RETURNING apartment_id, unit_code",
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Daire bulunamadı." });
    }

    const removed = result.rows[0];
    return res.json({
      data: { deletedId: Number(removed.apartment_id) },
      notices: [
        ...notices,
        {
          id: `${Date.now()}-del`,
          triggerName: "DELETE apartments",
          severity: "warning",
          message: `Daire ${removed.unit_code} kalıcı olarak silindi.`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "DELETE FROM apartments WHERE apartment_id = $1" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #8 (SEQUENCE seq_lease_code) & #12 (Trigger 1: trg_lease_apartment_status)
router.post("/leases", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { apartmentId, tenantId, startDate, endDate, monthlyRent, depositAmount } = req.body;

    const aptCheck = await pool.query(
      "SELECT unit_code, status FROM apartments WHERE apartment_id = $1",
      [Number(apartmentId)],
    );
    if (aptCheck.rowCount === 0) {
      return res.status(404).json({ error: "Daire bulunamadı." });
    }
    if (aptCheck.rows[0].status === "OCCUPIED") {
      return res.status(409).json({
        error: `${aptCheck.rows[0].unit_code} dairesi zaten dolu.`,
      });
    }

    // Notice: lease_code is omitted so PostgreSQL SEQUENCE auto-assigns it!
    const sql = `
      INSERT INTO leases
        (apartment_id, tenant_id, start_date, end_date, monthly_rent, deposit_amount)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    const { result, notices } = await runQueryWithNotices(sql, [
      Number(apartmentId),
      Number(tenantId),
      startDate,
      endDate,
      Number(monthlyRent),
      Number(depositAmount),
    ]);

    return res.status(201).json({
      data: mapLease(result.rows[0]),
      notices,
      meta: { sqlRef: "nextval('seq_lease_code') + TRIGGER trg_lease_apartment_status" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// Close active lease -> fires Trigger 1
router.post("/leases/:id/terminate", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { result, notices } = await runQueryWithNotices(
      "UPDATE leases SET is_active = FALSE WHERE lease_id = $1 AND is_active = TRUE RETURNING *",
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Aktif sözleşme bulunamadı." });
    }

    return res.json({
      data: mapLease(result.rows[0]),
      notices,
      meta: { sqlRef: "TRIGGER trg_lease_apartment_status (AFTER UPDATE)" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #12 (Trigger 2: trg_payment_overdue_alert)
router.patch("/payments/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? "").toUpperCase();
    if (!["PAID", "PENDING", "OVERDUE"].includes(status)) {
      return res.status(400).json({ error: "Geçersiz ödeme durumu." });
    }

    const sql = `
      UPDATE payments
      SET status = $1::VARCHAR,
          paid_date = CASE WHEN $1::VARCHAR = 'PAID' THEN CURRENT_DATE ELSE NULL END
      WHERE payment_id = $2::INT
      RETURNING *
    `;
    const { result, notices } = await runQueryWithNotices(sql, [status, id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Ödeme kaydı bulunamadı." });
    }

    return res.json({
      data: mapPayment(result.rows[0]),
      notices,
      meta: { sqlRef: "TRIGGER trg_payment_overdue_alert (AFTER UPDATE)" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// Bonus: Read trigger audit log table
router.get("/alerts", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT alert_id, payment_id, message, created_at FROM payment_alerts ORDER BY created_at DESC LIMIT 30",
    );
    res.json({ data: rows, notices: [], meta: { sqlRef: "SELECT * FROM payment_alerts" } });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #6: VIEW
router.get("/views/active-leases", async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM v_active_lease_overview");
    res.json({
      data: rows.map(mapActiveLeaseView),
      notices: [],
      meta: { sqlRef: "SELECT * FROM v_active_lease_overview" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #9: UNION / INTERSECT / EXCEPT
router.get("/reports/set-operator", async (req, res) => {
  const mode = String(req.query.mode ?? "EXCEPT").toUpperCase();
  let sql = "";
  let sqlRef = "";

  if (mode === "UNION") {
    sql = `
      SELECT full_name AS label, 'EV SAHİBİ · ' || email AS detail FROM owners
      UNION
      SELECT full_name AS label, 'KİRACI · ' || email AS detail FROM tenants
      ORDER BY label
    `;
    sqlRef = "SELECT ... FROM owners UNION SELECT ... FROM tenants";
  } else if (mode === "INTERSECT") {
    sql = `
      SELECT district AS label, 'MÜSAİT ve DOLU daire mevcut' AS detail
      FROM apartments WHERE status = 'AVAILABLE'
      INTERSECT
      SELECT district AS label, 'MÜSAİT ve DOLU daire mevcut' AS detail
      FROM apartments WHERE status = 'OCCUPIED'
      ORDER BY label
    `;
    sqlRef = "district(AVAILABLE) INTERSECT district(OCCUPIED)";
  } else if (mode === "EXCEPT") {
    sql = `
      SELECT t.full_name AS label, 'GECİKME YOK · ' || t.phone AS detail
      FROM tenants t
      EXCEPT
      SELECT t.full_name AS label, 'GECİKME YOK · ' || t.phone AS detail
      FROM tenants t
      JOIN leases l ON l.tenant_id = t.tenant_id
      JOIN payments p ON p.lease_id = l.lease_id
      WHERE p.status = 'OVERDUE'
      ORDER BY label
    `;
    sqlRef = "tenants EXCEPT tenants_with_overdue_payments";
  } else {
    return res.status(400).json({ error: "mode UNION, INTERSECT veya EXCEPT olmalıdır." });
  }

  try {
    const { rows } = await pool.query(sql);
    return res.json({ data: rows, notices: [], meta: { sqlRef } });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #10: Aggregate + HAVING
router.get("/reports/district-having", async (req, res) => {
  const minUnits = Number(req.query.minUnits ?? 2);
  try {
    const sql = `
      SELECT
        district,
        COUNT(*)::INT AS unit_count,
        ROUND(AVG(monthly_rent))::INT AS avg_rent,
        SUM(monthly_rent)::INT AS total_potential_rent
      FROM apartments
      GROUP BY district
      HAVING COUNT(*) >= $1::INT
      ORDER BY total_potential_rent DESC
    `;
    const { rows } = await pool.query(sql, [minUnits]);
    res.json({
      data: rows.map(mapDistrictHaving),
      notices: [],
      meta: { sqlRef: `GROUP BY district HAVING COUNT(*) >= ${minUnits}` },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #11 Function 1: RECORD + CURSOR
router.get("/functions/overdue-summary", async (req, res) => {
  const rate = Number(req.query.rate ?? 8);
  try {
    const { result, notices } = await runQueryWithNotices(
      "SELECT * FROM fn_calculate_overdue_summary($1::NUMERIC)",
      [rate],
    );
    res.json({
      data: result.rows.map(mapOverdueSummary),
      notices,
      meta: { sqlRef: `fn_calculate_overdue_summary(${rate}) [RECORD + CURSOR]` },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #11 Function 2: Budget Search
router.get("/functions/budget-search", async (req, res) => {
  const maxBudget = Number(req.query.maxBudget ?? 40000);
  const district = String(req.query.district ?? "ALL");
  try {
    const { rows } = await pool.query(
      "SELECT * FROM fn_search_apartments_by_budget($1::VARCHAR, $2::NUMERIC)",
      [district, maxBudget],
    );
    res.json({
      data: rows.map(mapApartment),
      notices: [],
      meta: { sqlRef: `fn_search_apartments_by_budget('${district}', ${maxBudget})` },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// REQ #11 Function 3: Tenant Score
router.get("/functions/tenant-score/:tenantId", async (req, res) => {
  const tenantId = Number(req.params.tenantId);
  try {
    const { rows } = await pool.query(
      "SELECT * FROM fn_tenant_payment_score($1::INT)",
      [tenantId],
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Kiracı bulunamadı." });
    }
    return res.json({
      data: mapTenantScore(rows[0]),
      notices: [],
      meta: { sqlRef: `fn_tenant_payment_score(${tenantId})` },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

export default router;
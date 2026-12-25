import { Router } from "express";
import { mapPgError, pool, runQueryWithNotices } from "../db.js";
import {
  mapActiveLeaseView,
  mapAlert,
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
// Require login for EVERY data endpoint (read AND write!)
router.use(requireAuth);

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

// ================= APARTMENTS =================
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
    const { rows } = await pool.query(
      `SELECT * FROM apartments ${whereSql} ORDER BY apartment_id ASC`,
      params,
    );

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

router.post("/apartments", requireAuth, requireAdmin, async (req, res) => {
  try {
    const {
      ownerId,
      buildingName,
      unitCode,
      district,
      fullAddress,
      floor,
      rooms,
      areaSqm,
      monthlyRent,
      status = "AVAILABLE",
    } = req.body;

    const sql = `
      INSERT INTO apartments
        (owner_id, building_name, unit_code, district, full_address, floor, rooms, area_sqm, monthly_rent, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `;
    const { result, notices } = await runQueryWithNotices(sql, [
      Number(ownerId),
      String(buildingName).trim(),
      String(unitCode).trim(),
      String(district).trim(),
      String(fullAddress ?? "").trim() || `${String(district).trim()}/İstanbul`,
      Number(floor),
      Number(rooms),
      Number(areaSqm),
      Number(monthlyRent),
      String(status),
    ]);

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

router.patch("/apartments/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { monthlyRent, status, fullAddress } = req.body ?? {};
    const sets = [];
    const params = [];

    if (monthlyRent !== undefined) {
      params.push(Number(monthlyRent));
      sets.push(`monthly_rent = $${params.length}`);
    }

    if (fullAddress !== undefined) {
      params.push(String(fullAddress).trim());
      sets.push(`full_address = $${params.length}`);
    }

    if (status !== undefined) {
      const nextStatus = String(status).toUpperCase();
      if (!["AVAILABLE", "OCCUPIED", "MAINTENANCE"].includes(nextStatus)) {
        return res.status(400).json({ error: "Geçersiz daire durumu." });
      }

      const activeCheck = await pool.query(
        "SELECT lease_code FROM leases WHERE apartment_id = $1 AND is_active = TRUE LIMIT 1",
        [id],
      );
      const hasActive = activeCheck.rowCount > 0;

      if (nextStatus === "AVAILABLE" && hasActive) {
        return res.status(409).json({
          error: `Aktif sözleşme (${activeCheck.rows[0].lease_code}) varken daire MÜSAİT yapılamaz. Önce sözleşmeyi sonlandırın.`,
        });
      }
      if (nextStatus === "OCCUPIED" && !hasActive) {
        return res.status(409).json({
          error:
            "DOLU durumu yeni sözleşme oluşturulduğunda Trigger tarafından otomatik atanır.",
        });
      }

      params.push(nextStatus);
      sets.push(`status = $${params.length}`);
    }

    if (sets.length === 0) {
      return res.status(400).json({ error: "Güncellenecek alan belirtilmedi." });
    }

    params.push(id);
    const sql = `UPDATE apartments SET ${sets.join(", ")} WHERE apartment_id = $${params.length} RETURNING *`;
    const { result, notices } = await runQueryWithNotices(sql, params);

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
          message: `${updated.unitCode} güncellendi (Durum: ${updated.status}, Kira: ₺${updated.monthlyRent.toLocaleString("tr-TR")}).`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "UPDATE apartments SET ... WHERE apartment_id = $N" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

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
    if (err?.code === "23503") {
      return res.status(409).json({
        error:
          "ON DELETE RESTRICT: Bu daireye bağlı aktif veya geçmiş sözleşme kaydı bulunduğu için silinemiyor. Hiç sözleşmesi olmayan bir daireyi (örn. MD-204 veya TB-11) silebilirsiniz.",
      });
    }
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// ================= OWNERS (Ev Sahipleri) =================
router.post("/owners", requireAuth, requireAdmin, async (req, res) => {
  try {
    const fullName = String(req.body?.fullName ?? "").trim();
    const email = String(req.body?.email ?? "").trim();
    const phone = String(req.body?.phone ?? "").trim();

    if (!fullName || !email || !phone) {
      return res.status(400).json({ error: "Ad soyad, e-posta ve telefon zorunludur." });
    }

    const { rows } = await pool.query(
      "INSERT INTO owners (full_name, email, phone) VALUES ($1, $2, $3) RETURNING *",
      [fullName, email, phone],
    );
    const created = mapOwner(rows[0]);
    return res.status(201).json({
      data: created,
      notices: [
        {
          id: `${Date.now()}-own`,
          triggerName: "INSERT owners",
          severity: "success",
          message: `Ev sahibi ${created.fullName} eklendi.`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "INSERT INTO owners (...) VALUES (...)" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

router.delete("/owners/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { rows, rowCount } = await pool.query(
      "DELETE FROM owners WHERE owner_id = $1 RETURNING owner_id, full_name",
      [id],
    );
    if (rowCount === 0) {
      return res.status(404).json({ error: "Ev sahibi bulunamadı." });
    }
    return res.json({
      data: { deletedId: Number(rows[0].owner_id) },
      notices: [
        {
          id: `${Date.now()}-own-del`,
          triggerName: "DELETE owners",
          severity: "warning",
          message: `Ev sahibi ${rows[0].full_name} silindi.`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "DELETE FROM owners WHERE owner_id = $1" },
    });
  } catch (err) {
    if (err?.code === "23503") {
      return res.status(409).json({
        error:
          "ON DELETE RESTRICT: Bu ev sahibine kayıtlı daire bulunduğu için silinemiyor.",
      });
    }
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// ================= TENANTS (Kiracılar) =================
router.post("/tenants", requireAuth, requireAdmin, async (req, res) => {
  try {
    const fullName = String(req.body?.fullName ?? "").trim();
    const email = String(req.body?.email ?? "").trim();
    const phone = String(req.body?.phone ?? "").trim();
    const nationalIdMask = String(req.body?.nationalIdMask ?? "").trim() || "••• ••• 0000";

    if (!fullName || !email || !phone) {
      return res.status(400).json({ error: "Ad soyad, e-posta ve telefon zorunludur." });
    }

    const { rows } = await pool.query(
      "INSERT INTO tenants (full_name, email, phone, national_id_mask) VALUES ($1, $2, $3, $4) RETURNING *",
      [fullName, email, phone, nationalIdMask],
    );
    const created = mapTenant(rows[0]);
    return res.status(201).json({
      data: created,
      notices: [
        {
          id: `${Date.now()}-ten`,
          triggerName: "INSERT tenants",
          severity: "success",
          message: `Kiracı ${created.fullName} eklendi.`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "INSERT INTO tenants (...) VALUES (...)" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

router.delete("/tenants/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { rows, rowCount } = await pool.query(
      "DELETE FROM tenants WHERE tenant_id = $1 RETURNING tenant_id, full_name",
      [id],
    );
    if (rowCount === 0) {
      return res.status(404).json({ error: "Kiracı bulunamadı." });
    }
    return res.json({
      data: { deletedId: Number(rows[0].tenant_id) },
      notices: [
        {
          id: `${Date.now()}-ten-del`,
          triggerName: "DELETE tenants",
          severity: "warning",
          message: `Kiracı ${rows[0].full_name} silindi.`,
          timestamp: new Date().toLocaleTimeString("tr-TR", { hour12: false }),
        },
      ],
      meta: { sqlRef: "DELETE FROM tenants WHERE tenant_id = $1" },
    });
  } catch (err) {
    if (err?.code === "23503") {
      return res.status(409).json({
        error:
          "ON DELETE RESTRICT: Bu kiracıya bağlı aktif veya geçmiş sözleşme bulunduğu için silinemiyor.",
      });
    }
    const mapped = mapPgError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// ================= LEASES =================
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

// ================= PAYMENTS & ALERTS =================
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

router.get("/alerts", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT alert_id, payment_id, message, created_at FROM payment_alerts ORDER BY alert_id DESC LIMIT 30",
    );
    res.json({
      data: rows.map(mapAlert),
      notices: [],
      meta: { sqlRef: "SELECT * FROM payment_alerts ORDER BY alert_id DESC" },
    });
  } catch (err) {
    const mapped = mapPgError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ================= VIEWS, REPORTS, FUNCTIONS =================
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
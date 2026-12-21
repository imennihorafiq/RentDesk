
import {
  initialApartments,
  initialLeases,
  initialOwners,
  initialPayments,
  initialTenants,
} from "@/data/mockDb";
import type {
  ActiveLeaseViewRow,
  Apartment,
  ApiResponse,
  DistrictHavingRow,
  Lease,
  OverdueSummaryRow,
  Payment,
  PaymentStatus,
  TenantScoreResult,
  TriggerNotice,
} from "@/types/rentdesk";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

// Flip to false when we connect our Express + PostgreSQL server!
export const USE_MOCK_DB = true;

// In-memory placeholder store matching future PostgreSQL tables
let apartments = [...initialApartments];
const owners = [...initialOwners];
const tenants = [...initialTenants];
let leases = [...initialLeases];
let payments = [...initialPayments];
let leaseSequence = 13; // mirrors PostgreSQL SEQUENCE seq_lease_code
let aptSeq = 13;
let paySeq = 15;

function makeNotice(
  triggerName: string,
  severity: TriggerNotice["severity"],
  message: string,
): TriggerNotice {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    triggerName,
    severity,
    message,
    timestamp: new Date().toLocaleTimeString("en-GB", { hour12: false }),
  };
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResponse<T>> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error ?? "Database request failed");
  }
  return body as ApiResponse<T>;
}

export const rentdeskApi = {
  // Req #1, #5, #7: Parameterized search via INDEX idx_apartments_district_rent
  async listApartments(filters?: {
    district?: string;
    minRent?: number;
    maxRent?: number;
  }): Promise<ApiResponse<Apartment[]>> {
    if (!USE_MOCK_DB) {
      const params = new URLSearchParams();
      if (filters?.district) params.set("district", filters.district);
      if (filters?.minRent !== undefined) params.set("minRent", String(filters.minRent));
      if (filters?.maxRent !== undefined) params.set("maxRent", String(filters.maxRent));
      return fetchJson<Apartment[]>(`/apartments?${params.toString()}`);
    }

    const filtered = apartments.filter((a) => {
      if (filters?.district && filters.district !== "ALL" && a.district !== filters.district) {
        return false;
      }
      if (filters?.minRent !== undefined && a.monthlyRent < filters.minRent) return false;
      if (filters?.maxRent !== undefined && a.monthlyRent > filters.maxRent) return false;
      return true;
    });

    return {
      data: filtered,
      notices: [],
      meta: {
        sqlRef: "idx_apartments_district_rent",
        scanMode: "INDEX SCAN",
      },
    };
  },

  async listBootstrap() {
    if (!USE_MOCK_DB) {
      return fetchJson<{
        owners: typeof owners;
        tenants: typeof tenants;
        leases: Lease[];
        payments: Payment[];
      }>("/bootstrap");
    }
    return {
      data: { owners: [...owners], tenants: [...tenants], leases: [...leases], payments: [...payments] },
      notices: [],
      meta: { sqlRef: "SELECT * FROM owners, tenants, leases, payments" },
    };
  },

  // Req #3 (CHECK) & #4 (INSERT)
  async createApartment(
    input: Omit<Apartment, "apartmentId">,
  ): Promise<ApiResponse<Apartment>> {
    if (!USE_MOCK_DB) {
      return fetchJson<Apartment>("/apartments", {
        method: "POST",
        body: JSON.stringify(input),
      });
    }
    if (input.monthlyRent <= 0) {
      throw new Error("CHECK constraint chk_positive_rent failed: monthly_rent must be > 0.");
    }
    if (input.rooms < 1) {
      throw new Error("CHECK constraint chk_rooms failed: rooms must be >= 1.");
    }
    const created: Apartment = { ...input, apartmentId: aptSeq++ };
    apartments = [created, ...apartments];
    return {
      data: created,
      notices: [
        makeNotice(
          "INSERT apartments",
          "success",
          `Unit ${created.unitCode} inserted in ${created.district}.`,
        ),
      ],
      meta: { sqlRef: "INSERT INTO apartments (...) VALUES (...)" },
    };
  },

  // Req #4 (UPDATE)
  async updateApartmentRent(
    apartmentId: number,
    monthlyRent: number,
  ): Promise<ApiResponse<Apartment>> {
    if (!USE_MOCK_DB) {
      return fetchJson<Apartment>(`/apartments/${apartmentId}`, {
        method: "PATCH",
        body: JSON.stringify({ monthlyRent }),
      });
    }
    if (monthlyRent <= 0) {
      throw new Error("CHECK constraint chk_positive_rent failed: monthly_rent must be > 0.");
    }
    const target = apartments.find((a) => a.apartmentId === apartmentId);
    if (!target) throw new Error("Unit not found.");
    const updated = { ...target, monthlyRent };
    apartments = apartments.map((a) => (a.apartmentId === apartmentId ? updated : a));
    return {
      data: updated,
      notices: [
        makeNotice(
          "UPDATE apartments",
          "info",
          `${updated.unitCode} rent updated to ₺${monthlyRent.toLocaleString("tr-TR")}.`,
        ),
      ],
      meta: { sqlRef: "UPDATE apartments SET monthly_rent = $1 WHERE apartment_id = $2" },
    };
  },

  // Req #3 (ON DELETE RESTRICT) & #4 (DELETE)
  async deleteApartment(apartmentId: number): Promise<ApiResponse<{ deletedId: number }>> {
    if (!USE_MOCK_DB) {
      return fetchJson<{ deletedId: number }>(`/apartments/${apartmentId}`, {
        method: "DELETE",
      });
    }
    const hasActiveLease = leases.some(
      (l) => l.apartmentId === apartmentId && l.isActive,
    );
    if (hasActiveLease) {
      throw new Error(
        "ON DELETE RESTRICT violation: unit is referenced by an active lease. Terminate the lease first.",
      );
    }
    const removed = apartments.find((a) => a.apartmentId === apartmentId);
    apartments = apartments.filter((a) => a.apartmentId !== apartmentId);
    return {
      data: { deletedId: apartmentId },
      notices: [
        makeNotice(
          "DELETE apartments",
          "warning",
          `Unit ${removed?.unitCode ?? apartmentId} permanently deleted.`,
        ),
      ],
      meta: { sqlRef: "DELETE FROM apartments WHERE apartment_id = $1" },
    };
  },

  // Req #8 (SEQUENCE) & #12 (Trigger 1: auto-flip apartment status to OCCUPIED)
  async createLease(input: {
    apartmentId: number;
    tenantId: number;
    startDate: string;
    endDate: string;
    monthlyRent: number;
    depositAmount: number;
  }): Promise<ApiResponse<Lease>> {
    if (!USE_MOCK_DB) {
      return fetchJson<Lease>("/leases", {
        method: "POST",
        body: JSON.stringify(input),
      });
    }
    const apt = apartments.find((a) => a.apartmentId === input.apartmentId);
    if (!apt) throw new Error("Apartment not found.");
    if (apt.status === "OCCUPIED") {
      throw new Error(`Unit ${apt.unitCode} already has an active lease.`);
    }

    const code = `RD-2026-${String(leaseSequence++).padStart(4, "0")}`;
    const lease: Lease = {
      leaseId: leases.length + 1,
      leaseCode: code,
      ...input,
      isActive: true,
    };
    leases = [lease, ...leases];
    apartments = apartments.map((a) =>
      a.apartmentId === input.apartmentId ? { ...a, status: "OCCUPIED" } : a,
    );

    const newPayment: Payment = {
      paymentId: paySeq++,
      leaseId: lease.leaseId,
      dueDate: input.startDate,
      paidDate: null,
      amount: input.monthlyRent,
      status: "PENDING",
    };
    payments = [newPayment, ...payments];

    return {
      data: lease,
      notices: [
        makeNotice(
          "trg_lease_apartment_status",
          "success",
          `RAISE NOTICE: Sequence assigned ${code}. Unit ${apt.unitCode} status set to OCCUPIED.`,
        ),
      ],
      meta: { sqlRef: "nextval('seq_lease_code') + TRIGGER trg_lease_apartment_status" },
    };
  },

  async terminateLease(leaseId: number): Promise<ApiResponse<Lease>> {
    if (!USE_MOCK_DB) {
      return fetchJson<Lease>(`/leases/${leaseId}/terminate`, { method: "POST" });
    }
    const target = leases.find((l) => l.leaseId === leaseId);
    if (!target) throw new Error("Lease not found.");
    const updated = { ...target, isActive: false };
    leases = leases.map((l) => (l.leaseId === leaseId ? updated : l));
    apartments = apartments.map((a) =>
      a.apartmentId === target.apartmentId ? { ...a, status: "AVAILABLE" } : a,
    );
    const apt = apartments.find((a) => a.apartmentId === target.apartmentId);
    return {
      data: updated,
      notices: [
        makeNotice(
          "trg_lease_apartment_status",
          "warning",
          `RAISE NOTICE: Lease ${target.leaseCode} closed. Unit ${apt?.unitCode ?? ""} set to AVAILABLE.`,
        ),
      ],
      meta: { sqlRef: "TRIGGER trg_lease_apartment_status (AFTER UPDATE)" },
    };
  },

  // Req #12 (Trigger 2: Overdue Payment Alert)
  async updatePaymentStatus(
    paymentId: number,
    status: PaymentStatus,
  ): Promise<ApiResponse<Payment>> {
    if (!USE_MOCK_DB) {
      return fetchJson<Payment>(`/payments/${paymentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
    }
    const target = payments.find((p) => p.paymentId === paymentId);
    if (!target) throw new Error("Payment not found.");
    const updated: Payment = {
      ...target,
      status,
      paidDate: status === "PAID" ? new Date().toISOString().slice(0, 10) : null,
    };
    payments = payments.map((p) => (p.paymentId === paymentId ? updated : p));
    const lease = leases.find((l) => l.leaseId === target.leaseId);

    const notices: TriggerNotice[] =
      status === "OVERDUE"
        ? [
            makeNotice(
              "trg_payment_overdue_alert",
              "error",
              `RAISE NOTICE: Alert logged! Payment #${paymentId} (${lease?.leaseCode ?? ""}) marked OVERDUE for ₺${target.amount.toLocaleString("tr-TR")}.`,
            ),
          ]
        : [
            makeNotice(
              "trg_payment_overdue_alert",
              "success",
              `RAISE NOTICE: Payment #${paymentId} (${lease?.leaseCode ?? ""}) marked ${status}.`,
            ),
          ];

    return {
      data: updated,
      notices,
      meta: { sqlRef: "TRIGGER trg_payment_overdue_alert (AFTER UPDATE)" },
    };
  },

  // Req #6: VIEW v_active_lease_overview
  async getActiveLeaseView(): Promise<ApiResponse<ActiveLeaseViewRow[]>> {
    if (!USE_MOCK_DB) {
      return fetchJson<ActiveLeaseViewRow[]>("/views/active-leases");
    }
    const rows: ActiveLeaseViewRow[] = leases
      .filter((l) => l.isActive)
      .map((l) => {
        const apt = apartments.find((a) => a.apartmentId === l.apartmentId);
        const tenant = tenants.find((t) => t.tenantId === l.tenantId);
        const overdueCount = payments.filter(
          (p) => p.leaseId === l.leaseId && p.status === "OVERDUE",
        ).length;
        return {
          leaseCode: l.leaseCode,
          unitCode: apt?.unitCode ?? "-",
          district: apt?.district ?? "-",
          tenantName: tenant?.fullName ?? "-",
          monthlyRent: l.monthlyRent,
          endDate: l.endDate,
          overdueCount,
        };
      });
    return {
      data: rows,
      notices: [],
      meta: { sqlRef: "SELECT * FROM v_active_lease_overview" },
    };
  },

  // Req #9: Set operators (UNION / INTERSECT / EXCEPT)
  async runSetOperator(
    mode: "UNION" | "INTERSECT" | "EXCEPT",
  ): Promise<ApiResponse<Array<{ label: string; detail: string }>>> {
    if (!USE_MOCK_DB) {
      return fetchJson(`/reports/set-operator?mode=${mode}`);
    }
    if (mode === "UNION") {
      return {
        data: [
          ...owners.slice(0, 6).map((o) => ({ label: o.fullName, detail: `OWNER · ${o.email}` })),
          ...tenants.slice(0, 6).map((t) => ({ label: t.fullName, detail: `TENANT · ${t.email}` })),
        ],
        notices: [],
        meta: { sqlRef: "SELECT full_name FROM owners UNION SELECT full_name FROM tenants" },
      };
    }
    if (mode === "INTERSECT") {
      const available = new Set(apartments.filter((a) => a.status === "AVAILABLE").map((a) => a.district));
      const occupied = new Set(apartments.filter((a) => a.status === "OCCUPIED").map((a) => a.district));
      const shared = [...available].filter((d) => occupied.has(d));
      return {
        data: shared.map((d) => ({
          label: d,
          detail: "Has both AVAILABLE & OCCUPIED units",
        })),
        notices: [],
        meta: { sqlRef: "district(AVAILABLE) INTERSECT district(OCCUPIED)" },
      };
    }
    const overdueTenantIds = new Set(
      payments
        .filter((p) => p.status === "OVERDUE")
        .map((p) => leases.find((l) => l.leaseId === p.leaseId)?.tenantId)
        .filter(Boolean),
    );
    const clean = tenants.filter((t) => !overdueTenantIds.has(t.tenantId));
    return {
      data: clean.map((t) => ({ label: t.fullName, detail: `NO OVERDUE · ${t.phone}` })),
      notices: [],
      meta: { sqlRef: "tenants EXCEPT tenants_with_overdue_payments" },
    };
  },

  // Req #10: Aggregate + HAVING
  async getDistrictHaving(minUnits: number): Promise<ApiResponse<DistrictHavingRow[]>> {
    if (!USE_MOCK_DB) {
      return fetchJson(`/reports/district-having?minUnits=${minUnits}`);
    }
    const grouped = new Map<string, Apartment[]>();
    for (const a of apartments) {
      const list = grouped.get(a.district) ?? [];
      list.push(a);
      grouped.set(a.district, list);
    }
    const rows: DistrictHavingRow[] = [...grouped.entries()]
      .filter(([, list]) => list.length >= minUnits)
      .map(([district, list]) => {
        const total = list.reduce((sum, x) => sum + x.monthlyRent, 0);
        return {
          district,
          unitCount: list.length,
          avgRent: Math.round(total / list.length),
          totalPotentialRent: total,
        };
      })
      .sort((a, b) => b.totalPotentialRent - a.totalPotentialRent);
    return {
      data: rows,
      notices: [],
      meta: { sqlRef: `GROUP BY district HAVING COUNT(*) >= ${minUnits}` },
    };
  },

  // Req #11 (Function 1 — uses RECORD + CURSOR in PostgreSQL!)
  async fnOverdueSummary(
    lateFeeRatePct: number,
  ): Promise<ApiResponse<OverdueSummaryRow[]>> {
    if (!USE_MOCK_DB) {
      return fetchJson(`/functions/overdue-summary?rate=${lateFeeRatePct}`);
    }
    const byLease = new Map<number, { count: number; owed: number }>();
    for (const p of payments.filter((x) => x.status === "OVERDUE")) {
      const entry = byLease.get(p.leaseId) ?? { count: 0, owed: 0 };
      entry.count += 1;
      entry.owed += p.amount;
      byLease.set(p.leaseId, entry);
    }
    const rows: OverdueSummaryRow[] = [...byLease.entries()].map(([leaseId, info]) => {
      const lease = leases.find((l) => l.leaseId === leaseId);
      const apt = apartments.find((a) => a.apartmentId === lease?.apartmentId);
      const tenant = tenants.find((t) => t.tenantId === lease?.tenantId);
      return {
        tenantName: tenant?.fullName ?? "-",
        unitCode: apt?.unitCode ?? "-",
        overduePayments: info.count,
        totalOwed: info.owed,
        lateFee: Math.round(info.owed * (lateFeeRatePct / 100)),
      };
    });
    return {
      data: rows,
      notices: [
        makeNotice(
          "fn_calculate_overdue_summary",
          "info",
          `Cursor scanned ${rows.length} overdue lease(s) at ${lateFeeRatePct}% fee rate.`,
        ),
      ],
      meta: { sqlRef: `fn_calculate_overdue_summary(${lateFeeRatePct}) [RECORD + CURSOR]` },
    };
  },

  // Req #11 (Function 2)
  async fnBudgetSearch(
    maxBudget: number,
    district: string,
  ): Promise<ApiResponse<Apartment[]>> {
    if (!USE_MOCK_DB) {
      return fetchJson(
        `/functions/budget-search?maxBudget=${maxBudget}&district=${encodeURIComponent(district)}`,
      );
    }
    const rows = apartments.filter(
      (a) =>
        a.monthlyRent <= maxBudget &&
        (district === "ALL" || a.district === district),
    );
    return {
      data: rows,
      notices: [],
      meta: { sqlRef: `fn_search_apartments_by_budget('${district}', ${maxBudget})` },
    };
  },

  // Req #11 (Function 3)
  async fnTenantPaymentScore(
    tenantId: number,
  ): Promise<ApiResponse<TenantScoreResult>> {
    if (!USE_MOCK_DB) {
      return fetchJson(`/functions/tenant-score/${tenantId}`);
    }
    const tenant = tenants.find((t) => t.tenantId === tenantId);
    const tenantLeaseIds = new Set(
      leases.filter((l) => l.tenantId === tenantId).map((l) => l.leaseId),
    );
    const tenantPayments = payments.filter((p) => tenantLeaseIds.has(p.leaseId));
    const paidCount = tenantPayments.filter((p) => p.status === "PAID").length;
    const overdueCount = tenantPayments.filter((p) => p.status === "OVERDUE").length;
    const score = Math.max(0, Math.min(100, 82 + paidCount * 6 - overdueCount * 22));
    const tier = score >= 85 ? "EXCELLENT" : score >= 60 ? "GOOD" : "WATCH";
    return {
      data: {
        tenantName: tenant?.fullName ?? "Unknown",
        paidCount,
        overdueCount,
        score,
        tier,
      },
      notices: [],
      meta: { sqlRef: `fn_tenant_payment_score(${tenantId})` },
    };
  },
};
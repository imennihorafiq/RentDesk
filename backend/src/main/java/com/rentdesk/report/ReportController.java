package com.rentdesk.report;

import com.rentdesk.apartment.Apartment;
import com.rentdesk.common.ApiException;
import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.Database;
import com.rentdesk.common.Database.Result;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** SQL Lab ekranı: view, küme operatörleri, HAVING ve PL/pgSQL fonksiyonları. */
@RestController
@RequestMapping("/api")
class ReportController {

    record ActiveLease(String leaseCode, String unitCode, String district, String tenantName, BigDecimal monthlyRent,
                       LocalDate endDate, int overdueCount) {
    }

    record LabelDetail(String label, String detail) {
    }

    record DistrictSummary(String district, int unitCount, long avgRent, long totalPotentialRent) {
    }

    record OverdueSummary(String tenantName, String unitCode, int overduePayments, BigDecimal totalOwed,
                          BigDecimal lateFee) {
    }

    record TenantScore(String tenantName, int paidCount, int overdueCount, int score, String tier) {
    }

    private final Database db;

    ReportController(Database db) {
        this.db = db;
    }

    @GetMapping("/views/active-leases")
    ApiResponse<List<ActiveLease>> activeLeases() {
        String sql = "SELECT * FROM v_active_lease_overview";
        return ApiResponse.of(db.list(sql, (rs, i) -> new ActiveLease(rs.getString("lease_code"),
                rs.getString("unit_code"), rs.getString("district"), rs.getString("tenant_name"),
                rs.getBigDecimal("monthly_rent"), rs.getObject("end_date", LocalDate.class),
                rs.getInt("overdue_count"))), sql);
    }

    @GetMapping("/reports/set-operator")
    ApiResponse<List<LabelDetail>> setOperator(@RequestParam(defaultValue = "EXCEPT") String mode) {
        return switch (mode.toUpperCase(Locale.ROOT)) {
            case "UNION" -> labels("""
                    SELECT full_name AS label, 'EV SAHİBİ · ' || email AS detail FROM owners
                    UNION
                    SELECT full_name AS label, 'KİRACI · ' || email AS detail FROM tenants
                    ORDER BY label
                    """, "SELECT ... FROM owners UNION SELECT ... FROM tenants");
            case "INTERSECT" -> labels("""
                    SELECT district AS label, 'MÜSAİT ve DOLU daire mevcut' AS detail
                    FROM apartments WHERE status = 'AVAILABLE'
                    INTERSECT
                    SELECT district AS label, 'MÜSAİT ve DOLU daire mevcut' AS detail
                    FROM apartments WHERE status = 'OCCUPIED'
                    ORDER BY label
                    """, "district(AVAILABLE) INTERSECT district(OCCUPIED)");
            case "EXCEPT" -> labels("""
                    SELECT t.full_name AS label, 'GECİKME YOK · ' || t.phone AS detail
                    FROM tenants t
                    EXCEPT
                    SELECT t.full_name AS label, 'GECİKME YOK · ' || t.phone AS detail
                    FROM tenants t
                    JOIN leases l ON l.tenant_id = t.tenant_id
                    JOIN payments p ON p.lease_id = l.lease_id
                    WHERE p.status = 'OVERDUE'
                    ORDER BY label
                    """, "tenants EXCEPT tenants_with_overdue_payments");
            default -> throw ApiException.badRequest("mode UNION, INTERSECT veya EXCEPT olmalıdır.");
        };
    }

    private ApiResponse<List<LabelDetail>> labels(String sql, String sqlRef) {
        return ApiResponse.of(
                db.list(sql, (rs, i) -> new LabelDetail(rs.getString("label"), rs.getString("detail"))), sqlRef);
    }

    @GetMapping("/reports/district-having")
    ApiResponse<List<DistrictSummary>> districtHaving(@RequestParam(defaultValue = "2") int minUnits) {
        return ApiResponse.of(db.list("""
                        SELECT district,
                               COUNT(*) AS unit_count,
                               ROUND(AVG(monthly_rent)) AS avg_rent,
                               ROUND(SUM(monthly_rent)) AS total_potential_rent
                        FROM apartments
                        GROUP BY district
                        HAVING COUNT(*) >= ?
                        ORDER BY total_potential_rent DESC
                        """,
                (rs, i) -> new DistrictSummary(rs.getString("district"), rs.getInt("unit_count"),
                        rs.getLong("avg_rent"), rs.getLong("total_potential_rent")),
                minUnits), "GROUP BY district HAVING COUNT(*) >= " + minUnits);
    }

    @GetMapping("/functions/overdue-summary")
    ApiResponse<List<OverdueSummary>> overdueSummary(@RequestParam(defaultValue = "8") BigDecimal rate) {
        Result<OverdueSummary> result = db.run("SELECT * FROM fn_calculate_overdue_summary(?)",
                (rs, i) -> new OverdueSummary(rs.getString("tenant_name"), rs.getString("unit_code"),
                        rs.getInt("overdue_payments"), rs.getBigDecimal("total_owed"), rs.getBigDecimal("late_fee")),
                rate);
        return ApiResponse.of(result.rows(), result.notices(),
                "fn_calculate_overdue_summary(" + rate.toPlainString() + ") [RECORD + CURSOR]");
    }

    @GetMapping("/functions/budget-search")
    ApiResponse<List<Apartment>> budgetSearch(@RequestParam(defaultValue = "40000") BigDecimal maxBudget,
                                              @RequestParam(defaultValue = "ALL") String district) {
        return ApiResponse.of(
                db.list("SELECT * FROM fn_search_apartments_by_budget(?, ?)", Apartment::map, district, maxBudget),
                "fn_search_apartments_by_budget('" + district + "', " + maxBudget.toPlainString() + ")");
    }

    @GetMapping("/functions/tenant-score/{tenantId}")
    ApiResponse<TenantScore> tenantScore(@PathVariable int tenantId) {
        // Fonksiyon olmayan kiracıda RAISE EXCEPTION ile durur; 404 dönebilmek için önce bakılır.
        if (db.list("SELECT 1 FROM tenants WHERE tenant_id = ?", (rs, i) -> 1, tenantId).isEmpty()) {
            throw ApiException.notFound("Kiracı bulunamadı.");
        }
        TenantScore score = db.list("SELECT * FROM fn_tenant_payment_score(?)",
                (rs, i) -> new TenantScore(rs.getString("tenant_name"), rs.getInt("paid_count"),
                        rs.getInt("overdue_count"), rs.getInt("score"), rs.getString("tier")),
                tenantId).getFirst();
        return ApiResponse.of(score, "fn_tenant_payment_score(" + tenantId + ")");
    }
}

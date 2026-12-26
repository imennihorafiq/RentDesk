package com.rentdesk.payment;

import com.rentdesk.common.ApiException;
import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.Database;
import com.rentdesk.common.Database.Result;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class PaymentController {

    private static final Set<String> STATUSES = Set.of("PAID", "PENDING", "OVERDUE");

    record StatusRequest(String status) {
    }

    record PaymentAlert(long alertId, long paymentId, String message, Instant createdAt) {
    }

    private final Database db;

    PaymentController(Database db) {
        this.db = db;
    }

    /** OVERDUE'ya geçişte uyarı kaydını trg_payment_overdue_alert trigger'ı yazar. */
    @PatchMapping("/payments/{id}")
    ApiResponse<Payment> updateStatus(@PathVariable long id, @RequestBody StatusRequest request) {
        String status = request.status() == null ? "" : request.status().toUpperCase(Locale.ROOT);
        if (!STATUSES.contains(status)) {
            throw ApiException.badRequest("Geçersiz ödeme durumu.");
        }
        Result<Payment> result = db.run("""
                        UPDATE payments
                        SET status = ?, paid_date = CASE WHEN ? THEN CURRENT_DATE END
                        WHERE payment_id = ?
                        RETURNING *
                        """,
                Payment::map, status, status.equals("PAID"), id);
        Payment payment = result.first().orElseThrow(() -> ApiException.notFound("Ödeme kaydı bulunamadı."));
        return ApiResponse.of(payment, result.notices(), "TRIGGER trg_payment_overdue_alert (AFTER UPDATE)");
    }

    @GetMapping("/alerts")
    ApiResponse<List<PaymentAlert>> alerts() {
        List<PaymentAlert> alerts = db.list(
                "SELECT alert_id, payment_id, message, created_at FROM payment_alerts ORDER BY alert_id DESC LIMIT 30",
                (rs, i) -> new PaymentAlert(rs.getLong("alert_id"), rs.getLong("payment_id"), rs.getString("message"),
                        rs.getTimestamp("created_at").toInstant()));
        return ApiResponse.of(alerts, "SELECT * FROM payment_alerts ORDER BY alert_id DESC");
    }
}

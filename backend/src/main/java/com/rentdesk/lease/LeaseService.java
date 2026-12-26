package com.rentdesk.lease;

import com.rentdesk.common.ApiException;
import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.Database;
import com.rentdesk.common.Database.Result;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class LeaseService {

    private record Unit(String code, String status) {
    }

    private final Database db;

    LeaseService(Database db) {
        this.db = db;
    }

    /** Daire satırı kilitlenir; aynı anda gelen iki istek aynı daireyi kiralayamaz. */
    @Transactional
    public ApiResponse<Lease> create(LeaseController.CreateRequest r) {
        Unit unit = db.list("SELECT unit_code, status FROM apartments WHERE apartment_id = ? FOR UPDATE",
                        (rs, i) -> new Unit(rs.getString("unit_code"), rs.getString("status")), r.apartmentId())
                .stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("Daire bulunamadı."));
        if (unit.status().equals("OCCUPIED")) {
            throw ApiException.conflict(unit.code() + " dairesi zaten dolu.");
        }

        // lease_code'u sequence üretir; daire durumunu ve ilk ödemeyi trigger yazar.
        Result<Lease> result = db.run("""
                        INSERT INTO leases (apartment_id, tenant_id, start_date, end_date, monthly_rent, deposit_amount)
                        VALUES (?, ?, ?, ?, ?, ?)
                        RETURNING *
                        """,
                Lease::map, r.apartmentId(), r.tenantId(), r.startDate(), r.endDate(), r.monthlyRent(),
                r.depositAmount());
        return ApiResponse.of(result.first().orElseThrow(), result.notices(),
                "nextval('seq_lease_code') + TRIGGER trg_lease_apartment_status");
    }

    public ApiResponse<Lease> terminate(long id) {
        Result<Lease> result = db.run(
                "UPDATE leases SET is_active = FALSE WHERE lease_id = ? AND is_active RETURNING *", Lease::map, id);
        Lease lease = result.first().orElseThrow(() -> ApiException.notFound("Aktif sözleşme bulunamadı."));
        return ApiResponse.of(lease, result.notices(), "TRIGGER trg_lease_apartment_status (AFTER UPDATE)");
    }
}

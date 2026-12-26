package com.rentdesk.report;

import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.Database;
import com.rentdesk.lease.Lease;
import com.rentdesk.payment.Payment;
import com.rentdesk.person.Owner;
import com.rentdesk.person.Tenant;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Arayüzün açılışta tek istekte aldığı listeler. */
@RestController
class BootstrapController {

    record Bootstrap(List<Owner> owners, List<Tenant> tenants, List<Lease> leases, List<Payment> payments) {
    }

    private final Database db;

    BootstrapController(Database db) {
        this.db = db;
    }

    @GetMapping("/api/bootstrap")
    ApiResponse<Bootstrap> bootstrap() {
        return ApiResponse.of(new Bootstrap(
                db.list("SELECT * FROM owners ORDER BY owner_id", Owner::map),
                db.list("SELECT * FROM tenants ORDER BY tenant_id", Tenant::map),
                db.list("SELECT * FROM leases ORDER BY lease_id DESC", Lease::map),
                db.list("SELECT * FROM payments ORDER BY payment_id DESC", Payment::map)),
                "SELECT * FROM owners, tenants, leases, payments");
    }
}

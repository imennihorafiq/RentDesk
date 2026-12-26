package com.rentdesk.lease;

import com.rentdesk.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/leases")
class LeaseController {

    private static final String REQUIRED = "Daire, kiracı, tarihler, kira ve depozito zorunludur.";

    record CreateRequest(@NotNull(message = REQUIRED) Long apartmentId, @NotNull(message = REQUIRED) Long tenantId,
                         @NotNull(message = REQUIRED) LocalDate startDate, @NotNull(message = REQUIRED) LocalDate endDate,
                         @NotNull(message = REQUIRED) BigDecimal monthlyRent,
                         @NotNull(message = REQUIRED) BigDecimal depositAmount) {
    }

    private final LeaseService leases;

    LeaseController(LeaseService leases) {
        this.leases = leases;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ApiResponse<Lease> create(@Valid @RequestBody CreateRequest request) {
        return leases.create(request);
    }

    @PostMapping("/{id}/terminate")
    ApiResponse<Lease> terminate(@PathVariable long id) {
        return leases.terminate(id);
    }
}

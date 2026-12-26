package com.rentdesk.apartment;

import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.DeletedId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/apartments")
class ApartmentController {

    private static final String REQUIRED = "Daire bilgilerinin tamamı zorunludur.";

    /** Aralık kuralları bilerek burada tekrarlanmaz: onları veritabanındaki CHECK kısıtları denetler. */
    record CreateRequest(@NotNull(message = REQUIRED) Long ownerId, @NotBlank(message = REQUIRED) String buildingName,
                         @NotBlank(message = REQUIRED) String unitCode, @NotBlank(message = REQUIRED) String district,
                         String fullAddress, @NotNull(message = REQUIRED) Integer floor,
                         @NotNull(message = REQUIRED) Integer rooms, @NotNull(message = REQUIRED) Integer areaSqm,
                         @NotNull(message = REQUIRED) BigDecimal monthlyRent, String status) {
    }

    record UpdateRequest(BigDecimal monthlyRent, String status, String fullAddress) {
    }

    private final ApartmentService apartments;

    ApartmentController(ApartmentService apartments) {
        this.apartments = apartments;
    }

    @GetMapping
    ApiResponse<List<Apartment>> search(@RequestParam(required = false) String district,
                                        @RequestParam(required = false) BigDecimal minRent,
                                        @RequestParam(required = false) BigDecimal maxRent) {
        return apartments.search(district, minRent, maxRent);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ApiResponse<Apartment> create(@Valid @RequestBody CreateRequest request) {
        return apartments.create(request);
    }

    @PatchMapping("/{id}")
    ApiResponse<Apartment> update(@PathVariable long id, @RequestBody UpdateRequest request) {
        return apartments.update(id, request);
    }

    @DeleteMapping("/{id}")
    ApiResponse<DeletedId> delete(@PathVariable long id) {
        return apartments.delete(id);
    }
}

package com.rentdesk.person;

import com.rentdesk.common.ApiException;
import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.Database;
import com.rentdesk.common.Database.Result;
import com.rentdesk.common.DeletedId;
import com.rentdesk.common.Notice;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Ev sahibi ve kiracı ekleme/silme. */
@RestController
@RequestMapping("/api")
class PersonController {

    private static final String REQUIRED = "Ad soyad, e-posta ve telefon zorunludur.";

    record PersonRequest(@NotBlank(message = REQUIRED) String fullName, @NotBlank(message = REQUIRED) String email,
                         @NotBlank(message = REQUIRED) String phone, String nationalIdMask) {
    }

    private final Database db;

    PersonController(Database db) {
        this.db = db;
    }

    @PostMapping("/owners")
    @ResponseStatus(HttpStatus.CREATED)
    ApiResponse<Owner> createOwner(@Valid @RequestBody PersonRequest r) {
        Owner created = db.run("INSERT INTO owners (full_name, email, phone) VALUES (?, ?, ?) RETURNING *",
                Owner::map, r.fullName().trim(), r.email().trim(), r.phone().trim()).first().orElseThrow();
        return ApiResponse.of(created,
                List.of(Notice.of("INSERT owners", "success", "Ev sahibi " + created.fullName() + " eklendi.")),
                "INSERT INTO owners (...) VALUES (...)");
    }

    @DeleteMapping("/owners/{id}")
    ApiResponse<DeletedId> deleteOwner(@PathVariable long id) {
        Result<String> result = db.delete("DELETE FROM owners WHERE owner_id = ? RETURNING full_name",
                (rs, i) -> rs.getString("full_name"), id,
                "ON DELETE RESTRICT: Bu ev sahibine kayıtlı daire bulunduğu için silinemiyor.");
        String name = result.first().orElseThrow(() -> ApiException.notFound("Ev sahibi bulunamadı."));
        return ApiResponse.of(new DeletedId(id),
                List.of(Notice.of("DELETE owners", "warning", "Ev sahibi " + name + " silindi.")),
                "DELETE FROM owners WHERE owner_id = ?");
    }

    @PostMapping("/tenants")
    @ResponseStatus(HttpStatus.CREATED)
    ApiResponse<Tenant> createTenant(@Valid @RequestBody PersonRequest r) {
        String mask = r.nationalIdMask() == null || r.nationalIdMask().isBlank()
                ? "••• ••• 0000"
                : r.nationalIdMask().trim();
        Tenant created = db.run(
                "INSERT INTO tenants (full_name, email, phone, national_id_mask) VALUES (?, ?, ?, ?) RETURNING *",
                Tenant::map, r.fullName().trim(), r.email().trim(), r.phone().trim(), mask).first().orElseThrow();
        return ApiResponse.of(created,
                List.of(Notice.of("INSERT tenants", "success", "Kiracı " + created.fullName() + " eklendi.")),
                "INSERT INTO tenants (...) VALUES (...)");
    }

    @DeleteMapping("/tenants/{id}")
    ApiResponse<DeletedId> deleteTenant(@PathVariable long id) {
        Result<String> result = db.delete("DELETE FROM tenants WHERE tenant_id = ? RETURNING full_name",
                (rs, i) -> rs.getString("full_name"), id,
                "ON DELETE RESTRICT: Bu kiracıya bağlı aktif veya geçmiş sözleşme bulunduğu için silinemiyor.");
        String name = result.first().orElseThrow(() -> ApiException.notFound("Kiracı bulunamadı."));
        return ApiResponse.of(new DeletedId(id),
                List.of(Notice.of("DELETE tenants", "warning", "Kiracı " + name + " silindi.")),
                "DELETE FROM tenants WHERE tenant_id = ?");
    }
}

package com.rentdesk.apartment;

import com.rentdesk.common.ApiException;
import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.Database;
import com.rentdesk.common.Database.Result;
import com.rentdesk.common.DeletedId;
import com.rentdesk.common.Notice;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ApartmentService {

    private static final String SEARCH_INDEX = "idx_apartments_district_rent";
    private static final Set<String> STATUSES = Set.of("AVAILABLE", "OCCUPIED", "MAINTENANCE");

    private record DeletedApartment(long id, String unitCode) {
    }

    private final Database db;

    ApartmentService(Database db) {
        this.db = db;
    }

    /**
     * Tablo çok küçük olduğundan planlayıcı index yerine tam taramayı seçer. Filtreli aramada
     * tam tarama yalnızca bu transaction için kapatılır; arayüze gerçek plan bildirilir.
     */
    @Transactional
    public ApiResponse<List<Apartment>> search(String district, BigDecimal minRent, BigDecimal maxRent) {
        List<String> conditions = new ArrayList<>();
        List<Object> params = new ArrayList<>();
        if (district != null && !district.isBlank() && !district.equals("ALL")) {
            conditions.add("district = ?");
            params.add(district);
        }
        if (minRent != null) {
            conditions.add("monthly_rent >= ?");
            params.add(minRent);
        }
        if (maxRent != null) {
            conditions.add("monthly_rent <= ?");
            params.add(maxRent);
        }

        String where = conditions.isEmpty() ? "" : " WHERE " + String.join(" AND ", conditions);
        String sql = "SELECT * FROM apartments" + where + " ORDER BY apartment_id";
        if (!conditions.isEmpty()) {
            db.update("SET LOCAL enable_seqscan = off");
        }

        List<Apartment> rows = db.list(sql, Apartment::map, params.toArray());
        boolean usesIndex = db.list("EXPLAIN " + sql, (rs, i) -> rs.getString(1), params.toArray()).stream()
                .anyMatch(line -> line.contains(SEARCH_INDEX));
        ApiResponse.Meta meta = usesIndex
                ? new ApiResponse.Meta(SEARCH_INDEX, "INDEX SCAN")
                : new ApiResponse.Meta("SELECT * FROM apartments", "SEQ SCAN");
        return new ApiResponse<>(rows, List.of(), meta);
    }

    public ApiResponse<Apartment> create(ApartmentController.CreateRequest r) {
        String district = r.district().trim();
        String address = r.fullAddress() == null || r.fullAddress().isBlank()
                ? district + "/İstanbul"
                : r.fullAddress().trim();

        Result<Apartment> result = db.run("""
                        INSERT INTO apartments
                          (owner_id, building_name, unit_code, district, full_address, floor, rooms, area_sqm, monthly_rent, status)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        RETURNING *
                        """,
                Apartment::map, r.ownerId(), r.buildingName().trim(), r.unitCode().trim(), district, address,
                r.floor(), r.rooms(), r.areaSqm(), r.monthlyRent(), r.status() == null ? "AVAILABLE" : r.status());

        Apartment created = result.first().orElseThrow();
        return ApiResponse.of(created,
                result.noticesPlus(Notice.of("INSERT apartments", "success",
                        "Daire %s (%s) veritabanına eklendi.".formatted(created.unitCode(), created.district()))),
                "INSERT INTO apartments (...) VALUES (...)");
    }

    @Transactional
    public ApiResponse<Apartment> update(long id, ApartmentController.UpdateRequest r) {
        List<String> sets = new ArrayList<>();
        List<Object> params = new ArrayList<>();
        if (r.monthlyRent() != null) {
            sets.add("monthly_rent = ?");
            params.add(r.monthlyRent());
        }
        if (r.fullAddress() != null) {
            sets.add("full_address = ?");
            params.add(r.fullAddress().trim());
        }
        if (r.status() != null) {
            String status = r.status().toUpperCase(Locale.ROOT);
            checkStatusChange(id, status);
            sets.add("status = ?");
            params.add(status);
        }
        if (sets.isEmpty()) {
            throw ApiException.badRequest("Güncellenecek alan belirtilmedi.");
        }

        params.add(id);
        Result<Apartment> result = db.run(
                "UPDATE apartments SET " + String.join(", ", sets) + " WHERE apartment_id = ? RETURNING *",
                Apartment::map, params.toArray());
        Apartment updated = result.first().orElseThrow(() -> ApiException.notFound("Daire bulunamadı."));

        String rent = NumberFormat.getInstance(Locale.of("tr", "TR")).format(updated.monthlyRent());
        return ApiResponse.of(updated,
                result.noticesPlus(Notice.of("UPDATE apartments", "info", "%s güncellendi (Durum: %s, Kira: ₺%s)."
                        .formatted(updated.unitCode(), updated.status(), rent))),
                "UPDATE apartments SET ... WHERE apartment_id = ?");
    }

    private void checkStatusChange(long id, String status) {
        if (!STATUSES.contains(status)) {
            throw ApiException.badRequest("Geçersiz daire durumu.");
        }
        // Aynı anda sözleşme yapılmasın diye daire satırı kilitlenir (LeaseService ile aynı kilit).
        db.list("SELECT 1 FROM apartments WHERE apartment_id = ? FOR UPDATE", (rs, i) -> 1, id);
        Optional<String> activeLease = db.list(
                "SELECT lease_code FROM leases WHERE apartment_id = ? AND is_active LIMIT 1",
                (rs, i) -> rs.getString("lease_code"), id).stream().findFirst();

        if (status.equals("AVAILABLE") && activeLease.isPresent()) {
            throw ApiException.conflict("Aktif sözleşme (" + activeLease.get()
                    + ") varken daire MÜSAİT yapılamaz. Önce sözleşmeyi sonlandırın.");
        }
        if (status.equals("OCCUPIED") && activeLease.isEmpty()) {
            throw ApiException.conflict(
                    "DOLU durumu yeni sözleşme oluşturulduğunda Trigger tarafından otomatik atanır.");
        }
    }

    public ApiResponse<DeletedId> delete(long id) {
        Result<DeletedApartment> result = db.delete(
                "DELETE FROM apartments WHERE apartment_id = ? RETURNING apartment_id, unit_code",
                (rs, i) -> new DeletedApartment(rs.getLong("apartment_id"), rs.getString("unit_code")), id,
                "ON DELETE RESTRICT: Bu daireye bağlı aktif veya geçmiş sözleşme kaydı bulunduğu için silinemiyor. "
                        + "Hiç sözleşmesi olmayan bir daireyi (örn. MD-204 veya TB-11) silebilirsiniz.");
        DeletedApartment deleted = result.first().orElseThrow(() -> ApiException.notFound("Daire bulunamadı."));

        return ApiResponse.of(new DeletedId(deleted.id()),
                result.noticesPlus(Notice.of("DELETE apartments", "warning",
                        "Daire " + deleted.unitCode() + " kalıcı olarak silindi.")),
                "DELETE FROM apartments WHERE apartment_id = ?");
    }
}

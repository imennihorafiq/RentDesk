package com.rentdesk;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

/**
 * Gerçek PostgreSQL'e karşı çalışır (.env ayarları, schema.sql + seed.sql yüklü olmalı).
 * Her test kendi verisini ekler ve sonunda geri alınır.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ApiTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    private static RequestPostProcessor as(String role) {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_" + role));
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.with(as("admin")).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private long newApartment() {
        return jdbc.queryForObject("""
                INSERT INTO apartments (owner_id, building_name, unit_code, district, floor, rooms, area_sqm, monthly_rent)
                VALUES ((SELECT MIN(owner_id) FROM owners), 'Test', 'TEST-1', 'Testköy', 1, 2, 80, 30000)
                RETURNING apartment_id
                """, Long.class);
    }

    private long newTenant() {
        return jdbc.queryForObject("""
                INSERT INTO tenants (full_name, email, phone, national_id_mask)
                VALUES ('Test Kiracı', 'test-kiraci@rentdesk.test', '1', '0') RETURNING tenant_id
                """, Long.class);
    }

    private static String lease(long apartment, long tenant, String end) {
        return """
                {"apartmentId":%d,"tenantId":%d,"startDate":"2027-01-01","endDate":"%s",
                 "monthlyRent":30000,"depositAmount":60000}""".formatted(apartment, tenant, end);
    }

    @Test
    void girisYapanTokenIleKendiBilgisiniOkur() throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"admin123\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String token = com.jayway.jsonpath.JsonPath.read(body, "$.data.token");

        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role", is("admin")));
    }

    @Test
    void yanlisParolaVeTokensizIstekReddedilir() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"admin\",\"password\":\"yanlis\"}")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/bootstrap")).andExpect(status().isUnauthorized());
    }

    @Test
    void userRoluOkurAmaYazamaz() throws Exception {
        mvc.perform(get("/api/bootstrap").with(as("user"))).andExpect(status().isOk());
        mvc.perform(delete("/api/apartments/" + newApartment()).with(as("user")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error", containsString("admin")));
    }

    @Test
    void filtreliAramaIndexKullanir() throws Exception {
        newApartment();
        mvc.perform(get("/api/apartments").param("district", "Testköy").param("maxRent", "30000").with(as("user")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()", is(1)))
                .andExpect(jsonPath("$.data[*].district", everyItem(is("Testköy"))))
                .andExpect(jsonPath("$.meta.scanMode", is("INDEX SCAN")));
    }

    @Test
    void sozlesmeTriggerBildiriminiDondururVeDaireyiDoldurur() throws Exception {
        long apartment = newApartment();
        long tenant = newTenant();
        mvc.perform(json(post("/api/leases"), lease(apartment, tenant, "2027-12-31")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.leaseCode", startsWith("RD-")))
                .andExpect(jsonPath("$.notices[0].triggerName", is("trg_lease_apartment_status")));

        mvc.perform(json(post("/api/leases"), lease(apartment, tenant, "2027-12-31")))
                .andExpect(status().isConflict());
    }

    @Test
    void checkKisitiIhlali400Doner() throws Exception {
        mvc.perform(json(post("/api/leases"), lease(newApartment(), newTenant(), "2026-12-31")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("chk_lease_dates")));
    }

    @Test
    void sozlesmesiOlanDaireSilinemez() throws Exception {
        long apartment = newApartment();
        mvc.perform(json(post("/api/leases"), lease(apartment, newTenant(), "2027-12-31")));
        mvc.perform(delete("/api/apartments/" + apartment).with(as("admin")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error", startsWith("ON DELETE RESTRICT")));
    }

    @Test
    void gecikenOdemeUyariKaydiOlusturur() throws Exception {
        mvc.perform(json(post("/api/leases"), lease(newApartment(), newTenant(), "2027-12-31")));
        long payment = jdbc.queryForObject("SELECT MAX(payment_id) FROM payments", Long.class);
        mvc.perform(json(patch("/api/payments/" + payment), "{\"status\":\"OVERDUE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notices[0].triggerName", is("trg_payment_overdue_alert")));
        mvc.perform(get("/api/alerts").with(as("user")))
                .andExpect(jsonPath("$.data[0].paymentId", is((int) payment)));
    }
}

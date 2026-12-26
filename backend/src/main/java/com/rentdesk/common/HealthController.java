package com.rentdesk.common;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {

    private final Database db;

    HealthController(Database db) {
        this.db = db;
    }

    @GetMapping("/api/health")
    Map<String, String> health() {
        return db.list("SELECT current_database() AS db", (rs, i) -> Map.of("status", "ok", "db", rs.getString("db")))
                .getFirst();
    }
}

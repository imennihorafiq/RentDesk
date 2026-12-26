package com.rentdesk.auth;

import com.rentdesk.common.Database;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.dao.DataAccessException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * seed.sql kullanıcıları PENDING_HASH ile ekler; ilk açılışta demo parolaları bcrypt ile yazılır.
 * Web sunucusu istek kabul etmeden önce çalışır; yoksa ilk saniyelerde giriş reddedilir.
 */
@Component
class DemoPasswordInitializer implements SmartInitializingSingleton {

    private static final Logger log = LoggerFactory.getLogger(DemoPasswordInitializer.class);
    private static final Map<String, String> PASSWORDS = Map.of("admin", "admin123", "manager", "manager123");

    private final Database db;
    private final PasswordEncoder encoder;

    DemoPasswordInitializer(Database db, PasswordEncoder encoder) {
        this.db = db;
        this.encoder = encoder;
    }

    @Override
    public void afterSingletonsInstantiated() {
        try {
            List<String> pending = db.list("SELECT username FROM app_users WHERE password_hash = 'PENDING_HASH'",
                    (rs, i) -> rs.getString("username"));
            for (String username : pending) {
                db.update("UPDATE app_users SET password_hash = ? WHERE username = ?",
                        encoder.encode(PASSWORDS.getOrDefault(username, "user123")), username);
            }
            if (!pending.isEmpty()) {
                log.info("{} demo kullanıcısının parolası hazırlandı.", pending.size());
            }
        } catch (DataAccessException e) {
            log.warn("app_users okunamadı. Veritabanı ayarlarını (.env) ve schema.sql/seed.sql kurulumunu kontrol edin: {}",
                    e.getMostSpecificCause().getMessage());
        }
    }
}

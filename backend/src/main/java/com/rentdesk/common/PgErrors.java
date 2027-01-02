package com.rentdesk.common;

import java.sql.SQLException;
import org.postgresql.util.PSQLException;
import org.postgresql.util.ServerErrorMessage;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;

final class PgErrors {

    private PgErrors() {
    }

    static boolean isForeignKeyViolation(DataAccessException e) {
        return Database.sqlException(e)
                .map(SQLException::getSQLState)
                .filter(state -> state.equals("23503") || state.equals("23001"))
                .isPresent();
    }

    static ApiException translate(DataAccessException e) {
        SQLException sql = Database.sqlException(e).orElse(null);
        if (sql == null || sql.getSQLState() == null) {
            return null;
        }
        ServerErrorMessage server = sql instanceof PSQLException pg ? pg.getServerErrorMessage() : null;

        return switch (sql.getSQLState()) {
            case "23001", "23503" -> new ApiException(HttpStatus.CONFLICT,
                    "FOREIGN KEY kısıtı: İlişkili kayıt bulunamadı veya bu kayıt başka bir tabloda kullanılıyor.");
            case "23505" -> new ApiException(HttpStatus.CONFLICT, "UNIQUE kısıtı ihlali: "
                    + (server != null && server.getDetail() != null ? server.getDetail() : "Bu değer zaten kayıtlı."));
            case "23514" -> ApiException.badRequest("CHECK kısıtı ihlali ("
                    + (server != null && server.getConstraint() != null ? server.getConstraint() : "sayı/durum kısıtı")
                    + "): Girilen değer kurallara uymuyor.");
            case "22001", "22003" -> ApiException.badRequest("Girilen değer izin verilen uzunluğu veya aralığı aşıyor.");
            default -> null;
        };
    }
}

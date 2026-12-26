package com.rentdesk.common;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.SQLWarning;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.postgresql.util.PSQLWarning;
import org.postgresql.util.ServerErrorMessage;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCallback;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.SqlTypeValue;
import org.springframework.jdbc.core.StatementCreatorUtils;
import org.springframework.stereotype.Component;

/**
 * JdbcTemplate üzerine ince bir katman. JdbcTemplate, PostgreSQL'in RAISE NOTICE
 * mesajlarını atar; burada sorgu sonucuyla birlikte toplanırlar.
 */
@Component
public class Database {

    /** Sorgu sonucu ve sorgu sırasında trigger/fonksiyonların ürettiği bildirimler. */
    public record Result<T>(List<T> rows, List<Notice> notices) {

        public Optional<T> first() {
            return rows.stream().findFirst();
        }

        /** Trigger bildirimlerinin sonuna uygulamanın kendi bildirimini ekler. */
        public List<Notice> noticesPlus(Notice extra) {
            List<Notice> all = new ArrayList<>(notices);
            all.add(extra);
            return all;
        }
    }

    private final JdbcTemplate jdbc;

    public Database(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public <T> Result<T> run(String sql, RowMapper<T> mapper, Object... params) {
        return jdbc.execute(sql, (PreparedStatementCallback<Result<T>>) ps -> {
            for (int i = 0; i < params.length; i++) {
                StatementCreatorUtils.setParameterValue(ps, i + 1, SqlTypeValue.TYPE_UNKNOWN, params[i]);
            }
            List<T> rows = new ArrayList<>();
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    rows.add(mapper.mapRow(rs, rows.size()));
                }
            }
            return new Result<>(rows, readNotices(ps));
        });
    }

    public <T> List<T> list(String sql, RowMapper<T> mapper, Object... params) {
        return jdbc.query(sql, mapper, params);
    }

    public int update(String sql, Object... params) {
        return jdbc.update(sql, params);
    }

    /** DELETE ... RETURNING çalıştırır; ON DELETE RESTRICT ihlalini anlaşılır bir mesaja çevirir. */
    public <T> Result<T> delete(String sql, RowMapper<T> mapper, long id, String restrictMessage) {
        try {
            return run(sql, mapper, id);
        } catch (DataIntegrityViolationException e) {
            if (PgErrors.isForeignKeyViolation(e)) {
                throw ApiException.conflict(restrictMessage);
            }
            throw e;
        }
    }

    private static List<Notice> readNotices(PreparedStatement ps) throws SQLException {
        List<Notice> notices = new ArrayList<>();
        for (SQLWarning w = ps.getWarnings(); w != null; w = w.getNextWarning()) {
            ServerErrorMessage server = w instanceof PSQLWarning pg ? pg.getServerErrorMessage() : null;
            notices.add(Notice.fromPostgres(server != null ? server.getMessage() : w.getMessage()));
        }
        return notices;
    }

    static Optional<SQLException> sqlException(DataAccessException e) {
        return e.getMostSpecificCause() instanceof SQLException sql ? Optional.of(sql) : Optional.empty();
    }
}

package com.rentdesk.person;

import java.sql.ResultSet;
import java.sql.SQLException;

public record Owner(long ownerId, String fullName, String email, String phone) {

    public static Owner map(ResultSet rs, int row) throws SQLException {
        return new Owner(rs.getLong("owner_id"), rs.getString("full_name"), rs.getString("email"),
                rs.getString("phone"));
    }
}

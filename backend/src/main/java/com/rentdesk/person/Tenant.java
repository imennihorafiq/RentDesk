package com.rentdesk.person;

import java.sql.ResultSet;
import java.sql.SQLException;

public record Tenant(long tenantId, String fullName, String email, String phone, String nationalIdMask) {

    public static Tenant map(ResultSet rs, int row) throws SQLException {
        return new Tenant(rs.getLong("tenant_id"), rs.getString("full_name"), rs.getString("email"),
                rs.getString("phone"), rs.getString("national_id_mask"));
    }
}

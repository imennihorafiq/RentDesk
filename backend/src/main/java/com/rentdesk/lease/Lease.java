package com.rentdesk.lease;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;

public record Lease(long leaseId, String leaseCode, long apartmentId, long tenantId, LocalDate startDate,
                    LocalDate endDate, BigDecimal monthlyRent, BigDecimal depositAmount, boolean isActive) {

    public static Lease map(ResultSet rs, int row) throws SQLException {
        return new Lease(rs.getLong("lease_id"), rs.getString("lease_code"), rs.getLong("apartment_id"),
                rs.getLong("tenant_id"), rs.getObject("start_date", LocalDate.class),
                rs.getObject("end_date", LocalDate.class), rs.getBigDecimal("monthly_rent"),
                rs.getBigDecimal("deposit_amount"), rs.getBoolean("is_active"));
    }
}

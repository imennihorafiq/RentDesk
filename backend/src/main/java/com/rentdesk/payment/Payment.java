package com.rentdesk.payment;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;

public record Payment(long paymentId, long leaseId, LocalDate dueDate, LocalDate paidDate, BigDecimal amount,
                      String status) {

    public static Payment map(ResultSet rs, int row) throws SQLException {
        return new Payment(rs.getLong("payment_id"), rs.getLong("lease_id"), rs.getObject("due_date", LocalDate.class),
                rs.getObject("paid_date", LocalDate.class), rs.getBigDecimal("amount"), rs.getString("status"));
    }
}

package com.rentdesk.apartment;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;

public record Apartment(long apartmentId, long ownerId, String buildingName, String unitCode, String district,
                        String fullAddress, int floor, int rooms, int areaSqm, BigDecimal monthlyRent, String status) {

    public static Apartment map(ResultSet rs, int row) throws SQLException {
        return new Apartment(rs.getLong("apartment_id"), rs.getLong("owner_id"), rs.getString("building_name"),
                rs.getString("unit_code"), rs.getString("district"), rs.getString("full_address"), rs.getInt("floor"),
                rs.getInt("rooms"), rs.getInt("area_sqm"), rs.getBigDecimal("monthly_rent"), rs.getString("status"));
    }
}

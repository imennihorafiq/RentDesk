package com.rentdesk.auth;

public record AuthUser(long userId, String username, String fullName, String role) {
}

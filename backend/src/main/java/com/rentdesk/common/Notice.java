package com.rentdesk.common;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;

/** Arayüzde gösterilen bildirim; trigger'ların RAISE NOTICE mesajları da bu biçimde taşınır. */
public record Notice(String id, String triggerName, String severity, String message, String timestamp) {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm:ss");

    public static Notice of(String triggerName, String severity, String message) {
        return new Notice(UUID.randomUUID().toString(), triggerName, severity, message, LocalTime.now().format(TIME));
    }

    /** RAISE NOTICE yalnızca metin taşır; hangi trigger'dan geldiği mesajın içeriğinden anlaşılır. */
    static Notice fromPostgres(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        String source = "POSTGRESQL NOTICE";
        String severity = "info";

        if (lower.contains("cursor")) {
            source = "fn_calculate_overdue_summary";
        } else if (lower.contains("alert logged") || text.contains("OVERDUE")) {
            source = "trg_payment_overdue_alert";
            severity = "error";
        } else if (text.contains("PAID")) {
            source = "trg_payment_overdue_alert";
            severity = "success";
        } else if (lower.contains("closed") || text.contains("AVAILABLE")) {
            source = "trg_lease_apartment_status";
            severity = "warning";
        } else if (text.contains("OCCUPIED") || lower.contains("sequence")) {
            source = "trg_lease_apartment_status";
            severity = "success";
        }
        return of(source, severity, "RAISE NOTICE: " + text);
    }
}

package com.rentdesk.common;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/** Arayüzün beklediği ortak yanıt zarfı (rentdesk-ui/src/types/rentdesk.ts). */
public record ApiResponse<T>(T data, List<Notice> notices, @JsonInclude(JsonInclude.Include.NON_NULL) Meta meta) {

    public record Meta(String sqlRef, @JsonInclude(JsonInclude.Include.NON_NULL) String scanMode) {
    }

    public static <T> ApiResponse<T> of(T data) {
        return new ApiResponse<>(data, List.of(), null);
    }

    public static <T> ApiResponse<T> of(T data, String sqlRef) {
        return of(data, List.of(), sqlRef);
    }

    public static <T> ApiResponse<T> of(T data, List<Notice> notices, String sqlRef) {
        return new ApiResponse<>(data, notices, new Meta(sqlRef, null));
    }
}

package com.ems.document.dto;

import java.time.LocalDate;

/**
 * Document expiry status counts for one employee, independent of register filters and paging.
 * expired: expiry date before asOf; dueSoon: asOf through dueBy inclusive; later: after dueBy.
 */
public record DocumentExpirySummaryResponse(LocalDate asOf, LocalDate dueBy, long expired, long dueSoon,
        long later, long noExpiryDate, long total) {
    public static DocumentExpirySummaryResponse of(LocalDate asOf, LocalDate dueBy, long total, long noExpiryDate,
            long expired, long dueSoon) {
        return new DocumentExpirySummaryResponse(asOf, dueBy, expired, dueSoon,
            total - noExpiryDate - expired - dueSoon, noExpiryDate, total);
    }
}

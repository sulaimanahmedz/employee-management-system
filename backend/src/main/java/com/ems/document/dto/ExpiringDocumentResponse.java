package com.ems.document.dto;

import com.ems.document.entity.EmployeeDocument;

import java.time.LocalDate;
import java.util.List;

/** One page of document records, across active and on-leave employees, that expire on or before dueBy (inclusive). */
public record ExpiringDocumentResponse(LocalDate asOf, LocalDate dueBy, List<Item> items, int page, int totalPages,
        long totalElements) {
    /** expired is true when the expiry date is before asOf; a document expiring on asOf is still due. */
    public record Item(Long documentId, Long employeeId, String firstName, String lastName, String department,
        String name, EmployeeDocument.Category category, LocalDate expiresOn, boolean expired) {}
}

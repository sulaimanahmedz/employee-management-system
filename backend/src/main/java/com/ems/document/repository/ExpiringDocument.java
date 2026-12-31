package com.ems.document.repository;

import com.ems.document.entity.EmployeeDocument;

import java.time.LocalDate;

/** Projection of one document record with the employee details needed to follow up its renewal. */
public interface ExpiringDocument {
    Long getDocumentId();
    Long getEmployeeId();
    String getFirstName();
    String getLastName();
    String getDepartment();
    String getName();
    EmployeeDocument.Category getCategory();
    LocalDate getExpiresOn();
}

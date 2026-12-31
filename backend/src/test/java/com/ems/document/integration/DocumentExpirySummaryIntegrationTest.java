package com.ems.document.integration;

import com.ems.document.dto.DocumentExpirySummaryResponse;
import com.ems.document.dto.DocumentRequest;
import com.ems.document.entity.EmployeeDocument;
import com.ems.document.service.EmployeeDocumentService;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies the database aggregate (inclusive window edges, null expiry, employee scoping) through the real service. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:document-expiry-summary;DB_CLOSE_DELAY=-1")
class DocumentExpirySummaryIntegrationTest {
    @Autowired EmployeeRepository employees;
    @Autowired EmployeeDocumentService service;

    private Employee employee(String email) {
        return employees.saveAndFlush(new Employee("Synthetic", "Expiry", email, "People", "Analyst", EmployeeStatus.ACTIVE));
    }
    private void add(Employee owner, String name, LocalDate expiresOn) {
        service.create(owner.getId(), new DocumentRequest(name, EmployeeDocument.Category.CERTIFICATE, expiresOn));
    }

    @Test void classifiesOnlyThisEmployeesDocumentsAtInclusiveWindowEdges() {
        var owner = employee("expiry-owner@example.com"); var other = employee("expiry-other@example.com");
        LocalDate asOf = LocalDate.of(2027, 2, 15), dueBy = LocalDate.of(2027, 3, 17);
        assertEquals(new DocumentExpirySummaryResponse(asOf, dueBy, 0, 0, 0, 0, 0), service.expirySummary(owner.getId(), asOf));

        add(owner, "Expired yesterday", asOf.minusDays(1));
        add(owner, "Expired long ago", LocalDate.of(2020, 1, 1));
        add(owner, "Expires today", asOf);
        add(owner, "Expires on window end", dueBy);
        add(owner, "Expires after window", dueBy.plusDays(1));
        add(owner, "Permanent record", null);
        add(other, "Other employee expired", asOf.minusDays(1));

        assertEquals(new DocumentExpirySummaryResponse(asOf, dueBy, 2, 2, 1, 1, 6), service.expirySummary(owner.getId(), asOf));
        assertEquals(new DocumentExpirySummaryResponse(asOf, dueBy, 1, 0, 0, 0, 1), service.expirySummary(other.getId(), asOf));
        LocalDate next = dueBy.plusDays(1);
        assertEquals(new DocumentExpirySummaryResponse(next, LocalDate.of(2027, 4, 17), 4, 1, 0, 1, 6),
            service.expirySummary(owner.getId(), next));
        LocalDate leap = LocalDate.of(2028, 2, 15);
        assertEquals(LocalDate.of(2028, 3, 16), service.expirySummary(owner.getId(), leap).dueBy());
        assertEquals(new DocumentExpirySummaryResponse(LocalDate.of(9999, 12, 31), LocalDate.of(10000, 1, 30), 5, 0, 0, 1, 6),
            service.expirySummary(owner.getId(), LocalDate.of(9999, 12, 31)));
        assertEquals(new DocumentExpirySummaryResponse(LocalDate.of(1, 1, 1), LocalDate.of(1, 1, 31), 0, 0, 5, 1, 6),
            service.expirySummary(owner.getId(), LocalDate.of(1, 1, 1)));
    }
}

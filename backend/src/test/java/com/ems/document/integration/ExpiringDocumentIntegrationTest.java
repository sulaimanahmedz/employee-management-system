package com.ems.document.integration;

import com.ems.document.dto.DocumentRequest;
import com.ems.document.dto.ExpiringDocumentResponse.Item;
import com.ems.document.entity.EmployeeDocument;
import com.ems.document.service.EmployeeDocumentService;
import com.ems.employee.dto.EmployeeRequest;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies the expiry window, employee status rule, ordering and paging against the real database through the service. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:expiring-documents;DB_CLOSE_DELAY=-1")
class ExpiringDocumentIntegrationTest {
    private static final LocalDate AS_OF = LocalDate.of(2026, 12, 23);
    @Autowired EmployeeRepository employees;
    @Autowired EmployeeService employeeService;
    @Autowired EmployeeDocumentService service;

    @BeforeEach void clear() { employees.deleteAll(); }

    private Employee employee(String name, EmployeeStatus status) {
        return employees.saveAndFlush(new Employee("Synthetic", name, name.toLowerCase() + "@example.com", "People", "Analyst", status));
    }
    private Long document(Employee owner, Integer offset) {
        return service.create(owner.getId(), new DocumentRequest("Permit", EmployeeDocument.Category.CERTIFICATE,
            offset == null ? null : AS_OF.plusDays(offset))).id();
    }
    private List<Long> expiringIds() { return service.expiring(AS_OF, 0).items().stream().map(Item::documentId).toList(); }

    @Test void listsExpiredAndDueRecordsOfActiveAndOnLeaveEmployeesEarliestExpiryFirst() {
        var active = employee("Active", EmployeeStatus.ACTIVE); var away = employee("Away", EmployeeStatus.ON_LEAVE);
        var windowEnd = document(active, 30); document(active, 31); document(active, null);
        var today = document(away, 0); var tie = document(active, 0);
        var longExpired = document(away, -4000); var yesterday = document(active, -1);
        document(employee("Former", EmployeeStatus.INACTIVE), -1);

        assertEquals(List.of(longExpired, yesterday, today, tie, windowEnd), expiringIds());
        var items = service.expiring(AS_OF, 0).items();
        assertEquals(List.of(true, true, false, false, false), items.stream().map(Item::expired).toList());
        assertEquals(new Item(longExpired, away.getId(), "Synthetic", "Away", "People", "Permit",
            EmployeeDocument.Category.CERTIFICATE, AS_OF.minusDays(4000), true), items.get(0));
    }

    @Test void followsRenewalRemovalEmployeeStatusChangesAndDeletion() {
        var owner = employee("Owner", EmployeeStatus.ACTIVE); var leaving = employee("Leaving", EmployeeStatus.ACTIVE);
        var renewed = document(owner, -5); var removed = document(owner, 1); var kept = document(leaving, 2);
        assertEquals(List.of(renewed, removed, kept), expiringIds());
        service.update(owner.getId(), renewed, new DocumentRequest("Permit", EmployeeDocument.Category.CERTIFICATE, AS_OF.plusYears(1)));
        service.delete(owner.getId(), removed);
        assertEquals(List.of(kept), expiringIds());
        setStatus(leaving, EmployeeStatus.INACTIVE); assertEquals(List.of(), expiringIds());
        setStatus(leaving, EmployeeStatus.ACTIVE); assertEquals(List.of(kept), expiringIds());
        employees.deleteById(leaving.getId()); assertEquals(List.of(), expiringIds());
    }
    private void setStatus(Employee employee, EmployeeStatus status) {
        employeeService.update(employee.getId(), new EmployeeRequest(employee.getFirstName(), employee.getLastName(),
            employee.getEmail(), employee.getDepartment(), employee.getJobTitle(), status));
    }

    @Test void pagesTenAtATimeAndReportsCountsForAnOutOfRangePage() {
        var owner = employee("Paged", EmployeeStatus.ACTIVE);
        for (int day = 0; day < 11; day++) document(owner, day);
        var first = service.expiring(AS_OF, 0); var second = service.expiring(AS_OF, 1); var beyond = service.expiring(AS_OF, 7);
        assertEquals(10, first.items().size()); assertEquals(2, first.totalPages()); assertEquals(11, first.totalElements());
        assertEquals(List.of(AS_OF.plusDays(10)), second.items().stream().map(Item::expiresOn).toList());
        assertEquals(List.of(), beyond.items()); assertEquals(2, beyond.totalPages()); assertEquals(11, beyond.totalElements());
    }
}

package com.ems.employee.integration;

import com.ems.employee.dto.EmployeeRequest;
import com.ems.employee.dto.EmployeeResponse;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies exact department matching, and its agreement with the headcount, through the real service and repository. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:directory-department-filter;DB_CLOSE_DELAY=-1")
class DirectoryDepartmentFilterIntegrationTest {
    @Autowired EmployeeRepository repository;
    @Autowired EmployeeService service;
    private int sequence;

    @BeforeEach void emptyOrganization() { repository.deleteAll(); }

    private EmployeeRequest request(String department, String jobTitle, EmployeeStatus status) {
        return new EmployeeRequest("Synthetic", "Filter" + sequence, "filter" + sequence + "@example.com", department, jobTitle, status);
    }

    private long add(String department, String jobTitle, EmployeeStatus status) {
        sequence++;
        return service.create(request(department, jobTitle, status)).id();
    }

    private List<Long> ids(String query, EmployeeStatus status, String department) {
        return service.directory(query, status, department, 0, 100, "id", "asc").items().stream().map(EmployeeResponse::id).toList();
    }

    @Test void matchesOnlyTheStoredNameAndCombinesWithSearchAndStatus() {
        long active = add("Sales", "Analyst", EmployeeStatus.ACTIVE);
        long inactive = add("Sales", "Lead", EmployeeStatus.INACTIVE);
        long lowerCase = add("sales", "Analyst", EmployeeStatus.ACTIVE);
        long longerName = add("Sales Operations", "Analyst", EmployeeStatus.ACTIVE);
        long titleOnly = add("Finance", "Sales liaison", EmployeeStatus.ACTIVE);

        assertEquals(List.of(active, inactive, lowerCase, longerName, titleOnly), ids("sales", null, ""));
        assertEquals(List.of(active, inactive), ids("", null, "Sales"));
        assertEquals(List.of(active, inactive), ids("", null, "  Sales  "));
        assertEquals(List.of(lowerCase), ids("", null, "sales"));
        assertEquals(List.of(inactive), ids("", EmployeeStatus.INACTIVE, "Sales"));
        assertEquals(List.of(active), ids("analyst", null, "Sales"));
        assertEquals(List.of(), ids("liaison", null, "Sales"));
        assertEquals(List.of(), ids("", null, "Sal%"));
        assertEquals(List.of(active, inactive, lowerCase, longerName, titleOnly), ids("", null, "   "));
    }

    @Test void agreesWithEveryHeadcountTotalAndFollowsTransfers() {
        long moving = add("R&D", "Analyst", EmployeeStatus.ON_LEAVE);
        add("R&D", "Analyst", EmployeeStatus.INACTIVE);
        add("r&d", "Analyst", EmployeeStatus.ACTIVE);
        for (var row : service.departmentHeadcounts())
            assertEquals(row.total(), service.directory("", null, row.department(), 0, 1, "id", "asc").totalElements());
        service.update(moving, new EmployeeRequest("Synthetic", "Moved", "moved@example.com", "Finance", "Analyst", EmployeeStatus.ACTIVE));
        assertEquals(1, ids("", null, "R&D").size());
        assertEquals(List.of(moving), ids("", null, "Finance"));
    }
}

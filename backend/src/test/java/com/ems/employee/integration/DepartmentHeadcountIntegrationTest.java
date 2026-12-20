package com.ems.employee.integration;

import com.ems.employee.dto.DepartmentHeadcountResponse;
import com.ems.employee.dto.EmployeeRequest;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies the database grouping, status split and ordering through the real service and repository. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:department-headcount;DB_CLOSE_DELAY=-1")
class DepartmentHeadcountIntegrationTest {
    @Autowired EmployeeRepository repository;
    @Autowired EmployeeService service;
    private int sequence;

    @BeforeEach void emptyOrganization() { repository.deleteAll(); }

    private long add(String department, EmployeeStatus status) {
        sequence++;
        return service.create(new EmployeeRequest("Synthetic", "Headcount" + sequence,
            "headcount" + sequence + "@example.com", department, "Analyst", status)).id();
    }

    @Test void groupsByStoredDepartmentNameAndSplitsByStatus() {
        assertEquals(List.of(), service.departmentHeadcounts());
        add("Finance", EmployeeStatus.ACTIVE);
        add("engineering", EmployeeStatus.ACTIVE);
        add("engineering", EmployeeStatus.ON_LEAVE);
        add("engineering", EmployeeStatus.INACTIVE);
        add("Engineering", EmployeeStatus.ACTIVE);
        long moving = add("Analytics", EmployeeStatus.INACTIVE);

        assertEquals(List.of(
            new DepartmentHeadcountResponse("Analytics", 1, 0, 0, 1),
            new DepartmentHeadcountResponse("Engineering", 1, 1, 0, 0),
            new DepartmentHeadcountResponse("engineering", 3, 1, 1, 1),
            new DepartmentHeadcountResponse("Finance", 1, 1, 0, 0)), service.departmentHeadcounts());
        assertEquals(repository.countDepartments(), service.departmentHeadcounts().size());

        service.update(moving, new EmployeeRequest("Synthetic", "Moved", "moved@example.com", "Finance", "Analyst", EmployeeStatus.ON_LEAVE));
        assertEquals(List.of(
            new DepartmentHeadcountResponse("Engineering", 1, 1, 0, 0),
            new DepartmentHeadcountResponse("engineering", 3, 1, 1, 1),
            new DepartmentHeadcountResponse("Finance", 2, 1, 1, 0)), service.departmentHeadcounts());
        service.delete(moving);
        assertEquals(new DepartmentHeadcountResponse("Finance", 1, 1, 0, 0), service.departmentHeadcounts().get(2));
    }
}

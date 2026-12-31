package com.ems.employee.integration;

import com.ems.employee.dto.EmployeeRequest;
import com.ems.employee.dto.EmployeeResponse;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;

import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies that an export lists the same employees in the same order as the directory, across all its pages. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:directory-export;DB_CLOSE_DELAY=-1")
class DirectoryExportIntegrationTest {
    @Autowired EmployeeRepository repository;
    @Autowired EmployeeService service;

    @BeforeEach void seed() {
        repository.deleteAll();
        for (int index = 0; index < 120; index++) {
            service.create(new EmployeeRequest("Synthetic", "Export" + (index % 7), "export" + index + "@example.com",
                index % 2 == 0 ? "Sales" : "sales", "Analyst " + (index % 5), EmployeeStatus.values()[index % 3]));
        }
    }

    private void agrees(int expected, String query, EmployeeStatus status, String department, String sortBy, String direction) {
        var directory = Stream.of(0, 1).flatMap(page ->
            service.directory(query, status, department, page, 100, sortBy, direction).items().stream()).map(EmployeeResponse::id).toList();
        List<Long> exported = service.exportDirectory(query, status, department, sortBy, direction).lines().skip(1)
            .map(line -> Long.valueOf(line.substring(1, line.indexOf('"', 1)))).toList();
        assertEquals(expected, exported.size());
        assertEquals(directory, exported);
    }

    @Test void matchesTheDirectoryForEveryFilterAndOrder() {
        agrees(120, "", null, "", "id", "asc");
        agrees(120, "", null, "", "name", "desc");
        agrees(60, "", null, "Sales", "jobTitle", "asc");
        agrees(40, "", EmployeeStatus.ON_LEAVE, "", "department", "desc");
        agrees(4, "analyst 1", EmployeeStatus.ACTIVE, " Sales ", "name", "asc");
        agrees(0, "%", null, "", "id", "asc");
    }

    @Test void reflectsProfileChangesAndDeletion() {
        long id = service.directory("export0@", null, "", 0, 1, "id", "asc").items().get(0).id();
        service.update(id, new EmployeeRequest("Renée", "Moved", "moved@example.com", "R&D", "Lead", EmployeeStatus.INACTIVE));
        assertTrue(service.exportDirectory("moved@", null, "", "id", "asc")
            .endsWith("\"" + id + "\",\"Renée\",\"Moved\",\"moved@example.com\",\"R&D\",\"Lead\",\"INACTIVE\"\r\n"));
        service.delete(id);
        agrees(0, "moved@", null, "", "id", "asc");
    }
}

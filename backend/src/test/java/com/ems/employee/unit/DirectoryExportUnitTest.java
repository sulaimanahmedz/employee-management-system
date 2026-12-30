package com.ems.employee.unit;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;
import com.ems.employmenthistory.service.EmploymentHistoryService;

import jakarta.persistence.EntityManager;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class DirectoryExportUnitTest {
    private static final String HEADER = "\uFEFF\"Employee ID\",\"First name\",\"Last name\",\"Work email\",\"Department\",\"Job title\",\"Status\"\r\n";
    private final EmployeeRepository repository = mock(EmployeeRepository.class);
    private final EmployeeService service = new EmployeeService(repository, mock(EmploymentHistoryService.class), mock(EntityManager.class));

    private static Employee employee(String firstName, String jobTitle) {
        var employee = new Employee(firstName, "Export", "export@example.com", "Finance", jobTitle, EmployeeStatus.ON_LEAVE);
        ReflectionTestUtils.setField(employee, "id", 7L);
        return employee;
    }

    private void matches(long total, Employee... employees) {
        when(repository.findAll(any(Specification.class), any(Pageable.class)))
            .thenReturn(new PageImpl<>(List.of(employees), PageRequest.of(0, 5000), total));
    }

    private String export() { return service.exportDirectory("", null, "", "id", "asc"); }

    @Test void writesOnlyTheHeaderWhenNobodyMatches() {
        matches(0);
        assertEquals(HEADER, export());
    }

    @Test void quotesCellsAndKeepsCommasQuotesLineBreaksUnicodeAndEmptyText() {
        matches(2, employee("Zoë \"Zo\"", "Lead, \nPayroll"), employee("\u2003", "Tax=Audit"));
        assertEquals(HEADER
            + "\"7\",\"Zoë \"\"Zo\"\"\",\"Export\",\"export@example.com\",\"Finance\",\"Lead, \nPayroll\",\"ON_LEAVE\"\r\n"
            + "\"7\",\"\",\"Export\",\"export@example.com\",\"Finance\",\"Tax=Audit\",\"ON_LEAVE\"\r\n", export());
    }

    @ParameterizedTest @ValueSource(strings = {"=1+1", "+1", "-1", "@SUM(A1)", "\uFF1D1", "\uFF0B1", "\uFF0D1", "\uFF201"})
    void storesFormulaLikeTextAsText(String jobTitle) {
        matches(1, employee("Synthetic", jobTitle));
        assertTrue(export().contains(",\"'" + jobTitle + "\",\"ON_LEAVE\""));
    }

    @Test void readsOneBoundedPageInTheRequestedOrder() {
        matches(0);
        service.exportDirectory("", null, "", "department", "desc");
        var order = Sort.by(Sort.Order.desc("department").ignoreCase()).and(Sort.by("id"));
        verify(repository).findAll(any(Specification.class), eq(PageRequest.of(0, 5000, order)));
    }

    @Test void acceptsTheLimitAndRefusesAnIncompleteFileAboveIt() {
        var page = new Employee[5000];
        java.util.Arrays.fill(page, employee("Synthetic", "Analyst"));
        matches(5000, page);
        assertEquals(5001, export().split("\r\n").length);
        matches(5001, page);
        var error = assertThrows(ResponseStatusException.class, this::export);
        assertEquals(400, error.getStatusCode().value());
        assertEquals("An export can contain at most 5000 employees, but 5001 match. Narrow the directory filters and try again", error.getReason());
    }

    @Test void validatesFiltersAndOrderBeforeQuerying() {
        assertThrows(ResponseStatusException.class, () -> service.exportDirectory("x".repeat(201), null, "", "id", "asc"));
        assertThrows(ResponseStatusException.class, () -> service.exportDirectory("", null, "x".repeat(101), "id", "asc"));
        assertThrows(ResponseStatusException.class, () -> service.exportDirectory("", null, "", "email", "asc"));
        assertThrows(ResponseStatusException.class, () -> service.exportDirectory("", null, "", "id", "up"));
        verifyNoInteractions(repository);
    }
}

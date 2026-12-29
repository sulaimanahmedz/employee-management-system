package com.ems.employee.unit;

import com.ems.employee.entity.Employee;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;
import com.ems.employmenthistory.service.EmploymentHistoryService;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class DirectoryDepartmentFilterUnitTest {
    private final EmployeeRepository repository = mock(EmployeeRepository.class);
    private final EmployeeService service = new EmployeeService(repository, mock(EmploymentHistoryService.class), mock(EntityManager.class));

    @Test void rejectsDepartmentsLongerThanAnyStoredNameBeforeQuerying() {
        var error = assertThrows(ResponseStatusException.class,
            () -> service.directory("", null, "x".repeat(101), 0, 10, "id", "asc"));
        assertEquals(400, error.getStatusCode().value());
        assertEquals("Department must be at most 100 characters", error.getReason());
        verifyNoInteractions(repository);
    }

    @Test void measuresTheLimitAfterRemovingSurroundingWhitespace() {
        when(repository.findAll(any(Specification.class), any(Pageable.class))).thenReturn(Page.<Employee>empty());
        assertEquals(0, service.directory("", null, "  " + "x".repeat(100) + "  ", 0, 10, "id", "asc").totalElements());
        verify(repository).findAll(any(Specification.class), any(Pageable.class));
    }
}

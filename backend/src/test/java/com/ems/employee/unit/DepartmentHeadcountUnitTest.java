package com.ems.employee.unit;

import com.ems.employee.dto.DepartmentHeadcountResponse;
import com.ems.employee.repository.DepartmentHeadcount;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;
import com.ems.employmenthistory.service.EmploymentHistoryService;

import jakarta.persistence.EntityManager;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DepartmentHeadcountUnitTest {
    private final EmployeeRepository repository = mock(EmployeeRepository.class);
    private final EmployeeService service = new EmployeeService(repository, mock(EmploymentHistoryService.class), mock(EntityManager.class));

    private record Row(String getDepartment, long getTotal, long getActive, long getOnLeave, long getInactive)
        implements DepartmentHeadcount {}

    @Test void mapsEveryAggregateRowInRepositoryOrderWithoutFurtherQueries() {
        when(repository.departmentHeadcounts()).thenReturn(List.of(
            new Row("engineering", 5, 3, 1, 1), new Row("Finance", 2, 0, 2, 0)));
        assertEquals(List.of(new DepartmentHeadcountResponse("engineering", 5, 3, 1, 1),
            new DepartmentHeadcountResponse("Finance", 2, 0, 2, 0)), service.departmentHeadcounts());
        verify(repository).departmentHeadcounts();
        verifyNoMoreInteractions(repository);
    }

    @Test void returnsAnEmptyListForAnEmptyOrganization() {
        when(repository.departmentHeadcounts()).thenReturn(List.of());
        assertEquals(List.of(), service.departmentHeadcounts());
    }
}

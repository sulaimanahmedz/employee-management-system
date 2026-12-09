package com.ems.identity.unit;

import com.ems.identity.dto.AssignedEmployeeSummary;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.repository.TeamMembershipRepository;
import com.ems.identity.service.AccountScopeService;
import com.ems.identity.service.AuditTrailService;
import com.ems.employee.service.EmployeeService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AssignedEmployeeSearchTest {
    private final AccountScopeService service=spy(new AccountScopeService(mock(AccountRepository.class),
            mock(TeamMembershipRepository.class),mock(EmployeeService.class),mock(AuditTrailService.class)));
    private final AssignedEmployeeSummary alice=new AssignedEmployeeSummary(1L,"Alice","One","Research%_","Engineer");
    private final AssignedEmployeeSummary bob=new AssignedEmployeeSummary(2L,"Bob","Two","QA","Analyst");
    @Test void searchesLiteralNameDepartmentAndJobTitleWithNormalizedInput() {
        doReturn(List.of(alice,bob)).when(service).directory(7L);
        for (String term : List.of(" ALICE ONE ","ONE","research%_","engineer","%_"))
            assertEquals(List.of(alice),service.searchDirectory(7L,term),term);
        assertEquals(List.of(bob),service.searchDirectory(7L,"QA"));
        assertTrue(service.searchDirectory(7L,"unknown").isEmpty());
        assertTrue(service.searchDirectory(7L,"one research").isEmpty(),"Search does not concatenate unrelated fields");
        assertTrue(service.searchDirectory(7L,"x".repeat(100)).isEmpty());
        assertEquals(List.of(alice,bob),service.searchDirectory(7L,""));
        assertEquals(List.of(alice,bob),service.searchDirectory(7L,"  "));
        assertEquals(List.of(alice,bob),service.searchDirectory(7L,null));
    }
    @Test void rejectsOverlongSearchBeforeLoadingEmployeeData() {
        assertEquals(400,assertThrows(ResponseStatusException.class,()->service.searchDirectory(7L,"x".repeat(101))).getStatusCode().value());
        verify(service,never()).directory(anyLong());
    }
}

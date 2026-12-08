package com.ems.identity.unit;

import com.ems.employee.dto.EmployeeResponse;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.service.EmployeeService;
import com.ems.identity.dto.AssignedEmployeeSummary;
import com.ems.identity.entity.Account;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.TeamMembership;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.repository.TeamMembershipRepository;
import com.ems.identity.service.AccountScopeService;
import com.ems.identity.service.AuditTrailService;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AssignedEmployeeDirectoryTest {
    private final AccountRepository accounts=mock(AccountRepository.class);
    private final TeamMembershipRepository teams=mock(TeamMembershipRepository.class);
    private final EmployeeService employees=mock(EmployeeService.class);
    private final AccountScopeService scopes=new AccountScopeService(accounts,teams,employees,mock(AuditTrailService.class));

    @Test void projectsOnlyExplicitDistinctAssignmentsInScopeOrder() {
        var account=new Account("synthetic","hash",AccountRole.MANAGER);
        account.linkEmployee(8L);
        when(accounts.findById(1L)).thenReturn(Optional.of(account));
        when(teams.findByManagerIdOrderByEmployeeId(1L)).thenReturn(List.of(new TeamMembership(1L,8L),new TeamMembership(1L,9L)));
        when(employees.get(8L)).thenReturn(new EmployeeResponse(8L,"Synthetic","Owner","owner@example.com","QA","Analyst",EmployeeStatus.ACTIVE));
        when(employees.get(9L)).thenReturn(new EmployeeResponse(9L,"Synthetic","Team","team@example.com","Design","Designer",EmployeeStatus.ACTIVE));
        assertEquals(List.of(new AssignedEmployeeSummary(8L,"Synthetic","Owner","QA","Analyst"),new AssignedEmployeeSummary(9L,"Synthetic","Team","Design","Designer")),scopes.directory(1L));
        verify(employees).get(8L);verify(employees).get(9L);verifyNoMoreInteractions(employees);
    }
    @Test void unlinkedEmployeeNeverReadsTeamOrEmployeeRecords() {
        when(accounts.findById(2L)).thenReturn(Optional.of(new Account("unlinked","hash",AccountRole.EMPLOYEE)));
        assertTrue(scopes.directory(2L).isEmpty());verifyNoInteractions(teams,employees);
        assertEquals(401,assertThrows(ResponseStatusException.class,()->scopes.directory(3L)).getStatusCode().value());
    }
    @Test void deletedAssignedProfileFailsWithoutReturningPartialDirectory() {
        var account=new Account("synthetic","hash",AccountRole.EMPLOYEE);account.linkEmployee(8L);
        when(accounts.findById(1L)).thenReturn(Optional.of(account));
        when(employees.get(8L)).thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));
        assertEquals(404,assertThrows(ResponseStatusException.class,()->scopes.directory(1L)).getStatusCode().value());
    }
}

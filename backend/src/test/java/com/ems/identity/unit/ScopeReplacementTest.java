package com.ems.identity.unit;

import com.ems.employee.service.EmployeeService;
import com.ems.identity.entity.Account;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.repository.TeamMembershipRepository;
import com.ems.identity.service.AccountScopeService;
import com.ems.identity.service.AuditTrailService;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ScopeReplacementTest {
    @Test void unchangedEmptyScopeStillRevokesTargetRecoveryAndAuditsBothChanges() {
        var target=new Account("scope-target","hash",AccountRole.MANAGER);
        ReflectionTestUtils.setField(target,"id",7L);target.issueReset("digest",Instant.parse("2030-01-01T00:00:00Z"));
        var accounts=mock(AccountRepository.class);var teams=mock(TeamMembershipRepository.class);
        var employees=mock(EmployeeService.class);var audit=mock(AuditTrailService.class);
        when(accounts.lockAll()).thenReturn(List.of(target));
        var result=new AccountScopeService(accounts,teams,employees,audit).replace(1L,7L,null,List.of());
        assertNull(result.employeeId());assertTrue(result.teamEmployeeIds().isEmpty());
        assertEquals(1,target.getSecurityVersion());assertNull(target.getResetDigest());assertNull(target.getResetExpiresAt());
        assertEquals(AccountRole.MANAGER,target.getRole());assertEquals("hash",target.getPasswordHash());assertTrue(target.isEnabled());
        verify(teams).deleteByManagerId(7L);verify(teams).flush();verifyNoInteractions(employees);
        var order=inOrder(audit);order.verify(audit).record(SecurityEvent.Action.LINK_CHANGED,1L,7L);order.verify(audit).record(SecurityEvent.Action.TEAM_CHANGED,1L,7L);
    }
}

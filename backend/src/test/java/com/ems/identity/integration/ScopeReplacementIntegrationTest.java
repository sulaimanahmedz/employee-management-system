package com.ems.identity.integration;

import com.ems.employee.dto.EmployeeRequest;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.service.EmployeeService;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.AccountLifecycleService;
import com.ems.identity.service.AccountScopeService;
import com.ems.identity.service.AuditTrailService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:scope-confirmation;DB_CLOSE_DELAY=-1")
class ScopeReplacementIntegrationTest {
    @Autowired AccountService accounts;
    @Autowired AccountRepository repository;
    @Autowired AccountLifecycleService lifecycle;
    @Autowired AccountScopeService scopes;
    @Autowired EmployeeService employees;
    @MockitoSpyBean AuditTrailService audit;
    @Test void scopeRecoveryAndBothAuditsCommitTogetherOrAllRollBack() {
        var actor=accounts.provision("scope-confirm-admin","Synthetic password!",AccountRole.ADMIN);
        var target=accounts.provision("scope-confirm-manager","Synthetic password!",AccountRole.MANAGER);
        var employee=employees.create(new EmployeeRequest("Synthetic","Access","scope-confirm@example.com","QA","Analyst",EmployeeStatus.ACTIVE));
        scopes.replace(actor.id(),target.id(),employee.id(),List.of(employee.id()));
        lifecycle.issueReset(actor.id(),target.id());var original=repository.findById(target.id()).orElseThrow();
        doThrow(new IllegalStateException("synthetic audit failure")).when(audit).record(SecurityEvent.Action.TEAM_CHANGED,actor.id(),target.id());
        assertThrows(IllegalStateException.class,()->scopes.replace(actor.id(),target.id(),null,List.of()));
        var retained=repository.findById(target.id()).orElseThrow();assertEquals(AccountRole.MANAGER,retained.getRole());assertTrue(retained.isEnabled());
        assertEquals(employee.id(),retained.getEmployeeId());assertEquals(original.getResetExpiresAt(),retained.getResetExpiresAt());assertEquals(original.getSecurityVersion(),retained.getSecurityVersion());assertEquals(original.getResetDigest(),retained.getResetDigest());assertEquals(List.of(employee.id()),scopes.scope(target.id()).teamEmployeeIds());
        assertEquals(1,audit.list(0,SecurityEvent.Action.TEAM_CHANGED,target.id(),actor.id()).size());
        assertEquals(1,audit.list(0,SecurityEvent.Action.LINK_CHANGED,target.id(),actor.id()).size());
        doCallRealMethod().when(audit).record(SecurityEvent.Action.TEAM_CHANGED,actor.id(),target.id());
        scopes.replace(actor.id(),target.id(),null,List.of());
        var saved=repository.findById(target.id()).orElseThrow();assertEquals(AccountRole.MANAGER,saved.getRole());assertTrue(saved.isEnabled());
        assertEquals(original.getSecurityVersion()+1,saved.getSecurityVersion());assertNull(saved.getResetDigest());assertNull(saved.getResetExpiresAt());
        assertEquals(original.getPasswordHash(),saved.getPasswordHash());assertNull(saved.getEmployeeId());assertTrue(scopes.scope(target.id()).teamEmployeeIds().isEmpty());
        assertEquals(0,repository.findById(actor.id()).orElseThrow().getSecurityVersion());assertEquals(2,audit.list(0,SecurityEvent.Action.TEAM_CHANGED,target.id(),actor.id()).size());
        assertEquals(2,audit.list(0,SecurityEvent.Action.LINK_CHANGED,target.id(),actor.id()).size());
    }
}

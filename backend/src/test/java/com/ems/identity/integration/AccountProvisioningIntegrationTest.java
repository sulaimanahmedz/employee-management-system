package com.ems.identity.integration;

import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.repository.SecurityEventRepository;
import com.ems.identity.service.AccountProvisioningService;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.AuditTrailService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:provision-audit;DB_CLOSE_DELAY=-1")
class AccountProvisioningIntegrationTest {
    @Autowired AccountProvisioningService provisioning;
    @Autowired AccountRepository accounts;
    @Autowired SecurityEventRepository events;
    @MockitoSpyBean AuditTrailService audit;
    @Test void commitsAccountAndOneCredentialFreeEventAndRejectsDuplicateWithoutAnEvent() {
        long before=events.count();
        var created=provisioning.provision(71L,"audit-created","Synthetic audit password!",AccountRole.EMPLOYEE);
        assertTrue(accounts.findById(created.id()).isPresent());
        var result=audit.list(0,SecurityEvent.Action.ACCOUNT_CREATED,created.id(),71L);
        assertEquals(1,result.size());assertEquals(created.id(),result.get(0).subjectId());assertEquals(71L,result.get(0).actorId());
        assertFalse(result.toString().contains("Synthetic audit password!"));assertNotNull(result.get(0).occurredAt());
        assertThrows(DataIntegrityViolationException.class,()->provisioning.provision(71L,"AUDIT-CREATED","Other synthetic password!",AccountRole.HR));
        assertEquals(before+1,events.count());assertEquals(AccountRole.EMPLOYEE,accounts.findById(created.id()).orElseThrow().getRole());
    }
    @Test void invalidPasswordsCreateNeitherAccountNorAuditAndCanBeCorrectedExactly() {
        long accountCount=accounts.count();long eventCount=events.count();
        for(String password:new String[]{"short","😀".repeat(19)," ".repeat(15)}) {
            assertThrows(IllegalArgumentException.class,()->provisioning.provision(73L,"unicode-provision",password,AccountRole.MANAGER));
            assertEquals(accountCount,accounts.count());assertEquals(eventCount,events.count());assertTrue(accounts.findByLogin("unicode-provision").isEmpty());
        }
        var created=provisioning.provision(73L,"unicode-provision","😀".repeat(18),AccountRole.MANAGER);
        assertEquals(AccountRole.MANAGER,created.role());assertEquals(accountCount+1,accounts.count());assertEquals(eventCount+1,events.count());
        assertTrue(credentials.verifyCredentials("unicode-provision","😀".repeat(18)).isPresent());
        assertTrue(credentials.verifyCredentials("unicode-provision","😀".repeat(17)).isEmpty());
        assertEquals(1,audit.list(0,SecurityEvent.Action.ACCOUNT_CREATED,created.id(),73L).size());
    }
    @Autowired AccountService credentials;
    @Test void auditFailureRollsBackTheAlreadyFlushedAccount() {
        long before=events.count();
        doThrow(new IllegalStateException("synthetic audit failure")).when(audit).record(eq(SecurityEvent.Action.ACCOUNT_CREATED),eq(72L),anyLong());
        assertThrows(IllegalStateException.class,()->provisioning.provision(72L,"audit-rollback","Synthetic rollback password!",AccountRole.HR));
        assertTrue(accounts.findByLogin("audit-rollback").isEmpty());assertEquals(before,events.count());
    }
}

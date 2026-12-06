package com.ems.identity.integration;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.AuditTrailService;
import com.ems.identity.service.SessionManagementService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:session-management;DB_CLOSE_DELAY=-1")
class SessionManagementIntegrationTest {
 @Autowired AccountService accounts;
 @Autowired AccountRepository repository;
 @Autowired SessionManagementService sessions;
 @MockitoSpyBean AuditTrailService audit;
 @Test void commitsRevocationAndAttributionTogether() {
  var a=accounts.provision("revoke-persist","Synthetic password!",AccountRole.EMPLOYEE);
  var stored=repository.findById(a.id()).orElseThrow();stored.issueReset("synthetic-digest",java.time.Instant.now().plusSeconds(900));repository.saveAndFlush(stored);
  sessions.revokeAll(a.login());
  assertNull(repository.findById(a.id()).orElseThrow().getResetDigest());
  assertEquals(1,repository.findById(a.id()).orElseThrow().getSecurityVersion());
  var events=audit.list(0,SecurityEvent.Action.SESSIONS_REVOKED,a.id(),a.id());assertEquals(1,events.size());
 }
 @Test void auditFailureRollsBackRevocation() {
  var a=accounts.provision("revoke-rollback","Synthetic password!",AccountRole.HR);
  doThrow(new IllegalStateException("synthetic failure")).when(audit).record(SecurityEvent.Action.SESSIONS_REVOKED,a.id(),a.id());
  assertThrows(IllegalStateException.class,()->sessions.revokeAll(a.login()));
  assertEquals(0,repository.findById(a.id()).orElseThrow().getSecurityVersion());assertTrue(audit.list(0,SecurityEvent.Action.SESSIONS_REVOKED,a.id(),a.id()).isEmpty());
 }
 @Test void administratorRevocationCommitsAndAuditFailureRollsBack() {
  var actor=accounts.provision("admin-revoke-persist","Synthetic password!",AccountRole.ADMIN);
  var target=accounts.provision("admin-revoke-target","Synthetic password!",AccountRole.MANAGER);
  sessions.revokeForAccount(actor.id(),target.id());
  assertEquals(1,repository.findById(target.id()).orElseThrow().getSecurityVersion());
  assertEquals(0,repository.findById(actor.id()).orElseThrow().getSecurityVersion());
  assertEquals(1,audit.list(0,SecurityEvent.Action.SESSIONS_REVOKED,target.id(),actor.id()).size());
  doThrow(new IllegalStateException("synthetic failure")).when(audit).record(SecurityEvent.Action.SESSIONS_REVOKED,actor.id(),target.id());
  assertThrows(IllegalStateException.class,()->sessions.revokeForAccount(actor.id(),target.id()));
  assertEquals(1,repository.findById(target.id()).orElseThrow().getSecurityVersion());
  assertEquals(1,audit.list(0,SecurityEvent.Action.SESSIONS_REVOKED,target.id(),actor.id()).size());
 }
}

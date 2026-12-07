package com.ems.identity.integration;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.AccountLifecycleService;
import com.ems.identity.service.AuditTrailService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:reset-cancellation;DB_CLOSE_DELAY=-1")
class ResetCancellationIntegrationTest {
 @Autowired AccountService accounts;
 @Autowired AccountRepository repository;
 @Autowired AccountLifecycleService lifecycle;
 @MockitoSpyBean AuditTrailService audit;
 @Test void cancellationAndAuditCommitTogetherAndFailureRetainsRecovery() {
  var actor=accounts.provision("cancel-admin","Synthetic password!",AccountRole.ADMIN);
  var target=accounts.provision("cancel-target","Synthetic password!",AccountRole.EMPLOYEE);
  lifecycle.issueReset(actor.id(),target.id());
  var original=repository.findById(target.id()).orElseThrow();String digest=original.getResetDigest();var expiry=original.getResetExpiresAt();
  doThrow(new IllegalStateException("synthetic failure")).when(audit).record(SecurityEvent.Action.RESET_CANCELLED,actor.id(),target.id());
  assertThrows(IllegalStateException.class,()->lifecycle.cancelReset(actor.id(),target.id()));
  var retained=repository.findById(target.id()).orElseThrow();assertEquals(digest,retained.getResetDigest());assertEquals(expiry,retained.getResetExpiresAt());assertTrue(audit.list(0,SecurityEvent.Action.RESET_CANCELLED,target.id(),actor.id()).isEmpty());
  doCallRealMethod().when(audit).record(SecurityEvent.Action.RESET_CANCELLED,actor.id(),target.id());
  lifecycle.cancelReset(actor.id(),target.id());var cancelled=repository.findById(target.id()).orElseThrow();assertNull(cancelled.getResetDigest());assertNull(cancelled.getResetExpiresAt());assertEquals(original.getSecurityVersion(),cancelled.getSecurityVersion());assertEquals(original.getPasswordHash(),cancelled.getPasswordHash());
  assertEquals(1,audit.list(0,SecurityEvent.Action.RESET_CANCELLED,target.id(),actor.id()).size());
 }
}

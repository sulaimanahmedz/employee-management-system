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
 @Test void replacementIssueRollsBackOnAuditFailureAndOnlyLatestTokenCanReset() {
  var actor=accounts.provision("issue-admin","Synthetic password!",AccountRole.ADMIN);
  var target=accounts.provision("issue-target","Synthetic password!",AccountRole.EMPLOYEE);
  var first=lifecycle.issueReset(actor.id(),target.id());var original=repository.findById(target.id()).orElseThrow();
  doThrow(new IllegalStateException("synthetic failure")).when(audit).record(SecurityEvent.Action.RESET_ISSUED,actor.id(),target.id());
  assertThrows(IllegalStateException.class,()->lifecycle.issueReset(actor.id(),target.id()));
  assertEquals(original.getResetDigest(),repository.findById(target.id()).orElseThrow().getResetDigest());
  assertEquals(1,audit.list(0,SecurityEvent.Action.RESET_ISSUED,target.id(),actor.id()).size());
  doCallRealMethod().when(audit).record(SecurityEvent.Action.RESET_ISSUED,actor.id(),target.id());
  var next=lifecycle.issueReset(actor.id(),target.id());var replaced=repository.findById(target.id()).orElseThrow();
  assertEquals(original.getSecurityVersion(),replaced.getSecurityVersion());assertEquals(original.getPasswordHash(),replaced.getPasswordHash());
  assertThrows(org.springframework.web.server.ResponseStatusException.class,()->lifecycle.reset(first.token(),"Synthetic replacement!"));
  lifecycle.reset(next.token(),"Synthetic replacement!");assertNull(repository.findById(target.id()).orElseThrow().getResetDigest());
  assertEquals(2,audit.list(0,SecurityEvent.Action.RESET_ISSUED,target.id(),actor.id()).size());
 }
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

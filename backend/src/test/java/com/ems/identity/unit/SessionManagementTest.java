package com.ems.identity.unit;
import com.ems.identity.entity.Account;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.service.AuditTrailService;
import com.ems.identity.service.SessionManagementService;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class SessionManagementTest {
 @Test void revokesVersionAndRecoveryWithoutChangingCredentialsOrAccess() {
  var accounts=mock(AccountRepository.class);var audit=mock(AuditTrailService.class);
  var a=new Account("synthetic","hash",AccountRole.MANAGER);ReflectionTestUtils.setField(a,"id",7L);a.issueReset("digest",Instant.now());
  when(accounts.lockByLogin("synthetic")).thenReturn(Optional.of(a));new SessionManagementService(accounts,audit).revokeAll("synthetic");
  assertEquals(1,a.getSecurityVersion());assertNull(a.getResetDigest());assertNull(a.getResetExpiresAt());assertEquals("hash",a.getPasswordHash());assertTrue(a.isEnabled());assertEquals(AccountRole.MANAGER,a.getRole());
  verify(audit).record(SecurityEvent.Action.SESSIONS_REVOKED,7L,7L);
 }
 @Test void rejectsMissingAndDisabledAccountsWithoutRecordingSuccess() {
  var accounts=mock(AccountRepository.class);var audit=mock(AuditTrailService.class);var service=new SessionManagementService(accounts,audit);
  assertEquals(401,assertThrows(ResponseStatusException.class,()->service.revokeAll("missing")).getStatusCode().value());
  var a=new Account("disabled","hash",AccountRole.EMPLOYEE);a.changeAccess(AccountRole.EMPLOYEE,false);when(accounts.lockByLogin("disabled")).thenReturn(Optional.of(a));
  assertEquals(401,assertThrows(ResponseStatusException.class,()->service.revokeAll("disabled")).getStatusCode().value());assertEquals(1,a.getSecurityVersion());verifyNoInteractions(audit);
 }
 @Test void administratorRevokesOnlySelectedAccountAndMissingTargetIsNotAudited() {
  var repository=mock(AccountRepository.class);var audit=mock(AuditTrailService.class);var service=new SessionManagementService(repository,audit);
  var actor=new Account("admin","hash",AccountRole.ADMIN);ReflectionTestUtils.setField(actor,"id",1L);
  var target=new Account("target","hash",AccountRole.EMPLOYEE);ReflectionTestUtils.setField(target,"id",2L);target.changeAccess(AccountRole.EMPLOYEE,false);
  when(repository.lockAll()).thenReturn(java.util.List.of(actor,target));
  service.revokeForAccount(1L,2L);assertEquals(0,actor.getSecurityVersion());assertEquals(2,target.getSecurityVersion());assertFalse(target.isEnabled());assertEquals("hash",target.getPasswordHash());
  verify(audit).record(SecurityEvent.Action.SESSIONS_REVOKED,1L,2L);
  assertEquals(404,assertThrows(ResponseStatusException.class,()->service.revokeForAccount(1L,3L)).getStatusCode().value());verifyNoMoreInteractions(audit);
 }
}

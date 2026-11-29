package com.ems.identity.unit;

import com.ems.identity.entity.Account;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.PasswordHashService;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AccountServiceTest {
    private final AccountRepository accounts = mock(AccountRepository.class);
    private final PasswordHashService passwords = mock(PasswordHashService.class);
    private AccountService service;

    @BeforeEach void setup() {
        when(passwords.hash(anyString())).thenReturn("dummy-hash");
        service = new AccountService(accounts, passwords);
        clearInvocations(passwords);
    }

    @Test void provisionsNormalizedLoginAndNeverPersistsTheRawPassword() {
        when(passwords.hash("Synthetic password!")).thenReturn("encoded-password");
        when(accounts.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
        var identity = service.provision("  HR.Example  ", "Synthetic password!", AccountRole.HR);
        var saved = ArgumentCaptor.forClass(Account.class);
        verify(accounts).saveAndFlush(saved.capture());
        assertEquals("hr.example", saved.getValue().getLogin());
        assertEquals("encoded-password", saved.getValue().getPasswordHash());
        assertEquals(AccountRole.HR, identity.role());
        assertEquals("hr.example", identity.login());
    }

    @Test void rejectsInvalidIdentifiersRolesAndPasswordsBeforePersistence() {
        for (String login : new String[]{null, "", "ab", "_abc", "a b", "a@b", "x".repeat(65), "école"}) {
            assertThrows(IllegalArgumentException.class, () -> service.provision(login, "Synthetic password!", AccountRole.ADMIN));
        }
        assertThrows(NullPointerException.class, () -> service.provision("admin", "Synthetic password!", null));
        when(passwords.hash("short")).thenThrow(new IllegalArgumentException("Invalid password"));
        assertThrows(IllegalArgumentException.class, () -> service.provision("admin", "short", AccountRole.ADMIN));
        verifyNoInteractions(accounts);
    }

    @Test void authenticatesOnlyAStoredAccountWithMatchingCredentials() {
        var account = new Account("employee.one", "saved-hash", AccountRole.EMPLOYEE);
        when(accounts.findByLogin("employee.one")).thenReturn(Optional.of(account));
        when(passwords.matches("correct", "saved-hash")).thenReturn(true);
        assertEquals(AccountRole.EMPLOYEE, service.verifyCredentials(" EMPLOYEE.ONE ", "correct").orElseThrow().role());
        assertTrue(service.verifyCredentials("employee.one", "wrong").isEmpty());
        verify(accounts, never()).saveAndFlush(any());
    }

    @Test void missingAccountsStillCompareAgainstADummyHashAndCannotAuthenticate() {
        when(accounts.findByLogin(anyString())).thenReturn(Optional.empty());
        assertTrue(service.verifyCredentials(null, "wrong").isEmpty());
        verify(passwords).matches("wrong", "dummy-hash");
        when(passwords.matches("accidental-match", "dummy-hash")).thenReturn(true);
        assertTrue(service.verifyCredentials("missing", "accidental-match").isEmpty());
    }
    @Test void listsOnlyIdentityFieldsInBoundedIdOrderAndRejectsInvalidOffsets() {
        var page = org.springframework.data.domain.PageRequest.of(1, 10, org.springframework.data.domain.Sort.by("id").ascending());
        when(accounts.findAll(page)).thenReturn(new org.springframework.data.domain.PageImpl<>(
            java.util.List.of(new Account("synthetic-list", "secret-hash", AccountRole.HR)), page, 11));
        var result = service.list(1, null, null, null);
        assertEquals(1, result.page());
        assertEquals(2, result.totalPages());
        assertEquals(11, result.totalElements());
        assertEquals("synthetic-list", result.items().get(0).login());
        assertEquals(AccountRole.HR, result.items().get(0).role());
        assertFalse(result.toString().contains("secret-hash"));
        assertThrows(IllegalArgumentException.class, () -> service.list(-1, null, null, null));
        assertThrows(IllegalArgumentException.class, () -> service.list(Integer.MAX_VALUE / 10 + 1, null, null, null));
        verify(accounts).findAll(page);
        verifyNoMoreInteractions(accounts);
    }
    @Test void resolvesOnlyTheNamedIdentityWithoutCredentialChecks() {
        when(accounts.findByLogin("synthetic-profile")).thenReturn(Optional.of(new Account("synthetic-profile", "private-hash", AccountRole.EMPLOYEE)));
        var profile = service.findIdentity(" SYNTHETIC-PROFILE ").orElseThrow();
        assertEquals("synthetic-profile", profile.login());
        assertEquals(AccountRole.EMPLOYEE, profile.role());
        assertFalse(profile.toString().contains("private-hash"));
        assertTrue(service.findIdentity("missing").isEmpty());
        verifyNoInteractions(passwords);
    }
    @Test void filteredDirectoryUsesBoundedOrderAndPropagatesStorageFailure() {
        assertThrows(IllegalArgumentException.class, () -> service.list(-1, AccountRole.HR, null, null));
        verifyNoInteractions(accounts);
        var pageable = org.springframework.data.domain.PageRequest.of(2, 10, org.springframework.data.domain.Sort.by("id").ascending());
        var failure = new IllegalStateException("storage unavailable");
        when(accounts.findByRole(AccountRole.HR, pageable)).thenThrow(failure);
        assertSame(failure, assertThrows(IllegalStateException.class, () -> service.list(2, AccountRole.HR, null, null)));
        verify(accounts).findByRole(AccountRole.HR, pageable);
        verifyNoMoreInteractions(accounts);
    }

    @Test void directoryProjectsEnabledStateWithoutExposingCredentialOrResetFields() {
        var active = new Account("active-user", "private-hash", AccountRole.HR);
        var disabled = new Account("disabled-user", "other-hash", AccountRole.HR);
        disabled.changeAccess(AccountRole.HR, false);
        disabled.issueReset("private-reset-digest", java.time.Instant.now());
        when(accounts.findAll(any(org.springframework.data.domain.Pageable.class))).thenReturn(
            new org.springframework.data.domain.PageImpl<>(java.util.List.of(active, disabled)));
        var result = service.list(0, null, null, null);
        assertTrue(result.items().get(0).enabled());
        assertFalse(result.items().get(1).enabled());
        assertEquals("disabled-user", result.items().get(1).login());
        assertFalse(result.toString().contains("hash"));
        assertFalse(result.toString().contains("private-reset-digest"));
    }

    @Test void statusQueriesPreserveBothBooleanValuesAndCombineWithRole() {
        var pageable = org.springframework.data.domain.PageRequest.of(1, 10, org.springframework.data.domain.Sort.by("id").ascending());
        for (boolean enabled : new boolean[]{true, false}) {
            var account = new Account("filtered-user", "private-hash", AccountRole.HR);
            account.changeAccess(AccountRole.HR, enabled);
            var page = new org.springframework.data.domain.PageImpl<>(java.util.List.of(account), pageable, 11);
            when(accounts.findByEnabled(enabled, pageable)).thenReturn(page);
            when(accounts.findByRoleAndEnabled(AccountRole.HR, enabled, pageable)).thenReturn(page);
            assertEquals(enabled, service.list(1, null, enabled, null).items().get(0).enabled());
            var result = service.list(1, AccountRole.HR, enabled, null);
            assertEquals(11, result.totalElements());
            assertEquals(enabled, result.items().get(0).enabled());
            verify(accounts).findByEnabled(enabled, pageable);
            verify(accounts).findByRoleAndEnabled(AccountRole.HR, enabled, pageable);
        }
        assertThrows(IllegalArgumentException.class, () -> service.list(-1, AccountRole.HR, false, null));
        verifyNoMoreInteractions(accounts);
    }


    @Test void searchNormalizesBoundsAndUsesLiteralRepositoryQuery() {
        assertThrows(IllegalArgumentException.class, () -> service.list(0, null, null, "x".repeat(65)));
        verifyNoInteractions(accounts);
        var pageable = org.springframework.data.domain.PageRequest.of(1, 10, org.springframework.data.domain.Sort.by("id").ascending());
        when(accounts.searchDirectory("team_", AccountRole.HR, false, pageable)).thenReturn(new org.springframework.data.domain.PageImpl<>(java.util.List.of(), pageable, 0));
        assertTrue(service.list(1, AccountRole.HR, false, " TEAM_ ").items().isEmpty());
        verify(accounts).searchDirectory("team_", AccountRole.HR, false, pageable);
        var first = org.springframework.data.domain.PageRequest.of(0, 10, org.springframework.data.domain.Sort.by("id").ascending());
        when(accounts.findAll(first)).thenReturn(org.springframework.data.domain.Page.empty(first));
        assertEquals(0, service.list(0, null, null, "   ").totalElements());
        var failure = new IllegalStateException("storage unavailable");
        when(accounts.searchDirectory("x".repeat(64), null, null, first)).thenThrow(failure);
        assertSame(failure, assertThrows(IllegalStateException.class, () -> service.list(0, null, null, "x".repeat(64))));
    }

}

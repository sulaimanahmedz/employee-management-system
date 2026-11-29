package com.ems.identity.integration;

import com.ems.identity.entity.Account;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.PasswordHashService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
@Import({AccountService.class, PasswordHashService.class})
class AccountPersistenceIntegrationTest {
    @Autowired AccountService service;
    @Autowired AccountRepository accounts;
    @Autowired TestEntityManager entityManager;

    @Test void roundTripsAllRolesWithoutStoringOrReturningCredentialsInIdentity() {
        for (AccountRole role : AccountRole.values()) {
            String login = "synthetic." + role.name().toLowerCase(java.util.Locale.ROOT);
            var identity = service.provision(login, "Synthetic password!", role);
            assertNotNull(identity.id());
            entityManager.clear();
            Account persisted = accounts.findByLogin(login).orElseThrow();
            assertEquals(identity.id(), persisted.getId());
            assertEquals(role, persisted.getRole());
            assertNotEquals("Synthetic password!", persisted.getPasswordHash());
            assertEquals(identity, service.verifyCredentials(login.toUpperCase(java.util.Locale.ROOT), "Synthetic password!").orElseThrow());
            assertTrue(service.verifyCredentials(login, "Invalid password!").isEmpty());
            assertFalse(identity.toString().contains(persisted.getPasswordHash()));
            assertFalse(identity.toString().contains("Synthetic password!"));
        }
        assertTrue(service.verifyCredentials("unknown.synthetic", "Synthetic password!").isEmpty());
    }

    @Test void databaseEnforcesCaseNormalizedLoginUniqueness() {
        service.provision("Synthetic.Login", "Synthetic password!", AccountRole.ADMIN);
        assertThrows(DataIntegrityViolationException.class,
            () -> service.provision(" SYNTHETIC.LOGIN ", "Other synthetic password!", AccountRole.HR));
    }

    @Test void databaseRejectsDuplicateLoginWithoutAnApplicationPrecheck() {
        accounts.saveAndFlush(new Account("synthetic.login", "encoded-value", AccountRole.MANAGER));
        assertThrows(DataIntegrityViolationException.class,
            () -> accounts.saveAndFlush(new Account("synthetic.login", "another-value", AccountRole.EMPLOYEE)));
    }
    @Test void directoryPagesPersistedIdentitiesWithoutOverlapOrCredentials() {
        var ids = new java.util.ArrayList<Long>();
        for (int i = 0; i < 12; i++) {
            ids.add(accounts.saveAndFlush(new Account("synthetic-page-" + i, "not-a-real-hash", AccountRole.EMPLOYEE)).getId());
        }
        entityManager.clear();
        var first = service.list(0, null, null, null);
        var second = service.list(1, null, null, null);
        assertEquals(ids.subList(0, 10), first.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(ids.subList(10, 12), second.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(12, first.totalElements());
        assertEquals(2, second.totalPages());
        assertTrue(service.list(2, null, null, null).items().isEmpty());
        assertTrue(service.list(Integer.MAX_VALUE / 10, null, null, null).items().isEmpty());
        assertFalse(first.toString().contains("not-a-real-hash"));
    }
    @Test void profileReflectsStoredIdentityAndRemoval() {
        var identity = service.provision("synthetic-profile", "Synthetic profile password!", AccountRole.MANAGER);
        entityManager.clear();
        assertEquals(identity, service.findIdentity("synthetic-profile").orElseThrow());
        accounts.deleteById(identity.id()); accounts.flush(); entityManager.clear();
        assertTrue(service.findIdentity("synthetic-profile").isEmpty());
    }
    @Test void roleFilteringPrecedesPaginationAndCountsOnlyMatchingAccounts() {
        var ids = new java.util.ArrayList<Long>();
        for (int i = 0; i < 12; i++) {
            accounts.saveAndFlush(new Account("other-" + i, "synthetic-hash", AccountRole.EMPLOYEE));
            ids.add(accounts.saveAndFlush(new Account("hr-" + i, "synthetic-hash", AccountRole.HR)).getId());
        }
        entityManager.clear();
        var first = service.list(0, AccountRole.HR, null, null);
        var second = service.list(1, AccountRole.HR, null, null);
        assertEquals(ids.subList(0, 10), first.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(ids.subList(10, 12), second.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(12, first.totalElements()); assertEquals(2, first.totalPages());
        assertTrue(first.items().stream().allMatch(a -> a.role() == AccountRole.HR));
        assertTrue(service.list(2, AccountRole.HR, null, null).items().isEmpty());
        assertEquals(0, service.list(0, AccountRole.MANAGER, null, null).totalElements());
        assertEquals(24, service.list(0, null, null, null).totalElements());
    }

    @Test void directoryRefreshReflectsPersistedDeactivationAndReactivationWithoutRemovingAccounts() {
        var account = accounts.saveAndFlush(new Account("status-user", "synthetic-hash", AccountRole.MANAGER));
        var id = account.getId();
        assertTrue(service.list(0, AccountRole.MANAGER, null, null).items().get(0).enabled());
        account.changeAccess(AccountRole.MANAGER, false); accounts.flush(); entityManager.clear();
        var disabled = service.list(0, AccountRole.MANAGER, null, null);
        assertEquals(1, disabled.totalElements()); assertEquals(id, disabled.items().get(0).id());
        assertFalse(disabled.items().get(0).enabled());
        var stored = accounts.findById(id).orElseThrow(); stored.changeAccess(AccountRole.MANAGER, true);
        accounts.flush(); entityManager.clear();
        assertTrue(service.list(0, null, null, null).items().get(0).enabled());
    }

    @Test void statusAndRoleFiltersApplyBeforePagingAndRefreshAfterAccessChanges() {
        var ids = new java.util.ArrayList<Long>();
        for (int i = 0; i < 12; i++) {
            accounts.saveAndFlush(new Account("active-" + i, "synthetic-hash", AccountRole.HR));
            var inactive = new Account("inactive-" + i, "synthetic-hash", AccountRole.HR);
            inactive.changeAccess(AccountRole.HR, false);
            ids.add(accounts.saveAndFlush(inactive).getId());
        }
        var other = new Account("inactive-manager", "synthetic-hash", AccountRole.MANAGER);
        other.changeAccess(AccountRole.MANAGER, false); accounts.saveAndFlush(other);
        entityManager.clear();
        var first = service.list(0, AccountRole.HR, false, null);
        var second = service.list(1, AccountRole.HR, false, null);
        assertEquals(ids.subList(0, 10), first.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(ids.subList(10, 12), second.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(12, first.totalElements()); assertEquals(2, second.totalPages());
        assertTrue(first.items().stream().allMatch(a -> !a.enabled() && a.role() == AccountRole.HR));
        assertEquals(13, service.list(0, null, false, null).totalElements());
        assertEquals(12, service.list(0, null, true, null).totalElements());
        assertEquals(0, service.list(0, AccountRole.MANAGER, true, null).totalElements());
        assertTrue(service.list(2, AccountRole.HR, false, null).items().isEmpty());
        var changed = accounts.findById(ids.get(0)).orElseThrow(); changed.changeAccess(AccountRole.HR, true);
        accounts.flush(); entityManager.clear();
        assertEquals(11, service.list(0, AccountRole.HR, false, null).totalElements());
        assertEquals(13, service.list(0, AccountRole.HR, true, null).totalElements());
        assertEquals(25, service.list(0, null, null, null).totalElements());
    }


    @Test void literalLoginSearchCombinesFiltersBeforePagingAndCounts() {
        var ids = new java.util.ArrayList<Long>();
        for (int i=0;i<12;i++) {
            var account = new Account("team_"+i,"synthetic-hash",AccountRole.HR);
            account.changeAccess(AccountRole.HR,false);
            ids.add(accounts.saveAndFlush(account).getId());
            accounts.saveAndFlush(new Account("teamx"+i,"synthetic-hash",AccountRole.EMPLOYEE));
        }
        accounts.saveAndFlush(new Account("team_active","synthetic-hash",AccountRole.HR));
        accounts.saveAndFlush(new Account("team_manager","synthetic-hash",AccountRole.MANAGER));
        entityManager.clear();
        var first=service.list(0,AccountRole.HR,false," TEAM_ ");
        var second=service.list(1,AccountRole.HR,false,"team_");
        assertEquals(ids.subList(0,10),first.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(ids.subList(10,12),second.items().stream().map(com.ems.identity.dto.AccountDirectoryEntry::id).toList());
        assertEquals(12,first.totalElements());assertEquals(2,second.totalPages());
        assertEquals(14,service.list(0,null,null,"_").totalElements());
        assertEquals(13,service.list(0,AccountRole.HR,null,"team_").totalElements());
        assertEquals(2,service.list(0,null,true,"team_").totalElements());
        assertEquals(1,service.list(0,AccountRole.HR,true,"team_").totalElements());
        assertEquals(0,service.list(0,null,null,"%").totalElements());
        assertEquals(0,service.list(0,null,null,"missing").totalElements());
        assertTrue(service.list(2,AccountRole.HR,false,"team_").items().isEmpty());
        assertEquals(26,service.list(0,null,null," ").totalElements());
    }

}

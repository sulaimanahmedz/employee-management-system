package com.ems.identity.unit;

import com.ems.identity.dto.AccountIdentity;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.service.AccountProvisioningService;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.AuditTrailService;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccountProvisioningTest {
    @Test void passesExactUnicodePasswordAndRoleToCredentialService() {
        var accounts=mock(AccountService.class);var audit=mock(AuditTrailService.class);
        String password="😀".repeat(18);var created=new AccountIdentity(10L,"unicode-account",AccountRole.MANAGER,0L);
        when(accounts.provision("unicode-account",password,AccountRole.MANAGER)).thenReturn(created);
        assertSame(created,new AccountProvisioningService(accounts,audit).provision(7L,"unicode-account",password,AccountRole.MANAGER));
        verify(accounts).provision("unicode-account",password,AccountRole.MANAGER);
        verify(audit).record(SecurityEvent.Action.ACCOUNT_CREATED,7L,10L);
    }
    @Test void recordsOnlyPersistedIdsAfterSuccessfulProvisioning() {
        var accounts=mock(AccountService.class);var audit=mock(AuditTrailService.class);
        var created=new AccountIdentity(9L,"synthetic-user",AccountRole.HR,0L);
        when(accounts.provision("Synthetic-User","synthetic-password",AccountRole.HR)).thenReturn(created);
        var service=new AccountProvisioningService(accounts,audit);
        assertSame(created,service.provision(7L,"Synthetic-User","synthetic-password",AccountRole.HR));
        var order=inOrder(accounts,audit);
        order.verify(accounts).provision("Synthetic-User","synthetic-password",AccountRole.HR);
        order.verify(audit).record(SecurityEvent.Action.ACCOUNT_CREATED,7L,9L);
        verifyNoMoreInteractions(accounts,audit);
    }
    @Test void rejectedCreationProducesNoSuccessEventAndAuditFailurePropagates() {
        var accounts=mock(AccountService.class);var audit=mock(AuditTrailService.class);
        var service=new AccountProvisioningService(accounts,audit);
        var invalid=new IllegalArgumentException("invalid");
        when(accounts.provision("bad","short",AccountRole.HR)).thenThrow(invalid);
        assertSame(invalid,assertThrows(IllegalArgumentException.class,()->service.provision(7L,"bad","short",AccountRole.HR)));
        verifyNoInteractions(audit);
        when(accounts.provision("valid","synthetic-password",AccountRole.HR)).thenReturn(new AccountIdentity(9L,"valid",AccountRole.HR,0L));
        var failure=new IllegalStateException("audit unavailable");
        doThrow(failure).when(audit).record(SecurityEvent.Action.ACCOUNT_CREATED,7L,9L);
        assertSame(failure,assertThrows(IllegalStateException.class,()->service.provision(7L,"valid","synthetic-password",AccountRole.HR)));
    }
}

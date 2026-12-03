package com.ems.identity.service;

import com.ems.identity.dto.AccountIdentity;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.entity.SecurityEvent;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Keeps administrator provisioning and its credential-free audit record atomic. */
@Service
public class AccountProvisioningService {
    private final AccountService accounts;
    private final AuditTrailService audit;

    public AccountProvisioningService(AccountService accounts, AuditTrailService audit) {
        this.accounts = accounts;
        this.audit = audit;
    }

    @Transactional
    public AccountIdentity provision(Long actorId, String login, String password, AccountRole role) {
        var created = accounts.provision(login, password, role);
        audit.record(SecurityEvent.Action.ACCOUNT_CREATED, actorId, created.id());
        return created;
    }
}

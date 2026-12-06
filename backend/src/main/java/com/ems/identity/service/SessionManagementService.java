package com.ems.identity.service;

import com.ems.identity.entity.SecurityEvent;
import com.ems.identity.repository.AccountRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SessionManagementService {
    private final AccountRepository accounts;
    private final AuditTrailService audit;
    public SessionManagementService(AccountRepository accounts, AuditTrailService audit) {
        this.accounts = accounts;
        this.audit = audit;
    }
    @Transactional
    public void revokeForAccount(Long actorId, Long accountId) {
        var target = accounts.lockAll().stream().filter(account -> account.getId().equals(accountId)).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        target.revokeSessions();
        audit.record(SecurityEvent.Action.SESSIONS_REVOKED, actorId, target.getId());
    }
    @Transactional
    public void revokeAll(String login) {
        var account = accounts.lockByLogin(login).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (!account.isEnabled()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        account.revokeSessions();
        audit.record(SecurityEvent.Action.SESSIONS_REVOKED, account.getId(), account.getId());
    }
}

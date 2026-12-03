package com.ems.identity.controller;

import com.ems.identity.dto.AccountIdentity;
import com.ems.identity.dto.SessionPrincipal;
import com.ems.identity.service.AccountProvisioningService;
import org.springframework.security.core.Authentication;
import com.ems.identity.entity.AccountRole;
import com.ems.identity.dto.AccountInput;
import com.ems.identity.dto.AccountPage;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import com.ems.identity.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/accounts")
public class AccountController {
    private final AccountService accounts;
    private final AccountProvisioningService provisioning;
    public AccountController(AccountService accounts, AccountProvisioningService provisioning) { this.accounts = accounts; this.provisioning = provisioning; }
    @ExceptionHandler(IllegalArgumentException.class)
    public ProblemDetail invalid(IllegalArgumentException exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
    }
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail duplicate(DataIntegrityViolationException exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Account login is unavailable");
    }
    @GetMapping
    public AccountPage list(@RequestParam(defaultValue = "0") int page, @RequestParam(required = false) AccountRole role, @RequestParam(required = false) Boolean enabled, @RequestParam(required = false) String q) {
        return accounts.list(page, role, enabled, q);
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public AccountIdentity create(Authentication auth, @Valid @RequestBody AccountInput input) {
        return provisioning.provision(((SessionPrincipal) auth.getPrincipal()).accountId(), input.login(), input.password(), input.role());
    }
}

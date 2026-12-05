package com.ems.identity.controller;

import com.ems.identity.service.SessionManagementService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SessionManagementController {
    private final SessionManagementService sessions;
    public SessionManagementController(SessionManagementService sessions) { this.sessions = sessions; }
    @PostMapping("/api/v1/auth/sessions/revoke-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeAll(Authentication authentication) { sessions.revokeAll(authentication.getName()); }
}

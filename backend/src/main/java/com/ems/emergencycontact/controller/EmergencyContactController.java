package com.ems.emergencycontact.controller;

import com.ems.emergencycontact.dto.EmergencyContactRequest;
import com.ems.emergencycontact.dto.EmergencyContactResponse;
import com.ems.emergencycontact.service.EmergencyContactService;

import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/employees/{employeeId}/emergency-contacts")
public class EmergencyContactController {
    private final EmergencyContactService service;
    public EmergencyContactController(EmergencyContactService service) { this.service = service; }
    @GetMapping
    public EmergencyContactResponse.Listing list(@PathVariable Long employeeId) { return service.list(employeeId); }
    @GetMapping("/{contactId}")
    public EmergencyContactResponse get(@PathVariable Long employeeId, @PathVariable Long contactId) {
        return service.get(employeeId, contactId);
    }
    @PostMapping
    public ResponseEntity<EmergencyContactResponse> create(@PathVariable Long employeeId,
            @Valid @RequestBody EmergencyContactRequest request) {
        var saved = service.create(employeeId, request);
        return ResponseEntity.created(URI.create("/api/v1/employees/" + employeeId + "/emergency-contacts/" + saved.id())).body(saved);
    }
    @PutMapping("/{contactId}")
    public EmergencyContactResponse update(@PathVariable Long employeeId, @PathVariable Long contactId,
            @Valid @RequestBody EmergencyContactRequest request) { return service.update(employeeId, contactId, request); }
    @DeleteMapping("/{contactId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long employeeId, @PathVariable Long contactId) { service.delete(employeeId, contactId); }
}

package com.ems.document.controller;

import com.ems.document.dto.ExpiringDocumentResponse;
import com.ems.document.service.EmployeeDocumentService;

import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Organization-wide renewal view; the employee-scoped register stays in EmployeeDocumentController. */
@RestController
@RequestMapping("/api/v1/employees/documents/expiring")
public class ExpiringDocumentController {
    private final EmployeeDocumentService service;
    public ExpiringDocumentController(EmployeeDocumentService service) { this.service = service; }
    @GetMapping
    public ExpiringDocumentResponse expiring(@RequestParam(defaultValue = "0") int page,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return service.expiring(asOf, page);
    }
}

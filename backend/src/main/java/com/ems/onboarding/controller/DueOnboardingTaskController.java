package com.ems.onboarding.controller;

import com.ems.onboarding.dto.DueOnboardingTaskResponse;
import com.ems.onboarding.service.OnboardingTaskService;

import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Organization-wide follow-up view; the employee-scoped checklist stays in OnboardingTaskController. */
@RestController
@RequestMapping("/api/v1/employees/onboarding-tasks/due")
public class DueOnboardingTaskController {
    private final OnboardingTaskService service;
    public DueOnboardingTaskController(OnboardingTaskService service) { this.service = service; }
    @GetMapping
    public DueOnboardingTaskResponse due(@RequestParam(defaultValue = "0") int page,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return service.due(asOf, page);
    }
}

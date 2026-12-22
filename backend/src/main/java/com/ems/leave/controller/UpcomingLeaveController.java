package com.ems.leave.controller;

import com.ems.leave.dto.UpcomingLeaveResponse;
import com.ems.leave.service.LeaveRequestService;

import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Organization-wide leave view; the employee-scoped register stays in LeaveRequestController. */
@RestController
@RequestMapping("/api/v1/employees/leave-requests/upcoming")
public class UpcomingLeaveController {
    private final LeaveRequestService service;
    public UpcomingLeaveController(LeaveRequestService service) { this.service = service; }
    @GetMapping
    public UpcomingLeaveResponse upcoming(@RequestParam(defaultValue = "0") int page,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return service.upcoming(asOf, page);
    }
}

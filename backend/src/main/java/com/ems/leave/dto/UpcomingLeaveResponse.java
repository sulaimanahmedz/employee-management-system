package com.ems.leave.dto;

import com.ems.leave.entity.LeaveRequest;

import java.time.LocalDate;
import java.util.List;

/** One page of pending leave across all employees that overlaps the inclusive period asOf through "through". */
public record UpcomingLeaveResponse(LocalDate asOf, LocalDate through, List<Item> items, int page, int totalPages,
        long totalElements) {
    /** started is true when the leave period includes asOf; calendarDays covers the whole request, not only the window. */
    public record Item(Long requestId, Long employeeId, String firstName, String lastName, String department,
        LeaveRequest.Type type, LocalDate startOn, LocalDate endOn, long calendarDays, boolean started) {}
}

package com.ems.leave.dto;

import com.ems.leave.entity.LeaveRequest;

import java.util.List;

/** Pending (not cancelled) leave totals for one employee, independent of list filters and paging. */
public record LeaveSummaryResponse(List<TypeTotal> types, long pendingRequests, long pendingCalendarDays) {
    public record TypeTotal(LeaveRequest.Type type, long pendingRequests, long pendingCalendarDays) {}

    public static LeaveSummaryResponse of(List<TypeTotal> types) {
        return new LeaveSummaryResponse(List.copyOf(types),
            types.stream().mapToLong(TypeTotal::pendingRequests).sum(),
            types.stream().mapToLong(TypeTotal::pendingCalendarDays).sum());
    }
}

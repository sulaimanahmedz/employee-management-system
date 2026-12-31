package com.ems.leave.repository;

import com.ems.leave.entity.LeaveRequest;

/** Aggregate projection of one leave type's requests in a given status. */
public interface PendingLeaveTotal {
    LeaveRequest.Type getType();
    long getRequests();
    long getCalendarDays();
}

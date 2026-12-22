package com.ems.leave.repository;

import com.ems.leave.entity.LeaveRequest;

import java.time.LocalDate;

/** Projection of one leave request with the employee details needed to identify who is away. */
public interface UpcomingLeave {
    Long getRequestId();
    Long getEmployeeId();
    String getFirstName();
    String getLastName();
    String getDepartment();
    LeaveRequest.Type getType();
    LocalDate getStartOn();
    LocalDate getEndOn();
}

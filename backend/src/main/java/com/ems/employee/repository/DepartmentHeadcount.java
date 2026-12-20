package com.ems.employee.repository;

/** Aggregate projection of employees sharing one stored department name, grouped by status. */
public interface DepartmentHeadcount {
    String getDepartment();
    long getTotal();
    long getActive();
    long getOnLeave();
    long getInactive();
}

package com.ems.onboarding.repository;

import java.time.LocalDate;

/** Projection of one open onboarding task with the employee details needed to follow it up. */
public interface DueOnboardingTask {
    Long getTaskId();
    Long getEmployeeId();
    String getFirstName();
    String getLastName();
    String getDepartment();
    String getTitle();
    String getOwner();
    LocalDate getDueOn();
}

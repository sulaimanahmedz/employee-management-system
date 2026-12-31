package com.ems.onboarding.dto;

import java.time.LocalDate;
import java.util.List;

/** One page of open onboarding tasks, across active and on-leave employees, due on or before dueBy (inclusive). */
public record DueOnboardingTaskResponse(LocalDate asOf, LocalDate dueBy, List<Item> items, int page, int totalPages,
        long totalElements) {
    /** overdue is true when the due date is before asOf; a task due on asOf is still due soon. */
    public record Item(Long taskId, Long employeeId, String firstName, String lastName, String department,
        String title, String owner, LocalDate dueOn, boolean overdue) {}
}

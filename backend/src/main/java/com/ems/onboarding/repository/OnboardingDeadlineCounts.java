package com.ems.onboarding.repository;

/** Aggregate projection of one employee's onboarding tasks grouped by completion and due date relative to a reference date. */
public interface OnboardingDeadlineCounts {
    long getTotal();
    long getCompleted();
    long getOpenNoDueDate();
    long getOverdue();
    long getDueSoon();
}

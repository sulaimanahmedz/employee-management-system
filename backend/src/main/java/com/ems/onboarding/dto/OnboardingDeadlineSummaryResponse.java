package com.ems.onboarding.dto;

import java.time.LocalDate;

/**
 * Onboarding deadline counts for one employee, independent of checklist filters and paging.
 * Only open (not completed) tasks are classified by due date: overdue is due before asOf, dueSoon is due
 * from asOf through dueBy inclusive and later is due after dueBy. open = overdue + dueSoon + later + noDueDate.
 */
public record OnboardingDeadlineSummaryResponse(LocalDate asOf, LocalDate dueBy, long overdue, long dueSoon,
        long later, long noDueDate, long open, long completed, long total) {
    public static OnboardingDeadlineSummaryResponse of(LocalDate asOf, LocalDate dueBy, long total, long completed,
            long noDueDate, long overdue, long dueSoon) {
        long open = total - completed;
        return new OnboardingDeadlineSummaryResponse(asOf, dueBy, overdue, dueSoon,
            open - noDueDate - overdue - dueSoon, noDueDate, open, completed, total);
    }
}

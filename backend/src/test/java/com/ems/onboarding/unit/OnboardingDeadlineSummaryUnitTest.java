package com.ems.onboarding.unit;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.onboarding.dto.OnboardingDeadlineSummaryResponse;
import com.ems.onboarding.repository.OnboardingDeadlineCounts;
import com.ems.onboarding.repository.OnboardingTaskRepository;
import com.ems.onboarding.service.OnboardingTaskService;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class OnboardingDeadlineSummaryUnitTest {
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final OnboardingTaskRepository tasks = mock(OnboardingTaskRepository.class);
    /** 23:30 UTC on 2027-02-28: the UTC calendar date is the default reference, not any local zone. */
    private final Clock clock = Clock.fixed(Instant.parse("2027-02-28T23:30:00Z"), ZoneOffset.UTC);
    private final OnboardingTaskService service = new OnboardingTaskService(employees, tasks, clock);

    private record Counts(long getTotal, long getCompleted, long getOpenNoDueDate, long getOverdue, long getDueSoon)
        implements OnboardingDeadlineCounts {}

    private void existing(long id) {
        when(employees.findById(id)).thenReturn(Optional.of(
            new Employee("Synthetic", "Unit", "unit@example.com", "People", "Analyst", EmployeeStatus.ACTIVE)));
    }

    @Test void defaultsToCurrentUtcDateAndSevenDayWindowAndDerivesOpenAndLaterCounts() {
        existing(4L);
        LocalDate today = LocalDate.of(2027, 2, 28), dueBy = LocalDate.of(2027, 3, 7);
        when(tasks.deadlineCounts(4L, today, dueBy)).thenReturn(new Counts(12, 3, 2, 3, 1));
        assertEquals(new OnboardingDeadlineSummaryResponse(today, dueBy, 3, 1, 3, 2, 9, 3, 12), service.deadlineSummary(4L, null));
        verify(tasks).deadlineCounts(4L, today, dueBy);
        assertEquals(7, OnboardingTaskService.DUE_SOON_DAYS);
    }

    @Test void explicitReferenceDateOverridesTheClockIncludingRangeBoundaries() {
        existing(4L);
        when(tasks.deadlineCounts(any(), any(), any())).thenReturn(new Counts(0, 0, 0, 0, 0));
        LocalDate earliest = LocalDate.of(1, 1, 1), latest = LocalDate.of(9999, 12, 31);
        assertEquals(new OnboardingDeadlineSummaryResponse(earliest, LocalDate.of(1, 1, 8), 0, 0, 0, 0, 0, 0, 0),
            service.deadlineSummary(4L, earliest));
        assertEquals(new OnboardingDeadlineSummaryResponse(latest, LocalDate.of(10000, 1, 7), 0, 0, 0, 0, 0, 0, 0),
            service.deadlineSummary(4L, latest));
        verify(tasks).deadlineCounts(4L, earliest, LocalDate.of(1, 1, 8));
        verify(tasks).deadlineCounts(4L, latest, LocalDate.of(10000, 1, 7));
    }

    @Test void rejectsReferenceDatesOutsideFourDigitYearsWithoutQuerying() {
        existing(4L);
        for (LocalDate invalid : new LocalDate[] {LocalDate.of(0, 12, 31), LocalDate.of(10000, 1, 1)}) {
            var failure = assertThrows(ResponseStatusException.class, () -> service.deadlineSummary(4L, invalid));
            assertEquals(400, failure.getStatusCode().value());
            assertEquals("Summary date must be between 0001-01-01 and 9999-12-31", failure.getReason());
        }
        verify(tasks, never()).deadlineCounts(any(), any(), any());
    }

    @Test void missingEmployeeIsNotFoundBeforeAnyTaskQuery() {
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.deadlineSummary(9L, null)).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class,
            () -> service.deadlineSummary(9L, LocalDate.of(0, 1, 1))).getStatusCode().value());
        verifyNoInteractions(tasks);
    }
}

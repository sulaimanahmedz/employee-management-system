package com.ems.onboarding.unit;

import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.onboarding.dto.DueOnboardingTaskResponse.Item;
import com.ems.onboarding.repository.DueOnboardingTask;
import com.ems.onboarding.repository.OnboardingTaskRepository;
import com.ems.onboarding.service.OnboardingTaskService;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class DueOnboardingTaskUnitTest {
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final OnboardingTaskRepository tasks = mock(OnboardingTaskRepository.class);
    private final OnboardingTaskService service = new OnboardingTaskService(employees, tasks,
        Clock.fixed(Instant.parse("2026-12-31T23:59:59Z"), ZoneOffset.UTC));

    private record Row(Long getTaskId, Long getEmployeeId, String getFirstName, String getLastName, String getDepartment,
        String getTitle, String getOwner, LocalDate getDueOn) implements DueOnboardingTask {}
    private static DueOnboardingTask row(long id, LocalDate dueOn) {
        return new Row(id, id + 100, "Synthetic", "Starter" + id, "People", "Task " + id, "IT", dueOn);
    }

    @Test void mapsRowsInOrderAndTreatsATaskDueOnTheReferenceDateAsDueSoon() {
        var asOf = LocalDate.of(2028, 2, 25); var dueBy = LocalDate.of(2028, 3, 3);
        when(tasks.openDueBy(dueBy, EmployeeStatus.INACTIVE, PageRequest.of(1, 10)))
            .thenReturn(new PageImpl<>(List.of(row(1, asOf.minusDays(1)), row(2, asOf), row(3, dueBy)), PageRequest.of(1, 10), 13));
        var result = service.due(asOf, 1);
        assertEquals(new Item(1L, 101L, "Synthetic", "Starter1", "People", "Task 1", "IT", asOf.minusDays(1), true), result.items().get(0));
        assertEquals(List.of(1L, 2L, 3L), result.items().stream().map(Item::taskId).toList());
        assertEquals(List.of(true, false, false), result.items().stream().map(Item::overdue).toList());
        assertEquals(asOf, result.asOf()); assertEquals(dueBy, result.dueBy());
        assertEquals(1, result.page()); assertEquals(2, result.totalPages()); assertEquals(13, result.totalElements());
        verifyNoInteractions(employees);
    }

    @Test void defaultsToTheClocksUtcDateAndCrossesTheYearBoundary() {
        when(tasks.openDueBy(any(), any(), any())).thenReturn(new PageImpl<>(List.of()));
        var result = service.due(null, 0);
        assertEquals(LocalDate.of(2026, 12, 31), result.asOf()); assertEquals(LocalDate.of(2027, 1, 7), result.dueBy());
        assertTrue(result.items().isEmpty());
    }

    @ParameterizedTest @ValueSource(strings = {"0001-01-01", "9999-12-31"})
    void acceptsTheOutermostReferenceDates(LocalDate asOf) {
        when(tasks.openDueBy(any(), any(), any())).thenReturn(new PageImpl<>(List.of()));
        assertEquals(asOf.plusDays(7), service.due(asOf, 0).dueBy());
    }

    @ParameterizedTest @CsvSource({"0000-12-31, 0, Due reference date must be between 0001-01-01 and 9999-12-31",
        "+10000-01-01, 0, Due reference date must be between 0001-01-01 and 9999-12-31",
        "2026-12-24, -1, Invalid task page", "2026-12-24, 214748365, Invalid task page"})
    void rejectsUnsupportedDatesAndPagesBeforeQuerying(LocalDate asOf, int page, String reason) {
        var failure = assertThrows(ResponseStatusException.class, () -> service.due(asOf, page));
        assertEquals(400, failure.getStatusCode().value()); assertEquals(reason, failure.getReason());
        verifyNoInteractions(tasks);
    }
}

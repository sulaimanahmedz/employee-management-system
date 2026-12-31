package com.ems.leave.unit;

import com.ems.employee.repository.EmployeeRepository;
import com.ems.leave.dto.UpcomingLeaveResponse;
import com.ems.leave.entity.LeaveRequest;
import com.ems.leave.repository.LeaveRequestRepository;
import com.ems.leave.repository.UpcomingLeave;
import com.ems.leave.service.LeaveRequestService;

import jakarta.persistence.EntityManager;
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

class UpcomingLeaveUnitTest {
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final LeaveRequestRepository requests = mock(LeaveRequestRepository.class);
    private final LeaveRequestService service = new LeaveRequestService(employees, requests, mock(EntityManager.class),
        Clock.fixed(Instant.parse("2026-12-31T23:59:59Z"), ZoneOffset.UTC));

    private record Row(Long getRequestId, Long getEmployeeId, String getFirstName, String getLastName, String getDepartment,
        LeaveRequest.Type getType, LocalDate getStartOn, LocalDate getEndOn) implements UpcomingLeave {}
    private static UpcomingLeave row(long id, LocalDate start, LocalDate end) {
        return new Row(id, id + 100, "Synthetic", "Away" + id, "People", LeaveRequest.Type.PERSONAL, start, end);
    }

    @Test void mapsRowsInOrderWithInclusiveDaysAndMarksLeaveUnderWayOnTheReferenceDate() {
        var asOf = LocalDate.of(2028, 2, 28);
        when(requests.overlapping(LeaveRequest.Status.PENDING, asOf, LocalDate.of(2028, 3, 13), PageRequest.of(1, 10)))
            .thenReturn(new PageImpl<>(List.of(row(1, asOf.minusDays(1), asOf), row(2, asOf, asOf.plusDays(2)),
                row(3, asOf.plusDays(1), asOf.plusDays(1))), PageRequest.of(1, 10), 13));
        var result = service.upcoming(asOf, 1);
        assertEquals(new UpcomingLeaveResponse.Item(1L, 101L, "Synthetic", "Away1", "People", LeaveRequest.Type.PERSONAL,
            asOf.minusDays(1), asOf, 2, true), result.items().get(0));
        assertEquals(List.of(2L, 3L, 1L), result.items().stream().map(UpcomingLeaveResponse.Item::calendarDays).toList());
        assertEquals(List.of(true, true, false), result.items().stream().map(UpcomingLeaveResponse.Item::started).toList());
        assertEquals(asOf, result.asOf()); assertEquals(LocalDate.of(2028, 3, 13), result.through());
        assertEquals(1, result.page()); assertEquals(2, result.totalPages()); assertEquals(13, result.totalElements());
        verifyNoInteractions(employees);
    }

    @Test void defaultsToTheClocksUtcDateAndCrossesTheYearBoundary() {
        when(requests.overlapping(any(), any(), any(), any())).thenReturn(new PageImpl<>(List.of()));
        var result = service.upcoming(null, 0);
        assertEquals(LocalDate.of(2026, 12, 31), result.asOf()); assertEquals(LocalDate.of(2027, 1, 14), result.through());
        assertTrue(result.items().isEmpty());
    }

    @ParameterizedTest @ValueSource(strings = {"0001-01-01", "9999-12-31"})
    void acceptsTheOutermostReferenceDates(LocalDate asOf) {
        when(requests.overlapping(any(), any(), any(), any())).thenReturn(new PageImpl<>(List.of()));
        assertEquals(asOf.plusDays(14), service.upcoming(asOf, 0).through());
    }

    @ParameterizedTest @CsvSource({"0000-12-31, 0", "+10000-01-01, 0", "2026-12-22, -1", "2026-12-22, 214748365"})
    void rejectsUnsupportedDatesAndPagesBeforeQuerying(LocalDate asOf, int page) {
        assertEquals(400, assertThrows(ResponseStatusException.class, () -> service.upcoming(asOf, page)).getStatusCode().value());
        verifyNoInteractions(requests);
    }
}

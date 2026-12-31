package com.ems.document.unit;

import com.ems.document.dto.DocumentExpirySummaryResponse;
import com.ems.document.repository.DocumentExpiryCounts;
import com.ems.document.repository.EmployeeDocumentRepository;
import com.ems.document.service.EmployeeDocumentService;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;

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

class DocumentExpirySummaryUnitTest {
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final EmployeeDocumentRepository documents = mock(EmployeeDocumentRepository.class);
    /** 23:30 UTC on 2027-02-28: the UTC calendar date is the default reference, not any local zone. */
    private final Clock clock = Clock.fixed(Instant.parse("2027-02-28T23:30:00Z"), ZoneOffset.UTC);
    private final EmployeeDocumentService service = new EmployeeDocumentService(employees, documents, clock);

    private record Counts(long getTotal, long getNoExpiryDate, long getExpired, long getDueSoon) implements DocumentExpiryCounts {}

    private void existing(long id) {
        when(employees.findById(id)).thenReturn(Optional.of(
            new Employee("Synthetic", "Unit", "unit@example.com", "People", "Analyst", EmployeeStatus.ACTIVE)));
    }

    @Test void defaultsToCurrentUtcDateAndThirtyDayWindowAndDerivesLaterCount() {
        existing(4L);
        LocalDate today = LocalDate.of(2027, 2, 28), dueBy = LocalDate.of(2027, 3, 30);
        when(documents.expiryCounts(4L, today, dueBy)).thenReturn(new Counts(10, 2, 3, 4));
        assertEquals(new DocumentExpirySummaryResponse(today, dueBy, 3, 4, 1, 2, 10), service.expirySummary(4L, null));
        verify(documents).expiryCounts(4L, today, dueBy);
        assertEquals(30, EmployeeDocumentService.DUE_SOON_DAYS);
    }

    @Test void explicitReferenceDateOverridesTheClockIncludingRangeBoundaries() {
        existing(4L);
        when(documents.expiryCounts(any(), any(), any())).thenReturn(new Counts(0, 0, 0, 0));
        LocalDate earliest = LocalDate.of(1, 1, 1), latest = LocalDate.of(9999, 12, 31);
        assertEquals(new DocumentExpirySummaryResponse(earliest, LocalDate.of(1, 1, 31), 0, 0, 0, 0, 0),
            service.expirySummary(4L, earliest));
        assertEquals(new DocumentExpirySummaryResponse(latest, LocalDate.of(10000, 1, 30), 0, 0, 0, 0, 0),
            service.expirySummary(4L, latest));
        verify(documents).expiryCounts(4L, earliest, LocalDate.of(1, 1, 31));
        verify(documents).expiryCounts(4L, latest, LocalDate.of(10000, 1, 30));
    }

    @Test void rejectsReferenceDatesOutsideFourDigitYearsWithoutQuerying() {
        existing(4L);
        for (LocalDate invalid : new LocalDate[] {LocalDate.of(0, 12, 31), LocalDate.of(10000, 1, 1)}) {
            var failure = assertThrows(ResponseStatusException.class, () -> service.expirySummary(4L, invalid));
            assertEquals(400, failure.getStatusCode().value());
            assertEquals("Summary date must be between 0001-01-01 and 9999-12-31", failure.getReason());
        }
        verify(documents, never()).expiryCounts(any(), any(), any());
    }

    @Test void missingEmployeeIsNotFoundBeforeAnyDocumentQuery() {
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.expirySummary(9L, null)).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class,
            () -> service.expirySummary(9L, LocalDate.of(0, 1, 1))).getStatusCode().value());
        verifyNoInteractions(documents);
    }
}

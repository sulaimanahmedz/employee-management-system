package com.ems.document.unit;

import com.ems.document.dto.ExpiringDocumentResponse.Item;
import com.ems.document.entity.EmployeeDocument;
import com.ems.document.repository.EmployeeDocumentRepository;
import com.ems.document.repository.ExpiringDocument;
import com.ems.document.service.EmployeeDocumentService;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;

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

class ExpiringDocumentUnitTest {
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final EmployeeDocumentRepository documents = mock(EmployeeDocumentRepository.class);
    private final EmployeeDocumentService service = new EmployeeDocumentService(employees, documents,
        Clock.fixed(Instant.parse("2026-12-31T23:59:59Z"), ZoneOffset.UTC));

    private record Row(Long getDocumentId, Long getEmployeeId, String getFirstName, String getLastName, String getDepartment,
        String getName, EmployeeDocument.Category getCategory, LocalDate getExpiresOn) implements ExpiringDocument {}
    private static ExpiringDocument row(long id, LocalDate expiresOn) {
        return new Row(id, id + 100, "Synthetic", "Owner" + id, "People", "Permit " + id, EmployeeDocument.Category.CERTIFICATE, expiresOn);
    }

    @Test void mapsRowsInOrderAndTreatsADocumentExpiringOnTheReferenceDateAsStillDue() {
        var asOf = LocalDate.of(2028, 2, 28); var dueBy = LocalDate.of(2028, 3, 29);
        when(documents.expiringBy(dueBy, EmployeeStatus.INACTIVE, PageRequest.of(1, 10)))
            .thenReturn(new PageImpl<>(List.of(row(1, asOf.minusDays(1)), row(2, asOf), row(3, dueBy)), PageRequest.of(1, 10), 13));
        var result = service.expiring(asOf, 1);
        assertEquals(new Item(1L, 101L, "Synthetic", "Owner1", "People", "Permit 1", EmployeeDocument.Category.CERTIFICATE,
            asOf.minusDays(1), true), result.items().get(0));
        assertEquals(List.of(1L, 2L, 3L), result.items().stream().map(Item::documentId).toList());
        assertEquals(List.of(true, false, false), result.items().stream().map(Item::expired).toList());
        assertEquals(asOf, result.asOf()); assertEquals(dueBy, result.dueBy());
        assertEquals(1, result.page()); assertEquals(2, result.totalPages()); assertEquals(13, result.totalElements());
        verifyNoInteractions(employees);
    }

    @Test void defaultsToTheClocksUtcDateAndCrossesTheYearBoundary() {
        when(documents.expiringBy(any(), any(), any())).thenReturn(new PageImpl<>(List.of()));
        var result = service.expiring(null, 0);
        assertEquals(LocalDate.of(2026, 12, 31), result.asOf()); assertEquals(LocalDate.of(2027, 1, 30), result.dueBy());
        assertTrue(result.items().isEmpty());
    }

    @ParameterizedTest @ValueSource(strings = {"0001-01-01", "9999-12-31"})
    void acceptsTheOutermostReferenceDates(LocalDate asOf) {
        when(documents.expiringBy(any(), any(), any())).thenReturn(new PageImpl<>(List.of()));
        assertEquals(asOf.plusDays(30), service.expiring(asOf, 0).dueBy());
    }

    @ParameterizedTest @CsvSource({"0000-12-31, 0, Expiry reference date must be between 0001-01-01 and 9999-12-31",
        "+10000-01-01, 0, Expiry reference date must be between 0001-01-01 and 9999-12-31",
        "2026-12-23, -1, Invalid document page", "2026-12-23, 214748365, Invalid document page"})
    void rejectsUnsupportedDatesAndPagesBeforeQuerying(LocalDate asOf, int page, String reason) {
        var failure = assertThrows(ResponseStatusException.class, () -> service.expiring(asOf, page));
        assertEquals(400, failure.getStatusCode().value()); assertEquals(reason, failure.getReason());
        verifyNoInteractions(documents);
    }
}

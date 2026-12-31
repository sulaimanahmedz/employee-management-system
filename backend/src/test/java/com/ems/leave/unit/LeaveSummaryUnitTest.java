package com.ems.leave.unit;

import com.ems.employee.repository.EmployeeRepository;
import com.ems.leave.dto.LeaveSummaryResponse;
import com.ems.leave.dto.LeaveSummaryResponse.TypeTotal;
import com.ems.leave.entity.LeaveRequest;
import com.ems.leave.repository.LeaveRequestRepository;
import com.ems.leave.repository.PendingLeaveTotal;
import com.ems.leave.service.LeaveRequestService;

import jakarta.persistence.EntityManager;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class LeaveSummaryUnitTest {
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final LeaveRequestRepository requests = mock(LeaveRequestRepository.class);
    private final LeaveRequestService service = new LeaveRequestService(employees, requests, mock(EntityManager.class));

    private record Total(LeaveRequest.Type getType, long getRequests, long getCalendarDays) implements PendingLeaveTotal {}
    private static PendingLeaveTotal total(LeaveRequest.Type type, long requests, long days) { return new Total(type, requests, days); }

    @Test void reportsEveryTypeInDeclaredOrderWithZeroesForAbsentTypesAndOverallTotals() {
        when(employees.existsById(4L)).thenReturn(true);
        when(requests.totalsByType(4L, LeaveRequest.Status.PENDING))
            .thenReturn(List.of(total(LeaveRequest.Type.UNPAID, 1, 10), total(LeaveRequest.Type.ANNUAL, 2, 5)));
        var summary = service.summary(4L);
        assertEquals(List.of(new TypeTotal(LeaveRequest.Type.ANNUAL, 2, 5), new TypeTotal(LeaveRequest.Type.PERSONAL, 0, 0),
            new TypeTotal(LeaveRequest.Type.UNPAID, 1, 10)), summary.types());
        assertEquals(3, summary.pendingRequests()); assertEquals(15, summary.pendingCalendarDays());
        verify(requests).totalsByType(4L, LeaveRequest.Status.PENDING);
    }

    @Test void missingEmployeeIsNotFoundBeforeAnyLeaveQuery() {
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.summary(9L)).getStatusCode().value());
        verifyNoInteractions(requests);
    }

    @Test void summaryCopiesTypeTotalsSoLaterCallerChangesCannotAlterIt() {
        var types = new ArrayList<>(List.of(new TypeTotal(LeaveRequest.Type.PERSONAL, 1, 2)));
        var summary = LeaveSummaryResponse.of(types); types.clear();
        assertEquals(1, summary.types().size()); assertThrows(UnsupportedOperationException.class, () -> summary.types().clear());
        assertEquals(new LeaveSummaryResponse(List.of(), 0, 0), LeaveSummaryResponse.of(List.of()));
    }
}

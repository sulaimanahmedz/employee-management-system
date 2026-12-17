package com.ems.leave.integration;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.leave.dto.LeaveRequestInput;
import com.ems.leave.dto.LeaveSummaryResponse.TypeTotal;
import com.ems.leave.entity.LeaveRequest;
import com.ems.leave.repository.LeaveRequestRepository;
import com.ems.leave.service.LeaveRequestService;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies the database aggregate (inclusive day arithmetic, status/employee scoping) through the real service. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:leave-summary;DB_CLOSE_DELAY=-1")
class LeaveSummaryIntegrationTest {
    @Autowired EmployeeRepository employees;
    @Autowired LeaveRequestRepository requests;
    @Autowired LeaveRequestService service;

    private Employee employee(String email) {
        return employees.saveAndFlush(new Employee("Synthetic", "Summary", email, "People", "Analyst", EmployeeStatus.ACTIVE));
    }

    @Test void aggregatesOnlyThisEmployeesPendingRequestsWithInclusiveCalendarDaysAcrossMonthsAndLeapDay() {
        var owner = employee("summary-owner@example.com"); var other = employee("summary-other@example.com");
        var empty = service.summary(owner.getId());
        assertEquals(List.of(new TypeTotal(LeaveRequest.Type.ANNUAL, 0, 0), new TypeTotal(LeaveRequest.Type.PERSONAL, 0, 0),
            new TypeTotal(LeaveRequest.Type.UNPAID, 0, 0)), empty.types());
        assertEquals(0, empty.pendingRequests()); assertEquals(0, empty.pendingCalendarDays());

        service.create(owner.getId(), new LeaveRequestInput(LeaveRequest.Type.ANNUAL, LocalDate.of(2026, 12, 30), LocalDate.of(2027, 1, 2)));
        service.create(owner.getId(), new LeaveRequestInput(LeaveRequest.Type.ANNUAL, LocalDate.of(2027, 3, 1), LocalDate.of(2027, 3, 1)));
        service.create(owner.getId(), new LeaveRequestInput(LeaveRequest.Type.UNPAID, LocalDate.of(2028, 2, 28), LocalDate.of(2028, 3, 1)));
        var cancelled = service.create(owner.getId(), new LeaveRequestInput(LeaveRequest.Type.PERSONAL, LocalDate.of(2027, 5, 1), LocalDate.of(2027, 5, 9)));
        service.cancel(owner.getId(), cancelled.id());
        service.create(other.getId(), new LeaveRequestInput(LeaveRequest.Type.PERSONAL, LocalDate.of(2027, 5, 1), LocalDate.of(2027, 5, 3)));

        var summary = service.summary(owner.getId());
        assertEquals(List.of(new TypeTotal(LeaveRequest.Type.ANNUAL, 2, 5), new TypeTotal(LeaveRequest.Type.PERSONAL, 0, 0),
            new TypeTotal(LeaveRequest.Type.UNPAID, 1, 3)), summary.types());
        assertEquals(3, summary.pendingRequests()); assertEquals(8, summary.pendingCalendarDays());
        assertEquals(3, service.summary(other.getId()).pendingCalendarDays());
        assertEquals(1, requests.totalsByType(owner.getId(), LeaveRequest.Status.CANCELLED).size());
        assertEquals(9, requests.totalsByType(owner.getId(), LeaveRequest.Status.CANCELLED).get(0).getCalendarDays());
    }
}

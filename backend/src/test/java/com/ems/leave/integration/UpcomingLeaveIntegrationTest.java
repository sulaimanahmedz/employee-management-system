package com.ems.leave.integration;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.leave.dto.LeaveRequestInput;
import com.ems.leave.dto.UpcomingLeaveResponse.Item;
import com.ems.leave.entity.LeaveRequest;
import com.ems.leave.service.LeaveRequestService;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies window overlap, ordering, paging and joins against the real database through the service. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:upcoming-leave;DB_CLOSE_DELAY=-1")
class UpcomingLeaveIntegrationTest {
    private static final LocalDate AS_OF = LocalDate.of(2026, 12, 22);
    @Autowired EmployeeRepository employees;
    @Autowired LeaveRequestService service;

    @BeforeEach void clear() { employees.deleteAll(); }

    private Employee employee(String name, String department) {
        return employees.saveAndFlush(new Employee("Synthetic", name, name.toLowerCase() + "@example.com", department, "Analyst", EmployeeStatus.ACTIVE));
    }
    private Long leave(Employee owner, int startOffset, int endOffset) {
        return service.create(owner.getId(), new LeaveRequestInput(LeaveRequest.Type.ANNUAL,
            AS_OF.plusDays(startOffset), AS_OF.plusDays(endOffset))).id();
    }
    private List<Long> upcomingIds() { return service.upcoming(AS_OF, 0).items().stream().map(Item::requestId).toList(); }

    @Test void includesEveryEmployeesPendingLeaveTouchingEitherWindowEdgeEarliestStartFirst() {
        var first = employee("First", "Finance"); var second = employee("Second", "People");
        var lastDay = leave(first, 14, 20); var endsToday = leave(first, -3, 0);
        leave(first, -9, -4); leave(first, 21, 22);
        var spans = leave(second, -10, 40);
        var third = employee("Third", "People");
        var tieA = leave(third, 5, 5); var fourth = employee("Fourth", "People"); var tieB = leave(fourth, 5, 6);
        var cancelled = leave(fourth, 8, 9); service.cancel(fourth.getId(), cancelled);

        assertEquals(List.of(spans, endsToday, tieA, tieB, lastDay), upcomingIds());
        assertEquals(new Item(spans, second.getId(), "Synthetic", "Second", "People", LeaveRequest.Type.ANNUAL,
            AS_OF.minusDays(10), AS_OF.plusDays(40), 51, true), service.upcoming(AS_OF, 0).items().get(0));
    }

    @Test void excludesLeaveOneDayOutsideTheWindowAndFollowsEditsCancellationAndEmployeeDeletion() {
        var owner = employee("Moving", "Finance"); var other = employee("Leaving", "Finance");
        leave(owner, -5, -1); var later = leave(owner, 15, 16); var kept = leave(other, 2, 3);
        assertEquals(List.of(kept), upcomingIds());
        service.update(owner.getId(), later, new LeaveRequestInput(LeaveRequest.Type.UNPAID, AS_OF.plusDays(1), AS_OF.plusDays(1)));
        assertEquals(List.of(later, kept), upcomingIds());
        service.cancel(owner.getId(), later); employees.deleteById(other.getId());
        assertEquals(List.of(), upcomingIds());
    }

    @Test void pagesTenAtATimeAndReportsCountsForAnOutOfRangePage() {
        var owner = employee("Paged", "Finance");
        for (int day = 0; day < 11; day++) leave(owner, day, day);
        var first = service.upcoming(AS_OF, 0); var second = service.upcoming(AS_OF, 1); var beyond = service.upcoming(AS_OF, 7);
        assertEquals(10, first.items().size()); assertEquals(2, first.totalPages()); assertEquals(11, first.totalElements());
        assertEquals(List.of(AS_OF.plusDays(10)), second.items().stream().map(Item::startOn).toList());
        assertEquals(List.of(), beyond.items()); assertEquals(2, beyond.totalPages()); assertEquals(11, beyond.totalElements());
    }
}

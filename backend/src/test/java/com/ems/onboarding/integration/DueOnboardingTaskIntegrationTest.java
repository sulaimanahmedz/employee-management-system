package com.ems.onboarding.integration;

import com.ems.employee.dto.EmployeeRequest;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;
import com.ems.onboarding.dto.DueOnboardingTaskResponse.Item;
import com.ems.onboarding.dto.OnboardingTaskRequest;
import com.ems.onboarding.service.OnboardingTaskService;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies the deadline window, completion and employee status rules, ordering and paging against the real database. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:due-onboarding;DB_CLOSE_DELAY=-1")
class DueOnboardingTaskIntegrationTest {
    private static final LocalDate AS_OF = LocalDate.of(2026, 12, 24);
    @Autowired EmployeeRepository employees;
    @Autowired EmployeeService employeeService;
    @Autowired OnboardingTaskService service;

    @BeforeEach void clear() { employees.deleteAll(); }

    private Employee employee(String name, EmployeeStatus status) {
        return employees.saveAndFlush(new Employee("Synthetic", name, name.toLowerCase() + "@example.com", "People", "Analyst", status));
    }
    private static OnboardingTaskRequest details(Integer offset) {
        return new OnboardingTaskRequest("Order laptop", "IT", offset == null ? null : AS_OF.plusDays(offset));
    }
    private Long task(Employee starter, Integer offset) { return service.create(starter.getId(), details(offset)).id(); }
    private List<Long> dueIds() { return service.due(AS_OF, 0).items().stream().map(Item::taskId).toList(); }

    @Test void listsOverdueAndDueOpenTasksOfActiveAndOnLeaveEmployeesEarliestDueDateFirst() {
        var active = employee("Active", EmployeeStatus.ACTIVE); var away = employee("Away", EmployeeStatus.ON_LEAVE);
        var windowEnd = task(active, 7); task(active, 8); task(active, null);
        var today = task(away, 0); var tie = task(active, 0);
        var longOverdue = task(away, -400); var yesterday = task(active, -1);
        service.complete(active.getId(), task(active, -2), true);
        task(employee("Former", EmployeeStatus.INACTIVE), -1);

        assertEquals(List.of(longOverdue, yesterday, today, tie, windowEnd), dueIds());
        var items = service.due(AS_OF, 0).items();
        assertEquals(List.of(true, true, false, false, false), items.stream().map(Item::overdue).toList());
        assertEquals(new Item(longOverdue, away.getId(), "Synthetic", "Away", "People", "Order laptop", "IT",
            AS_OF.minusDays(400), true), items.get(0));
    }

    @Test void followsCompletionReschedulingRemovalEmployeeStatusChangesAndDeletion() {
        var starter = employee("Starter", EmployeeStatus.ACTIVE); var leaving = employee("Leaving", EmployeeStatus.ACTIVE);
        var completed = task(starter, -5); var rescheduled = task(starter, 0); var removed = task(starter, 1); var kept = task(leaving, 2);
        assertEquals(List.of(completed, rescheduled, removed, kept), dueIds());
        service.complete(starter.getId(), completed, true);
        service.update(starter.getId(), rescheduled, details(30));
        service.delete(starter.getId(), removed);
        assertEquals(List.of(kept), dueIds());
        service.complete(starter.getId(), completed, false); assertEquals(List.of(completed, kept), dueIds());
        setStatus(leaving, EmployeeStatus.INACTIVE); assertEquals(List.of(completed), dueIds());
        setStatus(leaving, EmployeeStatus.ACTIVE); assertEquals(List.of(completed, kept), dueIds());
        employees.deleteById(leaving.getId()); assertEquals(List.of(completed), dueIds());
    }
    private void setStatus(Employee employee, EmployeeStatus status) {
        employeeService.update(employee.getId(), new EmployeeRequest(employee.getFirstName(), employee.getLastName(),
            employee.getEmail(), employee.getDepartment(), employee.getJobTitle(), status));
    }

    @Test void pagesTenAtATimeAndReportsCountsForAnOutOfRangePage() {
        var starter = employee("Paged", EmployeeStatus.ACTIVE);
        for (int day = -5; day < 6; day++) task(starter, day);
        var first = service.due(AS_OF, 0); var second = service.due(AS_OF, 1); var beyond = service.due(AS_OF, 7);
        assertEquals(10, first.items().size()); assertEquals(2, first.totalPages()); assertEquals(11, first.totalElements());
        assertEquals(List.of(AS_OF.plusDays(5)), second.items().stream().map(Item::dueOn).toList());
        assertEquals(List.of(), beyond.items()); assertEquals(2, beyond.totalPages()); assertEquals(11, beyond.totalElements());
    }
}

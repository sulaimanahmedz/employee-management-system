package com.ems.onboarding.integration;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.onboarding.dto.OnboardingDeadlineSummaryResponse;
import com.ems.onboarding.dto.OnboardingTaskRequest;
import com.ems.onboarding.service.OnboardingTaskService;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

/** Verifies the database aggregate (completion, inclusive window edges, undated tasks, employee scoping) through the real service. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:onboarding-deadline-summary;DB_CLOSE_DELAY=-1")
class OnboardingDeadlineSummaryIntegrationTest {
    @Autowired EmployeeRepository employees;
    @Autowired OnboardingTaskService service;

    private Employee employee(String email) {
        return employees.saveAndFlush(new Employee("Synthetic", "Deadline", email, "People", "Analyst", EmployeeStatus.ACTIVE));
    }
    private long add(Employee owner, String title, LocalDate dueOn) {
        return service.create(owner.getId(), new OnboardingTaskRequest(title, "People team", dueOn)).id();
    }

    @Test void classifiesOnlyThisEmployeesOpenTasksAtInclusiveWindowEdges() {
        var owner = employee("deadline-owner@example.com"); var other = employee("deadline-other@example.com");
        LocalDate asOf = LocalDate.of(2027, 2, 25), dueBy = LocalDate.of(2027, 3, 4);
        assertEquals(new OnboardingDeadlineSummaryResponse(asOf, dueBy, 0, 0, 0, 0, 0, 0, 0), service.deadlineSummary(owner.getId(), asOf));

        add(owner, "Overdue yesterday", asOf.minusDays(1));
        add(owner, "Due today", asOf);
        add(owner, "Due on window end", dueBy);
        add(owner, "Due after window", dueBy.plusDays(1));
        add(owner, "No deadline", null);
        long doneOverdue = add(owner, "Completed overdue", asOf.minusDays(5));
        long doneUndated = add(owner, "Completed undated", null);
        service.complete(owner.getId(), doneOverdue, true);
        service.complete(owner.getId(), doneUndated, true);
        add(other, "Other employee overdue", asOf.minusDays(1));

        assertEquals(new OnboardingDeadlineSummaryResponse(asOf, dueBy, 1, 2, 1, 1, 5, 2, 7), service.deadlineSummary(owner.getId(), asOf));
        assertEquals(new OnboardingDeadlineSummaryResponse(asOf, dueBy, 1, 0, 0, 0, 1, 0, 1), service.deadlineSummary(other.getId(), asOf));
        LocalDate next = dueBy.plusDays(1);
        assertEquals(new OnboardingDeadlineSummaryResponse(next, LocalDate.of(2027, 3, 12), 3, 1, 0, 1, 5, 2, 7),
            service.deadlineSummary(owner.getId(), next));
        assertEquals(LocalDate.of(2028, 3, 1), service.deadlineSummary(owner.getId(), LocalDate.of(2028, 2, 23)).dueBy());
        service.complete(owner.getId(), doneOverdue, false);
        assertEquals(new OnboardingDeadlineSummaryResponse(asOf, dueBy, 2, 2, 1, 1, 6, 1, 7), service.deadlineSummary(owner.getId(), asOf));
        assertEquals(new OnboardingDeadlineSummaryResponse(LocalDate.of(9999, 12, 31), LocalDate.of(10000, 1, 7), 5, 0, 0, 1, 6, 1, 7),
            service.deadlineSummary(owner.getId(), LocalDate.of(9999, 12, 31)));
        assertEquals(new OnboardingDeadlineSummaryResponse(LocalDate.of(1, 1, 1), LocalDate.of(1, 1, 8), 0, 0, 5, 1, 6, 1, 7),
            service.deadlineSummary(owner.getId(), LocalDate.of(1, 1, 1)));
    }
}

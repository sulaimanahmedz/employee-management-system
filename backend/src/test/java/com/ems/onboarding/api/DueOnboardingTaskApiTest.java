package com.ems.onboarding.api;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.identity.api.IdentityFixture;
import com.ems.onboarding.dto.OnboardingTaskRequest;
import com.ems.onboarding.service.OnboardingTaskService;

import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class DueOnboardingTaskApiTest {
    private static final String PATH = "/api/v1/employees/onboarding-tasks/due";
    @Autowired WebApplicationContext webContext;
    @Autowired EmployeeRepository employees;
    @Autowired OnboardingTaskService service;
    private MockMvc mvc;

    @BeforeEach void authenticateHr() {
        mvc = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity())
            .defaultRequest(get("/").with(IdentityFixture.role(webContext, "HR")).with(csrf())).build();
        employees.deleteAll();
    }

    @Test void returnsWhatNeedsFollowUpWithoutExposingEmailOrJobDetails() throws Exception {
        var starter = employees.saveAndFlush(new Employee("Synthetic", "Starter", "due-onboarding-api@example.com", "Finance", "Analyst", EmployeeStatus.ACTIVE));
        var task = service.create(starter.getId(), new OnboardingTaskRequest("Order laptop", "IT", LocalDate.of(2026, 12, 23)));
        mvc.perform(get(PATH).param("asOf", "2026-12-24")).andExpect(status().isOk())
            .andExpect(content().json("""
                {"asOf":"2026-12-24","dueBy":"2026-12-31","page":0,"totalPages":1,"totalElements":1,
                 "items":[{"taskId":%d,"employeeId":%d,"firstName":"Synthetic","lastName":"Starter","department":"Finance",
                   "title":"Order laptop","owner":"IT","dueOn":"2026-12-23","overdue":true}]}
                """.formatted(task.id(), starter.getId()), JsonCompareMode.STRICT));
    }

    @Test void defaultsDateAndPageAndRejectsInvalidParameters() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().isOk()).andExpect(jsonPath("$.asOf").isNotEmpty())
            .andExpect(jsonPath("$.page").value(0)).andExpect(jsonPath("$.items.length()").value(0));
        for (String asOf : new String[] {"2026-02-30", "tomorrow", "0000-12-31"})
            mvc.perform(get(PATH).param("asOf", asOf)).andExpect(status().isBadRequest());
        for (String page : new String[] {"-1", "x", "214748365"})
            mvc.perform(get(PATH).param("page", page)).andExpect(status().isBadRequest());
    }

    @Test void restrictsTheOrganizationViewToHumanResourcesAndRejectsWrites() throws Exception {
        var anonymous = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity()).build();
        anonymous.perform(get(PATH)).andExpect(status().isUnauthorized());
        for (String role : new String[] {"ADMIN", "MANAGER", "EMPLOYEE"})
            anonymous.perform(get(PATH).with(IdentityFixture.role(webContext, role))).andExpect(status().isForbidden());
        mvc.perform(post(PATH)).andExpect(status().isMethodNotAllowed());
    }
}

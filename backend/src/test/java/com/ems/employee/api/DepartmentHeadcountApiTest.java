package com.ems.employee.api;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.identity.api.IdentityFixture;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class DepartmentHeadcountApiTest {
    private static final String PATH = "/api/v1/employees/departments";
    @Autowired WebApplicationContext webContext;
    @Autowired EmployeeRepository repository;
    private MockMvc mvc;

    @BeforeEach void authenticateHrAndSeed() {
        mvc = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity())
            .defaultRequest(get("/").with(IdentityFixture.role(webContext, "HR")).with(csrf())).build();
        repository.deleteAll();
    }

    private void employee(String email, String department, EmployeeStatus status) {
        repository.saveAndFlush(new Employee("Synthetic", "Department", email, department, "Analyst", status));
    }

    @Test void returnsEmptyListForEmptyOrganization() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(jsonPath("$.length()").value(0));
    }

    @Test void returnsOrganizationWideCountsPerDepartmentIgnoringDirectoryParameters() throws Exception {
        employee("finance-active@example.com", "Finance", EmployeeStatus.ACTIVE);
        employee("eng-active@example.com", "Engineering", EmployeeStatus.ACTIVE);
        employee("eng-leave@example.com", "Engineering", EmployeeStatus.ON_LEAVE);
        employee("eng-inactive@example.com", "Engineering", EmployeeStatus.INACTIVE);
        mvc.perform(get(PATH).param("q", "finance").param("status", "INACTIVE").param("page", "4").param("size", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].department").value("Engineering"))
            .andExpect(jsonPath("$[0].total").value(3)).andExpect(jsonPath("$[0].active").value(1))
            .andExpect(jsonPath("$[0].onLeave").value(1)).andExpect(jsonPath("$[0].inactive").value(1))
            .andExpect(jsonPath("$[1].department").value("Finance"))
            .andExpect(jsonPath("$[1].total").value(1)).andExpect(jsonPath("$[1].active").value(1))
            .andExpect(jsonPath("$[1].onLeave").value(0)).andExpect(jsonPath("$[1].inactive").value(0));
        mvc.perform(get("/api/v1/employees/directory")).andExpect(status().isOk())
            .andExpect(jsonPath("$.departments").value(2));
    }

    @Test void restrictsHeadcountsToHumanResourcesAndRejectsWrites() throws Exception {
        var anonymous = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity()).build();
        anonymous.perform(get(PATH)).andExpect(status().isUnauthorized());
        for (String role : new String[] {"ADMIN", "MANAGER", "EMPLOYEE"})
            anonymous.perform(get(PATH).with(IdentityFixture.role(webContext, role))).andExpect(status().isForbidden());
        mvc.perform(post(PATH)).andExpect(status().isMethodNotAllowed());
    }
}

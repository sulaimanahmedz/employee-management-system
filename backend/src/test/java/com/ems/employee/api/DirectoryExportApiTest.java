package com.ems.employee.api;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.identity.api.IdentityFixture;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class DirectoryExportApiTest {
    private static final String PATH = "/api/v1/employees/directory/export";
    private static final String HEADER = "\uFEFF\"Employee ID\",\"First name\",\"Last name\",\"Work email\",\"Department\",\"Job title\",\"Status\"\r\n";
    @Autowired WebApplicationContext webContext;
    @Autowired EmployeeRepository repository;
    private MockMvc mvc;
    private long analyst;
    private long lead;

    @BeforeEach void authenticateHrAndSeed() {
        mvc = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity())
            .defaultRequest(get("/").with(IdentityFixture.role(webContext, "HR")).with(csrf())).build();
        repository.deleteAll();
        analyst = employee("Zoë", "zoe@example.com", "Finance", "=Analyst", EmployeeStatus.ACTIVE);
        employee("Noor", "noor@example.com", "Engineering", "Developer", EmployeeStatus.ACTIVE);
        lead = employee("Aisha", "aisha@example.com", "Finance", "Lead", EmployeeStatus.ACTIVE);
        employee("Omar", "omar@example.com", "Finance", "Lead", EmployeeStatus.INACTIVE);
    }

    private long employee(String firstName, String email, String department, String jobTitle, EmployeeStatus status) {
        return repository.saveAndFlush(new Employee(firstName, "Synthetic", email, department, jobTitle, status)).getId();
    }

    @Test void downloadsFilteredSortedUtf8FileIgnoringPaging() throws Exception {
        var response = mvc.perform(get(PATH).param("q", "synthetic").param("status", "ACTIVE").param("department", "Finance")
                .param("sortBy", "name").param("direction", "asc").param("page", "9").param("size", "1"))
            .andExpect(status().isOk())
            .andExpect(content().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8)))
            .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"employee-directory.csv\""))
            .andExpect(header().string(HttpHeaders.CACHE_CONTROL, org.hamcrest.Matchers.containsString("no-store")))
            .andReturn().getResponse();
        assertArrayEquals((HEADER
            + "\"" + lead + "\",\"Aisha\",\"Synthetic\",\"aisha@example.com\",\"Finance\",\"Lead\",\"ACTIVE\"\r\n"
            + "\"" + analyst + "\",\"Zoë\",\"Synthetic\",\"zoe@example.com\",\"Finance\",\"'=Analyst\",\"ACTIVE\"\r\n")
            .getBytes(StandardCharsets.UTF_8), response.getContentAsByteArray());
    }

    @Test void returnsOnlyTheHeaderWithoutMatches() throws Exception {
        mvc.perform(get(PATH).param("q", "nobody")).andExpect(status().isOk()).andExpect(content().string(HEADER));
    }

    @Test void rejectsTheSameInvalidParametersAsTheDirectoryWithProblemDetails() throws Exception {
        String[][] invalid = {{"q", "x".repeat(201)}, {"department", "x".repeat(101)}, {"status", "RETIRED"}, {"sortBy", "email"}, {"direction", "up"}};
        for (String[] parameter : invalid) {
            mvc.perform(get(PATH).param(parameter[0], parameter[1]).accept("text/csv", "*/*")).andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
    }

    @Test void restrictsExportsToHumanResourcesAndRejectsWrites() throws Exception {
        var anonymous = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity()).build();
        anonymous.perform(get(PATH)).andExpect(status().isUnauthorized());
        for (String role : new String[] {"ADMIN", "MANAGER", "EMPLOYEE"})
            anonymous.perform(get(PATH).with(IdentityFixture.role(webContext, role))).andExpect(status().isForbidden());
        mvc.perform(post(PATH)).andExpect(status().isMethodNotAllowed());
    }
}

package com.ems.document.api;

import com.ems.document.dto.DocumentRequest;
import com.ems.document.entity.EmployeeDocument;
import com.ems.document.service.EmployeeDocumentService;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.identity.api.IdentityFixture;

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
class ExpiringDocumentApiTest {
    private static final String PATH = "/api/v1/employees/documents/expiring";
    @Autowired WebApplicationContext webContext;
    @Autowired EmployeeRepository employees;
    @Autowired EmployeeDocumentService service;
    private MockMvc mvc;

    @BeforeEach void authenticateHr() {
        mvc = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity())
            .defaultRequest(get("/").with(IdentityFixture.role(webContext, "HR")).with(csrf())).build();
        employees.deleteAll();
    }

    @Test void returnsWhatNeedsRenewalWithoutExposingEmailOrJobDetails() throws Exception {
        var owner = employees.saveAndFlush(new Employee("Synthetic", "Renewal", "expiring-api@example.com", "Finance", "Analyst", EmployeeStatus.ACTIVE));
        var document = service.create(owner.getId(), new DocumentRequest("Work permit", EmployeeDocument.Category.OTHER, LocalDate.of(2026, 12, 22)));
        mvc.perform(get(PATH).param("asOf", "2026-12-23")).andExpect(status().isOk())
            .andExpect(content().json("""
                {"asOf":"2026-12-23","dueBy":"2027-01-22","page":0,"totalPages":1,"totalElements":1,
                 "items":[{"documentId":%d,"employeeId":%d,"firstName":"Synthetic","lastName":"Renewal","department":"Finance",
                   "name":"Work permit","category":"OTHER","expiresOn":"2026-12-22","expired":true}]}
                """.formatted(document.id(), owner.getId()), JsonCompareMode.STRICT));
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

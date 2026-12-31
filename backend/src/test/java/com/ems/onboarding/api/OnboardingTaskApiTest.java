package com.ems.onboarding.api;

import org.springframework.web.context.WebApplicationContext;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.onboarding.repository.OnboardingTaskRepository;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class OnboardingTaskApiTest {
    @Autowired MockMvc mvc;
    @Autowired WebApplicationContext webContext;
    @BeforeEach void authenticateHrFixture() {
        mvc = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity())
            .defaultRequest(get("/").with(com.ems.identity.api.IdentityFixture.role(webContext,"HR")).with(csrf())).build();
    }

    @Autowired ObjectMapper json;
    @Autowired EmployeeRepository employees;
    @Autowired OnboardingTaskRepository tasks;
    @BeforeEach void clean() { employees.deleteAll(); }
    private long employee(String email) {
        return employees.saveAndFlush(new Employee("Synthetic", "Person", email,
            "Engineering", "Developer", EmployeeStatus.ACTIVE)).getId();
    }
    private String path(long id) { return "/api/v1/employees/" + id + "/onboarding-tasks"; }
    private long add(long id, String title) throws Exception {
        var body = mvc.perform(post(path(id)).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("title", title, "owner", "  IT team  ", "dueOn", "2026-12-01"))))
            .andExpect(status().isCreated()).andExpect(header().exists("Location"))
            .andExpect(jsonPath("$.owner").value("IT team")).andExpect(jsonPath("$.completed").value(false))
            .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asLong();
    }
    @Test void lifecycleIsScopedAndCompletionIsIdempotent() throws Exception {
        long id = employee("owner@example.com"), other = employee("other@example.com");
        long task = add(id, "  Prepare laptop  ");
        mvc.perform(get(path(id) + "/" + task)).andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Prepare laptop"));
        mvc.perform(get(path(other) + "/" + task)).andExpect(status().isNotFound());
        mvc.perform(delete(path(other) + "/" + task)).andExpect(status().isNotFound());
        mvc.perform(put(path(other) + "/" + task + "/completion").contentType(MediaType.APPLICATION_JSON)
            .content("{\"completed\":true}")).andExpect(status().isNotFound());
        for (int i = 0; i < 2; i++) mvc.perform(put(path(id) + "/" + task + "/completion")
            .contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.completed").value(true));
        mvc.perform(get(path(id))).andExpect(jsonPath("$.completedTasks").value(1)).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(put(path(id) + "/" + task + "/completion").contentType(MediaType.APPLICATION_JSON)
            .content("{\"completed\":false}")).andExpect(status().isOk());
        mvc.perform(get(path(id))).andExpect(jsonPath("$.completedTasks").value(0));
        mvc.perform(delete(path(id) + "/" + task)).andExpect(status().isNoContent());
        mvc.perform(get(path(id))).andExpect(jsonPath("$.totalElements").value(0));
    }
    @Test void paginationAndEmployeeDeletion() throws Exception {
        long id = employee("paging@example.com");
        for (int i = 0; i < 11; i++) add(id, "Task " + i);
        mvc.perform(get(path(id))).andExpect(jsonPath("$.items.length()").value(10))
            .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.items[0].title").value("Task 10"));
        mvc.perform(get(path(id) + "?page=1")).andExpect(jsonPath("$.items.length()").value(1))
            .andExpect(jsonPath("$.items[0].title").value("Task 0"));
        mvc.perform(get(path(id) + "?page=99")).andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(delete("/api/v1/employees/" + id)).andExpect(status().isNoContent());
        assertEquals(0, tasks.count());
        mvc.perform(get(path(id))).andExpect(status().isNotFound());
    }
    @Test void validatesRequestsAndMissingRecords() throws Exception {
        long id = employee("validation@example.com");
        for (String body : new String[] { "{}", "{\"title\":\" \",\"owner\":\"IT\"}",
            "{\"title\":\"Task\",\"owner\":\" \"}", "{\"title\":\"Task\",\"owner\":\"IT\",\"dueOn\":\"invalid\"}",
            json.writeValueAsString(Map.of("title", "x".repeat(151), "owner", "IT")),
            json.writeValueAsString(Map.of("title", "Task", "owner", "x".repeat(101))) }) {
            mvc.perform(post(path(id)).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
        }
        long task = add(id, "Check access");
        mvc.perform(put(path(id) + "/" + task + "/completion").contentType(MediaType.APPLICATION_JSON)
            .content("{}")).andExpect(status().isBadRequest());
        mvc.perform(get(path(id) + "/999999")).andExpect(status().isNotFound());
        mvc.perform(get(path(id) + "?page=-1")).andExpect(status().isBadRequest());
        mvc.perform(get(path(id) + "?page=2147483647")).andExpect(status().isBadRequest());
        mvc.perform(get(path(Long.MAX_VALUE))).andExpect(status().isNotFound());
        mvc.perform(post(path(Long.MAX_VALUE)).contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"Task\",\"owner\":\"IT\"}")).andExpect(status().isNotFound());
        mvc.perform(post(path(id)).contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"Orientation\",\"owner\":\"HR\"}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.dueOn").isEmpty());
    }
    @Test void editsDetailsWithoutLosingCompletionAndCanClearDueDate() throws Exception {
        long id = employee("edit@example.com"), task = add(id, "Original");
        mvc.perform(put(path(id) + "/" + task + "/completion").contentType(MediaType.APPLICATION_JSON)
            .content("{\"completed\":true}")).andExpect(status().isOk());
        mvc.perform(put(path(id) + "/" + task).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("title", "  Updated task  ", "owner", "  HR team  "))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Updated task"))
            .andExpect(jsonPath("$.owner").value("HR team")).andExpect(jsonPath("$.dueOn").isEmpty())
            .andExpect(jsonPath("$.completed").value(true));
        mvc.perform(get(path(id) + "/" + task)).andExpect(jsonPath("$.title").value("Updated task"));
        mvc.perform(put(path(id) + "/" + task + "/completion").contentType(MediaType.APPLICATION_JSON)
            .content("{\"completed\":false}")).andExpect(status().isOk())
            .andExpect(jsonPath("$.title").value("Updated task")).andExpect(jsonPath("$.owner").value("HR team"));
        mvc.perform(get(path(id))).andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.completedTasks").value(0));
    }
    @Test void rejectedEditsLeaveTaskUnchanged() throws Exception {
        long id = employee("edit-owner@example.com"), other = employee("edit-other@example.com");
        long task = add(id, "Original");
        for (String body : new String[] {"{}", json.writeValueAsString(Map.of("title", " ", "owner", "HR")),
            "{\"title\":\"Changed\",\"owner\":\"HR\",\"dueOn\":\"invalid\"}"}) {
            mvc.perform(put(path(id) + "/" + task).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
        }
        String update = "{\"title\":\"Changed\",\"owner\":\"HR\"}";
        mvc.perform(put(path(other) + "/" + task).contentType(MediaType.APPLICATION_JSON).content(update))
            .andExpect(status().isNotFound());
        mvc.perform(put(path(id) + "/999999").contentType(MediaType.APPLICATION_JSON).content(update))
            .andExpect(status().isNotFound());
        mvc.perform(get(path(id) + "/" + task)).andExpect(jsonPath("$.title").value("Original"))
            .andExpect(jsonPath("$.owner").value("IT team")).andExpect(jsonPath("$.dueOn").value("2026-12-01"));
    }
    @Test void filtersBeforePaginationAndKeepsGlobalProgress() throws Exception {
        long id = employee("filters@example.com"), other = employee("unrelated@example.com");
        long completedTask = add(id, "Completed first");
        mvc.perform(put(path(id) + "/" + completedTask + "/completion").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("completed", true)))).andExpect(status().isOk());
        for (int i = 0; i < 11; i++) add(id, "Pending " + i);
        add(other, "Other employee");
        mvc.perform(get(path(id) + "?completed=false")).andExpect(status().isOk())
            .andExpect(jsonPath("$.items.length()").value(10)).andExpect(jsonPath("$.totalElements").value(11))
            .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.completedTasks").value(1))
            .andExpect(jsonPath("$.totalTasks").value(12));
        mvc.perform(get(path(id) + "?completed=false&page=1"))
            .andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].title").value("Pending 0"));
        mvc.perform(get(path(id) + "?completed=true")).andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.items[0].id").value(completedTask)).andExpect(jsonPath("$.totalTasks").value(12));
        mvc.perform(get(path(other) + "?completed=true")).andExpect(jsonPath("$.totalElements").value(0))
            .andExpect(jsonPath("$.totalTasks").value(1));
        mvc.perform(get(path(id))).andExpect(jsonPath("$.totalElements").value(12));
        mvc.perform(get(path(id) + "?completed=invalid")).andExpect(status().isBadRequest());
    }
    @Test void combinesDueDateAndCompletionFiltersWithoutChangingProgressTotals() throws Exception {
        long id = employee("due@example.com"), other = employee("due-other@example.com");
        long completed = add(id, "Completed");
        mvc.perform(put(path(id) + "/" + completed + "/completion").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("completed", true)))).andExpect(status().isOk());
        for (int i = 0; i < 11; i++) add(id, "Due " + i);
        mvc.perform(post(path(id)).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("title", "Undated", "owner", "HR")))).andExpect(status().isCreated());
        mvc.perform(post(path(id)).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("title", "Later", "owner", "HR", "dueOn", "2026-12-02")))).andExpect(status().isCreated());
        mvc.perform(get(path(id) + "?completed=false&dueBy=2026-12-01"))
            .andExpect(jsonPath("$.items.length()").value(10)).andExpect(jsonPath("$.totalElements").value(11))
            .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.totalTasks").value(14))
            .andExpect(jsonPath("$.completedTasks").value(1));
        mvc.perform(get(path(id) + "?completed=false&dueBy=2026-12-01&page=1")).andExpect(jsonPath("$.items.length()").value(1));
        mvc.perform(get(path(id) + "?dueBy=2026-12-01")).andExpect(jsonPath("$.totalElements").value(12));
        mvc.perform(get(path(id) + "?completed=true&dueBy=2026-12-01")).andExpect(jsonPath("$.items[0].id").value(completed));
        mvc.perform(get(path(id) + "?dueBy=2026-11-30")).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get(path(other) + "?dueBy=2026-12-01")).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get(path(id) + "?dueBy=invalid")).andExpect(status().isBadRequest());
    }
    @Test void searchValidatesLengthAndCombinesOwnerAndTitleWithoutChangingAccess() throws Exception {
        long id=employee("search-api@example.com");add(id,"Prepare laptop");
        mvc.perform(get(path(id)).param("q","  LAPTOP  ")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(path(id)).param("q","it team").param("completed","false")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(path(id)).param("q","x".repeat(151))).andExpect(status().isBadRequest());
        for (String role : new String[]{"ADMIN","MANAGER","EMPLOYEE"})
            mvc.perform(get(path(id)).param("q","laptop").with(com.ems.identity.api.IdentityFixture.role(webContext,role))).andExpect(status().isForbidden());
        mvc.perform(get(path(id)).with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous()).param("q","laptop")).andExpect(status().isUnauthorized());
    }

    @Test void summarizesDeadlinesIgnoringChecklistFiltersAndOtherEmployees() throws Exception {
        long owner = employee("deadline-summary@example.com"), other = employee("deadline-summary-other@example.com");
        mvc.perform(get(path(owner) + "/summary").param("asOf", "2027-06-01")).andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(content().json("{\"asOf\":\"2027-06-01\",\"dueBy\":\"2027-06-08\",\"overdue\":0,\"dueSoon\":0,"
                + "\"later\":0,\"noDueDate\":0,\"open\":0,\"completed\":0,\"total\":0}", true));
        var ownerEntity = employees.findById(owner).orElseThrow();
        for (String dueOn : new String[] {"2027-05-31", "2027-06-01", "2027-06-08", "2027-06-09", null})
            tasks.saveAndFlush(new com.ems.onboarding.entity.OnboardingTask(ownerEntity, "Task " + dueOn, "HR",
                dueOn == null ? null : java.time.LocalDate.parse(dueOn)));
        var done = new com.ems.onboarding.entity.OnboardingTask(ownerEntity, "Done", "HR", java.time.LocalDate.parse("2027-05-01"));
        done.setCompleted(true); tasks.saveAndFlush(done);
        tasks.saveAndFlush(new com.ems.onboarding.entity.OnboardingTask(employees.findById(other).orElseThrow(), "Other", "HR",
            java.time.LocalDate.parse("2027-05-31")));
        mvc.perform(get(path(owner) + "/summary").param("asOf", "2027-06-01").param("q", "nothing")
                .param("completed", "true").param("dueBy", "2020-01-01").param("page", "9"))
            .andExpect(status().isOk())
            .andExpect(content().json("{\"asOf\":\"2027-06-01\",\"dueBy\":\"2027-06-08\",\"overdue\":1,\"dueSoon\":2,"
                + "\"later\":1,\"noDueDate\":1,\"open\":5,\"completed\":1,\"total\":6}", true));
        String today = java.time.LocalDate.now(java.time.ZoneOffset.UTC).toString();
        String body = mvc.perform(get(path(owner) + "/summary")).andExpect(status().isOk())
            .andExpect(jsonPath("$.total").value(6)).andReturn().getResponse().getContentAsString();
        String reported = json.readTree(body).get("asOf").asText();
        String after = java.time.LocalDate.now(java.time.ZoneOffset.UTC).toString();
        org.junit.jupiter.api.Assertions.assertTrue(reported.equals(today) || reported.equals(after), reported);
    }

    @Test void validatesDeadlineSummaryDateAndEmployee() throws Exception {
        long owner = employee("deadline-validation@example.com");
        for (String invalid : new String[] {"2027-02-30", "tomorrow", "2027-1-01"})
            mvc.perform(get(path(owner) + "/summary").param("asOf", invalid)).andExpect(status().isBadRequest());
        mvc.perform(get(path(owner) + "/summary").param("asOf", "0000-12-31")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value("Summary date must be between 0001-01-01 and 9999-12-31"));
        mvc.perform(get(path(owner) + "/summary").param("asOf", "9999-12-31")).andExpect(status().isOk())
            .andExpect(jsonPath("$.dueBy").value("+10000-01-07"));
        mvc.perform(get(path(Long.MAX_VALUE) + "/summary")).andExpect(status().isNotFound());
    }

    @Test void restrictsDeadlineSummaryToHumanResources() throws Exception {
        long owner = employee("deadline-access@example.com");
        var unauthenticated = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity()).build();
        unauthenticated.perform(get(path(owner) + "/summary")).andExpect(status().isUnauthorized());
        for (String role : new String[] {"ADMIN", "MANAGER", "EMPLOYEE"})
            unauthenticated.perform(get(path(owner) + "/summary").with(com.ems.identity.api.IdentityFixture.role(webContext, role)))
                .andExpect(status().isForbidden());
    }
}

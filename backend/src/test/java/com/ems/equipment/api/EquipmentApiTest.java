package com.ems.equipment.api;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.equipment.entity.Equipment;
import com.ems.equipment.repository.EquipmentRepository;
import com.ems.identity.api.IdentityFixture;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.hamcrest.Matchers.contains;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class EquipmentApiTest {
    @Autowired WebApplicationContext webContext;
    @Autowired ObjectMapper json;
    @Autowired EmployeeRepository employees;
    @Autowired EquipmentRepository equipment;
    private MockMvc mvc;

    @BeforeEach void prepare() {
        equipment.deleteAll();
        employees.deleteAll();
        mvc = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity())
            .defaultRequest(get("/").with(IdentityFixture.role(webContext, "HR")).with(csrf())).build();
    }
    private Employee employee(String email) {
        return employees.saveAndFlush(new Employee("Test", "Person", email, "Engineering", "Developer", EmployeeStatus.ACTIVE));
    }
    private static String path(long employee) { return "/api/v1/employees/" + employee + "/equipment"; }
    private String body(String name, String tag, String issuedOn) throws Exception {
        return json.writeValueAsString(Map.of("name", name, "assetTag", tag, "issuedOn", issuedOn));
    }
    private static String returned(String date) { return "{\"returnedOn\":\"" + date + "\"}"; }

    @Test void issueReturnAndRemovalStayWithinTheEmployee() throws Exception {
        long owner = employee("owner@example.com").getId(), other = employee("other@example.com").getId();
        mvc.perform(get(path(owner))).andExpect(status().isOk()).andExpect(content().json(
            "{\"items\":[],\"page\":0,\"totalPages\":0,\"totalElements\":0,\"outstanding\":0}", JsonCompareMode.STRICT));
        String created = mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON).content(body("  Laptop ", " LT-1 ", "2026-12-01")))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.name").value("Laptop")).andExpect(jsonPath("$.assetTag").value("LT-1"))
            .andExpect(jsonPath("$.issuedOn").value("2026-12-01")).andExpect(jsonPath("$.returnedOn").isEmpty())
            .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();
        mvc.perform(get(path(other))).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(put(path(other) + "/" + id + "/return").contentType(MediaType.APPLICATION_JSON).content(returned("2026-12-05")))
            .andExpect(status().isNotFound());
        mvc.perform(delete(path(other) + "/" + id)).andExpect(status().isNotFound());
        mvc.perform(get(path(owner))).andExpect(jsonPath("$.outstanding").value(1));
        String url = path(owner) + "/" + id;
        mvc.perform(put(url + "/return").contentType(MediaType.APPLICATION_JSON).content(returned("2026-11-30")))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.detail").value("Return date must be on or after the issue date"));
        mvc.perform(put(url + "/return").contentType(MediaType.APPLICATION_JSON).content(returned("2026-12-05")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.returnedOn").value("2026-12-05"));
        mvc.perform(put(url + "/return").contentType(MediaType.APPLICATION_JSON).content(returned("2026-12-06")))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value("This equipment has already been returned"));
        mvc.perform(get(path(owner))).andExpect(jsonPath("$.outstanding").value(0)).andExpect(jsonPath("$.items[0].returnedOn").value("2026-12-05"));
        mvc.perform(delete(url)).andExpect(status().isNoContent());
        mvc.perform(delete(url)).andExpect(status().isNotFound());
        assertEquals(0, equipment.count());
    }

    @Test void aTagHasOneHolderAtATimeRegardlessOfLetterCase() throws Exception {
        long first = employee("first@example.com").getId(), second = employee("second@example.com").getId();
        String created = mvc.perform(post(path(first)).contentType(MediaType.APPLICATION_JSON).content(body("Laptop", "LT-1", "2026-12-01")))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        for (long holder : new long[] {first, second})
            mvc.perform(post(path(holder)).contentType(MediaType.APPLICATION_JSON).content(body("Laptop", "lt-1", "2026-12-02")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Asset tag lt-1 is already issued and has not been returned"));
        mvc.perform(get(path(second))).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(put(path(first) + "/" + json.readTree(created).get("id").asLong() + "/return")
            .contentType(MediaType.APPLICATION_JSON).content(returned("2026-12-02"))).andExpect(status().isOk());
        mvc.perform(post(path(second)).contentType(MediaType.APPLICATION_JSON).content(body("Laptop", "lt-1", "2026-12-02")))
            .andExpect(status().isCreated());
    }

    @Test void pagesListOutstandingItemsBeforeReturnedOnes() throws Exception {
        var owner = employee("owner@example.com");
        for (int i = 1; i <= 12; i++) {
            var item = new Equipment(owner, "Item " + i, "T-" + i, LocalDate.of(2026, 12, 1));
            if (i > 9) item.recordReturn(LocalDate.of(2026, 12, 2));
            equipment.saveAndFlush(item);
        }
        mvc.perform(get(path(owner.getId()))).andExpect(jsonPath("$.items[*].assetTag",
                contains("T-9", "T-8", "T-7", "T-6", "T-5", "T-4", "T-3", "T-2", "T-1", "T-12")))
            .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.totalElements").value(12))
            .andExpect(jsonPath("$.outstanding").value(9));
        mvc.perform(get(path(owner.getId())).param("page", "1")).andExpect(jsonPath("$.page").value(1))
            .andExpect(jsonPath("$.items[*].assetTag", contains("T-11", "T-10")));
        for (String page : new String[] {"-1", "214748365", "x"})
            mvc.perform(get(path(owner.getId())).param("page", page)).andExpect(status().isBadRequest());
    }

    @Test void rejectsInvalidDetailsAndNamesTheField() throws Exception {
        long owner = employee("owner@example.com").getId();
        String[][] invalid = {
            {"name", body(" ", "LT-1", "2026-12-01")}, {"name", body("x".repeat(101), "LT-1", "2026-12-01")},
            {"assetTag", body("Laptop", "#1", "2026-12-01")}, {"assetTag", body("Laptop", "x".repeat(51), "2026-12-01")},
            {"assetTag", "{\"name\":\"Laptop\",\"issuedOn\":\"2026-12-01\"}"}, {"issuedOn", "{\"name\":\"Laptop\",\"assetTag\":\"LT-1\"}"}};
        for (String[] example : invalid)
            mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON).content(example[1]))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors." + example[0]).exists());
        mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON).content(body("Laptop", "LT-1", "2026-02-30")))
            .andExpect(status().isBadRequest());
        assertEquals(0, equipment.count());
        mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON).content(body("x".repeat(100), "x".repeat(50), "2026-12-01")))
            .andExpect(status().isCreated());
        mvc.perform(put(path(owner) + "/" + equipment.findAll().get(0).getId() + "/return").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.returnedOn").exists());
    }

    @Test void missingEmployeesAndRecordsReturnNotFound() throws Exception {
        long owner = employee("owner@example.com").getId();
        mvc.perform(get(path(Long.MAX_VALUE))).andExpect(status().isNotFound());
        mvc.perform(post(path(Long.MAX_VALUE)).contentType(MediaType.APPLICATION_JSON).content(body("Laptop", "LT-1", "2026-12-01")))
            .andExpect(status().isNotFound());
        for (String url : new String[] {path(Long.MAX_VALUE) + "/1", path(owner) + "/" + Long.MAX_VALUE}) {
            mvc.perform(put(url + "/return").contentType(MediaType.APPLICATION_JSON).content(returned("2026-12-05"))).andExpect(status().isNotFound());
            mvc.perform(delete(url)).andExpect(status().isNotFound());
        }
    }

    @Test void onlyHrCanReadOrChangeEquipment() throws Exception {
        var owner = employee("owner@example.com");
        long id = equipment.saveAndFlush(new Equipment(owner, "Laptop", "LT-1", LocalDate.of(2026, 12, 1))).getId();
        String url = path(owner.getId()), valid = body("Phone", "PH-1", "2026-12-01");
        var raw = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity()).build();
        raw.perform(get(url)).andExpect(status().isUnauthorized());
        for (String role : new String[] {"ADMIN", "MANAGER", "EMPLOYEE"}) {
            var as = IdentityFixture.role(webContext, role);
            raw.perform(get(url).with(as)).andExpect(status().isForbidden());
            raw.perform(post(url).with(as).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(valid)).andExpect(status().isForbidden());
            raw.perform(put(url + "/" + id + "/return").with(as).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(returned("2026-12-05")))
                .andExpect(status().isForbidden());
            raw.perform(delete(url + "/" + id).with(as).with(csrf())).andExpect(status().isForbidden());
        }
        raw.perform(delete(url + "/" + id).with(IdentityFixture.role(webContext, "HR"))).andExpect(status().isForbidden());
        mvc.perform(get(url)).andExpect(jsonPath("$.outstanding").value(1)).andExpect(jsonPath("$.totalElements").value(1));
    }
}

package com.ems.emergencycontact.api;

import com.ems.emergencycontact.entity.EmergencyContact;
import com.ems.emergencycontact.repository.EmergencyContactRepository;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.identity.api.IdentityFixture;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class EmergencyContactApiTest {
    @Autowired WebApplicationContext webContext;
    @Autowired ObjectMapper json;
    @Autowired EmployeeRepository employees;
    @Autowired EmergencyContactRepository contacts;
    private MockMvc mvc;

    @BeforeEach void prepare() {
        contacts.deleteAll();
        employees.deleteAll();
        mvc = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity())
            .defaultRequest(get("/").with(IdentityFixture.role(webContext, "HR")).with(csrf())).build();
    }
    private Employee employee(String email) {
        return employees.saveAndFlush(new Employee("Test", "Person", email, "Engineering", "Developer", EmployeeStatus.ACTIVE));
    }
    private static String path(long employee) { return "/api/v1/employees/" + employee + "/emergency-contacts"; }
    private String body(String name, String relationship, String phone) throws Exception {
        return json.writeValueAsString(Map.of("name", name, "relationship", relationship, "phone", phone));
    }

    @Test void contactLifecycleKeepsEntryOrderAndEmployeeScope() throws Exception {
        long owner = employee("owner@example.com").getId(), other = employee("other@example.com").getId();
        mvc.perform(get(path(owner))).andExpect(status().isOk())
            .andExpect(content().json("{\"items\":[],\"limit\":5}", org.springframework.test.json.JsonCompareMode.STRICT));
        String created = mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON)
                .content(body("  Alex Example  ", " Sibling ", " +1 (555) 010-0199 ")))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.name").value("Alex Example"))
            .andExpect(jsonPath("$.relationship").value("Sibling")).andExpect(jsonPath("$.phone").value("+1 (555) 010-0199"))
            .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();
        mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON).content(body("Sam Example", "Parent", "555 0101")))
            .andExpect(status().isCreated()).andExpect(header().string("Location", containsString(path(owner) + "/")));
        mvc.perform(put(path(owner) + "/" + id).contentType(MediaType.APPLICATION_JSON).content(body("Alex Revised", "Partner", "555 0102")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
        mvc.perform(get(path(owner) + "/" + id)).andExpect(jsonPath("$.name").value("Alex Revised"))
            .andExpect(jsonPath("$.relationship").value("Partner")).andExpect(jsonPath("$.phone").value("555 0102"));
        mvc.perform(get(path(owner))).andExpect(jsonPath("$.items.length()").value(2))
            .andExpect(jsonPath("$.items[0].name").value("Alex Revised")).andExpect(jsonPath("$.items[1].name").value("Sam Example"));
        mvc.perform(get(path(other))).andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(get(path(other) + "/" + id)).andExpect(status().isNotFound());
        mvc.perform(put(path(other) + "/" + id).contentType(MediaType.APPLICATION_JSON).content(body("Changed", "Other", "555 0103")))
            .andExpect(status().isNotFound());
        mvc.perform(delete(path(other) + "/" + id)).andExpect(status().isNotFound());
        mvc.perform(get(path(owner) + "/" + id)).andExpect(jsonPath("$.name").value("Alex Revised"));
        mvc.perform(delete(path(owner) + "/" + id)).andExpect(status().isNoContent());
        mvc.perform(delete(path(owner) + "/" + id)).andExpect(status().isNotFound());
        assertEquals(1, contacts.count());
    }

    @Test void rejectsInvalidDetailsAndNamesTheField() throws Exception {
        long owner = employee("owner@example.com").getId();
        String[][] invalid = {
            {"name", body(" ", "Sibling", "555 0100")}, {"name", body("x".repeat(151), "Sibling", "555 0100")},
            {"relationship", body("Alex", " ", "555 0100")}, {"relationship", body("Alex", "x".repeat(51), "555 0100")},
            {"phone", body("Alex", "Sibling", "not a number")}, {"phone", body("Alex", "Sibling", "555 0100" + " ".repeat(23))},
            {"phone", "{\"name\":\"Alex\",\"relationship\":\"Sibling\"}"}};
        for (String[] example : invalid)
            mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON).content(example[1]))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors." + example[0]).exists());
        assertEquals(0, contacts.count());
        mvc.perform(post(path(owner)).contentType(MediaType.APPLICATION_JSON)
            .content(body("x".repeat(150), "x".repeat(50), "+123456789012345"))).andExpect(status().isCreated());
        long id = contacts.findAll().get(0).getId();
        mvc.perform(put(path(owner) + "/" + id).contentType(MediaType.APPLICATION_JSON).content(body("Alex", "Sibling", "123")))
            .andExpect(status().isBadRequest());
        mvc.perform(get(path(owner) + "/" + id)).andExpect(jsonPath("$.phone").value("+123456789012345"));
    }

    @Test void refusesASixthContactUntilOneIsRemoved() throws Exception {
        var owner = employee("owner@example.com");
        for (int i = 0; i < 5; i++) contacts.saveAndFlush(new EmergencyContact(owner, "Contact " + i, "Friend", "555 010" + i));
        mvc.perform(post(path(owner.getId())).contentType(MediaType.APPLICATION_JSON).content(body("Sixth", "Friend", "555 0109")))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value("An employee can have at most 5 emergency contacts"));
        long first = contacts.findByEmployeeIdOrderById(owner.getId()).get(0).getId();
        mvc.perform(put(path(owner.getId()) + "/" + first).contentType(MediaType.APPLICATION_JSON).content(body("Edited", "Friend", "555 0100")))
            .andExpect(status().isOk());
        mvc.perform(delete(path(owner.getId()) + "/" + first)).andExpect(status().isNoContent());
        mvc.perform(post(path(owner.getId())).contentType(MediaType.APPLICATION_JSON).content(body("Sixth", "Friend", "555 0109")))
            .andExpect(status().isCreated());
    }

    @Test void missingEmployeesAndContactsReturnNotFound() throws Exception {
        long owner = employee("owner@example.com").getId();
        String valid = body("Alex", "Sibling", "555 0100");
        mvc.perform(get(path(Long.MAX_VALUE))).andExpect(status().isNotFound());
        mvc.perform(post(path(Long.MAX_VALUE)).contentType(MediaType.APPLICATION_JSON).content(valid)).andExpect(status().isNotFound());
        for (String url : new String[] {path(Long.MAX_VALUE) + "/1", path(owner) + "/" + Long.MAX_VALUE}) {
            mvc.perform(get(url)).andExpect(status().isNotFound());
            mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content(valid)).andExpect(status().isNotFound());
            mvc.perform(delete(url)).andExpect(status().isNotFound());
        }
    }

    @Test void onlyHrCanReadOrChangeContacts() throws Exception {
        var owner = employee("owner@example.com");
        long id = contacts.saveAndFlush(new EmergencyContact(owner, "Alex", "Sibling", "555 0100")).getId();
        String url = path(owner.getId()), valid = body("Changed", "Other", "555 0199");
        var raw = MockMvcBuilders.webAppContextSetup(webContext).apply(springSecurity()).build();
        raw.perform(get(url)).andExpect(status().isUnauthorized());
        for (String role : new String[] {"ADMIN", "MANAGER", "EMPLOYEE"}) {
            var as = IdentityFixture.role(webContext, role);
            raw.perform(get(url).with(as)).andExpect(status().isForbidden());
            raw.perform(get(url + "/" + id).with(as)).andExpect(status().isForbidden());
            raw.perform(post(url).with(as).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(valid)).andExpect(status().isForbidden());
            raw.perform(put(url + "/" + id).with(as).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(valid)).andExpect(status().isForbidden());
            raw.perform(delete(url + "/" + id).with(as).with(csrf())).andExpect(status().isForbidden());
        }
        raw.perform(delete(url + "/" + id).with(IdentityFixture.role(webContext, "HR"))).andExpect(status().isForbidden());
        mvc.perform(get(url + "/" + id)).andExpect(jsonPath("$.name").value("Alex"));
        assertEquals(1, contacts.count());
    }
}

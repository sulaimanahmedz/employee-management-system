package com.ems.identity.api;

import com.ems.identity.entity.AccountRole;
import com.ems.identity.service.AccountService;
import com.ems.identity.repository.SecurityEventRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:cancel-api-${random.uuid};DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ResetCancellationApiTest {
    @Autowired MockMvc mvc;
    @Autowired AccountService accounts;
    @Autowired ObjectMapper json;
    static final String PASSWORD="Synthetic cancellation password!";
    MockHttpSession login(String name,String password) throws Exception {
        return (MockHttpSession)mvc.perform(post("/api/v1/auth/login").with(csrf()).param("username",name).param("password",password))
            .andExpect(status().isNoContent()).andReturn().getRequest().getSession(false);
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.EnumSource(AccountRole.class)
    void administratorCancelsRecoveryWithoutRevokingSessionsAndLaterRecoveryWorks(AccountRole role) throws Exception {
        var actor=accounts.provision("cancel-api-admin",PASSWORD,AccountRole.ADMIN);var admin=login(actor.login(),PASSWORD);
            var target=accounts.provision("cancel-api-target-"+role,PASSWORD,role);var session=login(target.login(),PASSWORD);
            String root="/api/v1/admin/accounts/"+target.id()+"/reset";String path=root+"/cancellation";
            var issued=mvc.perform(post(root).session(admin).with(csrf())).andExpect(status().isOk()).andReturn();String token=json.readTree(issued.getResponse().getContentAsString()).get("token").asText();
            mvc.perform(post(path).with(csrf())).andExpect(status().isUnauthorized());
            if(role!=AccountRole.ADMIN) mvc.perform(post(path).session(session).with(csrf())).andExpect(status().isForbidden());
            mvc.perform(post(path).session(admin)).andExpect(status().isForbidden());
            mvc.perform(post(path).session(admin).with(csrf()).contentType("application/json").content("{\"actorId\":999}")).andExpect(status().isNoContent());
            mvc.perform(post(path).session(admin).with(csrf())).andExpect(status().isNoContent());
            mvc.perform(get("/api/v1/auth/profile").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.role").value(role.name()));
            mvc.perform(get("/api/v1/auth/profile").session(login(target.login(),PASSWORD))).andExpect(status().isOk());
            mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(json.writeValueAsString(java.util.Map.of("token",token,"newPassword",PASSWORD+"new")))).andExpect(status().isBadRequest());
            var records=mvc.perform(get("/api/v1/admin/audit").session(admin).param("action","RESET_CANCELLED").param("actorId",actor.id().toString()).param("subjectId",target.id().toString())).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();assertEquals(2,json.readTree(records).size());assertFalse(records.contains(token));assertFalse(records.contains(PASSWORD));
            var next=mvc.perform(post(root).session(admin).with(csrf())).andExpect(status().isOk()).andReturn();String fresh=json.readTree(next.getResponse().getContentAsString()).get("token").asText();
            mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(json.writeValueAsString(java.util.Map.of("token",fresh,"newPassword",PASSWORD+"new")))).andExpect(status().isNoContent());
            mvc.perform(get("/api/v1/auth/profile").session(session)).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/auth/profile").session(login(target.login(),PASSWORD+"new"))).andExpect(status().isOk());
        mvc.perform(post("/api/v1/admin/accounts/999999/reset/cancellation").session(admin).with(csrf())).andExpect(status().isNotFound());
    }
}

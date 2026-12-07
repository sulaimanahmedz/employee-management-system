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

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:lifecycle-api;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class AccountLifecycleApiTest {
    @Autowired MockMvc mvc;
    @Autowired AccountService accounts;
    @Autowired ObjectMapper json;
    @Autowired SecurityEventRepository events;
    static final String PASSWORD="Synthetic lifecycle password!";
    MockHttpSession login(String name,String password) throws Exception {
        return (MockHttpSession)mvc.perform(post("/api/v1/auth/login").with(csrf()).param("username",name).param("password",password))
            .andExpect(status().isNoContent()).andReturn().getRequest().getSession(false);
    }
    @Test void passwordChangeRevokesEverySessionAndRequiresCurrentPasswordAndCsrf() throws Exception {
        accounts.provision("change-target",PASSWORD,AccountRole.EMPLOYEE);
        var first=login("change-target",PASSWORD);var second=login("change-target",PASSWORD);
        String body=json.writeValueAsString(java.util.Map.of("currentPassword",PASSWORD,"newPassword",PASSWORD+"new"));
        mvc.perform(post("/api/v1/auth/password").session(first).contentType("application/json").content(body)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/auth/password").session(first).with(csrf()).contentType("application/json").content("{\"currentPassword\":\"wrong\",\"newPassword\":\"Synthetic replacement password!\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/auth/password").session(first).with(csrf()).contentType("application/json").content(body)).andExpect(status().isNoContent());
        for(var session:new MockHttpSession[]{first,second}) {mvc.perform(get("/api/v1/auth/profile").session(session)).andExpect(status().isUnauthorized());assertTrue(session.isInvalid());}
        mvc.perform(post("/api/v1/auth/login").with(csrf()).param("username","change-target").param("password",PASSWORD)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/auth/profile").session(login("change-target",PASSWORD+"new"))).andExpect(status().isOk());
    }
    @Test void roleAndAccountChangesRevokeSessionsAndRecoveryIsSingleUse() throws Exception {
        accounts.provision("lifecycle-admin",PASSWORD,AccountRole.ADMIN);
        var target=accounts.provision("lifecycle-target",PASSWORD,AccountRole.HR);
        var admin=login("lifecycle-admin",PASSWORD);var old=login("lifecycle-target",PASSWORD);
        String path="/api/v1/admin/accounts/"+target.id();
        mvc.perform(put(path).session(admin).with(csrf()).contentType("application/json").content("{\"role\":\"EMPLOYEE\",\"enabled\":true}")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/employees").session(old)).andExpect(status().isUnauthorized());
        var current=login("lifecycle-target",PASSWORD);
        mvc.perform(get("/api/v1/employees").session(current)).andExpect(status().isForbidden());
        var response=mvc.perform(post(path+"/reset").session(admin).with(csrf())).andExpect(status().isOk()).andReturn();
        String token=json.readTree(response.getResponse().getContentAsString()).get("token").asText();
        String reset=json.writeValueAsString(java.util.Map.of("token",token,"newPassword",PASSWORD+"reset"));
        mvc.perform(post("/api/v1/auth/reset").contentType("application/json").content(reset)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(reset)).andExpect(status().isNoContent());
        mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(reset)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/auth/profile").session(current)).andExpect(status().isUnauthorized());
        var resetSession=login("lifecycle-target",PASSWORD+"reset");
        mvc.perform(put(path).session(admin).with(csrf()).contentType("application/json").content("{\"role\":\"EMPLOYEE\",\"enabled\":false}")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/profile").session(resetSession)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").with(csrf()).param("username","lifecycle-target").param("password",PASSWORD+"reset")).andExpect(status().isUnauthorized());
        var audit=mvc.perform(get("/api/v1/admin/audit").session(admin)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertTrue(audit.contains("ACCOUNT_ACCESS_CHANGED"));assertFalse(audit.contains(token));assertFalse(audit.contains(PASSWORD));assertTrue(events.count()>0);
    }
    @Test void anonymousAndNonAdministratorsCannotManageAccountsOrAudit() throws Exception {
        for(var role:AccountRole.values()) {
            accounts.provision("permissions-"+role,PASSWORD,role);var session=login("permissions-"+role,PASSWORD);
            int expected=role==AccountRole.ADMIN?404:403;
            mvc.perform(get("/api/v1/admin/accounts/999999").session(session)).andExpect(status().is(expected));
            mvc.perform(get("/api/v1/admin/audit").session(session)).andExpect(status().is(role==AccountRole.ADMIN?200:403));
            if(role!=AccountRole.ADMIN) {
                mvc.perform(put("/api/v1/admin/accounts/999999").session(session).with(csrf()).contentType("application/json").content("{\"role\":\"ADMIN\",\"enabled\":true}")).andExpect(status().isForbidden());
                mvc.perform(post("/api/v1/admin/accounts/999999/reset").session(session).with(csrf())).andExpect(status().isForbidden());
            }
        }
        mvc.perform(get("/api/v1/admin/audit")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/password").with(csrf()).contentType("application/json").content("{}")).andExpect(status().isUnauthorized());
    }
    @Test void auditActionFilterRejectsUnknownValuesAndKeepsEveryRoleBoundary() throws Exception {
        accounts.provision("filter-admin",PASSWORD,AccountRole.ADMIN);var admin=login("filter-admin",PASSWORD);
        mvc.perform(get("/api/v1/admin/audit").session(admin).param("action","CREDENTIALS_ACCEPTED"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].action").value("CREDENTIALS_ACCEPTED"));
        mvc.perform(get("/api/v1/admin/audit").session(admin).param("action","UNKNOWN")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/admin/audit").session(admin).param("action","PASSWORD_RESET").param("page","-1")).andExpect(status().isBadRequest());
        for(var role:new AccountRole[]{AccountRole.HR,AccountRole.MANAGER,AccountRole.EMPLOYEE}) {
            accounts.provision("filter-"+role,PASSWORD,role);
            mvc.perform(get("/api/v1/admin/audit").session(login("filter-"+role,PASSWORD)).param("action","PASSWORD_RESET")).andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/v1/admin/audit").param("action","PASSWORD_RESET")).andExpect(status().isUnauthorized());
    }
    @Autowired com.ems.identity.service.AuditTrailService auditTrail;
    @Test void auditSubjectFilterValidatesIdsAndEnforcesAllRoleBoundaries() throws Exception {
        auditTrail.record(com.ems.identity.entity.SecurityEvent.Action.PASSWORD_RESET,7L,9L);
        for(var role:AccountRole.values()) {
            accounts.provision("subject-"+role,PASSWORD,role);var session=login("subject-"+role,PASSWORD);
            mvc.perform(get("/api/v1/admin/audit?subjectId=9&action=PASSWORD_RESET").session(session))
                .andExpect(status().is(role==AccountRole.ADMIN?200:403));
            if(role==AccountRole.ADMIN) {
                mvc.perform(get("/api/v1/admin/audit?subjectId=9&action=PASSWORD_RESET").session(session))
                    .andExpect(jsonPath("$[0].subjectId").value(9)).andExpect(jsonPath("$[0].actorId").value(7));
                for(String id:new String[]{"0","-1","abc","1.5","9223372036854775808"})
                    mvc.perform(get("/api/v1/admin/audit").param("subjectId",id).session(session)).andExpect(status().isBadRequest());
                mvc.perform(get("/api/v1/admin/audit?subjectId=9223372036854775807").session(session))
                    .andExpect(status().isOk()).andExpect(content().json("[]"));
            }
        }
        mvc.perform(get("/api/v1/admin/audit?subjectId=9")).andExpect(status().isUnauthorized());
    }

    @Test void auditActorFilterValidatesIdsAndRetainsEveryRoleBoundary() throws Exception {
        auditTrail.record(com.ems.identity.entity.SecurityEvent.Action.PASSWORD_RESET,71L,91L);
        for(var role:AccountRole.values()) {
            accounts.provision("actor-"+role,PASSWORD,role);var session=login("actor-"+role,PASSWORD);
            mvc.perform(get("/api/v1/admin/audit?actorId=71&subjectId=91&action=PASSWORD_RESET").session(session))
                .andExpect(status().is(role==AccountRole.ADMIN?200:403));
            if(role==AccountRole.ADMIN) {
                mvc.perform(get("/api/v1/admin/audit?actorId=71&subjectId=91&action=PASSWORD_RESET").session(session))
                    .andExpect(jsonPath("$[0].actorId").value(71)).andExpect(jsonPath("$[0].subjectId").value(91));
                for(String id:new String[]{"0","-1","abc","1.5","9223372036854775808"})
                    mvc.perform(get("/api/v1/admin/audit").param("actorId",id).session(session)).andExpect(status().isBadRequest());
                mvc.perform(get("/api/v1/admin/audit?actorId=9223372036854775807").session(session))
                    .andExpect(status().isOk()).andExpect(content().json("[]"));
            }
        }
        mvc.perform(get("/api/v1/admin/audit?actorId=71")).andExpect(status().isUnauthorized());
    }


    @Test void eventPeriodValidatesBoundsAndRetainsAdminOnlyAccess() throws Exception {
        accounts.provision("period-admin",PASSWORD,AccountRole.ADMIN);var admin=login("period-admin",PASSWORD);
        mvc.perform(get("/api/v1/admin/audit").session(admin).param("from","2000-01-01T00:00:00Z").param("before","2099-01-01T00:00:00Z").param("action","CREDENTIALS_ACCEPTED"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].action").value("CREDENTIALS_ACCEPTED"));
        for(String before:new String[]{"bad","2000-01-01T00:00:00Z","1999-01-01T00:00:00Z"})
            mvc.perform(get("/api/v1/admin/audit").session(admin).param("from","2000-01-01T00:00:00Z").param("before",before)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/admin/audit").session(admin).param("from","not-an-instant")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/admin/audit").param("from","2000-01-01T00:00:00Z")).andExpect(status().isUnauthorized());
        for(var role:new AccountRole[]{AccountRole.HR,AccountRole.MANAGER,AccountRole.EMPLOYEE}) {
            accounts.provision("period-"+role,PASSWORD,role);
            mvc.perform(get("/api/v1/admin/audit").session(login("period-"+role,PASSWORD)).param("from","2000-01-01T00:00:00Z")).andExpect(status().isForbidden());
        }
    }

    @Test void everyRoleCanRevokeOnlyItsOwnSessionsWithCsrfAndSignInAgain() throws Exception {
        accounts.provision("revoke-other",PASSWORD,AccountRole.EMPLOYEE);var unaffected=login("revoke-other",PASSWORD);
        mvc.perform(post("/api/v1/auth/sessions/revoke-all").with(csrf())).andExpect(status().isUnauthorized());
        for(var role:AccountRole.values()) {
            var identity=accounts.provision("revoke-"+role,PASSWORD,role);
            var first=login(identity.login(),PASSWORD);var second=login(identity.login(),PASSWORD);
            mvc.perform(post("/api/v1/auth/sessions/revoke-all").session(first)).andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/auth/profile").session(second)).andExpect(status().isOk());
            mvc.perform(post("/api/v1/auth/sessions/revoke-all").session(first).with(csrf()).param("login","revoke-other").param("id","999999"))
                .andExpect(status().isNoContent());
            for(var old:new MockHttpSession[]{first,second}) mvc.perform(get("/api/v1/auth/profile").session(old)).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/auth/profile").session(login(identity.login(),PASSWORD))).andExpect(status().isOk()).andExpect(jsonPath("$.role").value(role.name()));
            mvc.perform(get("/api/v1/auth/profile").session(unaffected)).andExpect(status().isOk());
            var records=events.findAll().stream().filter(e->e.getAction()==com.ems.identity.entity.SecurityEvent.Action.SESSIONS_REVOKED && identity.id().equals(e.getSubjectId())).toList();
            assertEquals(1,records.size());assertEquals(identity.id(),records.get(0).getActorId());
        }
    }
    @Test void administratorRevokesTargetSessionsWithCsrfAndCannotBeImpersonated() throws Exception {
        var actor=accounts.provision("admin-revoke-api",PASSWORD,AccountRole.ADMIN);
        var admin=login(actor.login(),PASSWORD);
        for(var role:AccountRole.values()) {
            var target=accounts.provision("admin-revoke-"+role,PASSWORD,role);
            var one=login(target.login(),PASSWORD);var two=login(target.login(),PASSWORD);
            String path="/api/v1/admin/accounts/"+target.id()+"/sessions/revoke-all";
            mvc.perform(post(path).with(csrf())).andExpect(status().isUnauthorized());
            if(role!=AccountRole.ADMIN) mvc.perform(post(path).session(one).with(csrf())).andExpect(status().isForbidden());
            mvc.perform(post(path).session(admin)).andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/auth/profile").session(two)).andExpect(status().isOk());
            var reset=mvc.perform(post("/api/v1/admin/accounts/"+target.id()+"/reset").session(admin).with(csrf())).andExpect(status().isOk()).andReturn();
            String token=json.readTree(reset.getResponse().getContentAsString()).get("token").asText();
            mvc.perform(post(path).session(admin).with(csrf()).contentType("application/json").content("{\"actorId\":999,\"accountId\":"+actor.id()+"}")).andExpect(status().isNoContent());
            for(var session:new MockHttpSession[]{one,two}) mvc.perform(get("/api/v1/auth/profile").session(session)).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/auth/profile").session(admin)).andExpect(status().isOk());
            mvc.perform(get("/api/v1/auth/profile").session(login(target.login(),PASSWORD))).andExpect(status().isOk()).andExpect(jsonPath("$.role").value(role.name()));
            mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(json.writeValueAsString(java.util.Map.of("token",token,"newPassword",PASSWORD+"new")))).andExpect(status().isBadRequest());
            var audit=mvc.perform(get("/api/v1/admin/audit").session(admin).param("action","SESSIONS_REVOKED").param("actorId",actor.id().toString()).param("subjectId",target.id().toString())).andExpect(status().isOk()).andReturn();
            assertEquals(1,json.readTree(audit.getResponse().getContentAsString()).size());
        }
        mvc.perform(post("/api/v1/admin/accounts/999999/sessions/revoke-all").session(admin).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/admin/accounts/"+actor.id()+"/sessions/revoke-all").session(admin).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/profile").session(admin)).andExpect(status().isUnauthorized());
    }
    @Test void administratorCancelsRecoveryWithoutRevokingSessionsAndLaterRecoveryWorks() throws Exception {
        var actor=accounts.provision("cancel-api-admin",PASSWORD,AccountRole.ADMIN);var admin=login(actor.login(),PASSWORD);
        for(var role:AccountRole.values()) {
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
        }
        mvc.perform(post("/api/v1/admin/accounts/999999/reset/cancellation").session(admin).with(csrf())).andExpect(status().isNotFound());
    }
}

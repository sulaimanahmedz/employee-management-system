package com.ems.identity.api;

import com.ems.identity.entity.AccountRole;
import com.ems.identity.repository.AccountRepository;
import com.ems.identity.service.AccountService;
import com.ems.identity.service.AccountLifecycleService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import org.springframework.mock.web.MockHttpSession;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:recovery-password;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class RecoveryPasswordApiTest {
 @Autowired MockMvc mvc;
 @Autowired AccountService accounts;
 @Autowired AccountLifecycleService lifecycle;
 @Autowired AccountRepository repository;
 @Autowired ObjectMapper json;
 @Test void invalidPasswordChangePreservesSessionAndRecoveryBeforeCorrectedUnicodeChange() throws Exception {
  var actor=accounts.provision("change-validation-admin","Synthetic password!",AccountRole.ADMIN);
  var target=accounts.provision("change-validation-user","Synthetic password!",AccountRole.EMPLOYEE);
  var ticket=lifecycle.issueReset(actor.id(),target.id());var before=repository.findById(target.id()).orElseThrow();
  var session=(MockHttpSession)mvc.perform(post("/api/v1/auth/login").with(csrf()).param("username",target.login()).param("password","Synthetic password!"))
   .andExpect(status().isNoContent()).andReturn().getRequest().getSession(false);
  for(String invalid:new String[]{"short","😀".repeat(19)," ".repeat(15)}) {
   mvc.perform(post("/api/v1/auth/password").session(session).with(csrf()).contentType("application/json").content(json.writeValueAsString(Map.of("currentPassword","Synthetic password!","newPassword",invalid)))).andExpect(status().isBadRequest());
   var after=repository.findById(target.id()).orElseThrow();assertEquals(before.getResetDigest(),after.getResetDigest());assertEquals(before.getResetExpiresAt(),after.getResetExpiresAt());assertEquals(before.getPasswordHash(),after.getPasswordHash());assertEquals(before.getSecurityVersion(),after.getSecurityVersion());
   mvc.perform(get("/api/v1/auth/profile").session(session)).andExpect(status().isOk());
  }
  String replacement="😀".repeat(18);
  mvc.perform(post("/api/v1/auth/password").session(session).with(csrf()).contentType("application/json").content(json.writeValueAsString(Map.of("currentPassword","Synthetic password!","newPassword",replacement)))).andExpect(status().isNoContent());
  var after=repository.findById(target.id()).orElseThrow();assertNull(after.getResetDigest());assertNull(after.getResetExpiresAt());assertEquals(before.getSecurityVersion()+1,after.getSecurityVersion());
  mvc.perform(get("/api/v1/auth/profile").session(session)).andExpect(status().isUnauthorized());assertTrue(session.isInvalid());
  mvc.perform(post("/api/v1/auth/login").with(csrf()).param("username",target.login()).param("password",replacement)).andExpect(status().isNoContent());
  mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(json.writeValueAsString(Map.of("token",ticket.token(),"newPassword","Synthetic replacement!")))).andExpect(status().isBadRequest());
 }
 @Test void invalidReplacementLeavesTokenAndCredentialsIntactForCorrectedUnicodeReset() throws Exception {
  var actor=accounts.provision("recovery-admin","Synthetic password!",AccountRole.ADMIN);
  var target=accounts.provision("recovery-target","Synthetic password!",AccountRole.EMPLOYEE);
  var ticket=lifecycle.issueReset(actor.id(),target.id());var before=repository.findById(target.id()).orElseThrow();
  for(String invalid:new String[]{"short","😀".repeat(19)," ".repeat(15)}) {
   mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(json.writeValueAsString(Map.of("token",ticket.token(),"newPassword",invalid)))).andExpect(status().isBadRequest());
   var after=repository.findById(target.id()).orElseThrow();assertEquals(before.getResetDigest(),after.getResetDigest());assertEquals(before.getResetExpiresAt(),after.getResetExpiresAt());assertEquals(before.getPasswordHash(),after.getPasswordHash());assertEquals(before.getSecurityVersion(),after.getSecurityVersion());
  }
  String replacement="😀".repeat(18);String body=json.writeValueAsString(Map.of("token",ticket.token(),"newPassword",replacement));
  mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(body)).andExpect(status().isNoContent());
  assertNull(repository.findById(target.id()).orElseThrow().getResetDigest());
  mvc.perform(post("/api/v1/auth/login").with(csrf()).param("username","recovery-target").param("password",replacement)).andExpect(status().isNoContent());
  mvc.perform(post("/api/v1/auth/reset").with(csrf()).contentType("application/json").content(body)).andExpect(status().isBadRequest());
 }
}

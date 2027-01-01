package com.ems.emergencycontact.integration;

import com.ems.emergencycontact.dto.EmergencyContactRequest;
import com.ems.emergencycontact.entity.EmergencyContact;
import com.ems.emergencycontact.repository.EmergencyContactRepository;
import com.ems.emergencycontact.service.EmergencyContactService;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;
import java.util.ArrayList;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class EmergencyContactIntegrationTest {
    @Autowired EmployeeRepository employees;
    @Autowired EmployeeService employeeService;
    @Autowired EmergencyContactRepository contacts;
    @Autowired EmergencyContactService service;

    @BeforeEach @AfterEach void clean() { contacts.deleteAll(); employees.deleteAll(); }
    private Employee employee(String email) {
        return employees.saveAndFlush(new Employee("Synthetic", "Person", email, "IT", "Engineer", EmployeeStatus.ACTIVE));
    }

    @Test void deletingAnEmployeeRemovesOnlyTheirContacts() {
        var first = employee("first@example.com");
        var second = employee("second@example.com");
        var removed = contacts.saveAndFlush(new EmergencyContact(first, "Alex", "Sibling", "555 0100"));
        var kept = contacts.saveAndFlush(new EmergencyContact(second, "Sam", "Parent", "555 0101"));
        employeeService.delete(first.getId());
        assertFalse(contacts.existsById(removed.getId()));
        assertTrue(contacts.existsById(kept.getId()));
    }

    @Test void concurrentAdditionsNeverExceedTheLimit() throws Exception {
        var owner = employee("concurrent@example.com");
        for (int i = 0; i < 4; i++) contacts.saveAndFlush(new EmergencyContact(owner, "Contact " + i, "Friend", "555 010" + i));
        int callers = 4;
        var start = new CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(callers);
        try {
            var results = new ArrayList<Future<HttpStatus>>();
            for (int i = 0; i < callers; i++) {
                var request = new EmergencyContactRequest("Concurrent " + i, "Friend", "555 020" + i);
                Callable<HttpStatus> add = () -> {
                    start.await();
                    try { service.create(owner.getId(), request); return HttpStatus.CREATED; }
                    catch (ResponseStatusException refused) { return HttpStatus.valueOf(refused.getStatusCode().value()); }
                };
                results.add(pool.submit(add));
            }
            start.countDown();
            int created = 0;
            for (var result : results) {
                var status = result.get(30, TimeUnit.SECONDS);
                if (status == HttpStatus.CREATED) created++; else assertEquals(HttpStatus.CONFLICT, status);
            }
            assertEquals(1, created);
            assertEquals(5, contacts.countByEmployeeId(owner.getId()));
        } finally { pool.shutdownNow(); }
    }
}

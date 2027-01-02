package com.ems.equipment.integration;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.employee.service.EmployeeService;
import com.ems.equipment.dto.EquipmentIssueRequest;
import com.ems.equipment.dto.EquipmentReturnRequest;
import com.ems.equipment.repository.EquipmentRepository;
import com.ems.equipment.service.EquipmentService;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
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
class EquipmentIntegrationTest {
    private static final LocalDate ISSUED = LocalDate.of(2026, 12, 1);
    @Autowired EmployeeRepository employees;
    @Autowired EmployeeService employeeService;
    @Autowired EquipmentRepository equipment;
    @Autowired EquipmentService service;

    @BeforeEach @AfterEach void clean() { equipment.deleteAll(); employees.deleteAll(); }
    private Long employee(String email) {
        return employees.saveAndFlush(new Employee("Synthetic", "Person", email, "IT", "Engineer", EmployeeStatus.ACTIVE)).getId();
    }
    private static EquipmentIssueRequest laptop(String tag) { return new EquipmentIssueRequest("Laptop", tag, ISSUED); }

    private long successes(List<Callable<?>> changes) throws Exception {
        var start = new CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(changes.size());
        try {
            var results = new ArrayList<Future<Boolean>>();
            for (var change : changes) results.add(pool.submit(() -> {
                start.await();
                try { change.call(); return true; }
                catch (ResponseStatusException refused) { assertEquals(HttpStatus.CONFLICT, refused.getStatusCode()); return false; }
            }));
            start.countDown();
            long succeeded = 0;
            for (var result : results) if (result.get(30, TimeUnit.SECONDS)) succeeded++;
            return succeeded;
        } finally { pool.shutdownNow(); }
    }

    @Test void deletingAnEmployeeRemovesOnlyTheirEquipmentAndFreesTheTag() {
        Long first = employee("first@example.com"), second = employee("second@example.com");
        service.issue(first, laptop("LT-1"));
        service.issue(second, laptop("LT-2"));
        employeeService.delete(first);
        assertEquals(1, equipment.count());
        service.issue(second, laptop("LT-1"));
        assertEquals(2, service.list(second, 0).outstanding());
    }

    @Test void simultaneousIssuesToDifferentEmployeesLeaveOneHolder() throws Exception {
        var changes = new ArrayList<Callable<?>>();
        for (int i = 0; i < 4; i++) {
            Long holder = employee("holder" + i + "@example.com");
            changes.add(() -> service.issue(holder, laptop("LT-1")));
        }
        assertEquals(1, successes(changes));
        assertEquals(1, equipment.count());
    }

    @Test void simultaneousReturnsRecordOnlyOneDate() throws Exception {
        Long holder = employee("holder@example.com"), id = service.issue(holder, laptop("LT-1")).id();
        var changes = new ArrayList<Callable<?>>();
        for (int i = 0; i < 4; i++) {
            var request = new EquipmentReturnRequest(ISSUED.plusDays(i));
            changes.add(() -> service.recordReturn(holder, id, request));
        }
        assertEquals(1, successes(changes));
        assertEquals(0, service.list(holder, 0).outstanding());
    }
}

package com.ems.equipment.unit;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.equipment.dto.EquipmentIssueRequest;
import com.ems.equipment.dto.EquipmentReturnRequest;
import com.ems.equipment.entity.Equipment;
import com.ems.equipment.repository.EquipmentRepository;
import com.ems.equipment.service.EquipmentService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.validation.Validation;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class EquipmentUnitTest {
    private static final LocalDate ISSUED = LocalDate.of(2026, 12, 1);
    private final Employee employee = new Employee("Synthetic", "Person", "unit@example.com", "IT", "Engineer", EmployeeStatus.ACTIVE);
    private final EquipmentRepository equipment = mock(EquipmentRepository.class);
    private final EntityManager entityManager = mock(EntityManager.class);
    private final EquipmentService service = new EquipmentService(mock(EmployeeRepository.class), equipment, entityManager);

    private static int violations(String tag) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            return factory.getValidator().validate(new EquipmentIssueRequest("Laptop", tag, ISSUED)).size();
        }
    }
    private Equipment outstanding() {
        var item = new Equipment(employee, "Laptop", "LT-1", ISSUED);
        when(entityManager.find(Employee.class, 7L, LockModeType.PESSIMISTIC_WRITE)).thenReturn(employee);
        when(equipment.findByIdAndEmployeeId(1L, 7L)).thenReturn(Optional.of(item));
        when(equipment.saveAndFlush(item)).thenReturn(item);
        return item;
    }

    @Test void newEquipmentIsStrippedAndOutstanding() {
        var item = new Equipment(employee, "  Laptop ", " lt-1 ", ISSUED);
        assertNull(item.getId());
        assertEquals("Laptop", item.getName());
        assertEquals("lt-1", item.getAssetTag());
        assertEquals(ISSUED, item.getIssuedOn());
        assertNull(item.getReturnedOn());
    }

    @ParameterizedTest @ValueSource(strings = {"1", "LT-0042", " it/lap_7.b #3 "})
    void acceptsCommonAssetTags(String tag) { assertEquals(0, violations(tag)); }

    @ParameterizedTest @ValueSource(strings = {"", "  ", "-1", "LT\t1", "LT\n", "Größe", "LT<1>"})
    void rejectsUnsupportedAssetTags(String tag) { assertEquals(1, violations(tag)); }

    @Test void returnDateMayBeTheIssueDateButNotEarlier() {
        var item = outstanding();
        var early = assertThrows(ResponseStatusException.class,
            () -> service.recordReturn(7L, 1L, new EquipmentReturnRequest(ISSUED.minusDays(1))));
        assertEquals(HttpStatus.BAD_REQUEST, early.getStatusCode());
        assertEquals("Return date must be on or after the issue date", early.getReason());
        assertNull(item.getReturnedOn());
        assertEquals(ISSUED, service.recordReturn(7L, 1L, new EquipmentReturnRequest(ISSUED)).returnedOn());
    }

    @Test void futureReturnDatesAreRefusedButTodayAheadOfUtcIsNot() {
        var item = outstanding();
        var today = LocalDate.now(ZoneOffset.UTC);
        var future = assertThrows(ResponseStatusException.class,
            () -> service.recordReturn(7L, 1L, new EquipmentReturnRequest(today.plusDays(3))));
        assertEquals(HttpStatus.BAD_REQUEST, future.getStatusCode());
        assertEquals("Return date cannot be in the future", future.getReason());
        assertNull(item.getReturnedOn());
        service.recordReturn(7L, 1L, new EquipmentReturnRequest(today.plusDays(1)));
        assertEquals(today.plusDays(1), item.getReturnedOn());
    }

    @Test void aRecordedReturnCannotBeOverwritten() {
        var item = outstanding();
        item.recordReturn(ISSUED);
        var repeated = assertThrows(ResponseStatusException.class,
            () -> service.recordReturn(7L, 1L, new EquipmentReturnRequest(ISSUED.plusDays(1))));
        assertEquals(HttpStatus.CONFLICT, repeated.getStatusCode());
        assertEquals(ISSUED, item.getReturnedOn());
        verify(equipment, never()).saveAndFlush(any());
    }

    @Test void refusesChangesForAMissingEmployeeWithoutTouchingEquipment() {
        for (Executable change : new Executable[] {
            () -> service.issue(7L, new EquipmentIssueRequest("Laptop", "LT-1", ISSUED)),
            () -> service.recordReturn(7L, 1L, new EquipmentReturnRequest(ISSUED)), () -> service.delete(7L, 1L)})
            assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class, change).getStatusCode());
        verifyNoInteractions(equipment);
    }
}

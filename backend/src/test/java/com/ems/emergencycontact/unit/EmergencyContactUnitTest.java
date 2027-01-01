package com.ems.emergencycontact.unit;

import com.ems.emergencycontact.dto.EmergencyContactRequest;
import com.ems.emergencycontact.entity.EmergencyContact;
import com.ems.emergencycontact.repository.EmergencyContactRepository;
import com.ems.emergencycontact.service.EmergencyContactService;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.validation.Validation;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class EmergencyContactUnitTest {
    private final Employee employee = new Employee("Synthetic", "Person", "unit@example.com", "IT", "Engineer", EmployeeStatus.ACTIVE);
    private final EmergencyContactRepository contacts = mock(EmergencyContactRepository.class);
    private final EntityManager entityManager = mock(EntityManager.class);
    private final EmergencyContactService service =
        new EmergencyContactService(mock(EmployeeRepository.class), contacts, entityManager);
    private final EmergencyContactRequest request = new EmergencyContactRequest("Alex Example", "Sibling", "+1 (555) 010-0199");

    private static int violations(String phone) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            return factory.getValidator().validate(new EmergencyContactRequest("Alex", "Sibling", phone)).size();
        }
    }

    @Test void stripsSurroundingWhitespaceOnCreationAndUpdate() {
        var contact = new EmergencyContact(employee, "  Alex Example ", " Sibling ", " 555 0100 ");
        assertNull(contact.getId());
        assertEquals("Alex Example", contact.getName());
        assertEquals("Sibling", contact.getRelationship());
        assertEquals("555 0100", contact.getPhone());
        contact.update(" Sam Example ", " Parent ", " 555 0101 ");
        assertEquals("Sam Example", contact.getName());
        assertEquals("Parent", contact.getRelationship());
        assertEquals("555 0101", contact.getPhone());
    }

    @ParameterizedTest @ValueSource(strings = {"12345", "123456789012345", "+1 (555) 010-0199", " +44 20.7946.0958 ", "(555) 010-0199"})
    void acceptsPhoneNumbersWithCommonSeparators(String phone) { assertEquals(0, violations(phone)); }

    @ParameterizedTest @ValueSource(strings = {"", "   ", "1234", "1234567890123456", "555-CALL-NOW", "++15550100", "555+0100", "555 0100 x12", "555\n0100", "٥٥٥٠١٠٠"})
    void rejectsPhoneNumbersThatCannotBeDialled(String phone) { assertEquals(1, violations(phone)); }

    @Test void checksOversizedPhoneInputPromptly() {
        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> assertEquals(2, violations(" ".repeat(200_000) + "x")));
    }

    @Test void locksTheEmployeeBeforeCountingAndRefusesAboveTheLimit() {
        when(entityManager.find(Employee.class, 7L, LockModeType.PESSIMISTIC_WRITE)).thenReturn(employee);
        when(contacts.countByEmployeeId(7L)).thenReturn(5L);
        var refused = assertThrows(ResponseStatusException.class, () -> service.create(7L, request));
        assertEquals(HttpStatus.CONFLICT, refused.getStatusCode());
        assertEquals("An employee can have at most 5 emergency contacts", refused.getReason());
        var order = inOrder(entityManager, contacts);
        order.verify(entityManager).find(Employee.class, 7L, LockModeType.PESSIMISTIC_WRITE);
        order.verify(contacts).countByEmployeeId(7L);
        verify(contacts, never()).saveAndFlush(any());
    }

    @Test void refusesChangesForAMissingEmployeeWithoutTouchingContacts() {
        for (org.junit.jupiter.api.function.Executable change : new org.junit.jupiter.api.function.Executable[] {
            () -> service.create(7L, request), () -> service.update(7L, 1L, request), () -> service.delete(7L, 1L)})
            assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class, change).getStatusCode());
        verifyNoInteractions(contacts);
    }
}

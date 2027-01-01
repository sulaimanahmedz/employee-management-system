package com.ems.emergencycontact.service;

import com.ems.emergencycontact.dto.EmergencyContactRequest;
import com.ems.emergencycontact.dto.EmergencyContactResponse;
import com.ems.emergencycontact.entity.EmergencyContact;
import com.ems.emergencycontact.repository.EmergencyContactRepository;
import com.ems.employee.entity.Employee;
import com.ems.employee.repository.EmployeeRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class EmergencyContactService {
    static final int LIMIT = 5;
    private final EmployeeRepository employees;
    private final EmergencyContactRepository contacts;
    private final EntityManager entityManager;
    public EmergencyContactService(EmployeeRepository employees, EmergencyContactRepository contacts, EntityManager entityManager) {
        this.employees = employees;
        this.contacts = contacts;
        this.entityManager = entityManager;
    }
    public EmergencyContactResponse.Listing list(Long employeeId) {
        requireEmployee(employeeId);
        return new EmergencyContactResponse.Listing(contacts.findByEmployeeIdOrderById(employeeId).stream()
            .map(EmergencyContactResponse::from).toList(), LIMIT);
    }
    public EmergencyContactResponse get(Long employeeId, Long contactId) {
        requireEmployee(employeeId);
        return EmergencyContactResponse.from(find(employeeId, contactId));
    }
    @Transactional
    public EmergencyContactResponse create(Long employeeId, EmergencyContactRequest request) {
        var employee = lockEmployee(employeeId);
        if (contacts.countByEmployeeId(employeeId) >= LIMIT)
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "An employee can have at most " + LIMIT + " emergency contacts");
        return EmergencyContactResponse.from(contacts.saveAndFlush(
            new EmergencyContact(employee, request.name(), request.relationship(), request.phone())));
    }
    @Transactional
    public EmergencyContactResponse update(Long employeeId, Long contactId, EmergencyContactRequest request) {
        lockEmployee(employeeId);
        var contact = find(employeeId, contactId);
        contact.update(request.name(), request.relationship(), request.phone());
        return EmergencyContactResponse.from(contacts.saveAndFlush(contact));
    }
    @Transactional
    public void delete(Long employeeId, Long contactId) {
        lockEmployee(employeeId);
        contacts.delete(find(employeeId, contactId));
    }
    private void requireEmployee(Long id) {
        if (!employees.existsById(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found");
    }
    // Serialize one employee's contact changes so concurrent additions cannot exceed the limit.
    private Employee lockEmployee(Long id) {
        var employee = entityManager.find(Employee.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (employee == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found");
        return employee;
    }
    private EmergencyContact find(Long employeeId, Long contactId) {
        return contacts.findByIdAndEmployeeId(contactId, employeeId).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Emergency contact not found"));
    }
}

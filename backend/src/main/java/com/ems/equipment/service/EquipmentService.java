package com.ems.equipment.service;

import com.ems.employee.entity.Employee;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.equipment.dto.EquipmentIssueRequest;
import com.ems.equipment.dto.EquipmentResponse;
import com.ems.equipment.dto.EquipmentReturnRequest;
import com.ems.equipment.entity.Equipment;
import com.ems.equipment.repository.EquipmentRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class EquipmentService {
    private static final int PAGE_SIZE = 10;
    private final EmployeeRepository employees;
    private final EquipmentRepository equipment;
    private final EntityManager entityManager;
    public EquipmentService(EmployeeRepository employees, EquipmentRepository equipment, EntityManager entityManager) {
        this.employees = employees;
        this.equipment = equipment;
        this.entityManager = entityManager;
    }
    public EquipmentResponse.Page list(Long employeeId, int page) {
        if (!employees.existsById(employeeId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found");
        if (page < 0 || (long) page * PAGE_SIZE > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid equipment page");
        var result = equipment.findHeldBy(employeeId, PageRequest.of(page, PAGE_SIZE));
        return new EquipmentResponse.Page(result.getContent().stream().map(EquipmentResponse::from).toList(),
            page, result.getTotalPages(), result.getTotalElements(),
            equipment.countByEmployeeIdAndReturnedOnIsNull(employeeId));
    }
    @Transactional
    public EquipmentResponse issue(Long employeeId, EquipmentIssueRequest request) {
        var item = new Equipment(lockEmployee(employeeId), request.name(), request.assetTag(), request.issuedOn());
        try {
            return EquipmentResponse.from(equipment.saveAndFlush(item));
        } catch (DataIntegrityViolationException duplicate) {
            // The unique constraint decides, so simultaneous issues to different employees cannot both succeed.
            // Its exception is not chained: the shared handler would match it and report a duplicate email.
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Asset tag " + item.getAssetTag() + " is already issued and has not been returned");
        }
    }
    @Transactional
    public EquipmentResponse recordReturn(Long employeeId, Long equipmentId, EquipmentReturnRequest request) {
        lockEmployee(employeeId);
        var item = find(employeeId, equipmentId);
        if (item.getReturnedOn() != null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This equipment has already been returned");
        if (request.returnedOn().isBefore(item.getIssuedOn()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Return date must be on or after the issue date");
        // One day past the UTC date is already "today" for users in time zones ahead of UTC.
        if (request.returnedOn().isAfter(LocalDate.now(ZoneOffset.UTC).plusDays(1)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Return date cannot be in the future");
        item.recordReturn(request.returnedOn());
        return EquipmentResponse.from(equipment.saveAndFlush(item));
    }
    @Transactional
    public void delete(Long employeeId, Long equipmentId) {
        lockEmployee(employeeId);
        equipment.delete(find(employeeId, equipmentId));
    }
    // Serialize one employee's equipment changes so a return cannot race a removal or a second return.
    private Employee lockEmployee(Long id) {
        var employee = entityManager.find(Employee.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (employee == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found");
        return employee;
    }
    private Equipment find(Long employeeId, Long equipmentId) {
        return equipment.findByIdAndEmployeeId(equipmentId, employeeId).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Equipment record not found"));
    }
}

package com.ems.leave.service;

import com.ems.employee.entity.Employee;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.leave.dto.LeaveRequestInput;
import com.ems.leave.dto.LeaveRequestResponse;
import com.ems.leave.dto.LeaveSummaryResponse;
import com.ems.leave.entity.LeaveRequest;
import com.ems.leave.repository.LeaveRequestRepository;
import com.ems.leave.repository.PendingLeaveTotal;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class LeaveRequestService {
    private final EmployeeRepository employees;
    private final LeaveRequestRepository requests;
    private final EntityManager entityManager;
    public LeaveRequestService(EmployeeRepository employees, LeaveRequestRepository requests, EntityManager entityManager) {
        this.employees = employees; this.requests = requests; this.entityManager = entityManager;
    }
    private void requireEmployee(Long id) {
        if (!employees.existsById(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found");
    }
    // Serialize creation/editing/cancellation for one employee, including the overlap check.
    private Employee lockEmployee(Long id) {
        var employee = entityManager.find(Employee.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (employee == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found");
        return employee;
    }
    private LeaveRequest request(Long employeeId, Long requestId) {
        return requests.findByIdAndEmployeeId(requestId, employeeId).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Leave request not found"));
    }
    public LeaveRequestResponse.Page list(Long employeeId, int page, LeaveRequest.Status status, LocalDate from, LocalDate to, LeaveRequest.Type type) {
        requireEmployee(employeeId);
        if (page < 0 || (long) page * 10 > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid leave request page");
        if (from != null && to != null && to.isBefore(from))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filter end date must be on or after filter start date");
        Specification<LeaveRequest> filter = (root, query, cb) -> cb.equal(root.get("employee").get("id"), employeeId);
        if (type != null) filter = filter.and((root, query, cb) -> cb.equal(root.get("type"), type));
        if (status != null) filter = filter.and((root, query, cb) -> cb.equal(root.get("status"), status));
        if (from != null) filter = filter.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("endOn"), from));
        if (to != null) filter = filter.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("startOn"), to));
        var result = requests.findAll(filter, PageRequest.of(page, 10, Sort.by("id").descending()));
        return new LeaveRequestResponse.Page(result.getContent().stream().map(LeaveRequestResponse::from).toList(),
            page, result.getTotalPages(), result.getTotalElements());
    }
    /** Pending totals for every leave type (zero when absent), unaffected by list filters or paging. */
    public LeaveSummaryResponse summary(Long employeeId) {
        requireEmployee(employeeId);
        Map<LeaveRequest.Type, PendingLeaveTotal> totals = requests.totalsByType(employeeId, LeaveRequest.Status.PENDING)
            .stream().collect(Collectors.toMap(PendingLeaveTotal::getType, Function.identity()));
        return LeaveSummaryResponse.of(Arrays.stream(LeaveRequest.Type.values()).map(type -> {
            var total = totals.get(type);
            return total == null ? new LeaveSummaryResponse.TypeTotal(type, 0, 0)
                : new LeaveSummaryResponse.TypeTotal(type, total.getRequests(), total.getCalendarDays());
        }).toList());
    }
    public LeaveRequestResponse get(Long employeeId, Long requestId) {
        requireEmployee(employeeId); return LeaveRequestResponse.from(request(employeeId, requestId));
    }
    @Transactional
    public LeaveRequestResponse create(Long employeeId, LeaveRequestInput input) {
        var employee = lockEmployee(employeeId);
        if (input.endOn().isBefore(input.startOn()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "End date must be on or after start date");
        if (requests.existsByEmployeeIdAndStatusAndStartOnLessThanEqualAndEndOnGreaterThanEqual(
                employeeId, LeaveRequest.Status.PENDING, input.endOn(), input.startOn()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Dates overlap an existing pending leave request");
        return LeaveRequestResponse.from(requests.saveAndFlush(new LeaveRequest(employee, input.type(), input.startOn(), input.endOn())));
    }
    @Transactional
    public LeaveRequestResponse update(Long employeeId, Long requestId, LeaveRequestInput input) {
        lockEmployee(employeeId);
        var request = request(employeeId, requestId);
        if (request.getStatus() != LeaveRequest.Status.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cancelled leave requests cannot be edited");
        }
        if (input.endOn().isBefore(input.startOn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "End date must be on or after start date");
        }
        if (requests.existsByEmployeeIdAndIdNotAndStatusAndStartOnLessThanEqualAndEndOnGreaterThanEqual(
                employeeId, requestId, LeaveRequest.Status.PENDING, input.endOn(), input.startOn())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Dates overlap an existing pending leave request");
        }
        request.updateDetails(input.type(), input.startOn(), input.endOn());
        return LeaveRequestResponse.from(requests.saveAndFlush(request));
    }

    @Transactional
    public LeaveRequestResponse cancel(Long employeeId, Long requestId) {
        lockEmployee(employeeId);
        var request = request(employeeId, requestId); request.cancel();
        return LeaveRequestResponse.from(requests.saveAndFlush(request));
    }
}

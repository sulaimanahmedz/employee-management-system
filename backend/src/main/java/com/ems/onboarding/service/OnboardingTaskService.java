package com.ems.onboarding.service;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;
import com.ems.onboarding.dto.DueOnboardingTaskResponse;
import com.ems.onboarding.dto.OnboardingDeadlineSummaryResponse;
import com.ems.onboarding.dto.OnboardingTaskRequest;
import com.ems.onboarding.dto.OnboardingTaskResponse;
import com.ems.onboarding.entity.OnboardingTask;
import com.ems.onboarding.repository.DueOnboardingTask;
import com.ems.onboarding.repository.OnboardingTaskRepository;

import java.time.Clock;
import java.time.LocalDate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class OnboardingTaskService {
    private final EmployeeRepository employees;
    private final OnboardingTaskRepository tasks;
    private final Clock clock;
    /** Open tasks due from the reference date through this many following days count as due soon. */
    public static final int DUE_SOON_DAYS = 7;
    private static final LocalDate EARLIEST_REFERENCE = LocalDate.of(1, 1, 1);
    private static final LocalDate LATEST_REFERENCE = LocalDate.of(9999, 12, 31);
    @Autowired
    public OnboardingTaskService(EmployeeRepository employees, OnboardingTaskRepository tasks) {
        this(employees, tasks, Clock.systemUTC());
    }
    public OnboardingTaskService(EmployeeRepository employees, OnboardingTaskRepository tasks, Clock clock) {
        this.employees = employees; this.tasks = tasks; this.clock = clock;
    }
    private static void requireValidPage(int page) {
        if (page < 0 || (long) page * 10 > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid task page");
    }
    /** The requested date, or the current UTC date when absent; label names the date in the error. */
    private LocalDate referenceDate(LocalDate asOf, String label) {
        LocalDate reference = asOf == null ? LocalDate.now(clock) : asOf;
        if (reference.isBefore(EARLIEST_REFERENCE) || reference.isAfter(LATEST_REFERENCE))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " must be between 0001-01-01 and 9999-12-31");
        return reference;
    }
    private Employee employee(Long id) {
        return employees.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found"));
    }
    private OnboardingTask task(Long employeeId, Long taskId) {
        return tasks.findByIdAndEmployeeId(taskId, employeeId).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Onboarding task not found"));
    }
    public OnboardingTaskResponse.Page list(Long employeeId, int page, Boolean completed, java.time.LocalDate dueBy, String search) {
        employee(employeeId);
        requireValidPage(page);
        String term = search == null ? "" : search.trim().toLowerCase(java.util.Locale.ROOT);
        if (term.length() > 150) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Task search must be at most 150 characters");
        var pageable = PageRequest.of(page, 10, Sort.by("id").descending());
        org.springframework.data.jpa.domain.Specification<OnboardingTask> filter =
            (root, query, cb) -> cb.equal(root.get("employee").get("id"), employeeId);
        if (completed != null) filter = filter.and((root, query, cb) -> cb.equal(root.get("completed"), completed));
        if (dueBy != null) filter = filter.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("dueOn"), dueBy));
        if (!term.isEmpty()) filter = filter.and((root, query, cb) -> cb.or(
            cb.greaterThan(cb.locate(cb.lower(root.get("title")), term), 0),
            cb.greaterThan(cb.locate(cb.lower(root.get("owner")), term), 0)));
        var result = tasks.findAll(filter, pageable);
        return new OnboardingTaskResponse.Page(result.getContent().stream().map(OnboardingTaskResponse::from).toList(),
            page, result.getTotalPages(), result.getTotalElements(), tasks.countByEmployeeIdAndCompletedTrue(employeeId), tasks.countByEmployeeId(employeeId));
    }
    /** Counts all of the employee's tasks by completion and open-task deadline; asOf defaults to the current UTC date. */
    public OnboardingDeadlineSummaryResponse deadlineSummary(Long employeeId, LocalDate asOf) {
        employee(employeeId);
        LocalDate reference = referenceDate(asOf, "Summary date");
        LocalDate dueBy = reference.plusDays(DUE_SOON_DAYS);
        var counts = tasks.deadlineCounts(employeeId, reference, dueBy);
        return OnboardingDeadlineSummaryResponse.of(reference, dueBy, counts.getTotal(), counts.getCompleted(),
            counts.getOpenNoDueDate(), counts.getOverdue(), counts.getDueSoon());
    }
    /** Overdue and due-soon open tasks of all employees who are not inactive; asOf defaults to the current UTC date. */
    public DueOnboardingTaskResponse due(LocalDate asOf, int page) {
        requireValidPage(page);
        LocalDate reference = referenceDate(asOf, "Due reference date");
        LocalDate dueBy = reference.plusDays(DUE_SOON_DAYS);
        var result = tasks.openDueBy(dueBy, EmployeeStatus.INACTIVE, PageRequest.of(page, 10));
        return new DueOnboardingTaskResponse(reference, dueBy,
            result.getContent().stream().map(task -> dueItem(task, reference)).toList(),
            page, result.getTotalPages(), result.getTotalElements());
    }
    private static DueOnboardingTaskResponse.Item dueItem(DueOnboardingTask task, LocalDate reference) {
        return new DueOnboardingTaskResponse.Item(task.getTaskId(), task.getEmployeeId(), task.getFirstName(),
            task.getLastName(), task.getDepartment(), task.getTitle(), task.getOwner(),
            task.getDueOn(), task.getDueOn().isBefore(reference));
    }
    public OnboardingTaskResponse get(Long employeeId, Long taskId) {
        employee(employeeId); return OnboardingTaskResponse.from(task(employeeId, taskId));
    }
    @Transactional
    public OnboardingTaskResponse create(Long employeeId, OnboardingTaskRequest request) {
        return OnboardingTaskResponse.from(tasks.saveAndFlush(new OnboardingTask(employee(employeeId), request.title(), request.owner(), request.dueOn())));
    }
    private OnboardingTask lockedTask(Long employeeId, Long taskId) {
        return tasks.findForUpdate(taskId, employeeId).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Onboarding task not found"));
    }
    @Transactional
    public OnboardingTaskResponse update(Long employeeId, Long taskId, OnboardingTaskRequest request) {
        employee(employeeId);
        var task = lockedTask(employeeId, taskId);
        task.updateDetails(request.title(), request.owner(), request.dueOn());
        return OnboardingTaskResponse.from(tasks.saveAndFlush(task));
    }
    @Transactional
    public OnboardingTaskResponse complete(Long employeeId, Long taskId, boolean completed) {
        employee(employeeId);
        var task = lockedTask(employeeId, taskId); task.setCompleted(completed);
        return OnboardingTaskResponse.from(tasks.saveAndFlush(task));
    }
    @Transactional
    public void delete(Long employeeId, Long taskId) { employee(employeeId); tasks.delete(task(employeeId, taskId)); }
}

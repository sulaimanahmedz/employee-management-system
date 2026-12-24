package com.ems.onboarding.repository;

import com.ems.employee.entity.EmployeeStatus;
import com.ems.onboarding.entity.OnboardingTask;

import java.time.LocalDate;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OnboardingTaskRepository extends JpaRepository<OnboardingTask, Long>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<OnboardingTask> {
    Page<OnboardingTask> findByEmployeeId(Long employeeId, Pageable pageable);
    Page<OnboardingTask> findByEmployeeIdAndCompleted(Long employeeId, boolean completed, Pageable pageable);
    long countByEmployeeId(Long employeeId);
    Optional<OnboardingTask> findByIdAndEmployeeId(Long id, Long employeeId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select task from OnboardingTask task where task.id = :taskId and task.employee.id = :employeeId")
    Optional<OnboardingTask> findForUpdate(@Param("taskId") Long taskId, @Param("employeeId") Long employeeId);
    long countByEmployeeIdAndCompletedTrue(Long employeeId);
    @Query("""
        select count(t) as total,
            coalesce(sum(case when t.completed = true then 1 else 0 end), 0) as completed,
            coalesce(sum(case when t.completed = false and t.dueOn is null then 1 else 0 end), 0) as openNoDueDate,
            coalesce(sum(case when t.completed = false and t.dueOn < :asOf then 1 else 0 end), 0) as overdue,
            coalesce(sum(case when t.completed = false and t.dueOn >= :asOf and t.dueOn <= :dueBy then 1 else 0 end), 0) as dueSoon
        from OnboardingTask t where t.employee.id = :employeeId
        """)
    OnboardingDeadlineCounts deadlineCounts(@Param("employeeId") Long employeeId, @Param("asOf") LocalDate asOf,
        @Param("dueBy") LocalDate dueBy);
    /** Open tasks due on or before dueBy for employees without the excluded status, earliest due date first, then ID. */
    @Query("""
        select t.id as taskId, e.id as employeeId, e.firstName as firstName, e.lastName as lastName,
            e.department as department, t.title as title, t.owner as owner, t.dueOn as dueOn
        from OnboardingTask t join t.employee e
        where t.completed = false and t.dueOn <= :dueBy and e.status <> :excluded
        order by t.dueOn, t.id""")
    Page<DueOnboardingTask> openDueBy(@Param("dueBy") LocalDate dueBy, @Param("excluded") EmployeeStatus excluded,
        Pageable pageable);
}

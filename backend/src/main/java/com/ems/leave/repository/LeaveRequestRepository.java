package com.ems.leave.repository;

import com.ems.leave.entity.LeaveRequest;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LeaveRequestRepository extends JpaRepository<LeaveRequest, Long>, JpaSpecificationExecutor<LeaveRequest> {
    Optional<LeaveRequest> findByIdAndEmployeeId(Long id, Long employeeId);
    boolean existsByEmployeeIdAndStatusAndStartOnLessThanEqualAndEndOnGreaterThanEqual(
        Long employeeId, LeaveRequest.Status status, LocalDate endOn, LocalDate startOn);
    boolean existsByEmployeeIdAndIdNotAndStatusAndStartOnLessThanEqualAndEndOnGreaterThanEqual(
        Long employeeId, Long excludedId, LeaveRequest.Status status, LocalDate endOn, LocalDate startOn);
    // Inclusive calendar days: the date difference by day plus the start day itself.
    @Query("""
        select r.type as type, count(r) as requests, coalesce(sum((r.endOn - r.startOn) by day + 1), 0) as calendarDays
        from LeaveRequest r where r.employee.id = :employeeId and r.status = :status group by r.type""")
    List<PendingLeaveTotal> totalsByType(@Param("employeeId") Long employeeId, @Param("status") LeaveRequest.Status status);
    /** Requests of every employee overlapping the inclusive period, earliest start first with ID as the tie-breaker. */
    @Query("""
        select r.id as requestId, e.id as employeeId, e.firstName as firstName, e.lastName as lastName,
            e.department as department, r.type as type, r.startOn as startOn, r.endOn as endOn
        from LeaveRequest r join r.employee e
        where r.status = :status and r.startOn <= :through and r.endOn >= :asOf
        order by r.startOn, r.id""")
    Page<UpcomingLeave> overlapping(@Param("status") LeaveRequest.Status status, @Param("asOf") LocalDate asOf,
        @Param("through") LocalDate through, Pageable pageable);
}

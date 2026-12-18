package com.ems.document.repository;

import com.ems.document.entity.EmployeeDocument;

import java.util.List;
import java.time.LocalDate;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmployeeDocumentRepository extends JpaRepository<EmployeeDocument, Long>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<EmployeeDocument> {
    org.springframework.data.domain.Page<EmployeeDocument> findByEmployeeId(Long employeeId, org.springframework.data.domain.Pageable pageable);
    org.springframework.data.domain.Page<EmployeeDocument> findByEmployeeIdAndExpiresOnLessThanEqual(Long employeeId, java.time.LocalDate expiresBy, org.springframework.data.domain.Pageable pageable);
    List<EmployeeDocument> findByEmployeeIdOrderByIdDesc(Long employeeId);
    Optional<EmployeeDocument> findByIdAndEmployeeId(Long id, Long employeeId);
    @Query("""
        select count(d) as total,
            coalesce(sum(case when d.expiresOn is null then 1 else 0 end), 0) as noExpiryDate,
            coalesce(sum(case when d.expiresOn < :asOf then 1 else 0 end), 0) as expired,
            coalesce(sum(case when d.expiresOn >= :asOf and d.expiresOn <= :dueBy then 1 else 0 end), 0) as dueSoon
        from EmployeeDocument d where d.employee.id = :employeeId
        """)
    DocumentExpiryCounts expiryCounts(@Param("employeeId") Long employeeId, @Param("asOf") LocalDate asOf,
        @Param("dueBy") LocalDate dueBy);
}

package com.ems.equipment.repository;

import com.ems.equipment.entity.Equipment;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface EquipmentRepository extends JpaRepository<Equipment, Long> {
    /** Items still out come first, then returned ones; the newest record leads each group. */
    @Query(value = "select e from Equipment e where e.employee.id = :employeeId "
        + "order by case when e.returnedOn is null then 0 else 1 end, e.id desc",
        countQuery = "select count(e) from Equipment e where e.employee.id = :employeeId")
    Page<Equipment> findHeldBy(Long employeeId, Pageable pageable);
    long countByEmployeeIdAndReturnedOnIsNull(Long employeeId);
    Optional<Equipment> findByIdAndEmployeeId(Long id, Long employeeId);
}

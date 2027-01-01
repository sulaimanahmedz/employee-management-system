package com.ems.emergencycontact.repository;

import com.ems.emergencycontact.entity.EmergencyContact;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmergencyContactRepository extends JpaRepository<EmergencyContact, Long> {
    List<EmergencyContact> findByEmployeeIdOrderById(Long employeeId);
    Optional<EmergencyContact> findByIdAndEmployeeId(Long id, Long employeeId);
    long countByEmployeeId(Long employeeId);
}

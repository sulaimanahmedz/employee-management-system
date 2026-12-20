package com.ems.employee.repository;

import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import java.util.List;
import org.springframework.data.jpa.repository.Query;

public interface EmployeeRepository extends JpaRepository<Employee, Long>, JpaSpecificationExecutor<Employee> {
    long countByStatus(EmployeeStatus status);

    @Query("select count(distinct e.department) from Employee e")
    long countDepartments();

    /** One row per distinct stored department name (the same grouping as countDepartments), case-insensitively ordered. */
    @Query("""
        select e.department as department, count(e) as total,
            sum(case when e.status = com.ems.employee.entity.EmployeeStatus.ACTIVE then 1 else 0 end) as active,
            sum(case when e.status = com.ems.employee.entity.EmployeeStatus.ON_LEAVE then 1 else 0 end) as onLeave,
            sum(case when e.status = com.ems.employee.entity.EmployeeStatus.INACTIVE then 1 else 0 end) as inactive
        from Employee e group by e.department order by lower(e.department), e.department
        """)
    List<DepartmentHeadcount> departmentHeadcounts();
}

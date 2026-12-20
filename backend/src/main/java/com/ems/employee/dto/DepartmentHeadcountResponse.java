package com.ems.employee.dto;

/**
 * Employee counts for one stored department name, covering the whole organization regardless of directory filters.
 * total = active + onLeave + inactive.
 */
public record DepartmentHeadcountResponse(String department, long total, long active, long onLeave, long inactive) {}

package com.ems.employee.service;

import com.ems.employee.entity.Employee;

import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Formats employees as RFC 4180 CSV that spreadsheet applications can open without evaluating stored text. */
final class EmployeeDirectoryCsv {
    /** Spreadsheet applications treat cells starting with these (or their full-width forms) as formulas. */
    private static final Pattern FORMULA_START = Pattern.compile("^(?=[=+\\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20])");
    /** The byte order mark lets Excel recognize UTF-8 names. */
    private static final String BYTE_ORDER_MARK = "\uFEFF";

    private EmployeeDirectoryCsv() {}

    static String format(List<Employee> employees) {
        var header = Stream.of("Employee ID", "First name", "Last name", "Work email", "Department", "Job title", "Status");
        return BYTE_ORDER_MARK + row(header) + employees.stream().map(employee -> row(Stream.of(
            employee.getId().toString(), employee.getFirstName(), employee.getLastName(), employee.getEmail(),
            employee.getDepartment(), employee.getJobTitle(), employee.getStatus().name()))).collect(Collectors.joining());
    }

    private static String row(Stream<String> cells) {
        return cells.map(EmployeeDirectoryCsv::cell).collect(Collectors.joining(",", "", "\r\n"));
    }

    private static String cell(String value) {
        // A leading apostrophe makes spreadsheet applications show the value as text.
        return '"' + FORMULA_START.matcher(value).replaceFirst("'").replace("\"", "\"\"") + '"';
    }
}

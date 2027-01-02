package com.ems.equipment.controller;

import com.ems.equipment.dto.EquipmentIssueRequest;
import com.ems.equipment.dto.EquipmentResponse;
import com.ems.equipment.dto.EquipmentReturnRequest;
import com.ems.equipment.service.EquipmentService;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/employees/{employeeId}/equipment")
public class EquipmentController {
    private final EquipmentService service;
    public EquipmentController(EquipmentService service) { this.service = service; }
    @GetMapping
    public EquipmentResponse.Page list(@PathVariable Long employeeId, @RequestParam(defaultValue = "0") int page) {
        return service.list(employeeId, page);
    }
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public EquipmentResponse issue(@PathVariable Long employeeId, @Valid @RequestBody EquipmentIssueRequest request) {
        return service.issue(employeeId, request);
    }
    @PutMapping("/{equipmentId}/return")
    public EquipmentResponse recordReturn(@PathVariable Long employeeId, @PathVariable Long equipmentId,
            @Valid @RequestBody EquipmentReturnRequest request) {
        return service.recordReturn(employeeId, equipmentId, request);
    }
    @DeleteMapping("/{equipmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long employeeId, @PathVariable Long equipmentId) {
        service.delete(employeeId, equipmentId);
    }
}

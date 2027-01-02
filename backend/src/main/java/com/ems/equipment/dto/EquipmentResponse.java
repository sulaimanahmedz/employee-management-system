package com.ems.equipment.dto;

import com.ems.equipment.entity.Equipment;

import java.time.LocalDate;
import java.util.List;

public record EquipmentResponse(Long id, String name, String assetTag, LocalDate issuedOn, LocalDate returnedOn) {
    public record Page(List<EquipmentResponse> items, int page, int totalPages, long totalElements, long outstanding) {}
    public static EquipmentResponse from(Equipment equipment) {
        return new EquipmentResponse(equipment.getId(), equipment.getName(), equipment.getAssetTag(),
            equipment.getIssuedOn(), equipment.getReturnedOn());
    }
}

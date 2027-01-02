package com.ems.equipment.dto;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record EquipmentReturnRequest(@NotNull LocalDate returnedOn) {}

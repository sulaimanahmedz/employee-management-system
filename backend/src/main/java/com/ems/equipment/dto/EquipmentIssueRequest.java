package com.ems.equipment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record EquipmentIssueRequest(
    @NotBlank @Size(max = 100) String name,
    // ASCII only, so that ignoring letter case can never change the length of a stored tag.
    @NotNull @Size(max = 50) @Pattern(regexp = " *[A-Za-z0-9][A-Za-z0-9 ._/#-]*",
        message = "must start with a letter or digit and contain only letters, digits, spaces and . _ / # -") String assetTag,
    @NotNull LocalDate issuedOn
) {}

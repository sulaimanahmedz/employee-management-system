package com.ems.emergencycontact.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record EmergencyContactRequest(
    @NotBlank @Size(max = 150) String name,
    @NotBlank @Size(max = 50) String relationship,
    // An optional leading +, then 5 to 15 digits with common separators between them.
    @NotNull @Size(max = 30) @Pattern(regexp = "(?: *\\+)?(?:[ ().-]*[0-9]){5,15}[ ().-]*",
        message = "must contain 5 to 15 digits and only spaces, +, -, . or parentheses") String phone
) {}

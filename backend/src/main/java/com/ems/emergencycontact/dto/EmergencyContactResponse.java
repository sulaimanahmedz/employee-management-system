package com.ems.emergencycontact.dto;

import com.ems.emergencycontact.entity.EmergencyContact;

import java.util.List;

public record EmergencyContactResponse(Long id, String name, String relationship, String phone) {
    public record Listing(List<EmergencyContactResponse> items, int limit) {}
    public static EmergencyContactResponse from(EmergencyContact contact) {
        return new EmergencyContactResponse(contact.getId(), contact.getName(), contact.getRelationship(), contact.getPhone());
    }
}

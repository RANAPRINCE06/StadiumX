package com.stadiumx.users.api.dto;

public enum UserRole {
    FAN,
    STAFF,
    INCIDENT_RESPONDER,
    COMMAND_ADMIN;

    public String toAuthority() {
        return "ROLE_" + this.name();
    }
}

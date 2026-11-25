package com.stadiumx.common.exception;

public class ResourceNotFoundException extends StadiumXException {

    public ResourceNotFoundException(String resourceName, Object identifier) {
        super("RESOURCE_NOT_FOUND", String.format("%s with identifier '%s' was not found", resourceName, identifier));
    }
}

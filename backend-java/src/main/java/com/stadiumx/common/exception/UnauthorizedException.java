package com.stadiumx.common.exception;

public class UnauthorizedException extends StadiumXException {

    public UnauthorizedException(String message) {
        super("UNAUTHORIZED", message);
    }
}

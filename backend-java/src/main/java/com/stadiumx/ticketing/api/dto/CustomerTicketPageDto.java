package com.stadiumx.ticketing.api.dto;

import java.util.List;

public record CustomerTicketPageDto(
        List<CustomerTicketDto> items,
        int page,
        int size,
        long totalItems,
        int totalPages
) {
}

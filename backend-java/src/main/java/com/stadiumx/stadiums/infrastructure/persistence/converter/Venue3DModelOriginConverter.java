package com.stadiumx.stadiums.infrastructure.persistence.converter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.api.dto.Venue3DModelOriginDto;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class Venue3DModelOriginConverter implements AttributeConverter<Venue3DModelOriginDto, String> {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Venue3DModelOriginDto EMPTY =
            new Venue3DModelOriginDto(null, null, null, null, null, null);

    @Override
    public String convertToDatabaseColumn(Venue3DModelOriginDto attribute) {
        if (attribute == null) {
            return "{}";
        }
        try {
            return MAPPER.writeValueAsString(attribute);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Failed to serialize Venue3DModelOriginDto", ex);
        }
    }

    @Override
    public Venue3DModelOriginDto convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank() || "{}".equals(dbData.trim())) {
            return EMPTY;
        }
        try {
            JsonNode node = MAPPER.readTree(dbData);
            int guard = 0;
            while (node != null && node.isTextual() && guard < 10) {
                String text = node.asText();
                if (text == null || text.isBlank() || "{}".equals(text.trim()) || "null".equalsIgnoreCase(text.trim())) {
                    return EMPTY;
                }
                node = MAPPER.readTree(text);
                guard++;
            }
            if (node == null || node.isNull() || (node.isObject() && node.isEmpty())) {
                return EMPTY;
            }
            return MAPPER.treeToValue(node, Venue3DModelOriginDto.class);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Failed to deserialize Venue3DModelOriginDto from JSON: " + dbData, ex);
        }
    }
}

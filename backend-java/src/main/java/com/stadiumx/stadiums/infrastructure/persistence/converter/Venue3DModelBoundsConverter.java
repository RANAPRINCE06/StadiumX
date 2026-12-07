package com.stadiumx.stadiums.infrastructure.persistence.converter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.api.dto.Venue3DModelBoundsDto;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class Venue3DModelBoundsConverter implements AttributeConverter<Venue3DModelBoundsDto, String> {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Override
    public String convertToDatabaseColumn(Venue3DModelBoundsDto attribute) {
        if (attribute == null) {
            return null;
        }
        try {
            return MAPPER.writeValueAsString(attribute);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Failed to serialize Venue3DModelBoundsDto", ex);
        }
    }

    @Override
    public Venue3DModelBoundsDto convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank()) {
            return null;
        }
        try {
            JsonNode node = MAPPER.readTree(dbData);
            int guard = 0;
            while (node != null && node.isTextual() && guard < 10) {
                String text = node.asText();
                if (text == null || text.isBlank() || "null".equalsIgnoreCase(text.trim())) {
                    return null;
                }
                node = MAPPER.readTree(text);
                guard++;
            }
            if (node == null || node.isNull() || (node.isObject() && node.isEmpty())) {
                return null;
            }
            return MAPPER.treeToValue(node, Venue3DModelBoundsDto.class);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Failed to deserialize Venue3DModelBoundsDto from JSON: " + dbData, ex);
        }
    }
}

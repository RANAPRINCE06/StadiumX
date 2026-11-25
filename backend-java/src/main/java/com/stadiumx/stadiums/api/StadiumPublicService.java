package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.util.List;
import java.util.UUID;

public interface StadiumPublicService {

    StadiumDto getStadiumById(UUID id);

    StadiumDto getStadiumByCode(String code);

    List<StadiumDto> getAllStadiums();

    StadiumDto createStadium(CreateStadiumCommand cmd);

    List<StadiumLevelDto> getLevelsByStadiumId(UUID stadiumId);
}

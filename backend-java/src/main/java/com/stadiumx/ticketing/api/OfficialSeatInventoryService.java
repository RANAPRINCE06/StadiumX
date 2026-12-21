package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.OfficialSeatInventoryDto;
import com.stadiumx.ticketing.api.dto.RegisterOfficialSeatCommand;
import java.util.List;
import java.util.UUID;

public interface OfficialSeatInventoryService {

    List<OfficialSeatInventoryDto> getPublishedSeatsForStadium(UUID stadiumId, String eventId);

    List<OfficialSeatInventoryDto> getAllSeatsForOperator(UUID stadiumId, String eventId);

    boolean existsByStadiumAndSeatCode(UUID stadiumId, String officialSeatCode);

    List<UUID> registerPendingSeatsFromOnboarding(
            UUID stadiumId,
            String submittedBy,
            List<RegisterOfficialSeatCommand> seats
    );

    default List<UUID> registerSeatsWithInitialProvenance(
            UUID stadiumId,
            String submittedBy,
            String provenanceStatus,
            List<RegisterOfficialSeatCommand> seats
    ) {
        return registerPendingSeatsFromOnboarding(stadiumId, submittedBy, seats);
    }

    void transitionSeatsProvenance(List<UUID> seatIds, String targetProvenance, String actor);

    OfficialSeatInventoryDto transitionSeatDecision(
            UUID stadiumId,
            UUID seatId,
            String targetProvenance,
            String rejectionReason,
            String actor
    );

    List<OfficialSeatInventoryDto> getPublishedSeatsForSection(UUID stadiumId, String sectionCode);

    long countPublishedSeats(UUID stadiumId);

    long countUnpublishedSeats(UUID stadiumId);
}

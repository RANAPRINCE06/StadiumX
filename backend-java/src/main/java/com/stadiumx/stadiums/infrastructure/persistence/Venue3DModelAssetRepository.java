package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.Venue3DModelAssetEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface Venue3DModelAssetRepository extends JpaRepository<Venue3DModelAssetEntity, UUID> {

    Optional<Venue3DModelAssetEntity> findByIdAndManifestIdAndStadiumId(UUID id, UUID manifestId, UUID stadiumId);

    List<Venue3DModelAssetEntity> findByManifestIdOrderByCreatedAtDesc(UUID manifestId);
}

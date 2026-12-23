package com.stadiumx.incidents.api;

import com.stadiumx.incidents.api.dto.OperationsDtos.ActivateEmergencyRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.AssignAlertRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.AssignIncidentRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.CreateOperationalTaskRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.CrowdAwareRouteRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.CrowdAwareRouteResponse;
import com.stadiumx.incidents.api.dto.OperationsDtos.CrowdMeasurementDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.EmergencyEventDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.GateOperationalStatusDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.IncidentDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationalAlertDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationalEventHistoryDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationalTaskDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.OperationsOverviewDto;
import com.stadiumx.incidents.api.dto.OperationsDtos.RecordCrowdMeasurementRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.ReportIncidentRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.ResolveEmergencyRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.SimulateCrowdRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpdateGateStatusRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpdateIncidentStatusRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpdateTaskStatusRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.UpsertZoneCapacityRequest;
import com.stadiumx.incidents.api.dto.OperationsDtos.ZoneCapacityDto;
import java.util.List;
import java.util.UUID;

public interface OperationsPublicService {

    OperationsOverviewDto getOverview(String actorUid, UUID stadiumId);

    ZoneCapacityDto upsertZoneCapacity(String actorUid, UUID stadiumId, UpsertZoneCapacityRequest request);

    List<ZoneCapacityDto> getZones(UUID stadiumId);

    CrowdMeasurementDto recordCrowdMeasurement(String actorUid, UUID stadiumId, RecordCrowdMeasurementRequest request);

    List<CrowdMeasurementDto> simulateCrowdSnapshot(String actorUid, UUID stadiumId, SimulateCrowdRequest request);

    List<CrowdMeasurementDto> getCrowdHistory(UUID stadiumId, String zoneCode);

    GateOperationalStatusDto updateGateStatus(String actorUid, UUID stadiumId, UpdateGateStatusRequest request);

    List<GateOperationalStatusDto> getGateStatuses(UUID stadiumId);

    IncidentDto reportIncident(String actorUid, UUID stadiumId, ReportIncidentRequest request);

    List<IncidentDto> getIncidents(UUID stadiumId);

    IncidentDto assignIncident(String actorUid, UUID stadiumId, UUID incidentId, AssignIncidentRequest request);

    IncidentDto updateIncidentStatus(String actorUid, UUID stadiumId, UUID incidentId, UpdateIncidentStatusRequest request);

    EmergencyEventDto activateEmergency(String actorUid, UUID stadiumId, ActivateEmergencyRequest request);

    List<EmergencyEventDto> getEmergencies(UUID stadiumId);

    EmergencyEventDto resolveEmergency(String actorUid, UUID stadiumId, UUID emergencyId, ResolveEmergencyRequest request);

    OperationalTaskDto createTask(String actorUid, UUID stadiumId, CreateOperationalTaskRequest request);

    List<OperationalTaskDto> getTasks(UUID stadiumId);

    OperationalTaskDto updateTaskStatus(String actorUid, UUID stadiumId, UUID taskId, UpdateTaskStatusRequest request);

    List<OperationalAlertDto> getAlerts(UUID stadiumId);

    OperationalAlertDto acknowledgeAlert(String actorUid, UUID stadiumId, UUID alertId);

    OperationalAlertDto assignAlert(String actorUid, UUID stadiumId, UUID alertId, AssignAlertRequest request);

    OperationalAlertDto resolveAlert(String actorUid, UUID stadiumId, UUID alertId);

    List<OperationalEventHistoryDto> getTimeline(UUID stadiumId);

    CrowdAwareRouteResponse calculateCrowdAwareRoute(String actorUid, UUID stadiumId, CrowdAwareRouteRequest request);
}

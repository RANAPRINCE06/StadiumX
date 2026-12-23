package com.stadiumx.incidents.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.incidents.api.OperationsPublicService;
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
import com.stadiumx.incidents.internal.OperationsRealtimeBroadcaster;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/operations/stadiums/{stadiumId}")
@PreAuthorize("hasAnyRole('STAFF', 'INCIDENT_RESPONDER', 'COMMAND_ADMIN')")
@Tag(name = "Matchday Operations & Crowd Safety", description = "Phase 8 Operations Center, crowd monitoring, dynamic routing, incidents, emergencies, staff tasks, alerts, and SSE events")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class OperationsController {

    private final OperationsPublicService operationsService;
    private final OperationsRealtimeBroadcaster broadcaster;

    public OperationsController(
            OperationsPublicService operationsService,
            OperationsRealtimeBroadcaster broadcaster
    ) {
        this.operationsService = operationsService;
        this.broadcaster = broadcaster;
    }

    @GetMapping("/overview")
    @Operation(summary = "Consolidated operations center overview with explicit data-origin provenance")
    public ResponseEntity<ApiResponse<OperationsOverviewDto>> getOverview(
            Principal principal, @PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getOverview(principal.getName(), stadiumId)));
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Authenticated SSE stream for real-time crowd, gate, incident, alert, and emergency updates")
    public SseEmitter streamOperations(@PathVariable UUID stadiumId) {
        return broadcaster.subscribe(stadiumId);
    }

    @GetMapping("/zones")
    public ResponseEntity<ApiResponse<List<ZoneCapacityDto>>> getZones(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getZones(stadiumId)));
    }

    @PutMapping("/zones")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    public ResponseEntity<ApiResponse<ZoneCapacityDto>> upsertZone(
            Principal principal, @PathVariable UUID stadiumId, @Valid @RequestBody UpsertZoneCapacityRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.upsertZoneCapacity(principal.getName(), stadiumId, request)));
    }

    @GetMapping("/crowd/history")
    public ResponseEntity<ApiResponse<List<CrowdMeasurementDto>>> getCrowdHistory(
            @PathVariable UUID stadiumId, @RequestParam(required = false) String zoneCode) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getCrowdHistory(stadiumId, zoneCode)));
    }

    @PostMapping("/crowd/measurements")
    public ResponseEntity<ApiResponse<CrowdMeasurementDto>> recordCrowd(
            Principal principal, @PathVariable UUID stadiumId, @Valid @RequestBody RecordCrowdMeasurementRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.recordCrowdMeasurement(principal.getName(), stadiumId, request)));
    }

    @PostMapping("/crowd/simulate")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    public ResponseEntity<ApiResponse<List<CrowdMeasurementDto>>> simulateCrowd(
            Principal principal, @PathVariable UUID stadiumId, @RequestBody(required = false) SimulateCrowdRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.simulateCrowdSnapshot(principal.getName(), stadiumId, request)));
    }

    @GetMapping("/gates")
    public ResponseEntity<ApiResponse<List<GateOperationalStatusDto>>> getGateStatuses(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getGateStatuses(stadiumId)));
    }

    @PutMapping("/gates")
    public ResponseEntity<ApiResponse<GateOperationalStatusDto>> updateGateStatus(
            Principal principal, @PathVariable UUID stadiumId, @Valid @RequestBody UpdateGateStatusRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.updateGateStatus(principal.getName(), stadiumId, request)));
    }

    @GetMapping("/incidents")
    public ResponseEntity<ApiResponse<List<IncidentDto>>> getIncidents(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getIncidents(stadiumId)));
    }

    @PostMapping("/incidents")
    public ResponseEntity<ApiResponse<IncidentDto>> reportIncident(
            Principal principal, @PathVariable UUID stadiumId, @Valid @RequestBody ReportIncidentRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.reportIncident(principal.getName(), stadiumId, request)));
    }

    @PostMapping("/incidents/{incidentId}/assign")
    public ResponseEntity<ApiResponse<IncidentDto>> assignIncident(
            Principal principal, @PathVariable UUID stadiumId, @PathVariable UUID incidentId,
            @Valid @RequestBody AssignIncidentRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.assignIncident(principal.getName(), stadiumId, incidentId, request)));
    }

    @PostMapping("/incidents/{incidentId}/status")
    public ResponseEntity<ApiResponse<IncidentDto>> updateIncidentStatus(
            Principal principal, @PathVariable UUID stadiumId, @PathVariable UUID incidentId,
            @Valid @RequestBody UpdateIncidentStatusRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.updateIncidentStatus(principal.getName(), stadiumId, incidentId, request)));
    }

    @GetMapping("/emergencies")
    public ResponseEntity<ApiResponse<List<EmergencyEventDto>>> getEmergencies(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getEmergencies(stadiumId)));
    }

    @PostMapping("/emergencies")
    @PreAuthorize("hasAnyRole('INCIDENT_RESPONDER', 'COMMAND_ADMIN')")
    public ResponseEntity<ApiResponse<EmergencyEventDto>> activateEmergency(
            Principal principal, @PathVariable UUID stadiumId, @Valid @RequestBody ActivateEmergencyRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.activateEmergency(principal.getName(), stadiumId, request)));
    }

    @PostMapping("/emergencies/{emergencyId}/resolve")
    @PreAuthorize("hasAnyRole('INCIDENT_RESPONDER', 'COMMAND_ADMIN')")
    public ResponseEntity<ApiResponse<EmergencyEventDto>> resolveEmergency(
            Principal principal, @PathVariable UUID stadiumId, @PathVariable UUID emergencyId,
            @Valid @RequestBody ResolveEmergencyRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.resolveEmergency(principal.getName(), stadiumId, emergencyId, request)));
    }

    @GetMapping("/tasks")
    public ResponseEntity<ApiResponse<List<OperationalTaskDto>>> getTasks(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getTasks(stadiumId)));
    }

    @PostMapping("/tasks")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    public ResponseEntity<ApiResponse<OperationalTaskDto>> createTask(
            Principal principal, @PathVariable UUID stadiumId, @Valid @RequestBody CreateOperationalTaskRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.createTask(principal.getName(), stadiumId, request)));
    }

    @PostMapping("/tasks/{taskId}/status")
    public ResponseEntity<ApiResponse<OperationalTaskDto>> updateTaskStatus(
            Principal principal, @PathVariable UUID stadiumId, @PathVariable UUID taskId,
            @Valid @RequestBody UpdateTaskStatusRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.updateTaskStatus(principal.getName(), stadiumId, taskId, request)));
    }

    @GetMapping("/alerts")
    public ResponseEntity<ApiResponse<List<OperationalAlertDto>>> getAlerts(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getAlerts(stadiumId)));
    }

    @PostMapping("/alerts/{alertId}/acknowledge")
    public ResponseEntity<ApiResponse<OperationalAlertDto>> acknowledgeAlert(
            Principal principal, @PathVariable UUID stadiumId, @PathVariable UUID alertId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.acknowledgeAlert(principal.getName(), stadiumId, alertId)));
    }

    @PostMapping("/alerts/{alertId}/assign")
    public ResponseEntity<ApiResponse<OperationalAlertDto>> assignAlert(
            Principal principal, @PathVariable UUID stadiumId, @PathVariable UUID alertId,
            @Valid @RequestBody AssignAlertRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.assignAlert(principal.getName(), stadiumId, alertId, request)));
    }

    @PostMapping("/alerts/{alertId}/resolve")
    public ResponseEntity<ApiResponse<OperationalAlertDto>> resolveAlert(
            Principal principal, @PathVariable UUID stadiumId, @PathVariable UUID alertId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.resolveAlert(principal.getName(), stadiumId, alertId)));
    }

    @GetMapping("/timeline")
    public ResponseEntity<ApiResponse<List<OperationalEventHistoryDto>>> getTimeline(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.getTimeline(stadiumId)));
    }

    @PostMapping("/navigation/crowd-route")
    public ResponseEntity<ApiResponse<CrowdAwareRouteResponse>> calculateCrowdAwareRoute(
            Principal principal, @PathVariable UUID stadiumId, @Valid @RequestBody CrowdAwareRouteRequest request) {
        return ResponseEntity.ok(ApiResponse.success(operationsService.calculateCrowdAwareRoute(principal.getName(), stadiumId, request)));
    }
}

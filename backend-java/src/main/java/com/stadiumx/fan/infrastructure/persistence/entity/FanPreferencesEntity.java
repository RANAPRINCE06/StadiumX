package com.stadiumx.fan.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "fan_preferences")
public class FanPreferencesEntity extends BaseEntity {

    @Column(name = "user_id", nullable = false, unique = true)
    private UUID userId;

    @Column(name = "wheelchair_accessible_routing", nullable = false)
    private boolean wheelchairAccessibleRouting = false;

    @Column(name = "reduced_walking_preference", nullable = false)
    private boolean reducedWalkingPreference = false;

    @Column(name = "preferred_language", nullable = false, length = 16)
    private String preferredLanguage = "en";

    @Column(name = "food_preferences_json", nullable = false, columnDefinition = "TEXT")
    private String foodPreferencesJson = "[]";

    @Column(name = "facility_preferences_json", nullable = false, columnDefinition = "TEXT")
    private String facilityPreferencesJson = "[]";

    @Column(name = "arrival_lead_minutes", nullable = false)
    private int arrivalLeadMinutes = 90;

    @Column(name = "checklist_reminders_enabled", nullable = false)
    private boolean checklistRemindersEnabled = true;

    @Column(name = "in_app_notifications_enabled", nullable = false)
    private boolean inAppNotificationsEnabled = true;

    @Column(name = "matchday_reminders_enabled", nullable = false)
    private boolean matchdayRemindersEnabled = true;

    @Column(name = "group_updates_enabled", nullable = false)
    private boolean groupUpdatesEnabled = true;

    @Column(name = "ticket_updates_enabled", nullable = false)
    private boolean ticketUpdatesEnabled = true;

    @Column(name = "gate_facility_alerts_enabled", nullable = false)
    private boolean gateFacilityAlertsEnabled = true;

    @Column(name = "announcements_enabled", nullable = false)
    private boolean announcementsEnabled = true;

    @Column(name = "email_notifications_enabled", nullable = false)
    private boolean emailNotificationsEnabled = false;

    @Column(name = "sms_notifications_enabled", nullable = false)
    private boolean smsNotificationsEnabled = false;

    @Column(name = "push_notifications_enabled", nullable = false)
    private boolean pushNotificationsEnabled = false;

    @Column(name = "consent_personalization", nullable = false)
    private boolean consentPersonalization = true;

    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public boolean isWheelchairAccessibleRouting() { return wheelchairAccessibleRouting; }
    public void setWheelchairAccessibleRouting(boolean v) { this.wheelchairAccessibleRouting = v; }
    public boolean isReducedWalkingPreference() { return reducedWalkingPreference; }
    public void setReducedWalkingPreference(boolean v) { this.reducedWalkingPreference = v; }
    public String getPreferredLanguage() { return preferredLanguage; }
    public void setPreferredLanguage(String v) { this.preferredLanguage = v; }
    public String getFoodPreferencesJson() { return foodPreferencesJson; }
    public void setFoodPreferencesJson(String v) { this.foodPreferencesJson = v; }
    public String getFacilityPreferencesJson() { return facilityPreferencesJson; }
    public void setFacilityPreferencesJson(String v) { this.facilityPreferencesJson = v; }
    public int getArrivalLeadMinutes() { return arrivalLeadMinutes; }
    public void setArrivalLeadMinutes(int v) { this.arrivalLeadMinutes = v; }
    public boolean isChecklistRemindersEnabled() { return checklistRemindersEnabled; }
    public void setChecklistRemindersEnabled(boolean v) { this.checklistRemindersEnabled = v; }
    public boolean isInAppNotificationsEnabled() { return inAppNotificationsEnabled; }
    public void setInAppNotificationsEnabled(boolean v) { this.inAppNotificationsEnabled = v; }
    public boolean isMatchdayRemindersEnabled() { return matchdayRemindersEnabled; }
    public void setMatchdayRemindersEnabled(boolean v) { this.matchdayRemindersEnabled = v; }
    public boolean isGroupUpdatesEnabled() { return groupUpdatesEnabled; }
    public void setGroupUpdatesEnabled(boolean v) { this.groupUpdatesEnabled = v; }
    public boolean isTicketUpdatesEnabled() { return ticketUpdatesEnabled; }
    public void setTicketUpdatesEnabled(boolean v) { this.ticketUpdatesEnabled = v; }
    public boolean isGateFacilityAlertsEnabled() { return gateFacilityAlertsEnabled; }
    public void setGateFacilityAlertsEnabled(boolean v) { this.gateFacilityAlertsEnabled = v; }
    public boolean isAnnouncementsEnabled() { return announcementsEnabled; }
    public void setAnnouncementsEnabled(boolean v) { this.announcementsEnabled = v; }
    public boolean isEmailNotificationsEnabled() { return emailNotificationsEnabled; }
    public void setEmailNotificationsEnabled(boolean v) { this.emailNotificationsEnabled = v; }
    public boolean isSmsNotificationsEnabled() { return smsNotificationsEnabled; }
    public void setSmsNotificationsEnabled(boolean v) { this.smsNotificationsEnabled = v; }
    public boolean isPushNotificationsEnabled() { return pushNotificationsEnabled; }
    public void setPushNotificationsEnabled(boolean v) { this.pushNotificationsEnabled = v; }
    public boolean isConsentPersonalization() { return consentPersonalization; }
    public void setConsentPersonalization(boolean v) { this.consentPersonalization = v; }
}

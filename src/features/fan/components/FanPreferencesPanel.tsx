import { useEffect, useState } from 'react';
import { Accessibility, Save } from 'lucide-react';
import type { FanPreferencesDto } from '../fanTypes';
import {
  Button,
  FormField,
  SectionHeader,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';

const FACILITY_PREF_OPTIONS = [
  'FOOD_BEVERAGE',
  'RESTROOMS',
  'DRINKING_WATER',
  'MEDICAL',
  'ACCESSIBILITY',
  'MERCHANDISE',
  'PARKING',
] as const;

interface FanPreferencesPanelProps {
  preferences: FanPreferencesDto;
  onSave: (payload: {
    wheelchairAccessibleRouting: boolean;
    reducedWalkingPreference: boolean;
    preferredLanguage: string;
    foodPreferences: string[];
    facilityPreferences: string[];
    arrivalLeadMinutes: number;
    checklistRemindersEnabled: boolean;
    inAppNotificationsEnabled: boolean;
    matchdayRemindersEnabled: boolean;
    groupUpdatesEnabled: boolean;
    ticketUpdatesEnabled: boolean;
    gateFacilityAlertsEnabled: boolean;
    announcementsEnabled: boolean;
    consentPersonalization: boolean;
  }) => Promise<unknown>;
}

export function FanPreferencesPanel({ preferences, onSave }: FanPreferencesPanelProps) {
  const [form, setForm] = useState(preferences);
  const [foodInput, setFoodInput] = useState(preferences.foodPreferences.join(', '));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setForm(preferences);
    setFoodInput(preferences.foodPreferences.join(', '));
  }, [preferences]);

  const toggleFacilityPref = (cat: string) => {
    setForm((prev) => ({
      ...prev,
      facilityPreferences: prev.facilityPreferences.includes(cat)
        ? prev.facilityPreferences.filter((c) => c !== cat)
        : [...prev.facilityPreferences, cat],
    }));
  };

  return (
    <div className="space-y-4">
      <StatusBanner
        tone="info"
        title="Explicit Opt-In Preferences Only"
        message="StadiumX never infers accessibility requirements or personal preferences automatically. You control every setting below."
      />

      {feedback && <StatusBanner tone="success" title="Preferences" message={feedback} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SurfaceCard padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="Accessibility & Language"
            title="Mobility & Planning"
            actions={<Accessibility className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
          />

          <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={form.wheelchairAccessibleRouting}
              onChange={(e) => setForm((p) => ({ ...p, wheelchairAccessibleRouting: e.target.checked }))}
              className="accent-[#10B981]"
            />
            Prefer wheelchair-accessible &amp; step-free routing
          </label>

          <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={form.reducedWalkingPreference}
              onChange={(e) => setForm((p) => ({ ...p, reducedWalkingPreference: e.target.checked }))}
              className="accent-[#10B981]"
            />
            Reduced walking distance preference
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="pref-lang" label="Preferred Language">
              <select
                id="pref-lang"
                value={form.preferredLanguage}
                onChange={(e) => setForm((p) => ({ ...p, preferredLanguage: e.target.value }))}
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
              >
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="gu">Gujarati (gu)</option>
              </select>
            </FormField>

            <FormField id="pref-lead" label="Arrival Lead Time (min)">
              <input
                id="pref-lead"
                type="number"
                min={15}
                max={360}
                value={form.arrivalLeadMinutes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, arrivalLeadMinutes: Math.max(15, Math.min(360, Number(e.target.value) || 90)) }))
                }
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
              />
            </FormField>
          </div>

          <FormField id="pref-food" label="Food Preferences (comma-separated)">
            <input
              id="pref-food"
              value={foodInput}
              onChange={(e) => setFoodInput(e.target.value)}
              placeholder="e.g., Vegetarian, Jain, Hydration"
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
            />
          </FormField>

          <div className="space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
              Preferred Facility Categories
            </span>
            <div className="flex flex-wrap gap-1.5">
              {FACILITY_PREF_OPTIONS.map((cat) => {
                const active = form.facilityPreferences.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFacilityPref(cat)}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[10px] cursor-pointer ${
                      active
                        ? 'border-[#10B981] bg-[#10B981]/20 text-[#A7F3D0]'
                        : 'border-white/[0.12] text-text-secondary'
                    }`}
                  >
                    {cat.replace(/_/g, ' ')}
                  </button>
                );
              })}
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard padding="md" className="space-y-4">
          <SectionHeader eyebrow="Consent & Alerts" title="Notifications & Privacy" />

          <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={form.consentPersonalization}
              onChange={(e) => setForm((p) => ({ ...p, consentPersonalization: e.target.checked }))}
              className="accent-[#10B981]"
            />
            Allow rule-based matchday personalization
          </label>

          <div className="space-y-2 border-t border-white/[0.08] pt-3 text-xs">
            {(
              [
                ['inAppNotificationsEnabled', 'In-app notification center'],
                ['matchdayRemindersEnabled', 'Matchday reminders'],
                ['groupUpdatesEnabled', 'Group & meeting-point updates'],
                ['ticketUpdatesEnabled', 'Ticket wallet updates'],
                ['gateFacilityAlertsEnabled', 'Gate & facility change alerts'],
                ['announcementsEnabled', 'Official stadium announcements'],
                ['checklistRemindersEnabled', 'Checklist prompts'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form[key])}
                  onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.checked }))}
                  className="accent-[#10B981]"
                />
                {label}
              </label>
            ))}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary font-mono uppercase">External Channels</span>
              <StatusBadge tone="neutral">Not Configured</StatusBadge>
            </div>
            <p className="text-text-secondary">
              SMS, Email, and FCM Push delivery are disabled because no external provider credentials are verified in this environment.
            </p>
          </div>
        </SurfaceCard>
      </div>

      <Button
        variant="primary"
        loading={saving}
        leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
        onClick={() => {
          setSaving(true);
          setFeedback(null);
          void onSave({
            wheelchairAccessibleRouting: form.wheelchairAccessibleRouting,
            reducedWalkingPreference: form.reducedWalkingPreference,
            preferredLanguage: form.preferredLanguage,
            foodPreferences: foodInput
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            facilityPreferences: form.facilityPreferences,
            arrivalLeadMinutes: form.arrivalLeadMinutes,
            checklistRemindersEnabled: form.checklistRemindersEnabled,
            inAppNotificationsEnabled: form.inAppNotificationsEnabled,
            matchdayRemindersEnabled: form.matchdayRemindersEnabled,
            groupUpdatesEnabled: form.groupUpdatesEnabled,
            ticketUpdatesEnabled: form.ticketUpdatesEnabled,
            gateFacilityAlertsEnabled: form.gateFacilityAlertsEnabled,
            announcementsEnabled: form.announcementsEnabled,
            consentPersonalization: form.consentPersonalization,
          })
            .then(() => setFeedback('Fan preferences saved cleanly.'))
            .catch((e: Error) => setFeedback(e.message))
            .finally(() => setSaving(false));
        }}
      >
        Save Preferences
      </Button>
    </div>
  );
}

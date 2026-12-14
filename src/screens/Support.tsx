import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Info,
  LifeBuoy,
  Mail,
  MapPin,
  Phone,
  Send,
  UserCircle2,
} from 'lucide-react';
import {
  Button,
  DataList,
  FormField,
  PageHeader,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';

export default function Support() {
  const user = useAppStore((state) => state.user);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Ticketing & QR');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'success'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setStatus('sending');
    timerRef.current = setTimeout(() => {
      setStatus('success');
      setSubject('');
      setMessage('');
    }, 600);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Matchday Companion • Support Desk"
        title="Support & Engineering Desk"
        description="Get matchday assistance for 3D stadium viewing, ticket passes, gate routing, or food orders, and inspect your active session status."
        badge={
          <StatusBadge tone="warning" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
            Local Form Preview (No Helpdesk Backend Endpoint)
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('nav')}
              leftIcon={<Compass className="w-4 h-4 text-[#16C784]" aria-hidden="true" />}
            >
              Indoor Navigation
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('profile')}
              leftIcon={<UserCircle2 className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
            >
              View Session Diagnostics
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SurfaceCard tone="default" padding="lg" className="lg:col-span-7">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex items-center gap-2.5 pb-2 border-b border-[rgba(130,144,168,0.16)]">
              <LifeBuoy className="w-5 h-5 text-[#00D9FF]" aria-hidden="true" />
              <h2 className="font-headline font-bold text-lg text-text-primary">
                Submit Venue or App Feedback
              </h2>
            </div>

            <FormField id="support-category" label="Issue Category">
              <select
                id="support-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-[#00D9FF]"
              >
                <option value="Ticketing & QR">Ticketing &amp; QR Entry</option>
                <option value="Indoor Wayfinding">Indoor Wayfinding &amp; Gates</option>
                <option value="Digital Canteen">Digital Canteen Orders</option>
                <option value="3D Digital Twin">3D Digital Twin Viewer</option>
              </select>
            </FormField>

            <FormField id="support-subject" label="Subject">
              <input
                id="support-subject"
                type="text"
                required
                placeholder="Brief summary of the venue or app issue..."
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (status === 'success') setStatus('idle');
                }}
                className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/75 focus:outline-none focus:border-[#00D9FF]"
              />
            </FormField>

            <FormField id="support-message" label="Details">
              <textarea
                id="support-message"
                required
                rows={5}
                placeholder="Describe stadium, level, gate, or error message observed..."
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (status === 'success') setStatus('idle');
                }}
                className="w-full rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] p-3.5 text-sm text-text-primary placeholder:text-text-secondary/75 focus:outline-none focus:border-[#00D9FF] resize-none"
              />
            </FormField>

            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              loading={status === 'sending'}
              leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
            >
              {status === 'sending' ? 'Recording Preview...' : 'Record Support Preview'}
            </Button>

            {status === 'success' && (
              <div
                role="status"
                className="rounded-xl border border-[#16C784]/40 bg-[#16C784]/12 p-3.5 flex items-center gap-2.5 text-xs text-[#D6FAEC]"
              >
                <CheckCircle2 className="w-4 h-4 text-[#16C784] shrink-0" aria-hidden="true" />
                <span>
                  Preview form submission acknowledged locally for {user?.email || 'current user'} (no live helpdesk ticket endpoint configured).
                </span>
              </div>
            )}
          </form>
        </SurfaceCard>

        <aside className="lg:col-span-5 space-y-6">
          <SurfaceCard tone="secondary" padding="md" className="space-y-5">
            <h2 className="font-headline font-bold text-lg text-text-primary">
              Session Context Snapshot
            </h2>
            <DataList
              columns={1}
              items={[
                {
                  id: 'acct',
                  label: 'Signed-In Account',
                  value: user?.email || 'Unavailable',
                },
                {
                  id: 'sync',
                  label: 'Spring /users/me Sync',
                  value: (
                    <span className="font-mono uppercase text-[#00D9FF]">
                      {backendSyncStatus}
                    </span>
                  ),
                },
              ]}
            />

            <div className="space-y-3 pt-2 border-t border-[rgba(130,144,168,0.16)] text-xs text-text-secondary">
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-[#00D9FF] shrink-0" aria-hidden="true" />
                <span>StadiumX Venue Operations Desk</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-[#00D9FF] shrink-0" aria-hidden="true" />
                <span>Concourse Ops Extension (Sample)</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-[#00D9FF] shrink-0" aria-hidden="true" />
                <span>support@stadiumx.example</span>
              </div>
            </div>
          </SurfaceCard>
        </aside>
      </div>
    </div>
  );
}

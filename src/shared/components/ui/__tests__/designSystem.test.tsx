import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  Button,
  DataList,
  DialogPanel,
  DropdownMenu,
  EmptyState,
  ErrorState,
  FilterPillGroup,
  FormField,
  IconButton,
  PageHeader,
  SearchField,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
  Tabs,
  ToastStack,
  Tooltip,
} from '../index';

describe('StadiumX Phase 1 Design System Primitives', () => {
  it('renders Button and IconButton variants with accessible attributes', () => {
    const html = renderToStaticMarkup(
      <div>
        <Button variant="primary">Enter 3D Stadium</Button>
        <Button variant="secondary" loading>
          Syncing
        </Button>
        <Button variant="danger" disabled>
          Revoke
        </Button>
        <IconButton aria-label="Open settings" variant="ghost">
          <span>S</span>
        </IconButton>
      </div>,
    );

    expect(html).toContain('Enter 3D Stadium');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-label="Open settings"');
  });

  it('renders SurfaceCard, PageHeader with breadcrumbs, and SectionHeader', () => {
    const html = renderToStaticMarkup(
      <SurfaceCard tone="elevated">
        <PageHeader
          eyebrow="3D Digital Twin"
          title="Narendra Modi Stadium"
          description="Explore bowl architecture and spectator sightlines."
          breadcrumbs={[
            { label: 'StadiumX', onClick: vi.fn() },
            { label: 'NMS-AHM' },
          ]}
          badge={<StatusBadge tone="warning">ESTIMATED</StatusBadge>}
        />
        <SectionHeader
          title="Stands & Gates"
          subtitle="Verified structural summary"
        />
      </SurfaceCard>,
    );

    expect(html).toContain('3D Digital Twin');
    expect(html).toContain('Narendra Modi Stadium');
    expect(html).toContain('aria-label="Breadcrumb"');
    expect(html).toContain('ESTIMATED');
    expect(html).toContain('Stands &amp; Gates');
  });

  it('renders Tabs, SearchField, FilterPillGroup, DropdownMenu, and StatusBanner', () => {
    const html = renderToStaticMarkup(
      <div>
        <Tabs
          value="3d"
          onChange={vi.fn()}
          options={[
            { id: '3d', label: '3D Twin', count: 1 },
            { id: '2d', label: '2D Blueprint' },
          ]}
        />
        <SearchField value="NMS" onChange={vi.fn()} placeholder="Find stadium" />
        <FilterPillGroup
          value="all"
          onChange={vi.fn()}
          options={[
            { id: 'all', label: 'All Tiers' },
            { id: 'upper', label: 'Upper Bowl' },
          ]}
        />
        <DropdownMenu
          triggerLabel="Menu"
          items={[{ id: 'profile', label: 'Profile', onSelect: vi.fn() }]}
        />
        <StatusBanner
          tone="warning"
          title="Reference Geometry"
          message="Approximate visual model only."
        />
        <Tooltip content="Preview sightline">
          <span>Eye View</span>
        </Tooltip>
      </div>,
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('aria-label="Clear search"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('Reference Geometry');
    expect(html).toContain('Eye View');
  });

  it('renders DialogPanel, ToastStack, SkeletonBlock, EmptyState, ErrorState, DataList, and FormField', () => {
    const closedDialog = renderToStaticMarkup(
      <DialogPanel open={false} onClose={vi.fn()} title="Hidden">
        <p>Body</p>
      </DialogPanel>,
    );
    expect(closedDialog).toBe('');

    const html = renderToStaticMarkup(
      <div>
        <DialogPanel
          open
          onClose={vi.fn()}
          title="Confirm Seat Selection"
          description="Reference preview only."
        >
          <FormField id="gate-input" label="Preferred Gate" hint="Optional">
            <input id="gate-input" defaultValue="Gate 1" />
          </FormField>
        </DialogPanel>
        <ToastStack
          onDismiss={vi.fn()}
          toasts={[
            {
              id: 't1',
              title: 'Session Active',
              message: 'Connected cleanly.',
              type: 'success',
            },
          ]}
        />
        <SkeletonBlock rows={2} />
        <EmptyState
          title="No Upcoming Matches"
          description="Check back when official match schedules are published."
        />
        <ErrorState
          title="Catalog Offline"
          message="Backend unavailable."
          onRetry={vi.fn()}
        />
        <DataList
          items={[
            { id: 'city', label: 'City', value: 'Ahmedabad' },
            { id: 'code', label: 'Code', value: 'NMS-AHM' },
          ]}
        />
      </div>,
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Preferred Gate');
    expect(html).toContain('Session Active');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('No Upcoming Matches');
    expect(html).toContain('Catalog Offline');
    expect(html).toContain('Try Again');
    expect(html).toContain('Ahmedabad');
  });
});

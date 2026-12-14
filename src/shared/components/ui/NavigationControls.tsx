import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface TabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export interface TabsProps<T extends string = string> {
  options: readonly TabOption<T>[];
  value: T;
  onChange: (nextValue: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Accessible ARIA tablist with horizontal scrolling support on narrow mobile screens.
 */
export function Tabs<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'View options',
  className,
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.18)] p-1',
        className,
      )}
    >
      {options.map((tab) => {
        const isSelected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer',
              isSelected
                ? 'bg-surface-elevated text-text-primary shadow-sm border border-[#00D9FF]/30'
                : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.04] border border-transparent',
            )}
          >
            {tab.icon && <span className="shrink-0 inline-flex">{tab.icon}</span>}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 font-mono text-[11px]',
                  isSelected
                    ? 'bg-[#00D9FF]/15 text-[#00D9FF]'
                    : 'bg-white/[0.06] text-text-secondary',
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface SearchFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  label?: string;
  id?: string;
  onSubmit?: () => void;
  className?: string;
}

/**
 * Accessible search input with instant clear control and consistent StadiumX surface styling.
 */
export function SearchField({
  value,
  onChange,
  placeholder = 'Search...',
  label = 'Search',
  id,
  onSubmit,
  className,
}: SearchFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className={cn('relative w-full', className)}>
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <Search
        className="w-4 h-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <input
        id={inputId}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onSubmit) {
            onSubmit();
          }
        }}
        placeholder={placeholder}
        className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.22)] pl-10 pr-9 py-2 text-sm text-text-primary placeholder:text-text-secondary/75 focus:outline-none focus:border-[#00D9FF]/60 focus-visible:ring-2 focus-visible:ring-[#00D9FF]/60"
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-text-secondary hover:text-text-primary hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export interface FilterOption<T extends string = string> {
  id: T;
  label: string;
}

export interface FilterPillGroupProps<T extends string = string> {
  options: readonly FilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Horizontal pill filter strip suitable for matchday or venue category filters.
 */
export function FilterPillGroup<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter options',
  className,
}: FilterPillGroupProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('flex flex-wrap items-center gap-1.5', className)}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              'min-h-8 rounded-full px-3 py-1 text-xs font-medium border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer',
              active
                ? 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/45'
                : 'bg-surface-primary text-text-secondary border-[rgba(130,144,168,0.2)] hover:text-text-primary hover:border-[rgba(130,144,168,0.38)]',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export interface DropdownMenuItem {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  danger?: boolean;
  onSelect: () => void;
}

export interface DropdownMenuProps {
  triggerLabel: string;
  triggerContent?: ReactNode;
  items: readonly DropdownMenuItem[];
  align?: 'left' | 'right';
  className?: string;
}

/**
 * Keyboard-accessible dropdown menu with outside-click and Escape handling.
 */
export function DropdownMenu({
  triggerLabel,
  triggerContent,
  items,
  align = 'right',
  className,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerLabel}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary hover:bg-surface-secondary px-3 py-2 text-sm text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer"
      >
        {triggerContent ?? <span>{triggerLabel}</span>}
        <ChevronDown
          className={cn(
            'w-4 h-4 text-text-secondary transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className={cn(
            'absolute mt-2 min-w-56 rounded-2xl bg-surface-elevated border border-[rgba(130,144,168,0.26)] p-1.5 shadow-2xl z-50',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                'w-full flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer',
                item.danger
                  ? 'text-[#FFA8B4] hover:bg-[#FF5D73]/15'
                  : 'text-text-primary hover:bg-white/[0.06]',
              )}
            >
              {item.icon && <span className="mt-0.5 shrink-0">{item.icon}</span>}
              <span className="min-w-0 flex-1">
                <span className="block font-medium leading-snug">{item.label}</span>
                {item.description && (
                  <span className="block text-xs text-text-secondary mt-0.5">
                    {item.description}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

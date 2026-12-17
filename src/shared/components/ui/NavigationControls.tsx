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
        'inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 rounded-full bg-[#0B0E14] border border-white/[0.1] p-1',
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
              'inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-xs sm:text-sm font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
              isSelected
                ? 'bg-[#10B981]/18 text-[#6EE7B7] border border-[#10B981]/40 shadow-sm'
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
                    ? 'bg-[#10B981]/25 text-[#A7F3D0]'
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
        className="w-4 h-4 text-text-secondary absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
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
        className="w-full min-h-10 rounded-full bg-[#0B0E14] border border-white/[0.12] pl-10 pr-9 py-2 text-sm text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:border-[#10B981]/60 focus-visible:ring-2 focus-visible:ring-[#10B981]/50"
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-text-secondary hover:text-text-primary hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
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
              'min-h-8 rounded-full px-3.5 py-1 text-xs font-medium border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
              active
                ? 'bg-[#10B981]/18 text-[#6EE7B7] border-[#10B981]/45'
                : 'bg-[#0B0E14] text-text-secondary border-white/[0.1] hover:text-text-primary hover:border-white/[0.25]',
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
        className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#0E121A] hover:bg-[#151B26] px-3.5 py-2 text-sm text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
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
            'absolute mt-2 min-w-60 rounded-2xl bg-[#121721] border border-white/[0.14] p-1.5 shadow-2xl backdrop-blur-xl z-50',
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
                'w-full flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                item.danger
                  ? 'text-[#FDA4AF] hover:bg-[#F43F5E]/15'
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

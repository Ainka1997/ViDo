import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  dotColor?: string;
  suffix?: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  id?: string;
  label?: React.ReactNode;
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helperText?: string;
  className?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  searchable?: boolean;
  searchPlaceholder?: string;
  leadingIcon?: React.ReactNode;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  placement: 'bottom' | 'top';
  maxHeight: number;
}

const GAP = 6;
const MARGIN = 8;
const MAX_MENU_HEIGHT = 240;

export function Select<T extends string = string>({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  disabled = false,
  required = false,
  error,
  helperText,
  className = '',
  ariaLabel,
  size = 'md',
  searchable = false,
  searchPlaceholder = 'Search...',
  leadingIcon,
}: SelectProps<T>) {
  const generatedId = useId();
  const triggerId = id || generatedId;
  const labelId = `${triggerId}-label`;
  const listboxId = `${triggerId}-listbox`;
  const helpId = helperText ? `${triggerId}-help` : undefined;
  const errorId = error ? `${triggerId}-error` : undefined;
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined;

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [searchQuery, setSearchQuery] = useState('');

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const visibleOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return options;
    const q = searchQuery.toLowerCase().trim();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, searchable, searchQuery]);

  const selectedOption = options.find((o) => o.value === value);

  const findNextEnabled = (start: number, step: 1 | -1): number => {
    if (visibleOptions.length === 0) return -1;
    let idx = start;
    for (let i = 0; i < visibleOptions.length; i++) {
      idx = (idx + step + visibleOptions.length) % visibleOptions.length;
      if (!visibleOptions[idx].disabled) return idx;
    }
    return -1;
  };

  const updatePosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - MARGIN - GAP;
    const spaceAbove = rect.top - MARGIN - GAP;
    const searchHeader = searchable ? 44 : 0;
    const estimatedHeight = Math.min(options.length * 36 + 12 + searchHeader, MAX_MENU_HEIGHT + searchHeader);

    const openUpward = spaceBelow < Math.min(estimatedHeight, 160) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(
      140,
      Math.min(MAX_MENU_HEIGHT + searchHeader, openUpward ? spaceAbove : spaceBelow)
    );
    const width = Math.min(Math.max(rect.width, 190), window.innerWidth - MARGIN * 2);
    const left = Math.min(Math.max(rect.left, MARGIN), window.innerWidth - width - MARGIN);
    const top = openUpward
      ? Math.max(MARGIN, rect.top - GAP - Math.min(estimatedHeight, maxHeight))
      : rect.bottom + GAP;

    setCoords({
      top,
      left,
      width,
      placement: openUpward ? 'top' : 'bottom',
      maxHeight,
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setSearchQuery('');
      return;
    }
    updatePosition();
    const selIdx = visibleOptions.findIndex((o) => o.value === value);
    const startIdx =
      selIdx >= 0 && !visibleOptions[selIdx]?.disabled
        ? selIdx
        : findNextEnabled(-1, 1);
    setActiveIndex(startIdx);
    if (searchable) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const selectOption = (opt: SelectOption<T>) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((prev) => findNextEnabled(prev < 0 ? -1 : prev, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((prev) => findNextEnabled(prev < 0 ? 0 : prev, -1));
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(findNextEnabled(-1, 1));
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(findNextEnabled(0, -1));
        break;
      case 'Enter':
      case ' ':
        if (e.key === ' ' && searchable && document.activeElement === searchInputRef.current) {
          return;
        }
        e.preventDefault();
        if (activeIndex >= 0 && visibleOptions[activeIndex]) {
          selectOption(visibleOptions[activeIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  const sizeClasses = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  return (
    <div className={`w-full ${className}`}>
      {label && (
        <label
          id={labelId}
          htmlFor={triggerId}
          className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
        >
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-labelledby={label ? labelId : undefined}
        aria-label={!label ? ariaLabel : undefined}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center justify-between gap-2 text-left bg-[var(--input-bg)] border rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-1 ${sizeClasses} ${
          open
            ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
            : error
              ? 'border-[var(--amber)]'
              : 'border-[var(--line)] hover:border-[var(--line-strong)]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {leadingIcon && <span className="shrink-0 text-[var(--muted)]">{leadingIcon}</span>}
          {selectedOption?.dotColor && (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
              style={{ backgroundColor: selectedOption.dotColor }}
              aria-hidden="true"
            />
          )}
          <span
            className={`truncate ${
              selectedOption ? 'text-[var(--ink)] font-medium' : 'text-[var(--faint)]'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.suffix && (
            <span className="text-[11px] text-[var(--faint)] shrink-0">
              {selectedOption.suffix}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--muted)] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--accent)]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-labelledby={label ? labelId : undefined}
            aria-label={!label ? ariaLabel : undefined}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
              zIndex: 1000,
            }}
            className="flex flex-col bg-[var(--surface)] border border-[var(--line-strong)] rounded-xl shadow-2xl overflow-hidden"
          >
            {searchable && (
              <div className="p-2 border-b border-[var(--line)] shrink-0">
                <div className="relative flex items-center">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--faint)] absolute left-2.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveIndex(0);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[var(--input-bg)] text-[var(--ink)] placeholder-[var(--faint)] border border-[var(--line)] rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  />
                </div>
              </div>
            )}
            <div className="overflow-y-auto p-1.5 flex-1">
              {visibleOptions.length === 0 ? (
                <div className="px-2.5 py-2 text-xs text-[var(--faint)] italic">
                  No matches found
                </div>
              ) : (
                visibleOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        // Keep focus from bouncing before click fires
                        e.preventDefault();
                      }}
                      onClick={() => selectOption(opt)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        size === 'sm' ? 'text-xs' : 'text-sm'
                      } ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] font-semibold'
                          : isActive
                            ? 'bg-[var(--surface-hover)] text-[var(--ink)]'
                            : 'text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        {opt.dotColor && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                            style={{ backgroundColor: opt.dotColor }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{opt.label}</span>
                        {opt.suffix && (
                          <span className="text-[11px] font-mono text-[var(--faint)] shrink-0">
                            {opt.suffix}
                          </span>
                        )}
                      </span>
                      {isSelected && (
                        <Check
                          className="w-3.5 h-3.5 text-[var(--accent)] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}

      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-[var(--red)]">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={helpId} className="mt-1 text-xs text-[var(--faint)]">
          {helperText}
        </p>
      )}
    </div>
  );
}

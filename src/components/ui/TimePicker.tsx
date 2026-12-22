import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Clock, Minus, Plus } from 'lucide-react';

const pad = (n: number): string => String(n).padStart(2, '0');

const toMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

const build24 = (h24: number, m: number): string => `${pad(h24)}:${pad(m)}`;

const format12 = (time: string): string => {
  const [h24, m] = time.split(':').map(Number);
  return `${h24 % 12 || 12}:${pad(m)} ${h24 >= 12 ? 'PM' : 'AM'}`;
};

type Period = 'AM' | 'PM';
type Mode = 'hour' | 'minute';

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 60 }, (_, minute) => minute);
const FIVE_MINUTE_MARKS = Array.from({ length: 12 }, (_, index) => index * 5);

const QUICK_PRESETS: { label: string; value: string }[] = [
  { label: '9 AM', value: '09:00' },
  { label: '12 PM', value: '12:00' },
  { label: '5 PM', value: '17:00' },
  { label: '11:59 PM', value: '23:59' },
];

const DIAL_SIZE = 248;
const DIAL_CENTER = DIAL_SIZE / 2;
const LABEL_RADIUS = 92;
const TICK_OUTER = 118;
const TICK_INNER_MINOR = 114;
const TICK_INNER_MAJOR = 111;
const ITEM_SIZE = 34;

export interface TimePickerProps {
  label?: string;
  /** Selected time as `HH:mm` (24-hour), or empty string for none. */
  value: string;
  onChange: (value: string) => void;
  /** Earliest selectable time (`HH:mm`), inclusive. Everything earlier is disabled. */
  minTime?: string;
  /** Allow removing the time again. Defaults to true (time is optional). */
  clearable?: boolean;
  disabled?: boolean;
  error?: string;
  helperText?: string;
  id?: string;
}

export const TimePicker: React.FC<TimePickerProps> = ({
  label,
  value,
  onChange,
  minTime,
  clearable = true,
  disabled,
  error,
  helperText,
  id,
}) => {
  const generatedId = useId();
  const triggerId = id || `${generatedId}-trigger`;
  const noteId = `${generatedId}-note`;

  const minMinutes = minTime ? toMinutes(minTime) : 0;

  const hasValue = !!value;
  const valueH24 = hasValue ? Number(value.split(':')[0]) : 0;
  const valueMinute = hasValue ? Number(value.split(':')[1]) : 0;

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('hour');
  const [period, setPeriod] = useState<Period>('AM');
  const [dragging, setDragging] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const focusDialRef = useRef(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const periodDisabled = (p: Period): boolean =>
    (p === 'AM' ? 12 * 60 - 1 : 24 * 60 - 1) < minMinutes;

  const hourFromPeriod = (h12: number, p: Period): number =>
    p === 'PM' ? (h12 % 12) + 12 : h12 % 12;

  const hourDisabled = (h12: number): boolean => {
    const h24 = hourFromPeriod(h12, period);
    return h24 * 60 + 59 < minMinutes;
  };

  const minuteDisabled = (m: number): boolean => valueH24 * 60 + m < minMinutes;

  const lowestMinute = (h24: number): number =>
    Math.min(59, Math.max(0, minMinutes - h24 * 60));

  const selectHour = (h12: number) => {
    if (hourDisabled(h12)) return;
    const h24 = hourFromPeriod(h12, period);
    const minute = Math.max(hasValue ? valueMinute : 0, lowestMinute(h24));
    onChange(build24(h24, minute));
    focusDialRef.current = true;
    setMode('minute');
  };

  const selectMinute = (m: number) => {
    if (minuteDisabled(m)) return;
    onChange(build24(valueH24, m));
  };

  const selectPeriod = (p: Period) => {
    if (periodDisabled(p)) return;
    setPeriod(p);
    if (hasValue) {
      const h24 = hourFromPeriod(valueH24 % 12 || 12, p);
      onChange(build24(h24, Math.max(valueMinute, lowestMinute(h24))));
    }
  };

  const applyPreset = (presetValue: string) => {
    if (toMinutes(presetValue) < minMinutes) return;
    const h = Number(presetValue.split(':')[0]);
    setPeriod(h >= 12 ? 'PM' : 'AM');
    onChange(presetValue);
  };

  const nudgeMinute = (delta: number) => {
    if (!hasValue) return;
    const total = valueH24 * 60 + valueMinute + delta;
    if (total < minMinutes || total > 24 * 60 - 1) return;
    const nextH = Math.floor(total / 60);
    const nextM = total % 60;
    setPeriod(nextH >= 12 ? 'PM' : 'AM');
    onChange(build24(nextH, nextM));
  };

  const clear = () => {
    onChange('');
    setMode('hour');
    closePopover(true);
  };

  const closePopover = (returnFocus: boolean) => {
    setOpen(false);
    setDragging(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  const updatePosition = () => {
    const trigger = triggerRef.current?.getBoundingClientRect();
    if (!trigger) return;
    const modal = triggerRef.current?.closest(
      '[role="dialog"][aria-modal="true"]'
    ) as HTMLElement | null;
    const container = modal?.getBoundingClientRect() ?? {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    };
    const popover = popoverRef.current?.getBoundingClientRect();
    const margin = 8;
    const estimatedWidth = popover?.width ?? 296;
    const estimatedHeight = popover?.height ?? 420;
    let left = container.left + container.width / 2 - estimatedWidth / 2;
    let top = container.top + container.height / 2 - estimatedHeight / 2;
    if (popover) {
      if (left + popover.width > window.innerWidth - margin) {
        left = window.innerWidth - popover.width - margin;
      }
      if (left < margin) left = margin;
      if (top + popover.height > window.innerHeight - margin) {
        top = window.innerHeight - popover.height - margin;
      }
      if (top < margin) top = margin;
    }
    setCoords({ top, left });
  };

  const openPopover = () => {
    const initial: Period = hasValue
      ? valueH24 >= 12
        ? 'PM'
        : 'AM'
      : periodDisabled('AM')
      ? 'PM'
      : 'AM';
    setPeriod(initial);
    setMode('hour');
    focusDialRef.current = true;
    const modal = triggerRef.current?.closest(
      '[role="dialog"][aria-modal="true"]'
    ) as HTMLElement | null;
    const container = modal?.getBoundingClientRect() ?? {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    };
    setCoords({
      top: Math.max(8, container.top + container.height / 2 - 210),
      left: Math.max(8, container.left + container.width / 2 - 148),
    });
    flushSync(() => {
      setOpen(true);
    });
    window.dispatchEvent(new CustomEvent('vido:picker-open', { detail: generatedId }));
  };

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
      setDragging(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleUpdate = () => updatePosition();
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);
    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
    };
  }, [open]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail && detail !== generatedId && open) {
        setOpen(false);
        setDragging(false);
      }
    };
    window.addEventListener('vido:picker-open', handler);
    return () => window.removeEventListener('vido:picker-open', handler);
  }, [open, generatedId]);

  useEffect(() => {
    if (!open || !focusDialRef.current) return;
    focusDialRef.current = false;
    dialRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, [open, mode]);

  const selectFromAngle = (clientX: number, clientY: number) => {
    const dial = dialRef.current;
    if (!dial) return;
    const rect = dial.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    let degrees = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (degrees < 0) degrees += 360;

    if (mode === 'hour') {
      const hour = Math.round(degrees / 30) % 12 || 12;
      selectHour(hour);
    } else {
      const minute = Math.round(degrees / 6) % 60;
      selectMinute(minute);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    event.preventDefault();
    setDragging(true);
    selectFromAngle(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    selectFromAngle(event.clientX, event.clientY);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const items =
    mode === 'hour'
      ? HOURS.map((v) => ({
          val: v,
          disabled: hourDisabled(v),
          label: String(v),
          aria: `${v} o'clock`,
        }))
      : FIVE_MINUTE_MARKS.map((v) => ({
          val: v,
          disabled: minuteDisabled(v),
          label: pad(v),
          aria: `${v} minutes`,
        }));

  const selectedVal = !hasValue
    ? null
    : mode === 'hour'
    ? valueH24 % 12 || 12
    : valueMinute;
  const enabledVals = items.filter((i) => !i.disabled).map((i) => i.val);
  const tabVal =
    selectedVal !== null && enabledVals.includes(selectedVal)
      ? selectedVal
      : enabledVals[0];

  const enabledMinutes = MINUTES.filter((minute) => !minuteDisabled(minute));

  const handleDialKeyDown = (e: React.KeyboardEvent) => {
    const values = mode === 'hour' ? enabledVals : enabledMinutes;
    if (values.length === 0) return;
    const current =
      mode === 'hour'
        ? Number((e.target as HTMLElement).dataset.val) || valueH24 % 12 || 12
        : Number((e.target as HTMLElement).dataset.val) || valueMinute;
    const idx = values.indexOf(current);
    const safeIndex = idx >= 0 ? idx : 0;
    let next: number;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = values[(safeIndex + 1) % values.length];
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = values[(safeIndex - 1 + values.length) % values.length];
        break;
      case 'Home':
        next = values[0];
        break;
      case 'End':
        next = values[values.length - 1];
        break;
      default:
        return;
    }
    e.preventDefault();
    if (mode === 'hour') {
      dialRef.current?.querySelector<HTMLButtonElement>(`[data-val="${next}"]`)?.focus();
    } else {
      selectMinute(next);
      dialRef.current?.focus();
    }
  };

  const handlePopoverKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closePopover(true);
    } else if (e.key === 'Tab') {
      closePopover(true);
    }
  };

  const describedBy = error || helperText ? noteId : undefined;
  const hourText = hasValue ? pad(valueH24 % 12 || 12) : '--';
  const minuteText = hasValue ? pad(valueMinute) : '--';

  const isOffFiveMinute = mode === 'minute' && hasValue && valueMinute % 5 !== 0;
  const handAngleDeg = !hasValue
    ? -90
    : mode === 'hour'
    ? (valueH24 % 12) * 30 - 90
    : valueMinute * 6 - 90;
  const handRad = (handAngleDeg * Math.PI) / 180;
  const handX = DIAL_CENTER + LABEL_RADIUS * Math.cos(handRad);
  const handY = DIAL_CENTER + LABEL_RADIUS * Math.sin(handRad);

  return (
    <div className="w-full relative">
      {label && (
        <label htmlFor={triggerId} className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? closePopover(false) : openPopover())}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left bg-[var(--surface)] border rounded-lg transition-colors hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
          error ? 'border-[var(--amber)]' : 'border-[var(--line)]'
        } ${hasValue ? 'text-[var(--ink)] font-medium tabular-nums' : 'text-[var(--faint)]'}`}
      >
        <span>{hasValue ? format12(value) : 'No time set'}</span>
        <Clock className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
      </button>

      {open
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label={
                label
                  ? `Choose ${label.replace(/\s*\(optional\)\s*$/i, '').toLowerCase()}`
                  : 'Choose time'
              }
              tabIndex={-1}
              onKeyDown={handlePopoverKeyDown}
              style={{
                position: 'fixed',
                top: coords?.top ?? 0,
                left: coords?.left ?? 0,
                zIndex: 1000,
              }}
              className="w-[18.5rem] p-4 bg-[var(--surface)] border border-[var(--line-strong)] rounded-2xl shadow-2xl space-y-3.5"
            >
              {/* Digital Readout + Horizontal AM/PM Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5 bg-[var(--canvas)] border border-[var(--line)] rounded-xl p-1">
                  <button
                    type="button"
                    aria-pressed={mode === 'hour'}
                    aria-label="Hour"
                    onClick={() => {
                      focusDialRef.current = true;
                      setMode('hour');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-2xl font-display font-bold tabular-nums leading-none transition-colors cursor-pointer ${
                      mode === 'hour'
                        ? 'bg-[var(--accent)] text-white shadow-2xs'
                        : 'text-[var(--ink)] hover:bg-[var(--rail)]'
                    }`}
                  >
                    {hourText}
                  </button>
                  <span
                    className="text-xl font-bold text-[var(--faint)] px-0.5 select-none"
                    aria-hidden="true"
                  >
                    :
                  </span>
                  <button
                    type="button"
                    aria-pressed={mode === 'minute'}
                    aria-label="Minute"
                    disabled={!hasValue}
                    onClick={() => {
                      focusDialRef.current = true;
                      setMode('minute');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-2xl font-display font-bold tabular-nums leading-none transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      mode === 'minute'
                        ? 'bg-[var(--accent)] text-white shadow-2xs'
                        : 'text-[var(--ink)] hover:bg-[var(--rail)]'
                    }`}
                  >
                    {minuteText}
                  </button>
                </div>

                <div
                  className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--canvas)] p-0.5 shrink-0"
                  role="group"
                  aria-label="AM or PM"
                >
                  {(['AM', 'PM'] as Period[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={period === p}
                      disabled={periodDisabled(p)}
                      onClick={() => selectPeriod(p)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        period === p
                          ? 'bg-[var(--ink)] text-[var(--surface)] shadow-2xs'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Helper caption for current step */}
              <div className="flex items-center justify-between text-[11px] text-[var(--faint)] px-0.5">
                <span className="font-semibold uppercase tracking-wider">
                  {mode === 'hour' ? 'Select hour' : 'Select minute'}
                </span>
                {mode === 'minute' && hasValue && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous minute"
                      onClick={() => nudgeMinute(-1)}
                      className="p-0.5 rounded border border-[var(--line)] hover:bg-[var(--rail)] text-[var(--ink)] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="tabular-nums font-medium text-[var(--muted)] px-0.5">
                      1m
                    </span>
                    <button
                      type="button"
                      aria-label="Next minute"
                      onClick={() => nudgeMinute(1)}
                      className="p-0.5 rounded border border-[var(--line)] hover:bg-[var(--rail)] text-[var(--ink)] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Precision Analog Clock Face with 60 Tick Marks */}
              <div
                ref={dialRef}
                role="group"
                aria-label={mode === 'hour' ? 'Select hour' : 'Select minute'}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className="relative mx-auto rounded-full bg-[var(--canvas)] border border-[var(--line)] select-none touch-none shadow-inner"
                style={{ width: DIAL_SIZE, height: DIAL_SIZE }}
                tabIndex={0}
                onKeyDown={handleDialKeyDown}
              >
                <svg
                  className="absolute inset-0 pointer-events-none"
                  width={DIAL_SIZE}
                  height={DIAL_SIZE}
                  aria-hidden="true"
                >
                  {/* 60 hairline tick marks around bezel */}
                  {MINUTES.map((tick) => {
                    const isMajor = tick % 5 === 0;
                    const angle = (tick * 6 - 90) * (Math.PI / 180);
                    const inner = isMajor ? TICK_INNER_MAJOR : TICK_INNER_MINOR;
                    return (
                      <line
                        key={tick}
                        x1={DIAL_CENTER + inner * Math.cos(angle)}
                        y1={DIAL_CENTER + inner * Math.sin(angle)}
                        x2={DIAL_CENTER + TICK_OUTER * Math.cos(angle)}
                        y2={DIAL_CENTER + TICK_OUTER * Math.sin(angle)}
                        stroke={isMajor ? 'var(--line-strong)' : 'var(--line)'}
                        strokeWidth={isMajor ? '1.5' : '1'}
                        strokeLinecap="round"
                      />
                    );
                  })}

                  {/* Active Clock Hand */}
                  {hasValue && (
                    <>
                      <line
                        x1={DIAL_CENTER}
                        y1={DIAL_CENTER}
                        x2={handX}
                        y2={handY}
                        stroke="var(--accent)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <circle cx={DIAL_CENTER} cy={DIAL_CENTER} r="4.5" fill="var(--accent)" />
                      <circle
                        cx={handX}
                        cy={handY}
                        r={isOffFiveMinute ? 8 : ITEM_SIZE / 2}
                        fill="var(--accent)"
                      />
                      {isOffFiveMinute && (
                        <circle cx={handX} cy={handY} r="3" fill="#ffffff" />
                      )}
                    </>
                  )}
                  {!hasValue && (
                    <circle cx={DIAL_CENTER} cy={DIAL_CENTER} r="4" fill="var(--line-strong)" />
                  )}
                </svg>

                {/* Clickable 34x34px Hour / 5-Minute Targets */}
                {items.map((item, i) => {
                  const angle = (i / items.length) * 2 * Math.PI - Math.PI / 2;
                  const left = DIAL_CENTER + LABEL_RADIUS * Math.cos(angle) - ITEM_SIZE / 2;
                  const top = DIAL_CENTER + LABEL_RADIUS * Math.sin(angle) - ITEM_SIZE / 2;
                  const isSelected = item.val === selectedVal;

                  return (
                    <button
                      key={item.val}
                      type="button"
                      data-val={item.val}
                      aria-label={item.aria}
                      aria-pressed={isSelected}
                      disabled={item.disabled}
                      tabIndex={item.val === tabVal ? 0 : -1}
                      onClick={() =>
                        mode === 'hour' ? selectHour(item.val) : selectMinute(item.val)
                      }
                      style={{ left, top, width: ITEM_SIZE, height: ITEM_SIZE }}
                      className={`absolute rounded-full text-xs tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--accent)] text-white font-bold'
                          : item.disabled
                          ? 'text-[var(--faint)] opacity-35 cursor-not-allowed'
                          : 'text-[var(--ink)] font-medium hover:bg-[var(--surface)] hover:shadow-xs'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* One-Click Quick Presets */}
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {QUICK_PRESETS.map((preset) => {
                  const disabledPreset = toMinutes(preset.value) < minMinutes;
                  const activePreset = value === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      disabled={disabledPreset}
                      onClick={() => applyPreset(preset.value)}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap ${
                        activePreset
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/40'
                          : 'bg-[var(--canvas)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="pt-2.5 border-t border-[var(--line)] flex items-center justify-between gap-2">
                {clearable ? (
                  <button
                    type="button"
                    disabled={!hasValue}
                    onClick={clear}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--canvas)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Clear
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => closePopover(true)}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent)] text-white hover:brightness-95 transition-all cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>,
            document.body
          )
        : null}

      {error ? (
        <p id={noteId} role="status" className="mt-1 text-xs text-[var(--amber)]">
          {error}
        </p>
      ) : helperText ? (
        <p id={noteId} className="mt-1 text-xs text-[var(--muted)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
};

TimePicker.displayName = 'TimePicker';

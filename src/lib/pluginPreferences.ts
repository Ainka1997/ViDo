import { useState, useEffect, useCallback } from 'react';

export const DAILY_GOAL_STORAGE_KEY = 'vido_plugin_daily_goal';
export const DAILY_GOAL_TARGET_KEY = 'vido_plugin_daily_goal_target';
export const DEFAULT_DAILY_GOAL_TARGET = 5;
const PLUGIN_CHANGE_EVENT = 'vido:plugins-changed';

function clampTarget(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DAILY_GOAL_TARGET;
  return Math.max(1, Math.min(50, Math.round(value)));
}

export function getDailyGoalEnabled(): boolean {
  try {
    return localStorage.getItem(DAILY_GOAL_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDailyGoalEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(DAILY_GOAL_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PLUGIN_CHANGE_EVENT));
  }
}

export function getDailyGoalTarget(): number {
  try {
    const raw = localStorage.getItem(DAILY_GOAL_TARGET_KEY);
    if (!raw) return DEFAULT_DAILY_GOAL_TARGET;
    return clampTarget(Number(raw));
  } catch {
    return DEFAULT_DAILY_GOAL_TARGET;
  }
}

export function setDailyGoalTarget(target: number): void {
  const safe = clampTarget(target);
  try {
    localStorage.setItem(DAILY_GOAL_TARGET_KEY, String(safe));
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PLUGIN_CHANGE_EVENT));
  }
}

export function useDailyGoalPlugin() {
  const [enabled, setEnabledState] = useState<boolean>(getDailyGoalEnabled);
  const [target, setTargetState] = useState<number>(getDailyGoalTarget);

  useEffect(() => {
    const sync = () => {
      setEnabledState(getDailyGoalEnabled());
      setTargetState(getDailyGoalTarget());
    };
    window.addEventListener(PLUGIN_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PLUGIN_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setDailyGoalEnabled(next);
    setEnabledState(next);
  }, []);

  const setTarget = useCallback((next: number) => {
    const safe = clampTarget(next);
    setDailyGoalTarget(safe);
    setTargetState(safe);
  }, []);

  return { enabled, target, setEnabled, setTarget };
}

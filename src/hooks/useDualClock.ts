import { useEffect, useState } from 'react';

export interface DualClockState {
  cannesTime: string;
  naplesTime: string;
  isServiceOpen: boolean;
  serviceHoursLabel: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function computeDualClock(now: Date): DualClockState {
  const cannesTime = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  const naplesTime = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '0';
  const minuteStr = parts.find((p) => p.type === 'minute')?.value ?? '0';
  const day = WEEKDAY_MAP[weekdayStr] ?? 0;
  const hour = Number.parseInt(hourStr, 10) % 24;
  const minute = Number.parseInt(minuteStr, 10);
  const totalMinutes = hour * 60 + minute;

  const isWeekend = day === 5 || day === 6; // Ven–Sam
  const openMinutes = 17 * 60;
  const closeMinutes = (isWeekend ? 22 : 21) * 60;

  return {
    cannesTime,
    naplesTime,
    isServiceOpen: totalMinutes >= openMinutes && totalMinutes < closeMinutes,
    serviceHoursLabel: isWeekend ? 'Ven–Sam 17:00–22:00' : 'Dim–Jeu 17:00–21:00',
  };
}

export function useDualClock(): DualClockState {
  const [state, setState] = useState<DualClockState>(() => computeDualClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      setState(computeDualClock(new Date()));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return state;
}

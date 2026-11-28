// Chhote, pure helpers (React ke bina): isliye inke tests tsx se chal jaate hain.
import type { Priority } from '../domain/models';

export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH'];

export function priorityLabel(priority: Priority): string {
  switch (priority) {
    case 'LOW':
      return 'Low';
    case 'MEDIUM':
      return 'Medium';
    default:
      return 'High';
  }
}

/** Kotlin ke formatMinutes jaisa: 45 -> "45 min", 60 -> "1 h", 90 -> "1 h 30 min". */
export function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** Phone ke 12/24 ghante setting ke hisaab se time (Kotlin: DateFormat.getTimeFormat). */
export function formatClockTime(epochMs: number): string {
  const date = new Date(epochMs);
  try {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }
}

/** Subject ka colorIndex galat ho to bhi palette ke andar rakhta hai (Kotlin: coerceIn). */
export function paletteColor(palette: string[], index: number): string {
  return palette[Math.min(Math.max(index, 0), palette.length - 1)];
}

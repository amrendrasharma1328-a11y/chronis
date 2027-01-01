import { createHash } from 'node:crypto';
export class HttpError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}
export const check = (ok, message, status = 400) => { if (!ok) throw new HttpError(status, message); };
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
// Day number (days since 1970-01-01) of an instant, as seen on a calendar in `tz`.
export const dayOf = (date, tz) => Math.floor(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(date)) / 864e5);
export const dayText = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
export function parseEvent(input) {
  const { eventId, capturedAt, text, sequence } = input ?? {};
  check(typeof eventId === 'string' && /^[\w.:-]{1,128}$/.test(eventId), 'Invalid eventId');
  check(typeof capturedAt === 'string' && TS.test(capturedAt) && !Number.isNaN(Date.parse(capturedAt)), 'capturedAt must be ISO 8601 with a timezone');
  check(Date.parse(capturedAt) <= Date.now() + 5 * 60e3, 'capturedAt is in the future');
  check(typeof text === 'string' && text.trim() && [...text].length <= 2000, 'text must be 1-2000 characters');
  check(!text.includes('\0') && text.isWellFormed(), 'text contains invalid characters');
  check(Number.isSafeInteger(sequence) && sequence >= 0, 'sequence must be a non-negative integer');
  return { eventId, capturedAt: new Date(capturedAt).toISOString(), text, sequence };
}

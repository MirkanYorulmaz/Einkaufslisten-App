// Tage des Wochenplans als Text wie 2026-12-29, gerechnet in der Ortszeit des Geräts
const pad = n => String(n).padStart(2, '0');
const date = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const toDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && toDay(date(v)) === v;
export const plusDays = (day, n) => { const d = date(day); d.setDate(d.getDate() + n); return toDay(d); };
export const nextDays = (from, n = 7) => Array.from({ length: n }, (_, i) => plusDays(from, i));

const NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const weekday = day => NAMES[date(day).getDay()];
export const shortDay = day => weekday(day).slice(0, 2);
export const dayMonth = day => `${date(day).getDate()}.${date(day).getMonth() + 1}.`;
/** Heute, Morgen, sonst der Wochentag; außerhalb der nächsten Woche mit Datum */
export const dayName = (day, today) => (day === today ? 'Heute' : day === plusDays(today, 1) ? 'Morgen' : day > today && day < plusDays(today, 7) ? weekday(day) : `${weekday(day)}, ${dayMonth(day)}`);

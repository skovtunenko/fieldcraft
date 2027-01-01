// Python's date.fromisoformat and datetime.fromisoformat. Date.parse cannot replace them: it takes February 30 and depends on the runtime.

const DATE = /^(?:(?<year>\d{4})(?:-(?<month>\d\d)-(?<day>\d\d)|(?<month2>\d\d)(?<day2>\d\d))|(?<weekYear>\d{4})(?:-W(?<week>\d\d)(?:-(?<weekday>\d))?|W(?<week2>\d\d)(?<weekday2>\d)?))$/;
const CLOCK = /^(?<hour>\d\d)(?:(?::(?<minute>\d\d)(?::(?<second>\d\d)(?<fraction>[.,]\d+)?)?)|(?:(?<minute2>\d\d)(?:(?<second2>\d\d)(?<fraction2>[.,]\d+)?)?))?$/;
const DAY = 86_400_000;

const utc = (year, month, day) => new Date(0).setUTCFullYear(year, month - 1, day);

export const isRealDate = (year, month, day) => {
  const date = new Date(utc(year, month, day));
  return year > 0 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

function dayOfWeek(year, week, weekday) {
  const fourthOfJanuary = utc(year, 1, 4);
  const firstMonday = fourthOfJanuary - ((new Date(fourthOfJanuary).getUTCDay() + 6) % 7) * DAY;
  const thursday = new Date(firstMonday + ((week - 1) * 7 + 3) * DAY);
  return week > 0 && weekday > 0 && weekday < 8 && thursday.getUTCFullYear() === year ? firstMonday + ((week - 1) * 7 + weekday - 1) * DAY : undefined;
}

function readDate(text) {
  const parts = DATE.exec(text)?.groups;
  if (!parts) return undefined;
  if (parts.weekYear) return dayOfWeek(Number(parts.weekYear), Number(parts.week ?? parts.week2), Number(parts.weekday ?? parts.weekday2 ?? 1));
  const date = [parts.year, parts.month ?? parts.month2, parts.day ?? parts.day2].map(Number);
  return isRealDate(...date) ? utc(...date) : undefined;
}

function readClock(text) {
  const parts = CLOCK.exec(text)?.groups;
  if (!parts) return undefined;
  const [hour, minute, second] = [parts.hour, parts.minute ?? parts.minute2, parts.second ?? parts.second2].map((part) => Number(part ?? 0));
  const hasFraction = /[1-9]/.test((parts.fraction ?? parts.fraction2 ?? "").slice(1, 7));
  const isMidnightAtTheEnd = hour === 24 && !minute && !second && !hasFraction;
  return (hour < 24 || isMidnightAtTheEnd) && minute < 60 && second < 60 ? {hour, minute} : undefined;
}

function readOffset(text) {
  if (text === undefined) return {};
  if (text === "Z") return {offset: "+00:00"};
  const clock = readClock(text.slice(1));
  return clock && clock.hour < 24 ? {offset: text[0] + [clock.hour, clock.minute].map((part) => String(part).padStart(2, "0")).join(":")} : undefined;
}

const LENGTHS_OF_A_DATE = [10, 8, 7];

export function parseDateTime(text) {
  for (const length of LENGTHS_OF_A_DATE) {
    const day = readDate(text.slice(0, length));
    if (day === undefined) continue;
    if (text.length === length) return {day, hour: 0, minute: 0};
    const [, time, zone] = /^\D([^Z+-]*)(Z|[+-].*)?$/su.exec(text.slice(length)) ?? [];
    const clock = time && readClock(time);
    const offset = readOffset(zone);
    if (clock && offset) return {day: day + (clock.hour === 24 ? DAY : 0), hour: clock.hour % 24, minute: clock.minute, ...offset};
  }
  return undefined;
}

export const formatMinute = ({day, hour, minute, offset}) =>
  `${new Date(day).toISOString().slice(0, 10)} ${[hour, minute].map((part) => String(part).padStart(2, "0")).join(":")} ${offset}`;

export function localMinute(now = new Date()) {
  const ahead = -now.getTimezoneOffset();
  const offset = (ahead < 0 ? "-" : "+") + [Math.floor(Math.abs(ahead) / 60), Math.abs(ahead) % 60].map((part) => String(part).padStart(2, "0")).join(":");
  return formatMinute({day: utc(now.getFullYear(), now.getMonth() + 1, now.getDate()), hour: now.getHours(), minute: now.getMinutes(), offset});
}

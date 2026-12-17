import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function useIndiaClock() {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer;

    function updateClock() {
      window.clearTimeout(timer);
      const current = Date.now();

      setNow(current);
      timer = window.setTimeout(updateClock, MINUTE_MS - (current % MINUTE_MS));
    }

    updateClock();
    window.addEventListener("focus", updateClock);
    document.addEventListener("visibilitychange", updateClock);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", updateClock);
      document.removeEventListener("visibilitychange", updateClock);
    };
  }, []);

  const parts = Object.fromEntries(
    formatter.formatToParts(now).map(({ type, value }) => [type, value])
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function getTripDayNumber(today, startDate, endDate) {
  if (!startDate || (endDate && today > endDate)) return null;

  const firstDay = Date.parse(`${startDate}T00:00:00Z`);
  const currentDay = Date.parse(`${today}T00:00:00Z`);
  const day = (currentDay - firstDay) / DAY_MS + 1;

  return Number.isSafeInteger(day) && day > 0 ? day : null;
}
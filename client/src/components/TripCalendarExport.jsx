import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const IST_OFFSET_MINUTES = 330;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const encoder = new TextEncoder();

function escapeText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function timestamp(ms) {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function eventTime(tripStart, day, time) {
  const [hours, minutes] = time.split(":").map(Number);

  return timestamp(
    tripStart +
      (day - 1) * DAY_MS +
      (hours * 60 + minutes - IST_OFFSET_MINUTES) * MINUTE_MS
  );
}

function foldLine(line) {
  let result = "";
  let bytes = 0;

  for (const character of line) {
    const length = encoder.encode(character).length;

    if (bytes + length > 75) {
      result += "\r\n ";
      bytes = 1;
    }

    result += character;
    bytes += length;
  }

  return result;
}

function makeCalendar(startDate, stops) {
  const tripStart = Date.parse(`${startDate}T00:00:00Z`);

  if (
    !DATE_PATTERN.test(startDate ?? "") ||
    !Number.isFinite(tripStart) ||
    new Date(tripStart).toISOString().slice(0, 10) !== startDate
  ) {
    throw new Error("Set a trip start date on the overview before downloading.");
  }

  const scheduledStops = stops.filter((stop) => {
    const day = Number(stop.dayNumber);

    return (
      stop.status !== "skipped" &&
      Number.isSafeInteger(day) &&
      day >= 1 &&
      TIME_PATTERN.test(stop.startTime)
    );
  });

  if (scheduledStops.length === 0) {
    throw new Error("Add a stop with a start time before downloading.");
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Yatra360//Trip Itinerary//EN",
    "CALSCALE:GREGORIAN",
  ];
  const exportedAt = timestamp(Date.now());

  for (const stop of scheduledStops) {
    const day = Number(stop.dayNumber);

    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeText(stop._id)}@yatra360`,
      `DTSTAMP:${exportedAt}`,
      `DTSTART:${eventTime(tripStart, day, stop.startTime)}`,
      `SUMMARY:${escapeText(stop.title)}`
    );

    if (TIME_PATTERN.test(stop.endTime) && stop.endTime > stop.startTime) {
      lines.push(`DTEND:${eventTime(tripStart, day, stop.endTime)}`);
    }

    if (stop.place?.trim()) {
      lines.push(`LOCATION:${escapeText(stop.place.trim())}`);
    }

    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");

  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export default function TripCalendarExport({ tripName, datesUrl, stops }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  async function downloadCalendar() {
    if (downloading) return;

    setDownloading(true);
    setError("");

    try {
      const response = await fetch(datesUrl, {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        throw new Error("Could not load the trip dates. Try again.");
      }

      const payload = await response.json();
      const dates = payload?.dates ?? payload;
      const calendar = makeCalendar(dates?.startDate, stops);

      const name = (tripName ?? "")
        .trim()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase();

      const blob = new Blob([calendar], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${name || "yatra360"}-itinerary.ics`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      setError(
        error.name === "TimeoutError"
          ? "Loading the trip dates took too long. Try again."
          : error.message
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="min-w-0">
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full sm:w-auto"
        onClick={downloadCalendar}
        disabled={downloading}
      >
        <CalendarDays className="size-4" aria-hidden="true" />
        {downloading ? "Preparing calendar…" : "Download calendar"}
      </Button>

      {error && (
        <p role="alert" className="mt-2 max-w-xs text-sm text-debit">
          {error}
        </p>
      )}
    </div>
  );
}
import { useEffect, useState } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
import { getTripDayNumber, useIndiaClock } from "@/lib/useIndiaClock";

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const statusStyles = {
  planned: { label: "Planned", className: "bg-muted text-muted-foreground" },
  visited: { label: "Visited", className: "bg-credit/10 text-credit" },
  skipped: { label: "Skipped", className: "bg-muted text-muted-foreground" },
};

function timeInMinutes(time) {
  if (typeof time !== "string" || !TIME_PATTERN.test(time)) return null;

  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minute) {
  const hours = Math.floor(minute / 60);
  const minutes = String(minute % 60).padStart(2, "0");

  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

function StopGroup({ label, stops }) {
  if (stops.length === 0) return null;

  return (
    <div className="rounded-xl border border-border">
      <h4 className="px-3.5 pt-3 text-xs font-semibold text-muted-foreground">
        {label}
      </h4>

      <ul className="divide-y divide-border px-3.5">
        {stops.map((stop) => {
          const status = statusStyles[stop.status] ?? statusStyles.planned;

          return (
            <li
              key={stop._id}
              className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold">{stop.title}</p>

                {stop.start !== null && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                    <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />

                    <span>
                      <time dateTime={stop.startTime}>{formatTime(stop.start)}</time>
                      {stop.end !== null && stop.end > stop.start && (
                        <>
                          {" – "}
                          <time dateTime={stop.endTime}>{formatTime(stop.end)}</time>
                        </>
                      )}
                    </span>
                  </p>
                )}
              </div>

              <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${status.className}`}>
                {status.label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function TodayItinerary({
  datesUrl,
  stops = [],
  activeDay,
  onTodayDayChange,
}) {
  const [datesResponse, setDatesResponse] = useState(null);
  const today = useIndiaClock();

  useEffect(() => {
    if (!datesUrl) return;

    const controller = new AbortController();
    let timer;

    async function refreshDates() {
      try {
        const response = await fetch(datesUrl, {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (!response.ok) {
          if ([401, 403, 404].includes(response.status)) setDatesResponse(null);
          return;
        }

        const payload = await response.json();

        if (!controller.signal.aborted) {
          setDatesResponse({ url: datesUrl, dates: payload?.dates ?? payload });
        }
      } catch {
        // Keep the last successful dates during a temporary network failure.
      } finally {
        if (!controller.signal.aborted) {
          timer = window.setTimeout(refreshDates, 5_000);
        }
      }
    }

    refreshDates();

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [datesUrl]);

  const dates = datesResponse?.url === datesUrl ? datesResponse?.dates : null;
  const dayNumber = getTripDayNumber(today.date, dates?.startDate, dates?.endDate);

  useEffect(() => {
    onTodayDayChange?.({ datesUrl, dayNumber });
  }, [datesUrl, dayNumber, onTodayDayChange]);

  if (dayNumber === null || dayNumber !== Number(activeDay)) return null;

  const dayStops = stops
    .filter((stop) => Number(stop.dayNumber) === dayNumber)
    .map((stop) => ({
      ...stop,
      start: timeInMinutes(stop.startTime),
      end: timeInMinutes(stop.endTime),
    }))
    .sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));

  const current = [];
  const later = [];
  const earlier = [];
  const untimed = [];

  for (const stop of dayStops) {
    if (stop.start === null) {
      untimed.push(stop);
      continue;
    }

    if (stop.start > today.minute) {
      later.push(stop);
      continue;
    }

    const isPlanned = stop.status !== "visited" && stop.status !== "skipped";
    const hasEnd = stop.end !== null && stop.end > stop.start;
    const isWithinSchedule = hasEnd
      ? today.minute < stop.end
      : today.minute === stop.start;

    if (isPlanned && isWithinSchedule) {
      current.push(stop);
    } else {
      earlier.push(stop);
    }
  }

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <CalendarDays className="size-5" aria-hidden="true" />
        </span>

        <div>
          <h3 className="text-base font-semibold">Today’s itinerary</h3>
          <p className="text-xs tabular-nums text-muted-foreground">
            Day {dayNumber} · India time
          </p>
        </div>
      </div>

      {dayStops.length > 0 ? (
        <div className="mt-4 grid gap-3">
          <StopGroup label="Scheduled now" stops={current} />
          <StopGroup label="Later today" stops={later} />
          <StopGroup label="Earlier today" stops={earlier} />
          <StopGroup label="Time to be decided" stops={untimed} />
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-border p-3.5 text-sm text-muted-foreground">
          No stops planned for today.
        </p>
      )}
    </section>
  );
}
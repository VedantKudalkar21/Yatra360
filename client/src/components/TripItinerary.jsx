import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { MapPin, Navigation, Pencil } from "lucide-react";
import { DestinationPhoto } from "@/components/TripCover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { createRequestId } from "@/lib/expenseBalances.mjs";
import "@/drawer-motion.css";
import TodayItinerary from "./TodayItinerary";
import TripCalendarExport from "./TripCalendarExport";
import ItinerarySearch from "./ItinerarySearch";
import ItineraryProgress from "./ItineraryProgress";
import CopyDayPlan from "./CopyDayPlan";
import TripPackingChecklist from "./TripPackingChecklist";

const editorialEase = [0.22, 1, 0.36, 1];
const refreshInterval = 5000;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const statuses = {
  planned: { label: "Planned", badge: "bg-warning/10 text-warning-text" },
  visited: { label: "Visited", badge: "bg-credit/10 text-credit" },
  skipped: { label: "Skipped", badge: "bg-accent text-muted-foreground" },
};

const mapLinkClass =
  "inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 " +
  "text-sm font-semibold text-secondary hover:bg-muted focus-visible:outline-2 " +
  "focus-visible:outline-offset-2 focus-visible:outline-ring";

function plannedDuration(startTime, endTime) {
  if (!timePattern.test(startTime) || !timePattern.test(endTime)) return null;

  function minutesSinceMidnight(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  const duration = minutesSinceMidnight(endTime) - minutesSinceMidnight(startTime);
  if (duration <= 0) return null;

  const hours = Math.floor(duration / 60);
  const minutes = duration % 60;

  return [hours && `${hours}h`, minutes && `${minutes}m`].filter(Boolean).join(" ");
}

function StopMapLinks({ place }) {
  const search = new URLSearchParams({ api: "1", query: place });
  const directions = new URLSearchParams({ api: "1", destination: place });

  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <a
        href={`https://www.google.com/maps/search/?${search}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`View ${place} on Google Maps`}
        className={mapLinkClass}
      >
        <MapPin className="size-4" aria-hidden="true" />
        View on map
      </a>

      <a
        href={`https://www.google.com/maps/dir/?${directions}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Get directions to ${place} in Google Maps`}
        className={mapLinkClass}
      >
        <Navigation className="size-4" aria-hidden="true" />
        Directions
      </a>
    </div>
  );
}

async function requestJson(url, options, fallback) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || result === null) {
    throw Object.assign(new Error(result?.message ?? fallback), {
      status: response.status,
    });
  }

  return result;
}

function makeDraft(stop, activeDay) {
  return {
    dayNumber: String(stop?.dayNumber ?? activeDay),
    title: stop?.title ?? "",
    place: stop?.place ?? "",
    startTime: stop?.startTime ?? "",
    endTime: stop?.endTime ?? "",
    expectedVersion: stop?.__v ?? 0,
  };
}

function StopDrawer({ itineraryUrl, activeDay = 1, stop, onSaved }) {
  const isEditing = Boolean(stop);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => makeDraft(stop, activeDay));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const lastRequest = useRef(null);

  function handleOpenChange(next) {
    if (saving) return;

    if (next) {
      setDraft(makeDraft(stop, activeDay));
      setError("");
    }

    setOpen(next);
  }

  function changeField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    const schedule = {
      dayNumber: Number(draft.dayNumber),
      title: draft.title.trim(),
      place: draft.place.trim(),
      startTime: draft.startTime,
      endTime: draft.endTime,
    };

    if (!Number.isSafeInteger(schedule.dayNumber) || schedule.dayNumber < 1 || !schedule.title) {
      setError("Enter a valid day number and a stop title.");
      return;
    }

    if (
      !timePattern.test(schedule.startTime) ||
      (schedule.endTime &&
        (!timePattern.test(schedule.endTime) || schedule.endTime <= schedule.startTime))
    ) {
      setError("Choose a start time and an optional end time later on the same day.");
      return;
    }

    let payload;

    if (isEditing) {
      payload = { ...schedule, expectedVersion: draft.expectedVersion };
    } else {
      const fingerprint = JSON.stringify(schedule);

      if (lastRequest.current?.fingerprint !== fingerprint) {
        lastRequest.current = { fingerprint, id: createRequestId() };
      }

      payload = { ...schedule, requestId: lastRequest.current.id };
    }

    setSaving(true);
    setError("");

    try {
      const savedStop = await requestJson(
        isEditing ? `${itineraryUrl}/${stop._id}` : itineraryUrl,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        "Could not save the stop."
      );

      lastRequest.current = null;
      onSaved(savedStop);
      setOpen(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={handleOpenChange} dismissible={!saving}>
      <DrawerTrigger asChild>
        {isEditing ? (
          <Button
            type="button"
            variant="outline"
            aria-label={`Edit ${stop.title}`}
            className="h-11 font-semibold text-secondary shadow-none"
          >
            <Pencil className="size-4" aria-hidden="true" />
            Edit stop
          </Button>
        ) : (
          <Button type="button" className="h-11 w-full px-5 font-bold shadow-none sm:w-auto">
            Add stop
          </Button>
        )}
      </DrawerTrigger>

      <DrawerContent className="mx-auto flex min-h-0 w-full max-w-md flex-col overflow-hidden border-border bg-card">
        <DrawerHeader className="shrink-0 px-5 text-left">
          <DrawerTitle className="font-editorial text-3xl font-normal">
            {isEditing ? "Edit itinerary stop" : "Add itinerary stop"}
          </DrawerTitle>

          <DrawerDescription className="text-muted-foreground">
            Use a specific place and city, such as Hawa Mahal, Jaipur, for photos and directions.
          </DrawerDescription>
        </DrawerHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div data-vaul-no-drag className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2">
            <fieldset disabled={saving} className="grid min-w-0 gap-4 pb-2">
              <label className="grid gap-2 text-sm font-semibold">
                Day number
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={draft.dayNumber}
                  onChange={(event) => changeField("dayNumber", event.target.value)}
                  required
                  className="h-11 shadow-none"
                />
              </label>

              <label className="grid gap-2 text-sm font-semibold">
                Stop title
                <Input
                  required
                  maxLength={120}
                  value={draft.title}
                  onChange={(event) => changeField("title", event.target.value)}
                  placeholder="Visit Hawa Mahal"
                  className="h-11 shadow-none"
                />
              </label>

              <label className="grid gap-2 text-sm font-semibold">
                Place (optional)
                <Input
                  maxLength={160}
                  value={draft.place}
                  onChange={(event) => changeField("place", event.target.value)}
                  placeholder="Hawa Mahal, Jaipur"
                  className="h-11 shadow-none"
                />
              </label>

              <div className="grid gap-3 min-[360px]:grid-cols-2">
                <label className="grid min-w-0 gap-2 text-sm font-semibold">
                  Start time
                  <Input
                    type="time"
                    required
                    value={draft.startTime}
                    onChange={(event) => changeField("startTime", event.target.value)}
                    className="h-11 min-w-0 shadow-none"
                  />
                </label>

                <label className="grid min-w-0 gap-2 text-sm font-semibold">
                  End time (optional)
                  <Input
                    type="time"
                    value={draft.endTime}
                    onChange={(event) => changeField("endTime", event.target.value)}
                    className="h-11 min-w-0 shadow-none"
                  />
                </label>
              </div>
            </fieldset>
          </div>

          <div className="shrink-0 border-t border-border bg-card px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {error && <p role="alert" className="mb-2 text-sm text-debit">{error}</p>}

            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
              <DrawerClose asChild>
                <Button type="button" variant="outline" disabled={saving} className="h-11 shadow-none">
                  Cancel
                </Button>
              </DrawerClose>

              <Button type="submit" disabled={saving} className="h-11 font-bold shadow-none">
                {saving ? "Saving…" : "Save stop"}
              </Button>
            </div>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

function StopStatusControl({ stop, itineraryUrl, onUpdated }) {
  const [pendingStatus, setPendingStatus] = useState("");
  const [error, setError] = useState("");
  const statusId = useId();

  async function changeStatus(nextStatus) {
    if (pendingStatus || nextStatus === stop.status) return;

    setPendingStatus(nextStatus);
    setError("");

    try {
      const updatedStop = await requestJson(
        `${itineraryUrl}/${stop._id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        },
        "Could not update the status."
      );

      onUpdated(updatedStop);
    } catch (error) {
      setError(error.message);
    } finally {
      setPendingStatus("");
    }
  }

  return (
    <div>
      <label htmlFor={statusId} className="sr-only">Status of {stop.title}</label>

      <select
        id={statusId}
        disabled={Boolean(pendingStatus)}
        value={pendingStatus || stop.status}
        onChange={(event) => changeStatus(event.target.value)}
        className="h-11 rounded-md border border-input bg-card px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {Object.entries(statuses).map(([value, option]) => (
          <option key={value} value={value}>{option.label}</option>
        ))}
      </select>

      {pendingStatus && (
        <p role="status" className="mt-1 text-xs text-muted-foreground">Saving status…</p>
      )}

      {error && <p role="alert" className="mt-1 text-sm text-debit">{error}</p>}
    </div>
  );
}

function StopCard({ stop, itineraryUrl, onStatusUpdated, onSaved, canEdit }) {
  const status = statuses[stop.status] ?? statuses.planned;
  const place = stop.place?.trim() ?? "";
  const duration = plannedDuration(stop.startTime, stop.endTime);

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card">
      {place && <DestinationPhoto key={place} place={place} compact />}

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums text-muted-foreground">
            <p className="font-semibold">
              <time dateTime={stop.startTime}>{stop.startTime}</time>
              {stop.endTime && <> – <time dateTime={stop.endTime}>{stop.endTime}</time></>}
            </p>
            {duration && <span>· {duration} planned</span>}
          </div>

          <span className={`rounded-md px-2 py-1 text-xs font-semibold ${status.badge}`}>
            {status.label}
          </span>
        </div>

        <h3 className="mt-2 break-words font-editorial text-3xl">{stop.title}</h3>

        {place && (
          <>
            <p className="mt-1 break-words text-sm text-muted-foreground">{place}</p>
            <StopMapLinks place={place} />
          </>
        )}

        {canEdit && (
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3 border-t border-border pt-3">
            <StopStatusControl stop={stop} itineraryUrl={itineraryUrl} onUpdated={onStatusUpdated} />
            <StopDrawer itineraryUrl={itineraryUrl} stop={stop} onSaved={onSaved} />
          </div>
        )}
      </div>
    </article>
  );
}

export default function TripItinerary({ trip }) {
  const [stops, setStops] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [todayDay, setTodayDay] = useState(null);
  const [error, setError] = useState("");
  const localRevision = useRef(0);
  const reduceMotion = useReducedMotion();
  const dayHighlightId = useId();

  const tripUrl = `/api/trips/${encodeURIComponent(trip._id)}`;
  const itineraryUrl = `${tripUrl}/itinerary`;
  const datesUrl = `${tripUrl}/dates`;
  const canEdit = trip.accessRole === "owner";

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let retry = true;

    async function refresh() {
      const revisionAtStart = localRevision.current;

      try {
        const data = await requestJson(
          itineraryUrl,
          {
            cache: "no-store",
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(10000),
            ]),
          },
          "Could not load the itinerary."
        );

        if (!Array.isArray(data)) throw new Error("Expected an itinerary list.");
        if (controller.signal.aborted) return;

        if (revisionAtStart === localRevision.current) {
          setStops(data);
        }

        setError("");
      } catch (error) {
        if (controller.signal.aborted) return;

        if ([401, 403, 404].includes(error.status)) {
          setStops(null);
          setError("You no longer have access to this itinerary.");
          retry = false;
        } else {
          setError("Could not refresh the itinerary. Retrying…");
        }
      } finally {
        if (!controller.signal.aborted && retry) {
          timer = setTimeout(refresh, refreshInterval);
        }
      }
    }

    refresh();

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [itineraryUrl]);

  const currentTripDay = todayDay?.datesUrl === datesUrl ? todayDay.dayNumber : null;
  const availableDays = new Set((stops ?? []).map((stop) => stop.dayNumber));

  if (stops !== null && currentTripDay !== null) {
    availableDays.add(currentTripDay);
  }

  const days = [...availableDays].sort((a, b) => a - b);
  const activeDay = days.includes(selectedDay)
    ? selectedDay
    : currentTripDay ?? days[0] ?? 1;

  const dayStops = (stops ?? [])
    .filter((stop) => stop.dayNumber === activeDay)
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a._id.localeCompare(b._id));

  const visitedCount = dayStops.filter((stop) => stop.status === "visited").length;

  function selectDay(day) {
    setSelectedDay(day === currentTripDay ? null : day);
  }

  function saveStop(stop) {
    localRevision.current += 1;

    setStops((current) =>
      current ? [stop, ...current.filter((item) => item._id !== stop._id)] : current
    );

    selectDay(stop.dayNumber);
  }

  function updateStatus(updatedStop) {
    localRevision.current += 1;

    setStops((current) =>
      current?.map((stop) =>
        stop._id === updatedStop._id ? { ...stop, status: updatedStop.status } : stop
      ) ?? null
    );
  }

  return (
    <section aria-labelledby="itinerary-heading" className="grid min-w-0 gap-4">
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="itinerary-heading" className="font-editorial text-4xl">
              Itinerary
            </h2>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              {trip.name}
            </p>
          </div>

          <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto">
            {stops?.length > 0 && (
              <TripCalendarExport
                key={trip._id}
                tripName={trip.name}
                datesUrl={datesUrl}
                stops={stops}
              />
            )}

            {canEdit && stops !== null && (
              <StopDrawer
                itineraryUrl={itineraryUrl}
                activeDay={activeDay}
                onSaved={saveStop}
              />
            )}
          </div>
        </div>

        {error && <p role="status" className="mt-4 text-sm text-debit">{error}</p>}
        {!error && stops === null && <p role="status" className="mt-4">Loading itinerary…</p>}

        {stops !== null && (
          <div className="mt-5 empty:hidden">
            <TodayItinerary
              key={trip._id}
              datesUrl={datesUrl}
              stops={stops}
              activeDay={activeDay}
              onTodayDayChange={setTodayDay}
            />
          </div>
        )}

        {stops?.length === 0 && (
          <p className="mt-4 text-sm text-muted-foreground">No stops planned yet.</p>
        )}

        <ItineraryProgress stops={stops ?? []} />

        {stops?.length > 0 && (
          <ItinerarySearch
            key={trip._id}
            stops={stops}
            onSelectDay={selectDay}
          />
        )}

        {days.length > 0 && (
          <>
            <div
              aria-label="Itinerary day"
              role="group"
              className="mt-5 flex gap-2 overflow-x-auto px-1 py-1"
            >
              {days.map((day) => {
                const active = day === activeDay;

                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectDay(day)}
                    className={`relative isolate min-h-11 shrink-0 cursor-pointer rounded-lg border border-border px-4 text-sm font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      active ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {active && (
                      <motion.span
                        aria-hidden="true"
                        layoutId={reduceMotion ? undefined : dayHighlightId}
                        transition={{ layout: { duration: 0.24, ease: editorialEase } }}
                        className="absolute inset-0 -z-10 rounded-lg bg-primary/10"
                      />
                    )}

                    Day {day}
                  </button>
                );
              })}
            </div>

            <p className="mt-3 text-sm tabular-nums text-muted-foreground">
              {visitedCount} of {dayStops.length} stops visited
            </p>

            <CopyDayPlan
              key={`${trip._id}-${activeDay}`}
              tripName={trip.name}
              dayNumber={activeDay}
              stops={dayStops}
            />
          </>
        )}
      </div>

      <TripPackingChecklist key={trip._id} tripId={trip._id} />

      {dayStops.length > 0 && (
        <ol aria-label={`Day ${activeDay} stops`} className="grid gap-3">
          {dayStops.map((stop, index) => (
            <motion.li
              key={stop._id}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: reduceMotion ? 0 : 0.16,
                delay: reduceMotion ? 0 : Math.min(index, 4) * 0.05,
                ease: editorialEase,
              }}
            >
              <StopCard
                stop={stop}
                itineraryUrl={itineraryUrl}
                onStatusUpdated={updateStatus}
                onSaved={saveStop}
                canEdit={canEdit}
              />
            </motion.li>
          ))}
        </ol>
      )}
    </section>
  );
}
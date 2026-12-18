import { useEffect, useRef, useState } from "react";
import { CalendarDays, Pencil } from "lucide-react";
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
import "@/drawer-motion.css";
import { useIndiaClock } from "@/lib/useIndiaClock";

const refreshInterval = 5000;
const millisecondsPerDay = 86_400_000;

const dateLabel = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function daysBetween(later, earlier) {
  const utcDay = (value) => Date.parse(`${value}T00:00:00.000Z`);
  return (utcDay(later) - utcDay(earlier)) / millisecondsPerDay;
}

function formatDate(value) {
  return dateLabel.format(new Date(`${value}T00:00:00.000Z`));
}

function describeDates({ startDate, endDate }, today) {
  if (!startDate) {
    return {
      title: "Dates not set",
      detail: "Set a start date to start the countdown.",
    };
  }

  const detail = endDate && endDate !== startDate
    ? `${formatDate(startDate)} – ${formatDate(endDate)}`
    : formatDate(startDate);

  const daysUntilStart = daysBetween(startDate, today);

  if (daysUntilStart > 0) {
    return {
      title: `Starts in ${daysUntilStart} ${daysUntilStart === 1 ? "day" : "days"}`,
      detail,
    };
  }

  if (endDate && today > endDate) {
    return { title: "Trip completed", detail };
  }

  const tripDay = 1 - daysUntilStart;
  const totalDays = endDate ? daysBetween(endDate, startDate) + 1 : null;

  return {
    title: totalDays === null ? `Day ${tripDay}` : `Day ${tripDay} of ${totalDays}`,
    detail,
  };
}

async function requestDates(url, options) {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.message ?? "Could not load or save trip dates."), {
      status: response.status,
    });
  }

  return {
    startDate: result.startDate ?? null,
    endDate: result.endDate ?? null,
  };
}

function TripDatesDrawer({ dates, onSave }) {
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function handleOpenChange(next) {
    if (saving) return;

    if (next) {
      setStartDate(dates.startDate ?? "");
      setEndDate(dates.endDate ?? "");
      setError("");
    }

    setOpen(next);
  }

  async function saveDates(payload) {
    if (saving) return;

    setSaving(true);
    setError("");

    try {
      await onSave(payload);
      setOpen(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!startDate || (endDate && endDate < startDate)) {
      setError("Choose a start date and an end date on or after it.");
      return;
    }

    saveDates({ startDate, endDate: endDate || null });
  }

  return (
    <Drawer open={open} onOpenChange={handleOpenChange} dismissible={!saving}>
      <DrawerTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-11 font-semibold text-secondary shadow-none"
        >
          <Pencil className="size-4" aria-hidden="true" />
          {dates.startDate ? "Edit dates" : "Set dates"}
        </Button>
      </DrawerTrigger>

      <DrawerContent className="mx-auto w-full max-w-md border-border bg-card">
        <DrawerHeader className="shrink-0 px-5 text-left">
          <DrawerTitle className="font-editorial text-3xl font-normal">
            Trip dates
          </DrawerTitle>
          <DrawerDescription className="text-muted-foreground">
            The start date is Day 1 of your itinerary.
          </DrawerDescription>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <fieldset disabled={saving} className="grid min-w-0 gap-4">
            <label className="grid min-w-0 gap-2 text-sm font-semibold">
              Start date
              <Input
                type="date"
                required
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="h-11 min-w-0 shadow-none"
              />
            </label>

            <label className="grid min-w-0 gap-2 text-sm font-semibold">
              End date (optional)
              <Input
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="h-11 min-w-0 shadow-none"
              />
            </label>

            {error && <p role="alert" className="text-sm text-debit">{error}</p>}

            <Button type="submit" className="h-11 font-bold shadow-none">
              {saving ? "Saving…" : "Save dates"}
            </Button>

            <div className="flex flex-wrap justify-between gap-2">
              <DrawerClose asChild>
                <Button type="button" variant="outline" className="h-11 shadow-none">
                  Cancel
                </Button>
              </DrawerClose>

              {dates.startDate && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => saveDates({ startDate: null, endDate: null })}
                  className="h-11 text-debit"
                >
                  Clear dates
                </Button>
              )}
            </div>
          </fieldset>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

export default function TripDatesCard({ trip, onDatesSaved }) {
  const [dates, setDates] = useState(() => ({
    startDate: trip.startDate ?? null,
    endDate: trip.endDate ?? null,
  }));
  const { date: today } = useIndiaClock();
  const [error, setError] = useState("");
  const localRevision = useRef(0);
  const url = `/api/trips/${trip._id}/dates`;
  const canEdit = trip.accessRole === "owner";

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let retry = true;

    async function refresh() {
      const revisionAtStart = localRevision.current;

      try {
        const latest = await requestDates(url, {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        });

        if (controller.signal.aborted) return;

        if (revisionAtStart === localRevision.current) {
          setDates((current) =>
            current?.startDate === latest.startDate && current?.endDate === latest.endDate
              ? current
              : latest
          );
        }

        setError("");
      } catch (error) {
        if (controller.signal.aborted) return;

        if ([401, 403, 404].includes(error.status)) {
          setDates(null);
          setError("Trip dates are unavailable to your account.");
          retry = false;
        } else {
          setError("Could not refresh trip dates. Retrying…");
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
  }, [url]);

  async function saveDates(payload) {
    const saved = await requestDates(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    localRevision.current += 1;
    setDates(saved);
    onDatesSaved?.(saved);
    setError("");
  }

  const status = dates ? describeDates(dates, today) : null;

  return (
    <section
      aria-labelledby="trip-dates-heading"
      className="rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <CalendarDays className="size-[18px]" aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <h2 id="trip-dates-heading" className="text-xs font-semibold text-muted-foreground">
              Trip dates
            </h2>

            {status && (
              <>
                <p className="font-editorial text-2xl leading-tight">{status.title}</p>
                <p className="mt-0.5 text-sm tabular-nums text-muted-foreground">
                  {status.detail}
                </p>
              </>
            )}
          </div>
        </div>

        {canEdit && dates && <TripDatesDrawer dates={dates} onSave={saveDates} />}
      </div>

      {error && <p role="status" className="mt-3 text-sm text-debit">{error}</p>}
    </section>
  );
}
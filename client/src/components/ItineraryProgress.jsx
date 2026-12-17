function countStop(counts, stop) {
  if (stop.status === "visited") {
    counts.visited += 1;
  } else if (stop.status === "skipped") {
    counts.skipped += 1;
  } else {
    counts.planned += 1;
  }
}

export default function ItineraryProgress({ stops }) {
  if (stops.length === 0) return null;

  const total = { visited: 0, planned: 0, skipped: 0 };
  const days = new Map();

  for (const stop of stops) {
    const dayNumber = Number(stop.dayNumber);
    const day = days.get(dayNumber) ?? { visited: 0, planned: 0, skipped: 0 };

    countStop(total, stop);
    countStop(day, stop);
    days.set(dayNumber, day);
  }

  const activeStops = total.visited + total.planned;
  const progress = activeStops ? Math.round((total.visited / activeStops) * 100) : 0;
  const sortedDays = [...days].sort(([a], [b]) => a - b);

  return (
    <details className="mt-5 rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer text-sm font-semibold">
        Trip progress
        <span className="ml-2 font-normal tabular-nums text-muted-foreground">
          {activeStops > 0
            ? `${total.visited} of ${activeStops} visited`
            : "All stops skipped"}
        </span>
      </summary>

      {activeStops > 0 && (
        <>
          <progress
            aria-label="Percentage of stops visited, excluding skipped stops"
            value={progress}
            max={100}
            className="mt-3 block h-2 w-full accent-primary"
          />
          <p className="mt-2 text-xs tabular-nums text-muted-foreground">
            {progress}% visited. Skipped stops are excluded from this percentage.
          </p>
        </>
      )}

      <ul className="mt-3 divide-y divide-border">
        {sortedDays.map(([dayNumber, day]) => (
          <li
            key={dayNumber}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5 text-sm"
          >
            <span className="font-semibold">Day {dayNumber}</span>
            <span className="tabular-nums text-muted-foreground">
              {day.visited} visited · {day.planned} planned · {day.skipped} skipped
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
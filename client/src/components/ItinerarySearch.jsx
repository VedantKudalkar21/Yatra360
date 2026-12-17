import { useId, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function normalizeSearch(value) {
  return String(value ?? "").normalize("NFC").toLocaleLowerCase("en-IN");
}

export default function ItinerarySearch({ stops = [], onSelectDay }) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const terms = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);

  const matches = terms.length
    ? stops
        .filter((stop) => {
          const searchableText = normalizeSearch(`${stop.title ?? ""} ${stop.place ?? ""}`);
          return terms.every((term) => searchableText.includes(term));
        })
        .sort(
          (a, b) =>
            Number(a.dayNumber) - Number(b.dayNumber) ||
            (a.startTime ?? "").localeCompare(b.startTime ?? "")
        )
    : [];

  function openResult(dayNumber) {
    onSelectDay(Number(dayNumber));
    setQuery("");
  }

  return (
    <div className="mt-5 min-w-0">
      <label htmlFor={searchId} className="mb-2 block text-sm font-semibold">
        Find a stop
      </label>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={searchId}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by title or place"
            autoComplete="off"
            className="h-11 pl-9"
          />
        </div>

        {query && (
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0"
            onClick={() => setQuery("")}
          >
            Clear
          </Button>
        )}
      </div>

      {terms.length > 0 && (
        <div className="mt-3 rounded-xl border border-border bg-card">
          <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
            {matches.length === 0
              ? "No matching stops."
              : `${matches.length} ${matches.length === 1 ? "stop" : "stops"} found`}
          </p>

          {matches.length > 0 && (
            <ul className="max-h-64 divide-y divide-border overflow-y-auto border-t border-border">
              {matches.map((stop) => (
                <li key={stop._id}>
                  <button
                    type="button"
                    onClick={() => openResult(stop.dayNumber)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-semibold">
                        {stop.title}
                      </span>
                      <span className="block break-words text-xs tabular-nums text-muted-foreground">
                        Day {stop.dayNumber}
                        {stop.startTime && ` · ${stop.startTime}`}
                        {stop.place && ` · ${stop.place}`}
                      </span>
                    </span>

                    <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
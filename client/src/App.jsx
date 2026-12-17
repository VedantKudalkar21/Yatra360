import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Compass,
  LayoutGrid,
  Map,
  MapPin,
  Moon,
  Plus,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import CreateTripForm from "@/components/CreateTripForm";
import TripCover from "@/components/TripCover";
import TripExpenses from "@/components/TripExpenses";
import TripItinerary from "@/components/TripItinerary";
import TripMap from "@/components/TripMap";
import { InviteTripDrawer, JoinTripDrawer } from "@/components/TripSharing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPaise } from "@/lib/expenseBalances.mjs";

const ease = [0.22, 1, 0.36, 1];

const views = [
  { id: "trips", label: "Trips", icon: LayoutGrid },
  { id: "travelers", label: "Travelers", icon: Users },
  { id: "expenses", label: "Expenses", icon: Wallet },
  { id: "itinerary", label: "Itinerary", icon: CalendarDays },
  { id: "map", label: "Map", icon: Map },
];

async function getList(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);

  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("Expected a list");

  return data;
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
        <Compass className="size-5" aria-hidden="true" />
      </span>
      <span className="text-lg font-bold tracking-tight sm:text-xl">Yatra360</span>
    </div>
  );
}

function Navigation({ activeView, onNavigate, mobile = false }) {
  const reduceMotion = useReducedMotion();

  return (
    <nav
      aria-label="Trip workspace"
      className={mobile
        ? "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
        : ""}
    >
      <div className={mobile ? "mx-auto grid max-w-lg grid-cols-5 gap-1 p-2" : "grid gap-1.5"}>
        {views.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;

          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onNavigate(id)}
              className={`relative isolate flex min-h-12 cursor-pointer items-center rounded-xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                mobile
                  ? "flex-col justify-center gap-1 px-0.5 py-2 text-[11px]"
                  : "gap-2 px-3 text-sm"
              } ${active ? "text-primary" : "text-muted-foreground hover:bg-muted"}`}
            >
              {active && (
                <motion.span
                  aria-hidden="true"
                  layoutId={reduceMotion ? undefined : mobile ? "mobile-nav" : "desktop-nav"}
                  transition={{ layout: { duration: 0.24, ease } }}
                  className="absolute inset-0 -z-10 rounded-xl border border-primary/15 bg-primary/10"
                />
              )}
              <Icon className="size-[18px] shrink-0" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function TripList({ trips, selectedId, onSelect, error }) {
  const reduceMotion = useReducedMotion();

  return (
    <section className="min-w-0">
      <h2 className="text-sm font-bold">My trips</h2>

      {error && <p role="alert" className="mt-3 text-sm text-debit">{error}</p>}
      {!error && trips === null && <p role="status" className="mt-3 text-sm">Loading trips…</p>}
      {trips?.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">Create or join a trip to get started.</p>
      )}

      {trips?.length > 0 && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {trips.map((trip) => {
            const active = trip._id === selectedId;

            return (
              <li key={trip._id} className="min-w-0">
                <motion.button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect(trip._id)}
                  whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                  transition={{ duration: 0.18, ease }}
                  className={`flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    active ? "border-primary/30 bg-primary/5" : "border-border bg-card hover:bg-muted"
                  }`}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <MapPin className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-bold">{trip.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {trip.destinations.join(" · ")}
                    </span>
                    {trip.accessRole === "viewer" && (
                      <span className="mt-1 block text-xs font-semibold text-secondary">Shared trip</span>
                    )}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </motion.button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function StatCard({ label, value, icon: Icon, tone, onClick }) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={reduceMotion ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.18, ease }}
      className="min-w-0 cursor-pointer rounded-2xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
    >
      <span className="flex items-center justify-between gap-2">
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <ArrowUpRight className="hidden size-4 text-muted-foreground sm:block" aria-hidden="true" />
      </span>
      <span className="mt-3 block text-xs font-semibold text-muted-foreground sm:text-sm">{label}</span>
      <span className="mt-1 block [overflow-wrap:anywhere] text-sm font-bold tabular-nums tracking-tight min-[375px]:text-base sm:text-2xl">
        {value}
      </span>
    </motion.button>
  );
}

function TripOverview({ trip, onNavigate }) {
  const [summary, setSummary] = useState(null);
  const tripId = trip._id;

  useEffect(() => {
    const controller = new AbortController();
    const base = `/api/trips/${tripId}`;

    async function loadSummary() {
      const [expenses, itinerary] = await Promise.allSettled([
        getList(`${base}/expenses`, controller.signal),
        getList(`${base}/itinerary`, controller.signal),
      ]);

      if (controller.signal.aborted) return;

      setSummary({
        totalPaise: expenses.status === "fulfilled"
          ? expenses.value.reduce((sum, entry) => sum + BigInt(entry.amountPaise), 0n)
          : null,
        stops: itinerary.status === "fulfilled" ? itinerary.value : null,
      });
    }

    loadSummary();
    return () => controller.abort();
  }, [tripId]);

  const stops = summary?.stops;
  const visited = stops?.filter((stop) => stop.status === "visited").length;
  const nextStop = stops?.find((stop) => stop.status === "planned");

  return (
    <div className="grid gap-4 sm:gap-5">
      <TripCover trip={trip} />

      {trip.accessRole === "owner" && (
        <div className="flex justify-end">
          <InviteTripDrawer trip={trip} />
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <StatCard
          label="Travelers"
          value={trip.members?.length ?? 0}
          icon={Users}
          tone="bg-primary/10 text-primary"
          onClick={() => onNavigate("travelers")}
        />
        <StatCard
          label="Total spent"
          value={summary === null ? "…" : summary.totalPaise === null ? "—" : formatPaise(summary.totalPaise)}
          icon={Wallet}
          tone="bg-warning/15 text-warning-text"
          onClick={() => onNavigate("expenses")}
        />
        <StatCard
          label="Stops visited"
          value={summary === null ? "…" : stops ? `${visited}/${stops.length}` : "—"}
          icon={CalendarDays}
          tone="bg-success/15 text-credit"
          onClick={() => onNavigate("itinerary")}
        />
      </div>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <MapPin className="size-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold">Next planned stop</h2>
            {nextStop ? (
              <>
                <p className="mt-1 break-words">{nextStop.title}</p>
                <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                  Day {nextStop.dayNumber} · {nextStop.startTime}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {summary === null
                  ? "Loading itinerary…"
                  : stops === null ? "Itinerary unavailable." : "No upcoming stops."}
              </p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => onNavigate("itinerary")}
          className="h-11 text-secondary shadow-none"
        >
          Open itinerary
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </section>
    </div>
  );
}

function TripMembers({ trip, onTripUpdated }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const members = trip.members ?? [];

  async function addMember(event) {
    event.preventDefault();
    if (saving) return;

    const memberName = name.trim();
    if (!memberName) {
      setMessage("Enter a traveler’s name.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch(`/api/trips/${trip._id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: memberName }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || !result?._id) {
        setMessage(result?.message ?? "Could not add the traveler. Try again.");
        return;
      }

      onTripUpdated(result);
      setName("");
      setMessage(`${memberName} was added.`);
    } catch {
      setMessage("Could not reach the server. Check that Express is running.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-7">
      <h1 className="break-words font-editorial text-4xl">Travelers in {trip.name}</h1>

      {members.length ? (
        <ul className="mt-4 divide-y divide-border">
          {members.map((member) => (
            <li key={member._id} className="flex items-center gap-3 py-3">
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary"
              >
                {Array.from(member.name.trim())[0]?.toLocaleUpperCase()}
              </span>
              <span className="min-w-0 break-words font-semibold">{member.name}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No travelers added yet.</p>
      )}

      {trip.accessRole === "owner" && (
        <form onSubmit={addMember} className="mt-5 border-t border-border pt-5">
          <label htmlFor="traveler-name" className="text-sm font-semibold">Traveler’s name</label>
          <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input
              id="traveler-name"
              required
              maxLength={80}
              disabled={saving}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-11 shadow-none"
            />
            <Button type="submit" disabled={saving} className="h-11 px-5 font-bold shadow-none">
              {saving ? "Adding…" : "Add traveler"}
            </Button>
          </div>
          {message && <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}
        </form>
      )}
    </section>
  );
}

export default function App() {
  const [trips, setTrips] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [view, setView] = useState("trips");
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState("");
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem("yatra360-theme");
      if (saved === "dark" || saved === "light") return saved === "dark";
    } catch {
      // Use the system theme when browser storage is unavailable.
    }

    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);

    try {
      localStorage.setItem("yatra360-theme", dark ? "dark" : "light");
    } catch {
      // The theme still applies for the current session.
    }
  }, [dark]);

  useEffect(() => {
    const controller = new AbortController();

    getList("/api/trips", controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;

        setTrips(data);
        const jaipurTrip = data.find((trip) =>
          trip.destinations.some((city) => city.trim().toLowerCase() === "jaipur")
        );
        setSelectedId(jaipurTrip?._id ?? data[0]?._id ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("Could not load trips. Check that Express is running, then refresh.");
        }
      });

    return () => controller.abort();
  }, []);

  const selectedTrip = trips?.find((trip) => trip._id === selectedId);
  const ThemeIcon = dark ? Sun : Moon;
  const CreateIcon = showCreate ? X : Plus;

  function openView(nextView) {
    setView(nextView);
    setShowCreate(false);
    window.scrollTo(0, 0);
  }

  function selectTrip(tripId) {
    setSelectedId(tripId);
    openView("trips");
  }

  function toggleCreate() {
    setView("trips");
    setShowCreate((current) => !current);
    window.scrollTo(0, 0);
  }

  function addTripToWorkspace(trip) {
    setTrips((current) => [trip, ...(current ?? []).filter((item) => item._id !== trip._id)]);
    selectTrip(trip._id);
  }

  function handleTripUpdated(updatedTrip) {
    setTrips((current) =>
      current.map((trip) => (trip._id === updatedTrip._id ? updatedTrip : trip))
    );
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-border bg-card px-4 py-5 lg:flex">
        <Brand />
        {selectedTrip && <Navigation activeView={view} onNavigate={openView} />}
        <div className="border-t border-border pt-5">
          <TripList trips={trips} selectedId={selectedId} onSelect={selectTrip} error={error} />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-border bg-card">
          <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
            <div className="lg:hidden"><Brand /></div>

            <div className="hidden min-w-0 items-center gap-2 text-sm lg:flex">
              <button
                type="button"
                onClick={() => openView("trips")}
                className="min-h-11 shrink-0 cursor-pointer font-semibold text-muted-foreground hover:text-primary"
              >
                My trips
              </button>
              {selectedTrip && (
                <>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="truncate font-bold">{selectedTrip.name}</span>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
                onClick={() => setDark((current) => !current)}
                className="size-11 rounded-xl shadow-none"
              >
                <ThemeIcon className="size-[18px]" aria-hidden="true" />
              </Button>

              {trips !== null && (
                <>
                  <JoinTripDrawer onJoined={addTripToWorkspace} />
                  <Button
                    type="button"
                    aria-label={showCreate ? "Close new trip form" : "New trip"}
                    aria-expanded={showCreate}
                    onClick={toggleCreate}
                    className="h-11 rounded-xl px-3 font-bold shadow-none"
                  >
                    <CreateIcon className="size-[18px]" aria-hidden="true" />
                    <span className="hidden min-[480px]:inline">
                      {showCreate ? "Close form" : "New trip"}
                    </span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </header>

        <main
          data-trip-view={view}
          className="mx-auto grid max-w-6xl gap-5 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 lg:pb-8"
        >
          {selectedTrip?.accessRole === "viewer" && !showCreate && (
            <p className="justify-self-start rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-secondary">
              Shared trip · View only
            </p>
          )}

          {view === "trips" && showCreate && (
            <CreateTripForm onTripCreated={addTripToWorkspace} />
          )}

          {view === "trips" && !showCreate && selectedTrip && (
            <TripOverview key={selectedTrip._id} trip={selectedTrip} onNavigate={openView} />
          )}

          {view === "trips" && !selectedTrip && !showCreate && (
            <section className="rounded-3xl border border-border bg-card p-6 sm:p-9">
              <h1 className="font-editorial text-5xl">Your trips</h1>
              {error ? (
                <p role="alert" className="mt-3 text-sm text-debit">{error}</p>
              ) : trips === null ? (
                <p role="status" className="mt-3 text-sm text-muted-foreground">Loading trips…</p>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Create a trip or join one with an invite code.
                </p>
              )}
            </section>
          )}

          {view === "trips" && selectedTrip && (
            <div className="rounded-2xl border border-border bg-card p-4 lg:hidden">
              <TripList trips={trips} selectedId={selectedId} onSelect={selectTrip} error={error} />
            </div>
          )}

          {view === "travelers" && selectedTrip && (
            <TripMembers key={selectedTrip._id} trip={selectedTrip} onTripUpdated={handleTripUpdated} />
          )}

          {view === "expenses" && selectedTrip && (
            <TripExpenses key={selectedTrip._id} trip={selectedTrip} />
          )}

          {view === "itinerary" && selectedTrip && (
            <TripItinerary key={selectedTrip._id} trip={selectedTrip} />
          )}

          {view === "map" && selectedTrip && (
            <TripMap key={selectedTrip._id} trip={selectedTrip} />
          )}
        </main>
      </div>

      {selectedTrip && <Navigation activeView={view} onNavigate={openView} mobile />}
    </div>
  );
}
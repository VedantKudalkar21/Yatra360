import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CalendarDays,
  CheckCheck,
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
import TripCover, { TripPhotoGallery } from "@/components/TripCover";
import TodayItinerary from "@/components/TodayItinerary";
import TripDatesCard from "@/components/TripDatesCard";
import TripBudgetCard from "@/components/TripBudgetCard";
import TripNotes from "@/components/TripNotes";
import TripPackingChecklist, { getPackingSummary } from "@/components/TripPackingChecklist";
import TripExpenses from "@/components/TripExpenses";
import TripItinerary from "@/components/TripItinerary";
import TripMap from "@/components/TripMap";
import { InviteTripDrawer, JoinTripDrawer } from "@/components/TripSharing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPaise } from "@/lib/expenseBalances.mjs";

const ease = [0.22, 1, 0.36, 1];

const views = [
  { id: "trips", label: "Overview", icon: LayoutGrid },
  { id: "itinerary", label: "Itinerary", icon: CalendarDays },
  { id: "expenses", label: "Expenses", icon: Wallet },
  { id: "map", label: "Tracking", icon: Map },
  { id: "checklist", label: "Checklist", icon: CheckCheck },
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
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-primary/35 text-primary">
        <Compass className="size-5" aria-hidden="true" />
      </span>
      <span className="font-editorial text-3xl leading-none text-secondary">Yatra<span className="text-primary">360</span></span>
    </div>
  );
}

function Navigation({ activeView, onNavigate, mobile = false }) {
  const reduceMotion = useReducedMotion();

  return (
    <nav
      aria-label="Trip workspace"
      className={mobile
        ? "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] xl:hidden"
        : "hidden xl:block"}
    >
      <div className={mobile ? "mx-auto grid max-w-lg grid-cols-5 gap-1 p-2" : "flex flex-wrap items-center gap-1"}>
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
                  className="absolute inset-0 -z-10 rounded-xl bg-primary/10"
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
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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

function StatCard({ label, value, detail, icon: Icon, tone, onClick }) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={reduceMotion ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.18, ease }}
      className="min-w-0 cursor-pointer rounded-2xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        {label}
      </span>
      <span className="mt-2 block font-editorial text-3xl leading-none tabular-nums [overflow-wrap:anywhere] sm:text-4xl">
        {value}
      </span>
      <span className="mt-1.5 block text-xs text-muted-foreground">{detail}</span>
    </motion.button>
  );
}

function TripOverview({ trip, onNavigate, onTripUpdated }) {
  const [summary, setSummary] = useState(null);
  const [today, setToday] = useState(null);
  const tripId = trip._id;
  const datesUrl = `/api/trips/${tripId}/dates`;
  const members = trip.members ?? [];
  const packing = getPackingSummary(tripId);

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
        expenses: expenses.status === "fulfilled" ? expenses.value : null,
        stops: itinerary.status === "fulfilled" ? itinerary.value : null,
      });
    }

    loadSummary();
    return () => controller.abort();
  }, [tripId]);

  const stops = summary?.stops;
  const expenses = summary?.expenses;
  const totalPaise = expenses?.reduce((sum, entry) => sum + BigInt(entry.amountPaise), 0n);
  const visited = stops?.filter((stop) => stop.status === "visited").length;
  const recentExpenses = expenses?.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 3);

  function openToday() {
    onNavigate("itinerary");
  }

  return (
    <div className="grid gap-5 sm:gap-6">
      <TripCover trip={trip} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-editorial text-4xl">Trip overview</h2>
        {trip.accessRole === "owner" && <InviteTripDrawer trip={trip} />}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total expenses"
          value={summary === null ? "…" : totalPaise === undefined ? "—" : formatPaise(totalPaise)}
          detail={expenses ? `${expenses.length} recorded` : "Shared spending"}
          icon={Wallet}
          tone="bg-primary/10 text-primary"
          onClick={() => onNavigate("expenses")}
        />
        <StatCard
          label="Travelers"
          value={members.length}
          detail="View trip members"
          icon={Users}
          tone="bg-accent text-secondary"
          onClick={() => onNavigate("travelers")}
        />
        <StatCard
          label="Itinerary stops"
          value={summary === null ? "…" : stops ? stops.length : "—"}
          detail={stops ? `${visited} visited` : "View itinerary"}
          icon={CalendarDays}
          tone="bg-warning/15 text-warning-text"
          onClick={openToday}
        />
        <StatCard
          label="Checklist"
          value={`${packing.packed} / ${packing.total}`}
          detail="Items packed"
          icon={CheckCheck}
          tone="bg-success/10 text-credit"
          onClick={() => onNavigate("checklist")}
        />
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[1.1fr_1fr]">
        <div className="grid min-w-0 gap-3">
          {stops && (
            <div className="empty:hidden">
              <TodayItinerary
                datesUrl={datesUrl}
                stops={stops}
                activeDay={today?.dayNumber}
                onTodayDayChange={setToday}
              />
            </div>
          )}

          {(!stops || !today?.dayNumber) && (
            <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <h2 className="font-editorial text-3xl">Today’s itinerary</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {summary === null ? "Loading itinerary…" : stops === null ? "Itinerary unavailable." : !today ? "Loading trip dates…" : "No trip day scheduled for today."}
              </p>
            </section>
          )}

          <Button type="button" variant="outline" onClick={openToday} className="justify-self-start">
            Full itinerary
          </Button>
        </div>

        <section className="rounded-2xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
            <h2 className="font-editorial text-3xl">Recent expenses</h2>
            <Button type="button" variant="ghost" onClick={() => onNavigate("expenses")} className="text-primary">
              View all
            </Button>
          </div>

          {recentExpenses?.length ? (
            <ul className="divide-y divide-border px-4 sm:px-5">
              {recentExpenses.map((entry) => (
                <li key={entry._id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{entry.description}</p>
                    <p className="text-xs text-muted-foreground">
                      Paid by {members.find((member) => member._id === entry.paidBy)?.name ?? "Unknown traveler"}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold tabular-nums">{formatPaise(entry.amountPaise)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted-foreground sm:px-5">
              {summary === null ? "Loading expenses…" : expenses === null ? "Expenses unavailable." : "No expenses recorded yet."}
            </p>
          )}
        </section>
      </div>

      <TripPhotoGallery destinations={trip.destinations ?? []} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <TripDatesCard trip={trip} onDatesSaved={(dates) => onTripUpdated({ _id: tripId, ...dates })} />
        <TripBudgetCard trip={trip} />
      </div>
      <TripNotes tripId={tripId} />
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
      // Use the light journal palette when browser storage is unavailable.
    }

    return false;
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
        setSelectedId(data[0]?._id ?? null);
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
      current.map((trip) => (trip._id === updatedTrip._id ? { ...trip, ...updatedTrip } : trip))
    );
  }

  return (
    <div className="min-h-dvh">
      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-border bg-card">
          <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
            <Brand />
            {selectedTrip && <Navigation activeView={view} onNavigate={openView} />}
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
          className="mx-auto grid max-w-6xl gap-5 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 xl:pb-8"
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
            <TripOverview key={selectedTrip._id} trip={selectedTrip} onNavigate={openView} onTripUpdated={handleTripUpdated} />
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
            <div className="rounded-2xl border border-border bg-card p-4">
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

          {view === "checklist" && selectedTrip && (
            <section className="grid gap-4">
              <h1 className="font-editorial text-4xl">Trip checklist</h1>
              <TripPackingChecklist key={selectedTrip._id} tripId={selectedTrip._id} initiallyOpen />
            </section>
          )}
        </main>
      </div>

      {selectedTrip && <Navigation activeView={view} onNavigate={openView} mobile />}
    </div>
  );
}
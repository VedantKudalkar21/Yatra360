import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CreateTripForm({ onTripCreated }) {
  const [name, setName] = useState("");
  const [cities, setCities] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const reduceMotion = useReducedMotion();

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    const destinations = cities.split(",").map((city) => city.trim()).filter(Boolean);

    if (!name.trim() || destinations.length === 0) {
      setMessage("Enter a trip name and at least one destination.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), destinations }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => null);
        setMessage(error?.message ?? "Could not save the trip. Try again.");
        return;
      }

      const trip = await response.json();
      onTripCreated(trip);
      setName("");
      setCities("");
      setMessage(`${trip.name} was added to My Trips.`);
    } catch {
      setMessage("Could not reach the server. Check that Express is running.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-xl border border-border bg-card p-5"
    >
      <h2 className="font-editorial text-3xl">Create a trip</h2>

      <label className="grid gap-2 text-sm font-semibold">
        Trip name
        <Input
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Kerala Escape"
          className="h-11 shadow-none"
        />
      </label>

      <label className="grid gap-2 text-sm font-semibold">
        Destinations
        <Input
          required
          value={cities}
          onChange={(event) => setCities(event.target.value)}
          placeholder="Kochi, Munnar, Alleppey"
          aria-describedby="destination-hint"
          className="h-11 shadow-none"
        />
        <span id="destination-hint" className="font-normal text-muted-foreground">
          Separate cities with commas, in travel order.
        </span>
      </label>

      <motion.div
        whileTap={reduceMotion || saving ? undefined : { scale: 0.985 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        <Button type="submit" disabled={saving} className="h-11 w-full text-xl font-bold shadow-none">
          {saving ? "Saving…" : "Create trip"}
        </Button>
      </motion.div>

      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    </form>
  );
}
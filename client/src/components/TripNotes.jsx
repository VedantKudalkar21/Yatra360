import { useState } from "react";
import { Button } from "@/components/ui/button";

function loadNotes(storageKey) {
  try {
    return localStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
}

export default function TripNotes({ tripId }) {
  const storageKey = `yatra360:notes:${tripId}`;
  const [savedNotes, setSavedNotes] = useState(() => loadNotes(storageKey));
  const [draft, setDraft] = useState(savedNotes);
  const [message, setMessage] = useState("");

  function saveNotes(event) {
    event.preventDefault();

    try {
      localStorage.setItem(storageKey, draft);
      setSavedNotes(draft);
      setMessage("Notes saved.");
    } catch {
      setMessage("Could not save notes in this browser.");
    }
  }

  return (
    <form
      onSubmit={saveNotes}
      className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <label className="grid gap-2">
        <span className="font-semibold">Trip notes</span>
        <textarea
          rows={3}
          maxLength={2000}
          value={draft}
          placeholder="e.g. Meet at the hotel entrance at 8 AM"
          onChange={(event) => {
            setDraft(event.target.value);
            setMessage("");
          }}
          className="w-full resize-y rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="min-h-11" disabled={draft === savedNotes}>
          Save notes
        </Button>
        <p role="status" className="text-sm text-muted-foreground">{message}</p>
      </div>
    </form>
  );
}
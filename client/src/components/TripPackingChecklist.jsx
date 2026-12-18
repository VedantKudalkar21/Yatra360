import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const starterItems = [
  { name: "ID card", packed: false },
  { name: "Tickets or booking confirmations", packed: false },
  { name: "Phone charger", packed: false },
  { name: "Water bottle", packed: false },
];

function loadItems(storageKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));

    if (
      Array.isArray(saved) &&
      saved.every(
        (item) => typeof item?.name === "string" && typeof item.packed === "boolean"
      )
    ) {
      return saved;
    }
  } catch {
    // Use the starter checklist if browser storage is unavailable.
  }

  return starterItems;
}

export function getPackingSummary(tripId) {
  const items = loadItems(`yatra360:packing:${tripId}`);
  return { packed: items.filter((item) => item.packed).length, total: items.length };
}

export default function TripPackingChecklist({ tripId, initiallyOpen = false }) {
  const storageKey = `yatra360:packing:${tripId}`;
  const [items, setItems] = useState(() => loadItems(storageKey));
  const [draft, setDraft] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const [storageError, setStorageError] = useState(false);

  const packedCount = items.filter((item) => item.packed).length;

  function saveItems(nextItems) {
    setItems(nextItems);

    try {
      localStorage.setItem(storageKey, JSON.stringify(nextItems));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function addItem(event) {
    event.preventDefault();

    const name = draft.trim();
    if (!name) return;

    if (items.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
      setDuplicate(true);
      return;
    }

    saveItems([...items, { name, packed: false }]);
    setDraft("");
    setDuplicate(false);
  }

  function toggleItem(name) {
    saveItems(
      items.map((item) =>
        item.name === name ? { ...item, packed: !item.packed } : item
      )
    );
  }

  return (
    <details open={initiallyOpen || undefined} className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <summary className="cursor-pointer font-semibold">
        Packing checklist
        <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">
          {packedCount} of {items.length} packed
        </span>
      </summary>

      <form onSubmit={addItem} className="mt-4 flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 basis-48 gap-1.5 text-sm font-semibold">
          Packing item
          <Input
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setDuplicate(false);
            }}
            placeholder="e.g. Power bank"
            maxLength={80}
            className="h-11"
          />
        </label>

        <Button type="submit" disabled={!draft.trim()} className="h-11">
          Add item
        </Button>
      </form>

      {duplicate && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          That item is already on your list.
        </p>
      )}

      {storageError && (
        <p role="status" className="mt-2 text-sm text-debit">
          Browser storage is unavailable. Your changes may be lost when you reload.
        </p>
      )}

      {items.length > 0 && (
        <ul className="mt-3 divide-y divide-border">
          {items.map((item) => (
            <li key={item.name} className="flex items-center gap-2">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={item.packed}
                  onChange={() => toggleItem(item.name)}
                  className="size-4 shrink-0 accent-primary"
                />

                <span className={`break-words ${item.packed ? "text-muted-foreground line-through" : ""}`}>
                  {item.name}
                </span>
              </label>

              <Button
                type="button"
                variant="ghost"
                className="size-11 shrink-0 text-muted-foreground"
                aria-label={`Remove ${item.name}`}
                onClick={() => saveItems(items.filter((entry) => entry.name !== item.name))}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
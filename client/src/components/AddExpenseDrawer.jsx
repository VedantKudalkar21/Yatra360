import { useEffect, useRef, useState } from "react";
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
import { createRequestId, formatPaise, parsePaise } from "@/lib/expenseBalances.mjs";
import "@/drawer-motion.css";

const selectClass =
  "h-11 w-full rounded-md border border-input bg-card px-3 text-base " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const splitOptions = [
  { id: "equal", label: "Split equally" },
  { id: "custom", label: "Custom amounts" },
  { id: "percentage", label: "By percentage" },
  { id: "shares", label: "By weighted shares" },
];

const splitFields = {
  custom: { label: "Amount (₹)", inputMode: "decimal", maxLength: 17 },
  percentage: { label: "Percentage (%)", inputMode: "decimal", maxLength: 6 },
  shares: { label: "Weight", inputMode: "numeric", maxLength: 16 },
};

const splitInputErrors = {
  custom: "Enter a positive amount for each selected traveler.",
  percentage: "Enter a percentage from 0.01 to 100 for each selected traveler.",
  shares: "Enter a positive whole-number weight for each selected traveler.",
};

function parseSplitValue(input, method) {
  const value = input.trim();

  if (method === "shares") {
    if (!/^\d+$/.test(value)) return null;

    const weight = Number(value);
    return Number.isSafeInteger(weight) && weight > 0 ? weight : null;
  }

  const units = parsePaise(value);

  if (method === "percentage" && units !== null && units > 10000) {
    return null;
  }

  return units;
}

function formatPercent(units) {
  const fraction = String(units % 100n).padStart(2, "0").replace(/0+$/, "");
  return `${units / 100n}${fraction ? `.${fraction}` : ""}%`;
}

function SplitProgress({ method, assigned, difference }) {
  if (method === "equal") return null;

  if (method === "shares") {
    return (
      <div className="rounded-xl bg-muted p-3 text-sm tabular-nums">
        <p>{assigned.toString()} total weight</p>
        <p className="mt-1 text-muted-foreground">
          A traveler with weight 2 pays twice the share of someone with weight 1.
        </p>
      </div>
    );
  }

  const formatValue = method === "percentage" ? formatPercent : formatPaise;
  const absoluteDifference = difference === null
    ? null
    : difference < 0n ? -difference : difference;

  return (
    <div className="rounded-xl bg-muted p-3 text-sm tabular-nums">
      <p>Assigned {formatValue(assigned)}</p>
      {difference !== null && (
        <p className={difference < 0n ? "mt-1 text-debit" : "mt-1 text-muted-foreground"}>
          {difference === 0n
            ? method === "percentage" ? "Percentages total 100%." : "Shares match the expense total."
            : difference > 0n
              ? `${formatValue(absoluteDifference)} left to assign`
              : `${formatValue(absoluteDifference)} over the total`}
        </p>
      )}
    </div>
  );
}

function useDrawerViewport(open) {
  const [bounds, setBounds] = useState(null);

  useEffect(() => {
    if (!open) return;

    const viewport = window.visualViewport;
    let frame = 0;

    function measure() {
      const layoutHeight = window.innerHeight;
      const visibleHeight = viewport?.height ?? layoutHeight;
      const visibleTop = viewport?.offsetTop ?? 0;
      const height = Math.min(704, Math.floor(visibleHeight * 0.9));
      const bottom = Math.max(0, Math.round(layoutHeight - visibleHeight - visibleTop));

      setBounds((current) =>
        current?.height === height && current?.bottom === bottom
          ? current
          : { height, bottom }
      );
    }

    function scheduleMeasure() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }

    measure();
    window.addEventListener("resize", scheduleMeasure);
    viewport?.addEventListener("resize", scheduleMeasure);
    viewport?.addEventListener("scroll", scheduleMeasure);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", scheduleMeasure);
      viewport?.removeEventListener("resize", scheduleMeasure);
      viewport?.removeEventListener("scroll", scheduleMeasure);
    };
  }, [open]);

  return bounds;
}

export default function AddExpenseDrawer({ tripId, members, categories, onSave }) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("other");
  const [paidBy, setPaidBy] = useState("");
  const [splitMethod, setSplitMethod] = useState("equal");
  const [excludedIds, setExcludedIds] = useState([]);
  const [splitInputs, setSplitInputs] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const lastRequest = useRef(null);
  const bounds = useDrawerViewport(open);

  const payerId = paidBy || members[0]._id;
  const participantIds = members
    .filter((member) => !excludedIds.includes(member._id))
    .map((member) => member._id);

  const amountPaise = parsePaise(amount);
  const splitField = splitFields[splitMethod];

  const entries = splitField
    ? participantIds.map((memberId) => ({
        memberId,
        value: parseSplitValue(splitInputs[memberId] ?? "", splitMethod),
      }))
    : [];

  const assigned = entries.reduce((total, entry) => total + BigInt(entry.value ?? 0), 0n);

  let difference = null;

  if (splitMethod === "percentage") {
    difference = 10000n - assigned;
  } else if (splitMethod === "custom" && amountPaise !== null) {
    difference = BigInt(amountPaise) - assigned;
  }

  function toggleTraveler(memberId) {
    setExcludedIds((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId]
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    if (!description.trim() || amountPaise === null || !participantIds.length) {
      setError("Enter a description, a valid amount, and at least one traveler.");
      return;
    }

    if (entries.some((entry) => entry.value === null)) {
      setError(splitInputErrors[splitMethod]);
      return;
    }

    if (difference !== null && difference !== 0n) {
      setError(splitMethod === "percentage"
        ? "Percentages must total 100%."
        : "Custom shares must add up to the expense total.");
      return;
    }

    const payload = {
      description: description.trim(),
      category,
      amountPaise,
      paidBy: payerId,
      participantIds,
      splitMethod,
    };

    if (splitMethod === "custom") {
      payload.customShares = entries.map(({ memberId, value }) => ({
        memberId,
        sharePaise: value,
      }));
    }

    if (splitMethod === "percentage" || splitMethod === "shares") {
      payload.weightedShares = entries.map(({ memberId, value }) => ({
        memberId,
        weight: value,
      }));
    }

    const fingerprint = JSON.stringify(payload);

    if (lastRequest.current?.fingerprint !== fingerprint) {
      lastRequest.current = { fingerprint, id: createRequestId() };
    }

    setSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/trips/${tripId}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, requestId: lastRequest.current.id }),
      });

      const expense = await response.json().catch(() => null);

      if (!response.ok || !expense?._id) {
        setError(expense?.message ?? "Could not save the expense. Try again.");
        return;
      }

      onSave(expense);
      lastRequest.current = null;
      setDescription("");
      setAmount("");
      setCategory("other");
      setPaidBy("");
      setSplitMethod("equal");
      setExcludedIds([]);
      setSplitInputs({});
      setOpen(false);
    } catch {
      setError("Could not reach the server. Try saving again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => { if (!saving) setOpen(next); }}
      dismissible={!saving}
      repositionInputs={false}
    >
      <DrawerTrigger asChild>
        <Button type="button" className="h-11 w-full font-bold shadow-none sm:w-auto">
          Add expense
        </Button>
      </DrawerTrigger>

      <DrawerContent
        className="mx-auto flex w-full max-w-md flex-col overflow-hidden border-border bg-card"
        style={{
          height: bounds?.height ?? "min(90dvh, 44rem)",
          maxHeight: "none",
          bottom: bounds?.bottom ?? 0,
        }}
      >
        <DrawerHeader className="shrink-0 px-5 py-3 text-left">
          <DrawerTitle className="font-editorial text-3xl font-normal">Add expense</DrawerTitle>
          <DrawerDescription className="text-muted-foreground">
            Choose who paid and how to split the bill.
          </DrawerDescription>
        </DrawerHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div
            data-vaul-no-drag
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2"
          >
            <fieldset disabled={saving} className="grid min-w-0 gap-4 pb-2">
              <label className="grid gap-2 text-sm font-semibold">
                Description
                <Input
                  required
                  maxLength={120}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Dinner at the hotel"
                  className="h-11 text-base shadow-none"
                />
              </label>

              <label className="grid gap-2 text-sm font-semibold">
                Amount (₹)
                <Input
                  required
                  inputMode="decimal"
                  maxLength={17}
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="900.00"
                  className="h-11 text-base tabular-nums shadow-none"
                />
              </label>

              <label className="grid gap-2 text-sm font-semibold">
                Category
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className={selectClass}
                >
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2 text-sm font-semibold">
                Paid by
                <select
                  value={payerId}
                  onChange={(event) => setPaidBy(event.target.value)}
                  className={selectClass}
                >
                  {members.map((member) => (
                    <option key={member._id} value={member._id}>{member.name}</option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2 text-sm font-semibold">
                Split method
                <select
                  value={splitMethod}
                  onChange={(event) => {
                    setSplitMethod(event.target.value);
                    setSplitInputs({});
                    setError("");
                  }}
                  className={selectClass}
                >
                  {splitOptions.map((option) => (
                    <option key={option.id} value={option.id}>{option.label}</option>
                  ))}
                </select>
              </label>

              <fieldset className="min-w-0 rounded-xl border border-border px-3">
                <legend className="px-1 text-sm font-semibold">Split between</legend>

                <div className="divide-y divide-border">
                  {members.map((member) => {
                    const selected = !excludedIds.includes(member._id);

                    return (
                      <div key={member._id} className="py-1">
                        <label className="flex min-h-11 items-center gap-3 py-2 text-sm">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleTraveler(member._id)}
                            className="size-4 shrink-0 accent-secondary"
                          />
                          <span className="min-w-0 break-words">{member.name}</span>
                        </label>

                        {splitField && selected && (
                          <label className="mb-3 grid gap-1.5 text-sm font-semibold">
                            {splitField.label} for {member.name}
                            <Input
                              required
                              inputMode={splitField.inputMode}
                              maxLength={splitField.maxLength}
                              value={splitInputs[member._id] ?? ""}
                              onChange={(event) =>
                                setSplitInputs((current) => ({
                                  ...current,
                                  [member._id]: event.target.value,
                                }))
                              }
                              className="h-11 text-base tabular-nums shadow-none"
                            />
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              <SplitProgress method={splitMethod} assigned={assigned} difference={difference} />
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
                {saving ? "Saving…" : "Save expense"}
              </Button>
            </div>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
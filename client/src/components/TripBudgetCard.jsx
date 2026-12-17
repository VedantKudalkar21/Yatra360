import { useEffect, useRef, useState } from "react";
import { Pencil, Wallet } from "lucide-react";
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
import { formatPaise, parsePaise } from "@/lib/expenseBalances.mjs";
import "@/drawer-motion.css";

const refreshInterval = 5000;

function budgetInputValue(budgetPaise) {
  if (budgetPaise === null) return "";

  const paise = BigInt(budgetPaise);
  const fraction = String(paise % 100n).padStart(2, "0");

  return `${paise / 100n}.${fraction}`;
}

async function budgetRequest(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw Object.assign(
      new Error(data?.message ?? "Could not load or save the budget."),
      { status: response.status }
    );
  }

  return data;
}

function EditBudgetDrawer({ budgetPaise, onSave }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function handleOpenChange(next) {
    if (saving) return;

    if (next) {
      setAmount(budgetInputValue(budgetPaise));
      setError("");
    }

    setOpen(next);
  }

  async function saveLimit(value) {
    if (saving) return;

    setSaving(true);
    setError("");

    try {
      await onSave(value);
      setOpen(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    const paise = parsePaise(amount);

    if (paise === null) {
      setError("Enter a positive amount in rupees with up to two decimal places.");
      return;
    }

    saveLimit(paise);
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
          {budgetPaise === null ? "Set budget" : "Edit budget"}
        </Button>
      </DrawerTrigger>

      <DrawerContent className="mx-auto max-h-[90dvh] max-w-md border-border bg-card">
        <DrawerHeader className="shrink-0 px-5 text-left">
          <DrawerTitle className="font-editorial text-3xl font-normal">
            {budgetPaise === null ? "Set trip budget" : "Edit trip budget"}
          </DrawerTitle>

          <DrawerDescription className="text-muted-foreground">
            Set one spending limit for the whole group.
          </DrawerDescription>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <fieldset disabled={saving} className="grid min-w-0 gap-4">
            <label className="grid gap-2 text-sm font-semibold">
              Budget (₹)
              <Input
                required
                inputMode="decimal"
                maxLength={17}
                placeholder="10000.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="h-11 tabular-nums shadow-none"
              />
            </label>

            {error && <p role="alert" className="text-sm text-debit">{error}</p>}

            <Button type="submit" className="h-11 font-bold shadow-none">
              {saving ? "Saving…" : "Save budget"}
            </Button>

            <div className="flex flex-wrap justify-between gap-2">
              <DrawerClose asChild>
                <Button type="button" variant="outline" className="h-11 shadow-none">
                  Cancel
                </Button>
              </DrawerClose>

              {budgetPaise !== null && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => saveLimit(null)}
                  className="h-11 text-debit"
                >
                  Remove budget
                </Button>
              )}
            </div>
          </fieldset>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

export default function TripBudgetCard({ trip }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const localRevision = useRef(0);
  const url = `/api/trips/${trip._id}/budget`;
  const canEdit = trip.accessRole === "owner";

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let retry = true;

    async function refresh() {
      const revisionAtStart = localRevision.current;

      try {
        const data = await budgetRequest(url, {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        });

        if (controller.signal.aborted) return;

        if (revisionAtStart === localRevision.current) {
          setSummary(data);
        }

        setError("");
      } catch (error) {
        if (controller.signal.aborted) return;

        if ([401, 403, 404].includes(error.status)) {
          retry = false;
          setSummary(null);
          setError("This trip budget is unavailable to your account.");
        } else {
          setError("Could not refresh the budget. Retrying…");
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

  async function saveBudget(budgetPaise) {
    const saved = await budgetRequest(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ budgetPaise }),
      signal: AbortSignal.timeout(10000),
    });

    localRevision.current += 1;

    setSummary((current) =>
      current ? { ...current, budgetPaise: saved.budgetPaise } : current
    );
  }

  const budget = summary?.budgetPaise == null ? null : BigInt(summary.budgetPaise);
  const spent = BigInt(summary?.spentPaise ?? "0");
  const remaining = budget === null ? null : budget - spent;
  const over = remaining !== null && remaining < 0n;
  const usedPercent = budget === null ? null : (spent * 100n) / budget;
  const progress = usedPercent === null
    ? 0
    : Number(usedPercent > 100n ? 100n : usedPercent);

  return (
    <section aria-labelledby="budget-heading" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning/15 text-warning-text">
            <Wallet className="size-[18px]" aria-hidden="true" />
          </span>
          <h2 id="budget-heading" className="font-editorial text-3xl">Trip budget</h2>
        </div>

        {canEdit && summary && (
          <EditBudgetDrawer budgetPaise={summary.budgetPaise} onSave={saveBudget} />
        )}
      </div>

      {error && <p role="status" className="mt-3 text-sm text-debit">{error}</p>}

      {!summary && !error && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">Loading budget…</p>
      )}

      {summary && (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-muted-foreground">Budget</dt>
            <dd className="mt-1 [overflow-wrap:anywhere] font-bold tabular-nums">
              {budget === null ? "Not set" : formatPaise(budget)}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-semibold text-muted-foreground">Spent</dt>
            <dd className="mt-1 [overflow-wrap:anywhere] font-bold tabular-nums">
              {formatPaise(spent)}
            </dd>
          </div>

          {remaining !== null && (
            <div className="min-w-0">
              <dt className="text-xs font-semibold text-muted-foreground">
                {over ? "Over budget" : "Remaining"}
              </dt>
              <dd className={`mt-1 [overflow-wrap:anywhere] font-bold tabular-nums ${
                over ? "text-debit" : "text-credit"
              }`}>
                {formatPaise(over ? -remaining : remaining)}
              </dd>
            </div>
          )}
        </dl>
      )}

      {usedPercent !== null && (
        <div className="mt-4">
          <progress
            aria-label="Trip budget used"
            value={progress}
            max={100}
            className={`block h-2.5 w-full ${over ? "accent-debit" : "accent-primary"}`}
          />
          <p className="mt-2 text-xs font-semibold tabular-nums text-muted-foreground">
            {usedPercent.toString()}% of budget used
          </p>
        </div>
      )}
    </section>
  );
}
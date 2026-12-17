import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { createRequestId, formatPaise, parsePaise } from "@/lib/expenseBalances.mjs";
import "@/drawer-motion.css";

export default function SettlementDrawer({
  tripId,
  transfer,
  open,
  onOpenChange,
  onCloseAutoFocus,
  onSaved,
}) {
  const [amount, setAmount] = useState(() => {
    const limit = BigInt(Number.MAX_SAFE_INTEGER);
    const initial = transfer.amountPaise < limit ? transfer.amountPaise : limit;
    return formatPaise(initial).replace(/[^\d.]/g, "");
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const lastRequest = useRef(null);

  function handleOpenChange(next) {
    if (!saving) onOpenChange(next);
  }

  async function recordPayment(event) {
    event.preventDefault();
    if (saving) return;

    const amountPaise = parsePaise(amount);

    if (amountPaise === null || BigInt(amountPaise) > transfer.amountPaise) {
      setError(`Enter an amount up to ${formatPaise(transfer.amountPaise)}.`);
      return;
    }

    if (lastRequest.current?.amountPaise !== amountPaise) {
      lastRequest.current = { amountPaise, id: createRequestId() };
    }

    setSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/trips/${tripId}/settlements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: lastRequest.current.id,
          fromId: transfer.fromId,
          toId: transfer.toId,
          amountPaise,
        }),
      });

      const payment = await response.json().catch(() => null);
      if (!response.ok || !payment?._id) {
        setError(payment?.message ?? "Could not record the payment. Try again.");
        return;
      }

      lastRequest.current = null;
      onSaved(payment);
      onOpenChange(false);
    } catch {
      setError("Could not reach the server. Try recording the payment again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={handleOpenChange} dismissible={!saving}>
      <DrawerContent
        onCloseAutoFocus={onCloseAutoFocus}
        className="mx-auto max-h-[90dvh] max-w-md border-border bg-card"
      >
        <DrawerHeader className="shrink-0 px-5 text-left">
          <DrawerTitle className="font-editorial text-3xl font-normal">
            Record payment
          </DrawerTitle>
          <DrawerDescription className="text-muted-foreground">
            Confirm how much {transfer.fromName} already paid {transfer.toName}.
          </DrawerDescription>
        </DrawerHeader>

        <form
          onSubmit={recordPayment}
          className="min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <fieldset disabled={saving} className="grid gap-4">
            <label className="grid gap-2 text-sm font-semibold">
              Amount paid (₹)
              <Input
                required
                inputMode="decimal"
                maxLength={17}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                aria-describedby="repayment-amount-hint"
                className="h-11 tabular-nums shadow-none"
              />
              <span id="repayment-amount-hint" className="font-normal text-muted-foreground">
                Suggested payment{" "}
                <span className="tabular-nums">{formatPaise(transfer.amountPaise)}</span>
              </span>
            </label>

            {error && <p role="alert" className="text-sm text-debit">{error}</p>}

            <Button type="submit" className="h-11 text-xl font-bold shadow-none">
              {saving ? "Recording…" : "Confirm payment"}
            </Button>

            <DrawerClose asChild>
              <Button type="button" variant="outline" className="h-11 shadow-none">
                Cancel
              </Button>
            </DrawerClose>
          </fieldset>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
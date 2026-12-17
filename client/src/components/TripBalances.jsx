import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import SettlementDrawer from "@/components/SettlementDrawer";
import { calculateBalances, formatBalance, formatPaise } from "@/lib/expenseBalances.mjs";
import { suggestSettlements } from "@/lib/settlements.mjs";

const balanceStyles = {
  credit: { label: "Gets back", badge: "bg-credit/10 text-credit", amount: "text-credit" },
  debit: { label: "Owes", badge: "bg-debit/10 text-debit", amount: "text-debit" },
  even: { label: "Even", badge: "bg-secondary/10 text-secondary", amount: "text-muted-foreground" },
};

function BalanceAmount({ amount, className }) {
  const reduceMotion = useReducedMotion();
  const current = useRef(amount);
  const [displayed, setDisplayed] = useState(amount);

  useEffect(() => {
    const start = current.current;

    const animation = animate(0, 1, {
      duration: reduceMotion || start === amount ? 0 : 0.28,
      ease: [0.22, 1, 0.36, 1],
      onUpdate(progress) {
        const steps = BigInt(Math.round(progress * 1000));
        const next = start + ((amount - start) * steps) / 1000n;
        current.current = next;
        setDisplayed(next);
      },
    });

    return () => animation.stop();
  }, [amount, reduceMotion]);

  return (
    <span className={className}>
      <span aria-hidden="true">{formatBalance(reduceMotion ? amount : displayed)}</span>
      <span className="sr-only">{formatBalance(amount)}</span>
    </span>
  );
}

function SuggestedPayments({ transfers, onRecord, headingRef, message }) {
  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
      <h3 ref={headingRef} tabIndex={-1} className="font-editorial text-3xl outline-none">
        Suggested payments
      </h3>

      {message && <p role="status" className="mt-2 text-sm text-credit">{message}</p>}

      {transfers === null ? (
        <p role="alert" className="mt-2 text-sm text-debit">
          Saved expense shares do not balance. Check the expense splits.
        </p>
      ) : transfers.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Everyone is even.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {transfers.map((transfer) => (
            <li
              key={`${transfer.fromId}-${transfer.toId}`}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="break-words text-sm">
                  <span className="font-semibold">{transfer.fromName}</span>
                  <span className="text-muted-foreground"> pays </span>
                  <span className="font-semibold">{transfer.toName}</span>
                </p>

                <p className="mt-1 font-bold tabular-nums text-secondary">
                  {formatPaise(transfer.amountPaise)}
                </p>
              </div>

              {onRecord && (
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Record payment from ${transfer.fromName} to ${transfer.toName}`}
                  onClick={() => onRecord(transfer)}
                  className="h-11 border-border text-secondary shadow-none"
                >
                  Record payment
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PaymentHistory({ payments, names }) {
  if (!payments.length) return null;

  return (
    <details className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <summary className="cursor-pointer font-editorial text-2xl text-secondary">
        Payment history
      </summary>

      <ul className="mt-3 divide-y divide-border">
        {payments.map((payment) => (
          <li
            key={payment._id}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm"
          >
            <p className="min-w-0 break-words">
              <span className="font-semibold">
                {names.get(payment.fromId) ?? "Unknown traveler"}
              </span>
              <span className="text-muted-foreground"> paid </span>
              <span className="font-semibold">
                {names.get(payment.toId) ?? "Unknown traveler"}
              </span>
            </p>

            <span className="ml-auto font-semibold tabular-nums">
              {formatPaise(payment.amountPaise)}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function TripBalances({
  tripId,
  members,
  expenses,
  payments,
  canEdit = false,
  onPaymentSaved,
}) {
  const [message, setMessage] = useState("");
  const [transfer, setTransfer] = useState(null);
  const [open, setOpen] = useState(false);
  const suggestionsHeading = useRef(null);

  const balances = calculateBalances(members, expenses, payments);
  const transfers = suggestSettlements(balances);
  const names = new Map(members.map((member) => [member._id, member.name]));

  function openDrawer(selection) {
    setMessage("");
    setTransfer(selection);
    setOpen(true);
  }

  function addPayment(payment) {
    onPaymentSaved(payment);
    setMessage(`Recorded ${formatPaise(payment.amountPaise)}.`);
  }

  return (
    <div className="grid gap-4">
      <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h3 className="font-editorial text-3xl">Traveler balances</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Outstanding balances after recorded payments.
        </p>

        <ul className="mt-3 divide-y divide-border">
          {balances.map(({ memberId, name, balancePaise }) => {
            const status = balancePaise > 0n ? "credit" : balancePaise < 0n ? "debit" : "even";
            const style = balanceStyles[status];

            return (
              <li
                key={memberId}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{name}</p>

                  <span className={`mt-1 inline-block rounded-md px-2 py-1 text-xs font-semibold ${style.badge}`}>
                    {style.label}
                  </span>
                </div>

                <BalanceAmount
                  amount={balancePaise}
                  className={`ml-auto max-w-full break-words text-right text-lg font-bold tabular-nums ${style.amount}`}
                />
              </li>
            );
          })}
        </ul>
      </section>

      <SuggestedPayments
        transfers={transfers}
        onRecord={canEdit ? openDrawer : undefined}
        headingRef={suggestionsHeading}
        message={message}
      />

      <PaymentHistory payments={payments} names={names} />

      {canEdit && transfer && (
        <SettlementDrawer
          key={`${transfer.fromId}-${transfer.toId}-${transfer.amountPaise}`}
          tripId={tripId}
          transfer={transfer}
          open={open}
          onOpenChange={setOpen}
          onSaved={addPayment}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            suggestionsHeading.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}
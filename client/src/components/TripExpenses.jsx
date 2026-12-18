import { useState } from "react";
import AddExpenseDrawer from "@/components/AddExpenseDrawer";
import TripBalances from "@/components/TripBalances";
import { formatPaise } from "@/lib/expenseBalances.mjs";
import { useTripLedger } from "@/lib/useTripLedger";
import ExpenseCsvExport from "./ExpenseCsvExport";
import ExpenseList from "./ExpenseList";
import TravelerExpenseStatement from "./TravelerExpenseStatement";

const categories = [
  { id: "travel", label: "Travel", tone: "bg-primary/10 text-primary" },
  { id: "stay", label: "Stay", tone: "bg-accent text-secondary" },
  { id: "food", label: "Food", tone: "bg-warning/15 text-warning-text" },
  { id: "activities", label: "Activities", tone: "bg-success/15 text-credit" },
  { id: "other", label: "Other", tone: "bg-muted text-muted-foreground" },
];

const categoryById = new Map(categories.map((category) => [category.id, category]));

const dayFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function getCategory(id) {
  return categoryById.get(id) ?? categoryById.get("other");
}

function summarizeExpenses(expenses, members) {
  const categoryTotals = new Map(categories.map(({ id }) => [id, 0n]));
  const days = new Map();
  const travelers = new Map(
    members.map((member) => [
      member._id,
      { id: member._id, name: member.name, paidPaise: 0n, sharePaise: 0n },
    ])
  );

  let totalPaise = 0n;
  let largest = null;

  function addTravelerAmount(id, field, amount) {
    const traveler = travelers.get(id) ?? {
      id,
      name: "Unknown traveler",
      paidPaise: 0n,
      sharePaise: 0n,
    };

    traveler[field] += BigInt(amount);
    travelers.set(id, traveler);
  }

  for (const expense of expenses) {
    const amount = BigInt(expense.amountPaise);
    const { id: categoryId } = getCategory(expense.category);
    const recordedAt = new Date(expense.createdAt);
    const day = Number.isNaN(recordedAt.getTime())
      ? "Date unavailable"
      : dayFormatter.format(recordedAt);

    totalPaise += amount;
    categoryTotals.set(categoryId, categoryTotals.get(categoryId) + amount);
    days.set(day, (days.get(day) ?? 0n) + amount);
    addTravelerAmount(expense.paidBy, "paidPaise", amount);

    for (const share of expense.shares) {
      addTravelerAmount(share.memberId, "sharePaise", share.sharePaise);
    }

    if (largest === null || amount > largest.amount) {
      largest = { expense, amount };
    }
  }

  const travelerTotals = [...travelers.values()].sort((a, b) => {
    if (a.sharePaise === b.sharePaise) return a.name.localeCompare(b.name);
    return a.sharePaise > b.sharePaise ? -1 : 1;
  });

  return { totalPaise, categoryTotals, days, travelerTotals, largest };
}

function SpendingBreakdown({ totals, totalPaise }) {
  if (totalPaise === 0n) return null;

  return (
    <section
      aria-labelledby="spending-heading"
      className="rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <h3 id="spending-heading" className="font-editorial text-3xl">
        Spending by category
      </h3>

      <ul className="mt-4 grid gap-4">
        {categories.map((category) => {
          const amount = totals.get(category.id);
          if (amount === 0n) return null;

          const percent = Number((amount * 1000n) / totalPaise) / 10;

          return (
            <li key={category.id}>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className={`rounded-md px-2 py-1 text-xs font-semibold ${category.tone}`}>
                  {category.label}
                </span>

                <span className="font-semibold tabular-nums">
                  {formatPaise(amount)}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {percent}%
                  </span>
                </span>
              </div>

              <progress
                aria-label={`${category.label} share of spending`}
                value={percent}
                max={100}
                className="block h-2 w-full accent-primary"
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DailySpending({ days }) {
  return (
    <details className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <summary className="cursor-pointer font-editorial text-2xl text-secondary">
        Daily spending
      </summary>

      <p className="mt-2 text-sm text-muted-foreground">
        Grouped by the date each expense was recorded, in India time.
      </p>

      <dl className="mt-3 divide-y divide-border">
        {[...days].map(([day, amount]) => (
          <div key={day} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
            <dt className="text-sm">{day}</dt>
            <dd className="font-semibold tabular-nums">{formatPaise(amount)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function TravelerSpending({ travelers }) {
  return (
    <details className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <summary className="cursor-pointer font-editorial text-2xl text-secondary">
        Spending per traveler
      </summary>

      <p className="mt-2 text-sm text-muted-foreground">
        Paid upfront is what the traveler paid for the group. Own share is their portion of the bills.
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-3 text-left font-semibold">Traveler</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">Paid upfront</th>
              <th scope="col" className="py-2 pl-2 text-right font-semibold">Own share</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {travelers.map((traveler) => (
              <tr key={traveler.id}>
                <th scope="row" className="break-words py-3 pr-3 text-left font-semibold">
                  {traveler.name}
                </th>
                <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">
                  {formatPaise(traveler.paidPaise)}
                </td>
                <td className="whitespace-nowrap py-3 pl-2 text-right font-bold tabular-nums">
                  {formatPaise(traveler.sharePaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function LargestExpense({ largest, nameById }) {
  const { expense, amount } = largest;
  const category = getCategory(expense.category);

  return (
    <section
      aria-labelledby="largest-expense-heading"
      className="rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <h3 id="largest-expense-heading" className="font-editorial text-2xl">
        Largest expense
      </h3>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words font-semibold">{expense.description}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Paid by {nameById.get(expense.paidBy) ?? "Unknown traveler"}
          </p>
        </div>

        <div className="text-right">
          <p className="font-bold tabular-nums">{formatPaise(amount)}</p>
          <span className={`mt-1 inline-block rounded-md px-2 py-1 text-xs font-semibold ${category.tone}`}>
            {category.label}
          </span>
        </div>
      </div>
    </section>
  );
}

export default function TripExpenses({ trip }) {
  const tripId = trip._id;
  const members = trip.members ?? [];
  const canEdit = trip.accessRole === "owner";

  const { ledger, error, addExpense, addPayment, deleteExpense } = useTripLedger(tripId);
  const [notice, setNotice] = useState("");
  const expenses = ledger?.expenses ?? [];
  const nameById = new Map(members.map((member) => [member._id, member.name]));

  const { totalPaise, categoryTotals, days, travelerTotals, largest } =
    summarizeExpenses(expenses, members);

  async function handleDeleteExpense(expense) {
    setNotice("");
    await deleteExpense(expense._id);
    setNotice(`${expense.description} was deleted.`);
  }

  return (
    <section aria-labelledby="expenses-heading" className="grid gap-4">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="expenses-heading" className="font-editorial text-3xl">
              Expenses
            </h2>

            {ledger && (
              <p className="mt-2 text-sm text-muted-foreground">
                Trip total{" "}
                <span className="font-sans text-2xl font-bold tabular-nums text-foreground">
                  {formatPaise(totalPaise)}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            <ExpenseCsvExport
              tripName={trip.name}
              expenses={expenses}
              members={members}
            />

            {canEdit && ledger && members.length > 0 && (
              <AddExpenseDrawer
                tripId={tripId}
                members={members}
                categories={categories}
                onSave={addExpense}
              />
            )}
          </div>
        </div>

        {notice && <p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p>}
        {error && <p role="status" className="mt-3 text-sm text-debit">{error}</p>}
        {!error && !ledger && <p role="status" className="mt-3">Loading expenses…</p>}

        {ledger && expenses.length === 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            {canEdit && members.length === 0
              ? "Add a traveler before recording an expense."
              : "No expenses recorded yet."}
          </p>
        )}
      </div>

      {ledger && expenses.length > 0 && (
        <>
          <SpendingBreakdown totals={categoryTotals} totalPaise={totalPaise} />
          {largest && <LargestExpense largest={largest} nameById={nameById} />}
          <DailySpending days={days} />
          <TravelerSpending travelers={travelerTotals} />

          <TravelerExpenseStatement
            key={tripId}
            expenses={expenses}
            members={members}
          />
        </>
      )}

      {ledger && (expenses.length > 0 || ledger.payments.length > 0) && (
        <TripBalances
          tripId={tripId}
          members={members}
          expenses={expenses}
          payments={ledger.payments}
          canEdit={canEdit}
          onPaymentSaved={addPayment}
        />
      )}

      {expenses.length > 0 && (
        <ExpenseList
          key={tripId}
          expenses={expenses}
          members={members}
          categories={categories}
          onDelete={canEdit ? handleDeleteExpense : undefined}
        />
      )}
    </section>
  );
}
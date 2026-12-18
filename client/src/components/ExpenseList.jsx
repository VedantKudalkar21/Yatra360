import { useState } from "react";
import { Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader,
  DrawerTitle, DrawerTrigger,
} from "@/components/ui/drawer";
import { formatPaise } from "@/lib/expenseBalances.mjs";

function DeleteExpenseButton({ expense, onDelete }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    if (pending) return;

    setPending(true);
    setError("");

    try {
      await onDelete(expense);
      setOpen(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Drawer
      open={open}
      dismissible={!pending}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        setError("");
      }}
    >
      <DrawerTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-debit"
          aria-label={`Delete expense: ${expense.description}`}
          title="Delete expense"
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </DrawerTrigger>
      <DrawerContent className="mx-auto w-full max-w-md overflow-y-auto">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-3xl">Delete this expense?</DrawerTitle>
          <DrawerDescription className="break-words">
            Remove {expense.description} ({formatPaise(expense.amountPaise)}) from the
            trip ledger. The trip total and split balances will update.
          </DrawerDescription>
        </DrawerHeader>
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {error && <p role="alert" className="mb-3 text-sm text-debit">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <DrawerClose asChild>
              <Button type="button" variant="outline" className="h-11" disabled={pending}>
                Cancel
              </Button>
            </DrawerClose>
            <Button
              type="button"
              variant="destructive"
              className="h-11"
              disabled={pending}
              onClick={confirmDelete}
            >
              {pending ? "Deleting…" : "Delete expense"}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export default function ExpenseList({ expenses, members, categories, onDelete }) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const reduceMotion = useReducedMotion();

  const nameById = new Map(members.map((member) => [member._id, member.name]));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const search = query.trim().toLocaleLowerCase("en-IN");

  function getCategory(expense) {
    return categoryById.get(expense.category) ?? categoryById.get("other");
  }

  const visibleExpenses = expenses.filter((expense) => {
    const category = getCategory(expense);
    const payer = nameById.get(expense.paidBy) ?? "Unknown traveler";
    const searchableText = `${expense.description ?? ""} ${payer}`.toLocaleLowerCase("en-IN");

    return (!categoryId || category.id === categoryId) && searchableText.includes(search);
  });

  function clearFilters() {
    setQuery("");
    setCategoryId("");
  }

  return (
    <section aria-label="Expense history" className="grid gap-3">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 flex-1 basis-48 gap-1.5 text-sm font-semibold">
            Search expenses
            <Input
              type="search"
              placeholder="Expense description or payer"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-11"
            />
          </label>

          <label className="grid min-w-0 flex-1 basis-36 gap-1.5 text-sm font-semibold">
            Category
            <select
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>

          {(query || categoryId) && (
            <Button type="button" variant="outline" className="h-11" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>

        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {visibleExpenses.length === 0
            ? "No expenses match these filters."
            : `Showing ${visibleExpenses.length} of ${expenses.length} expenses`}
        </p>
      </div>

      {visibleExpenses.length > 0 && (
        <ul className="grid gap-3">
          {visibleExpenses.map((expense, index) => {
            const category = getCategory(expense);

            return (
              <motion.li
                key={expense._id}
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.16,
                  delay: reduceMotion ? 0 : Math.min(index, 4) * 0.05,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="rounded-xl border border-border bg-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-semibold">{expense.description}</h3>
                      <span className={`rounded-md px-2 py-1 text-xs font-semibold ${category.tone}`}>
                        {category.label}
                      </span>
                    </div>

                    <p className="mt-1 text-sm text-muted-foreground">
                      Paid by {nameById.get(expense.paidBy) ?? "Unknown traveler"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <p className="font-bold tabular-nums">{formatPaise(expense.amountPaise)}</p>
                    {onDelete && <DeleteExpenseButton expense={expense} onDelete={onDelete} />}
                  </div>
                </div>

                <details className="mt-3 border-t border-border pt-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-secondary">
                    View split
                  </summary>

                  <ul className="mt-2 divide-y divide-border">
                    {expense.shares.map((share) => (
                      <li key={share.memberId} className="flex justify-between gap-3 py-2">
                        <span>{nameById.get(share.memberId) ?? "Unknown traveler"}</span>
                        <span className="shrink-0 tabular-nums">
                          {formatPaise(share.sharePaise)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
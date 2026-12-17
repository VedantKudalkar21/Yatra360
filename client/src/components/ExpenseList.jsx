import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPaise } from "@/lib/expenseBalances.mjs";

export default function ExpenseList({ expenses, members, categories }) {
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

                  <p className="font-bold tabular-nums">{formatPaise(expense.amountPaise)}</p>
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
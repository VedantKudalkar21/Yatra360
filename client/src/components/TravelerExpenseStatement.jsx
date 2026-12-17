import { useState } from "react";
import { formatPaise } from "@/lib/expenseBalances.mjs";

export default function TravelerExpenseStatement({ expenses, members }) {
  const [memberId, setMemberId] = useState("");

  if (members.length === 0) return null;

  const traveler = members.find((member) => member._id === memberId);
  const rows = [];
  let totalPaid = 0n;
  let totalShare = 0n;

  if (traveler) {
    for (const expense of expenses) {
      const isPayer = expense.paidBy === traveler._id;
      const share = expense.shares.find((item) => item.memberId === traveler._id);

      if (!isPayer && !share) continue;

      const paidPaise = isPayer ? BigInt(expense.amountPaise) : 0n;
      const sharePaise = share ? BigInt(share.sharePaise) : 0n;

      rows.push({
        id: expense._id,
        description: expense.description,
        paidPaise,
        sharePaise,
      });

      totalPaid += paidPaise;
      totalShare += sharePaise;
    }
  }

  return (
    <details className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <summary className="cursor-pointer font-editorial text-2xl text-secondary">
        Traveler expense statement
      </summary>

      <label className="mt-4 grid max-w-xs gap-1.5 text-sm font-semibold">
        Traveler
        <select
          value={traveler?._id ?? ""}
          onChange={(event) => setMemberId(event.target.value)}
          className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        >
          <option value="">Select a traveler</option>
          {members.map((member) => (
            <option key={member._id} value={member._id}>
              {member.name}
            </option>
          ))}
        </select>
      </label>

      {traveler && rows.length === 0 && (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          No expenses recorded for {traveler.name}.
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">
              {traveler.name}’s expense statement
            </caption>

            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3 text-left">Expense</th>
                <th scope="col" className="px-2 py-2 text-right">Paid upfront</th>
                <th scope="col" className="py-2 pl-2 text-right">Own share</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="break-words py-3 pr-3 text-left font-medium">
                    {row.description}
                  </th>
                  <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">
                    {formatPaise(row.paidPaise)}
                  </td>
                  <td className="whitespace-nowrap py-3 pl-2 text-right tabular-nums">
                    {formatPaise(row.sharePaise)}
                  </td>
                </tr>
              ))}
            </tbody>

            <tfoot className="border-t border-border font-semibold">
              <tr>
                <th scope="row" className="py-3 pr-3 text-left">Total</th>
                <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">
                  {formatPaise(totalPaid)}
                </td>
                <td className="whitespace-nowrap py-3 pl-2 text-right tabular-nums">
                  {formatPaise(totalShare)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </details>
  );
}
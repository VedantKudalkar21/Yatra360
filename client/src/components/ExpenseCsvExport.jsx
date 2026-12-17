import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const categories = {
  travel: "Travel",
  stay: "Stay",
  food: "Food",
  activities: "Activities",
  other: "Other",
};

function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = Object.fromEntries(
    dateFormatter.formatToParts(date).map(({ type, value }) => [type, value])
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function formatAmount(paise) {
  const digits = String(paise ?? "");

  if (!/^\d+$/.test(digits) || (typeof paise === "number" && !Number.isSafeInteger(paise))) {
    return "";
  }

  const amount = BigInt(digits);
  const rupees = amount / 100n;
  const remainder = String(amount % 100n).padStart(2, "0");

  return `${rupees}.${remainder}`;
}

function csvText(value) {
  let cell = String(value ?? "");

  if (/^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u.test(cell)) {
    cell = `Text: ${cell}`;
  }

  return `"${cell.replace(/"/g, '""')}"`;
}

export default function ExpenseCsvExport({ tripName, expenses = [], members = [] }) {
  if (expenses.length === 0) return null;

  function downloadCsv() {
    const namesById = new Map(
      members.map((member) => [
        String(member._id ?? member.id ?? member.memberId),
        member.name,
      ])
    );

    const rows = ["Recorded date (IST),Expense,Category,Paid by,Amount (INR)"];

    for (const expense of expenses) {
      const payer = expense.paidBy;
      const payerId = payer?._id ?? payer?.id ?? payer;
      const payerName = payer?.name ?? namesById.get(String(payerId)) ?? "";

      rows.push([
        csvText(formatDate(expense.createdAt)),
        csvText(expense.title ?? expense.description),
        csvText(categories[expense.category] ?? "Other"),
        csvText(payerName),
        formatAmount(expense.amountPaise),
      ].join(","));
    }

    const filename = String(tripName ?? "")
      .trim()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase();

    const csv = `\uFEFF${rows.join("\r\n")}\r\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${filename || "yatra360"}-expenses.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="h-11"
      onClick={downloadCsv}
    >
      <Download className="size-4" aria-hidden="true" />
      Download CSV
    </Button>
  );
}
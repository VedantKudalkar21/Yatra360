const rupeeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatPaise(paise) {
  const value = BigInt(paise);
  const absolute = value < 0n ? -value : value;
  const rupees = rupeeFormatter.format(absolute / 100n);
  const fraction = String(absolute % 100n).padStart(2, "0");

  return `${value < 0n ? "−" : ""}${rupees}.${fraction}`;
}

export function formatBalance(paise) {
  return `${paise > 0n ? "+" : ""}${formatPaise(paise)}`;
}

export function parsePaise(input) {
  const value = input.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;

  const [rupees, fraction = ""] = value.split(".");
  const paise = BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, "0"));

  if (paise < 1n || paise > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(paise);
}

export function createRequestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function calculateBalances(members, expenses, payments = []) {
  const names = new Map(members.map((member) => [member._id, member.name]));
  const balances = new Map(members.map((member) => [member._id, 0n]));

  function adjust(memberId, amount) {
    balances.set(memberId, (balances.get(memberId) ?? 0n) + BigInt(amount));
  }

  for (const expense of expenses) {
    adjust(expense.paidBy, expense.amountPaise);

    for (const share of expense.shares) {
      adjust(share.memberId, -BigInt(share.sharePaise));
    }
  }

  for (const payment of payments) {
    adjust(payment.fromId, payment.amountPaise);
    adjust(payment.toId, -BigInt(payment.amountPaise));
  }

  return Array.from(balances, ([memberId, balancePaise]) => ({
    memberId,
    name: names.get(memberId) ?? "Unknown traveler",
    balancePaise,
  }));
}
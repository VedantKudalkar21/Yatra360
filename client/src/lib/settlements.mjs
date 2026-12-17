function largestFirst(a, b) {
  if (a.remaining === b.remaining) return 0;
  return a.remaining > b.remaining ? -1 : 1;
}

export function suggestSettlements(balances) {
  const total = balances.reduce(
    (sum, traveler) => sum + traveler.balancePaise,
    0n
  );

  if (total !== 0n) return null;

  const debtors = balances
    .filter((traveler) => traveler.balancePaise < 0n)
    .map((traveler) => ({
      ...traveler,
      remaining: -traveler.balancePaise,
    }))
    .sort(largestFirst);

  const creditors = balances
    .filter((traveler) => traveler.balancePaise > 0n)
    .map((traveler) => ({
      ...traveler,
      remaining: traveler.balancePaise,
    }))
    .sort(largestFirst);

  const transfers = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amountPaise =
      debtor.remaining < creditor.remaining
        ? debtor.remaining
        : creditor.remaining;

    transfers.push({
      fromId: debtor.memberId,
      fromName: debtor.name,
      toId: creditor.memberId,
      toName: creditor.name,
      amountPaise,
    });

    debtor.remaining -= amountPaise;
    creditor.remaining -= amountPaise;

    if (debtor.remaining === 0n) debtorIndex += 1;
    if (creditor.remaining === 0n) creditorIndex += 1;
  }

  return transfers;
}
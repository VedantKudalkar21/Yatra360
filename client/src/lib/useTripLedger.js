import { useEffect, useRef, useState } from "react";

const refreshInterval = 5000;

async function getRecords(url, signal) {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw Object.assign(new Error("Could not load the trip ledger."), {
      status: response.status,
    });
  }

  const records = await response.json();
  if (!Array.isArray(records)) throw new Error("Expected a list of records.");

  return records;
}

function mergeRecords(current, incoming) {
  const records = new Map(current.map((record) => [record._id, record]));

  for (const record of incoming) {
    if (!records.has(record._id)) records.set(record._id, record);
  }

  if (records.size === current.length) return current;

  return [...records.values()].sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) || b._id.localeCompare(a._id)
  );
}

export function useTripLedger(tripId) {
  const [ledger, setLedger] = useState(null);
  const [error, setError] = useState("");
  const revision = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const base = `/api/trips/${tripId}`;
    let timer;
    let retry = true;

    async function refresh() {
      const revisionAtStart = revision.current;

      try {
        const signal = AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(10000),
        ]);

        // Load repayments first so the following expense read can include
        // expenses that were already recorded when those repayments were read.
        const incomingPayments = await getRecords(`${base}/settlements`, signal);
        const incomingExpenses = await getRecords(`${base}/expenses`, signal);

        if (controller.signal.aborted) return;

        // A read started before a local save or deletion may describe the old ledger.
        if (revisionAtStart === revision.current) {
          setLedger((current) => ({
            expenses: incomingExpenses,
            payments: mergeRecords(current?.payments ?? [], incomingPayments),
          }));
        }

        setError("");
      } catch (error) {
        if (controller.signal.aborted) return;

        if ([401, 403, 404].includes(error.status)) {
          setLedger(null);
          setError("You no longer have access to this trip’s expenses.");
          retry = false;
        } else {
          setError("Could not refresh expenses. Retrying…");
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
  }, [tripId]);

  function addRecord(type, record) {
    revision.current += 1;
    setLedger((current) => {
      if (!current) return current;

      const records = mergeRecords(current[type], [record]);
      if (records === current[type]) return current;

      return { ...current, [type]: records };
    });
  }

  async function deleteExpense(expenseId) {
    const response = await fetch(
      `/api/trips/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
      {
        method: "DELETE",
        credentials: "same-origin",
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(result?.message ?? "Could not delete the expense.");
    }

    revision.current += 1;
    setLedger((current) => current && {
      ...current,
      expenses: current.expenses.filter((expense) => expense._id !== expenseId),
    });
  }

  return {
    ledger,
    error,
    addExpense: (expense) => addRecord("expenses", expense),
    addPayment: (payment) => addRecord("payments", payment),
    deleteExpense,
  };
}
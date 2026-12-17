import { useEffect, useState } from "react";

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

  useEffect(() => {
    const controller = new AbortController();
    const base = `/api/trips/${tripId}`;
    let timer;
    let retry = true;

    async function refresh() {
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

        setLedger((current) => {
          // These records are append-only in the current API. Merging by ID
          // preserves local saves that finished while the refresh was running.
          const expenses = mergeRecords(current?.expenses ?? [], incomingExpenses);
          const payments = mergeRecords(current?.payments ?? [], incomingPayments);

          if (current && current.expenses === expenses && current.payments === payments) {
            return current;
          }

          return { expenses, payments };
        });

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
    setLedger((current) => {
      if (!current) return current;

      const records = mergeRecords(current[type], [record]);
      if (records === current[type]) return current;

      return { ...current, [type]: records };
    });
  }

  return {
    ledger,
    error,
    addExpense: (expense) => addRecord("expenses", expense),
    addPayment: (payment) => addRecord("payments", payment),
  };
}
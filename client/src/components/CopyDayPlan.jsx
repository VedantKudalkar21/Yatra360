import { useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function CopyDayPlan({ tripName, dayNumber, stops }) {
  const [copyStatus, setCopyStatus] = useState("idle");
  const shareableStops = stops.filter((stop) => stop.status !== "skipped");

  if (shareableStops.length === 0) return null;

  const lines = [`${tripName} · Day ${dayNumber}`, ""];

  for (const stop of shareableStops) {
    const time = [stop.startTime, stop.endTime].filter(Boolean).join("–");
    const place = stop.place?.trim();

    lines.push(`${time ? `${time}  ` : ""}${stop.title}${place ? ` · ${place}` : ""}`);
  }

  const plan = lines.join("\n");

  async function copyPlan() {
    setCopyStatus("copying");

    try {
      await navigator.clipboard.writeText(plan);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("manual");
    }
  }

  return (
    <div className="mt-3">
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={copyPlan}
        disabled={copyStatus === "copying"}
      >
        <Copy className="size-4" aria-hidden="true" />
        Copy day plan
      </Button>

      {copyStatus === "copied" && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          Day {dayNumber} copied.
        </p>
      )}

      {copyStatus === "manual" && (
        <label className="mt-3 grid gap-2 text-sm text-muted-foreground">
          Select and copy the plan below.
          <textarea
            readOnly
            rows={6}
            value={plan}
            onFocus={(event) => event.target.select()}
            className="w-full rounded-md border border-input bg-card p-3 text-sm text-foreground"
          />
        </label>
      )}
    </div>
  );
}
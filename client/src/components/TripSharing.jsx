import { useRef, useState } from "react";
import { Copy, Ticket, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import "@/drawer-motion.css";

const invitePattern = /^[A-Za-z0-9_-]{32}$/;

const expiryFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

async function postJson(url, body, fallback) {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || !result) {
    throw new Error(result?.message ?? fallback);
  }

  return result;
}

export function JoinTripDrawer({ onJoined }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  async function joinTrip(event) {
    event.preventDefault();
    if (joining) return;

    const inviteCode = code.trim();

    if (!invitePattern.test(inviteCode)) {
      setError("Paste the full 32-character invite code.");
      return;
    }

    setJoining(true);
    setError("");

    try {
      const trip = await postJson(
        "/api/trips/join",
        { code: inviteCode },
        "Could not join the trip."
      );

      if (!trip._id) throw new Error("The server did not return the trip.");

      setCode("");
      setOpen(false);
      onJoined(trip);
    } catch (error) {
      setError(error.message);
    } finally {
      setJoining(false);
    }
  }

  return (
    <Drawer
      open={open}
      dismissible={!joining}
      onOpenChange={(next) => {
        if (joining) return;
        setOpen(next);
        if (next) setError("");
      }}
    >
      <DrawerTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label="Join trip"
          className="h-11 rounded-xl px-3 font-semibold text-secondary shadow-none"
        >
          <Ticket className="size-[18px]" aria-hidden="true" />
          <span className="hidden min-[390px]:inline">Join trip</span>
        </Button>
      </DrawerTrigger>

      <DrawerContent className="mx-auto max-h-[90dvh] max-w-md border-border bg-card">
        <DrawerHeader className="shrink-0 px-5 text-left">
          <DrawerTitle className="font-editorial text-3xl font-normal">Join a trip</DrawerTitle>
          <DrawerDescription className="text-muted-foreground">
            Paste the invite code the trip owner sent you.
          </DrawerDescription>
        </DrawerHeader>

        <form
          onSubmit={joinTrip}
          className="min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <fieldset disabled={joining} className="grid min-w-0 gap-4">
            <label className="grid gap-2 text-sm font-semibold">
              Invite code
              <Input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                maxLength={64}
                required
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                className="h-11 font-mono shadow-none"
              />
            </label>

            {error && <p role="alert" className="text-sm text-debit">{error}</p>}

            <Button type="submit" className="h-11 font-bold shadow-none">
              {joining ? "Joining…" : "Join trip"}
            </Button>

            <DrawerClose asChild>
              <Button type="button" variant="outline" className="h-11 shadow-none">
                Cancel
              </Button>
            </DrawerClose>
          </fieldset>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

export function InviteTripDrawer({ trip }) {
  const [open, setOpen] = useState(false);
  const [invite, setInvite] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const codeInput = useRef(null);

  async function generateInvite() {
    if (saving) return;

    setSaving(true);
    setError("");
    setCopyMessage("");

    try {
      const result = await postJson(
        `/api/trips/${trip._id}/invite`,
        {},
        "Could not create an invite."
      );

      const expiresAt = Date.parse(result.expiresAt);
      if (!invitePattern.test(result.code) || !Number.isFinite(expiresAt)) {
        throw new Error("The server returned an invalid invite.");
      }

      setInvite({ code: result.code, expiresAt });
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function copyInvite() {
    if (!invite) return;

    if (Date.now() >= invite.expiresAt) {
      setCopyMessage("This code expired. Generate a new one.");
      return;
    }

    try {
      await navigator.clipboard.writeText(invite.code);
      setCopyMessage("Invite code copied.");
    } catch {
      codeInput.current?.focus();
      codeInput.current?.select();
      setCopyMessage("The code is selected. Use your device’s Copy command.");
    }
  }

  return (
    <Drawer
      open={open}
      dismissible={!saving}
      onOpenChange={(next) => {
        if (saving) return;
        setOpen(next);
        if (next) {
          setError("");
          setCopyMessage("");
        }
      }}
    >
      <DrawerTrigger asChild>
        <Button type="button" variant="outline" className="h-11 font-semibold text-secondary shadow-none">
          <UserPlus className="size-4" aria-hidden="true" />
          Invite a traveler
        </Button>
      </DrawerTrigger>

      <DrawerContent className="mx-auto max-h-[90dvh] max-w-md border-border bg-card">
        <DrawerHeader className="shrink-0 px-5 text-left">
          <DrawerTitle className="font-editorial text-3xl font-normal">Invite to {trip.name}</DrawerTitle>
          <DrawerDescription className="text-muted-foreground">
            The code gives one signed-in account view-only access. It expires in 24 hours.
          </DrawerDescription>
        </DrawerHeader>

        <div className="grid min-h-0 gap-4 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {invite && (
            <div className="grid gap-2">
              <label className="grid gap-2 text-sm font-semibold">
                Invite code
                <Input
                  ref={codeInput}
                  value={invite.code}
                  readOnly
                  className="h-11 font-mono shadow-none"
                />
              </label>

              <p className="text-xs text-muted-foreground">
                Expires {expiryFormatter.format(invite.expiresAt)}
              </p>

              <Button
                type="button"
                variant="outline"
                onClick={copyInvite}
                disabled={saving}
                className="h-11 shadow-none"
              >
                <Copy className="size-4" aria-hidden="true" />
                Copy code
              </Button>

              <p className="text-xs text-muted-foreground">
                Generating a new code replaces the previous unused code.
              </p>
            </div>
          )}

          {copyMessage && <p role="status" className="text-sm text-secondary">{copyMessage}</p>}
          {error && <p role="alert" className="text-sm text-debit">{error}</p>}

          <Button
            type="button"
            disabled={saving}
            onClick={generateInvite}
            className="h-11 font-bold shadow-none"
          >
            {saving ? "Generating…" : invite ? "Generate new code" : "Generate invite code"}
          </Button>

          <DrawerClose asChild>
            <Button type="button" variant="outline" disabled={saving} className="h-11 shadow-none">
              Done
            </Button>
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
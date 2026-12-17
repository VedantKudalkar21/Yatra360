import { useCallback, useEffect, useRef, useState } from "react";

const jsonHeaders = { "Content-Type": "application/json" };
const pollInterval = 5000;
const publishInterval = 12000;
const freshPositionAge = 12000;

export function readDevicePosition({ coords, timestamp }) {
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,
    timestamp,
  };
}

function getFreshPosition() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(readDevicePosition(position)),
      reject,
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  });
}

async function locationRequest(url, method, body) {
  const response = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: jsonHeaders,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);

    throw Object.assign(
      new Error(result?.message ?? "Could not reach location sharing."),
      { status: response.status }
    );
  }

  return response;
}

function endLocationSession(url, shareId) {
  void fetch(url, {
    method: "DELETE",
    credentials: "same-origin",
    headers: jsonHeaders,
    body: JSON.stringify({ shareId }),
    keepalive: true,
  }).catch(() => {
    // The server expires the pin if this cleanup request cannot reach it.
  });
}

export function useTripPins(url) {
  const [peers, setPeers] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer;
    const controller = new AbortController();

    async function loadPins() {
      try {
        const response = await fetch(url, {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        });

        if (!response.ok) throw new Error("Could not load shared locations.");

        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Expected a list of locations.");
        if (!active) return;

        setPeers(data.filter((pin) => !pin.isYou && pin.position));
        setError("");
      } catch {
        if (!active) return;
        setPeers([]);
        setError("Could not refresh shared locations. Retrying…");
      } finally {
        if (active) timer = setTimeout(loadPins, pollInterval);
      }
    }

    loadPins();

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [url]);

  return { peers, error };
}

export function useLocationSharing(url, tracking, position, setPosition) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState("off");
  const [error, setError] = useState("");
  const latestPosition = useRef(position);
  const cleanupRef = useRef(null);

  useEffect(() => {
    latestPosition.current = position;
  }, [position]);

  const stopSharing = useCallback(() => {
    cleanupRef.current?.();
    setEnabled(false);
    setStatus("off");
    setError("");
  }, []);

  function startSharing() {
    if (!tracking || !position || enabled) return;

    setError("");
    setStatus("starting");
    setEnabled(true);
  }

  useEffect(() => {
    if (!enabled || !tracking) return;

    let stopped = false;
    let shareId = null;
    let sequence = 0;
    let timer;

    function cleanup() {
      if (stopped) return;

      stopped = true;
      clearTimeout(timer);

      if (shareId) endLocationSession(url, shareId);
    }

    cleanupRef.current = cleanup;
    window.addEventListener("pagehide", stopSharing);

    function finishWithError(message) {
      cleanup();
      setEnabled(false);
      setStatus("off");
      setError(message);
    }

    async function publish() {
      if (stopped) return;

      try {
        let fix = latestPosition.current;

        if (!fix || Date.now() - fix.timestamp > freshPositionAge) {
          fix = await getFreshPosition();
          if (stopped) return;

          latestPosition.current = fix;
          setPosition((current) =>
            current && current.timestamp > fix.timestamp ? current : fix
          );
        }

        if (stopped) return;

        sequence += 1;

        await locationRequest(url, "PATCH", {
          shareId,
          sequence,
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracy: fix.accuracy,
        });

        if (stopped) return;

        setStatus("sharing");
        setError("");
      } catch (error) {
        if (stopped) return;

        if (error.code === 1) {
          finishWithError("Location permission was turned off. Sharing stopped.");
          return;
        }

        if ([401, 403, 404, 409].includes(error.status)) {
          finishWithError(error.message);
          return;
        }

        setStatus("retrying");
        setError("Waiting for a fresh location or connection. Retrying…");
      }

      if (!stopped) timer = setTimeout(publish, publishInterval);
    }

    async function startSession() {
      try {
        const response = await locationRequest(`${url}/start`, "POST", {});
        const result = await response.json();

        if (!result.shareId) throw new Error("The server did not return a sharing session.");

        if (stopped) {
          endLocationSession(url, result.shareId);
          return;
        }

        shareId = result.shareId;
        await publish();
      } catch (error) {
        if (!stopped) finishWithError(error.message);
      }
    }

    startSession();

    return () => {
      window.removeEventListener("pagehide", stopSharing);
      cleanup();
      if (cleanupRef.current === cleanup) cleanupRef.current = null;
    };
  }, [enabled, tracking, url, setPosition, stopSharing]);

  return { enabled, status, error, startSharing, stopSharing };
}
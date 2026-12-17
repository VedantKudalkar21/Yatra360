import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Crosshair, LocateFixed, MapPin, Square, Users } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import {
  readDevicePosition,
  useLocationSharing,
  useTripPins,
} from "@/lib/useTripLocations";

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

const locationMessages = {
  1: "Location permission was denied. Allow it in your browser’s site settings and try again.",
  2: "Your device couldn’t find its location. Check that location services are on.",
  3: "Getting your position is taking longer than expected. Tracking is still on.",
};

const sharingLabels = {
  off: "Sharing off",
  starting: "Starting sharing…",
  sharing: "Sharing with this trip",
  retrying: "Waiting to update your shared pin",
};

function locationZoom(accuracy) {
  if (accuracy > 5000) return 9;
  if (accuracy > 500) return 13;
  return 16;
}

function LocationMap({ position, peers, tracking, camera }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const localGroupRef = useRef(null);
  const peerGroupRef = useRef(null);
  const localMarkersRef = useRef(null);
  const peerMarkersRef = useRef(new Map());
  const centeredCamera = useRef(null);
  const reduceMotion = useReducedMotion();
  const hasPosition = position !== null;

  useEffect(() => {
    const map = L.map(containerRef.current, {
      minZoom: 2,
      maxZoom: 19,
      scrollWheelZoom: false,
    }).setView([20, 0], 2);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(map);

    const peerMarkers = peerMarkersRef.current;

    mapRef.current = map;
    peerGroupRef.current = L.layerGroup().addTo(map);
    localGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      peerGroupRef.current = null;
      localGroupRef.current = null;
      localMarkersRef.current = null;
      peerMarkers.clear();
      centeredCamera.current = null;
    };
  }, []);

  useEffect(() => {
    const group = localGroupRef.current;
    if (!group) return;

    if (!position) {
      group.clearLayers();
      localMarkersRef.current = null;
      return;
    }

    const coordinates = [position.latitude, position.longitude];
    const markers = localMarkersRef.current;

    if (markers) {
      markers.accuracy.setLatLng(coordinates).setRadius(position.accuracy);
      markers.pulse.setLatLng(coordinates);
      markers.pin.setLatLng(coordinates);
      return;
    }

    const accuracy = L.circle(coordinates, {
      radius: position.accuracy,
      color: "var(--primary)",
      weight: 1,
      fillOpacity: 0.1,
      interactive: false,
    }).addTo(group);

    const pulse = L.circleMarker(coordinates, {
      radius: 10,
      stroke: false,
      fillColor: "var(--primary)",
      fillOpacity: 0.45,
      interactive: false,
    }).addTo(group);

    const pulseElement = pulse.getElement();

    if (pulseElement) {
      pulseElement.style.opacity = "0";
      pulseElement.style.transformBox = "fill-box";
      pulseElement.style.transformOrigin = "center";
    }

    const pin = L.circleMarker(coordinates, {
      radius: 7,
      color: "#FFFFFF",
      weight: 2,
      fillColor: "var(--primary)",
      fillOpacity: 1,
      interactive: false,
    }).addTo(group);

    localMarkersRef.current = { accuracy, pulse, pin };
  }, [position]);

  useEffect(() => {
    if (!hasPosition || !tracking || reduceMotion) return;

    const element = localMarkersRef.current?.pulse.getElement();

    const animation = element?.animate?.(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: "scale(2.2)", opacity: 0 },
      ],
      { duration: 2400, iterations: Infinity, easing: "ease-out" }
    );

    return () => animation?.cancel();
  }, [hasPosition, tracking, reduceMotion]);

  useEffect(() => {
    const group = peerGroupRef.current;
    if (!group) return;

    const markers = peerMarkersRef.current;
    const activeIds = new Set(peers.map((peer) => peer.userId));

    for (const [userId, marker] of markers) {
      if (!activeIds.has(userId)) {
        group.removeLayer(marker);
        markers.delete(userId);
      }
    }

    for (const peer of peers) {
      const { latitude, longitude } = peer.position;
      let marker = markers.get(peer.userId);

      if (marker) {
        marker.setLatLng([latitude, longitude]);
      } else {
        marker = L.circleMarker([latitude, longitude], {
          radius: 8,
          color: "#FFFFFF",
          weight: 2,
          fillColor: "var(--warning)",
          fillOpacity: 1,
        }).addTo(group);

        markers.set(peer.userId, marker);
      }

      const label = document.createElement("span");
      label.textContent = peer.name;

      if (marker.getTooltip()) {
        marker.setTooltipContent(label);
      } else {
        marker.bindTooltip(label, { direction: "top", offset: [0, -5] });
      }
    }
  }, [peers]);

  useEffect(() => {
    const point = camera.target ?? position;
    if (!point || centeredCamera.current === camera || !mapRef.current) return;

    mapRef.current.setView(
      [point.latitude, point.longitude],
      locationZoom(point.accuracy),
      { animate: false }
    );

    centeredCamera.current = camera;
  }, [position, camera]);

  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-border">
      <div
        ref={containerRef}
        role="region"
        aria-label="Interactive trip location map"
        className="h-[52dvh] min-h-80 max-h-[34rem] w-full bg-muted"
      />
    </div>
  );
}

export default function TripMap({ trip }) {
  const [tracking, setTracking] = useState(false);
  const [position, setPosition] = useState(null);
  const [error, setError] = useState("");
  const [camera, setCamera] = useState({ target: null });

  const locationUrl = `/api/trips/${trip._id}/locations`;
  const { peers, error: peersError } = useTripPins(locationUrl);
  const sharing = useLocationSharing(locationUrl, tracking, position, setPosition);
  const { stopSharing } = sharing;

  useEffect(() => {
    if (!tracking) return;

    let active = true;
    const geolocation = navigator.geolocation;

    const watchId = geolocation.watchPosition(
      (fix) => {
        if (!active) return;

        const nextPosition = readDevicePosition(fix);
        setPosition((current) =>
          current && current.timestamp > nextPosition.timestamp ? current : nextPosition
        );
        setError("");
      },
      (locationError) => {
        if (!active) return;

        setError(locationMessages[locationError.code] ?? "Location is temporarily unavailable.");

        if (locationError.code === 1) {
          stopSharing();
          setTracking(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => {
      active = false;
      geolocation.clearWatch(watchId);
    };
  }, [tracking, stopSharing]);

  function toggleTracking() {
    setError("");

    if (tracking) {
      stopSharing();
      setTracking(false);
      return;
    }

    if (!window.isSecureContext) {
      setError("Open the app on localhost or HTTPS to use location.");
      return;
    }

    if (!navigator.geolocation) {
      setError("Location is unavailable in this browser.");
      return;
    }

    setPosition(null);
    setCamera({ target: null });
    setTracking(true);
  }

  const TrackingIcon = tracking ? Square : LocateFixed;

  return (
    <section aria-labelledby="map-heading" className="grid min-w-0 gap-4">
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 id="map-heading" className="font-editorial text-4xl">Trip map</h1>
            <p className="mt-1 break-words text-sm text-muted-foreground">{trip.name}</p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={toggleTracking}
            className="h-11 w-full px-4 font-bold shadow-none sm:w-auto"
          >
            <TrackingIcon className="size-4" aria-hidden="true" />
            {tracking ? "Stop tracking" : "Start tracking"}
          </Button>
        </div>

        {error && <p role="alert" className="mt-4 text-sm text-debit">{error}</p>}
        {tracking && !position && !error && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            Waiting for your location…
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div>
            <p role="status" className="text-sm font-bold">{sharingLabels[sharing.status]}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {tracking && position
                ? "Sharing is visible to members of this trip."
                : "Start tracking to get your position before sharing."}
            </p>
          </div>

          <Button
            type="button"
            variant={sharing.enabled ? "outline" : "default"}
            disabled={!sharing.enabled && (!tracking || !position)}
            onClick={sharing.enabled ? stopSharing : sharing.startSharing}
            className="h-11 w-full px-4 font-bold shadow-none sm:w-auto"
          >
            <Users className="size-4" aria-hidden="true" />
            {sharing.enabled ? "Stop sharing" : "Share my location"}
          </Button>
        </div>

        {sharing.error && (
          <p role="alert" className="mt-3 text-sm text-debit">{sharing.error}</p>
        )}
      </div>

      <LocationMap position={position} peers={peers} tracking={tracking} camera={camera} />

      {position && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <MapPin className="size-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold">
                {tracking && !error ? "Your device location" : "Last known location"}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                Accuracy ±{Math.round(position.accuracy)} m
                {" · "}Updated {timeFormatter.format(position.timestamp)}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setCamera({ target: null })}
            className="h-11 shadow-none"
          >
            <Crosshair className="size-4" aria-hidden="true" />
            Center on me
          </Button>
        </div>
      )}

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <h2 className="font-editorial text-3xl">Travelers sharing now</h2>

        {peersError ? (
          <p role="status" className="mt-2 text-sm text-muted-foreground">{peersError}</p>
        ) : peers.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No other travelers are sharing their location.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {peers.map((peer) => (
              <li key={peer.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{peer.name}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                    Updated {timeFormatter.format(new Date(peer.updatedAt))}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Locate ${peer.name} on the map`}
                  onClick={() => setCamera({ target: peer.position })}
                  className="h-11 shadow-none"
                >
                  <MapPin className="size-4" aria-hidden="true" />
                  Locate
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
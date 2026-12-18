import { useEffect, useState } from "react";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { getGujaratGallery, getGujaratPhoto } from "@/lib/gujaratPhotos";

const photoRequests = new Map();

const jaipurFallback = {
  src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Hawa_Mahal_Jaipur.jpg/960px-Hawa_Mahal_Jaipur.jpg",
  source: "https://commons.wikimedia.org/wiki/File:Hawa_Mahal_Jaipur.jpg",
  label: "Hawa Mahal, Jaipur",
};

function httpsUrl(value) {
  if (typeof value !== "string") return null;

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function loadPhotos(place) {
  const query = place.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const key = query.toLowerCase();
  const cached = photoRequests.get(key);
  if (cached) return cached;

  const params = new URLSearchParams({
    q: query,
    license: "cc0,pdm",
    page_size: "5",
  });

  const request = fetch(`https://api.openverse.org/v1/images/?${params}`, {
    signal: AbortSignal.timeout(8000),
  })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Photo lookup failed (${response.status})`);
      const data = await response.json();

      return (data.results ?? [])
        .filter((photo) => photo.license === "cc0" || photo.license === "pdm")
        .map((photo) => ({
          src: httpsUrl(photo.thumbnail) ?? httpsUrl(photo.url),
          source: httpsUrl(photo.foreign_landing_url) ?? httpsUrl(photo.detail_url),
          label: photo.title,
        }))
        .filter((photo) => photo.src);
    })
    .catch((error) => {
      photoRequests.delete(key);
      throw error;
    });

  photoRequests.set(key, request);
  return request;
}

function LookupPhoto({ place, compact, hero }) {
  const [photos, setPhotos] = useState([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let active = true;
    const normalized = place.trim().toLowerCase();
    const fallback =
      normalized === "jaipur" || /\bhawa mahal\b/.test(normalized)
        ? [jaipurFallback]
        : [];

    loadPhotos(place).then(
      (results) => {
        if (active) setPhotos([...results, ...fallback]);
      },
      () => {
        if (active) setPhotos(fallback);
      }
    );

    return () => {
      active = false;
    };
  }, [place]);

  const photo = photos[index];
  if (!photo) return null;

  const imageClass = hero
    ? "size-full object-cover object-[center_42%]"
    : `w-full object-cover object-[center_42%] ${
        compact ? "aspect-[2/1] max-h-52" : "aspect-[16/10] sm:aspect-[2/1]"
      }`;

  return <Photo photo={photo} place={place} compact={compact} hero={hero}
    onError={() => setIndex((current) => current + 1)} imageClass={imageClass} />;
}

function PhotoCredit({ photo }) {
  return (
    <span>
      {photo.source && (
        <a href={photo.source} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {photo.artist ? `Photo by ${photo.artist}` : "Photo source"}
        </a>
      )}
      {photo.license && (
        <>
          {" · "}
          <a href={photo.license} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            {photo.licenseLabel}
          </a>
        </>
      )}
    </span>
  );
}

function Photo({ photo, place, compact, hero, onError, imageClass }) {
  return (
    <figure className={hero ? "absolute inset-0" : "relative overflow-hidden border-b border-border"}>
      <img
        key={photo.src}
        src={photo.src}
        alt={photo.label || `View of ${place}`}
        loading={compact ? "lazy" : "eager"}
        onError={onError}
        className={imageClass}
      />
      {photo.source && (
        <figcaption className={`absolute z-20 rounded-md px-2.5 py-1.5 text-xs ${hero
          ? "right-2 top-2 bg-black/75 text-white sm:right-4 sm:top-4"
          : "bottom-2 left-2 bg-card text-foreground"}`}>
          <PhotoCredit photo={photo} />
        </figcaption>
      )}
    </figure>
  );
}

export function DestinationPhoto({ place, compact = false, hero = false }) {
  const photo = getGujaratPhoto(place);
  if (!photo) return <LookupPhoto key={place} place={place} compact={compact} hero={hero} />;

  const imageClass = hero
    ? "size-full object-cover object-[center_42%]"
    : "aspect-[2/1] max-h-56 w-full object-cover object-[center_42%]";

  return <Photo photo={photo} place={place} compact={compact} hero={hero} imageClass={imageClass} />;
}

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export default function TripCover({ trip }) {
  const destinations = trip.destinations ?? [];
  const coverPlace = destinations.find((place) => place.trim())?.trim();

  return (
    <article className="relative isolate flex min-h-68 items-end overflow-hidden rounded-2xl bg-[#2D4A3E] text-white sm:min-h-76">
      {coverPlace && <DestinationPhoto place={coverPlace} hero />}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/85 via-black/45 to-black/10" />

      <div className="relative z-10 w-full px-5 pb-6 pt-20 sm:px-9 sm:pb-8">
        {destinations.length > 0 && (
          <p className="mb-3 inline-flex max-w-full items-center gap-2 rounded-md border border-white/35 bg-black/35 px-2.5 py-1.5 text-xs font-semibold tracking-wide text-white">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{destinations.join(" · ")}</span>
          </p>
        )}

        <h1 className="max-w-4xl break-words font-editorial text-5xl leading-[0.98] sm:text-6xl lg:text-7xl">
          {trip.name}
        </h1>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
          {trip.startDate && (
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              {trip.endDate
                ? dateFormat.formatRange(new Date(trip.startDate), new Date(trip.endDate))
                : dateFormat.format(new Date(trip.startDate))}
            </span>
          )}
          <span className="inline-flex items-center gap-2">
            <Users className="size-4 shrink-0" aria-hidden="true" />
            {trip.members?.length ?? 0} travelers
          </span>
        </div>
      </div>
    </article>
  );
}

export function TripPhotoGallery({ destinations }) {
  const photos = getGujaratGallery(destinations);
  if (!photos.length) return null;

  return (
    <section aria-label="Trip photos" className="grid gap-3">
      <h2 className="font-editorial text-3xl">Along the route</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {photos.map((photo) => (
          <figure key={photo.src} className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
            <img src={photo.src} alt={photo.label} loading="lazy" className="aspect-[4/3] w-full object-cover" />
            <figcaption className="grid gap-1 px-3 py-2.5 text-xs text-muted-foreground">
              <span className="text-sm font-semibold text-foreground">{photo.label}</span>
              <PhotoCredit photo={photo} />
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

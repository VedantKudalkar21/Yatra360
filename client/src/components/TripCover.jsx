import { useEffect, useState } from "react";
import TripBudgetCard from "@/components/TripBudgetCard";
import TripDatesCard from "@/components/TripDatesCard";
import TripNotes from "./TripNotes";

const photoRequests = new Map();

const jaipurFallback = {
  src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Hawa_Mahal_Jaipur.jpg/960px-Hawa_Mahal_Jaipur.jpg",
  source: "https://commons.wikimedia.org/wiki/File:Hawa_Mahal_Jaipur.jpg",
  title: "Hawa Mahal, Jaipur",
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
          title: photo.title,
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

export function DestinationPhoto({ place, compact = false, hero = false }) {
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

  return (
    <figure className={hero ? "absolute inset-0" : "relative overflow-hidden border-b border-border"}>
      <img
        key={photo.src}
        src={photo.src}
        alt={photo.title || `View of ${place}`}
        loading={compact ? "lazy" : "eager"}
        onError={() => setIndex((current) => current + 1)}
        className={imageClass}
      />

      {(!hero || photo.source) && (
        <figcaption
          className={`absolute z-20 max-w-full rounded-full px-3 text-xs font-semibold ${
            hero
              ? "right-3 top-3 bg-slate-950/80 text-white"
              : "bottom-3 left-3 bg-card text-secondary"
          }`}
        >
          {!hero && <span className="mr-2 inline-block py-1.5">{place}</span>}

          {photo.source && (
            <a
              href={photo.source}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-9 items-center underline underline-offset-2"
            >
              Photo source
            </a>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export default function TripCover({ trip }) {
  const destinations = trip.destinations ?? [];
  const coverPlace = destinations.find((place) => place.trim())?.trim();

  return (
    <div className="grid gap-4 sm:gap-5">
      <article className="relative isolate flex min-h-80 items-end overflow-hidden rounded-3xl bg-[#0B4543] text-white sm:min-h-[23rem]">
        {coverPlace && <DestinationPhoto key={coverPlace} place={coverPlace} hero />}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#062F30] via-[#062F30]/80 to-transparent sm:bg-linear-to-r sm:from-[#062F30] sm:via-[#062F30]/85 sm:to-transparent"
        />

        <div className="relative z-10 w-full px-5 pb-6 pt-20 sm:max-w-3xl sm:px-9 sm:pb-9">
          <h1 className="break-words font-editorial text-5xl leading-[0.94] sm:text-7xl">
            {trip.name}
          </h1>

          {destinations.length > 0 && (
            <ul aria-label="Destinations in travel order" className="mt-5 flex flex-wrap gap-2">
              {destinations.map((place, index) => (
                <li
                  key={`${place}-${index}`}
                  className="max-w-full break-words rounded-full border border-white/25 bg-[#062F30]/75 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {place}
                </li>
              ))}
            </ul>
          )}
        </div>
      </article>

      <TripDatesCard key={trip._id} trip={trip} />
      <TripNotes key={trip._id} tripId={trip._id} />
      <TripBudgetCard key={trip._id} trip={trip} />
    </div>
  );
}
const photo = (file, label, artist, commonsFile, version) => ({
  src: `/trip-photos/${file}.jpg`,
  label,
  artist,
  source: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(commonsFile)}`,
  license: `https://creativecommons.org/licenses/by-sa/${version}/`,
  licenseLabel: `CC BY-SA ${version}`,
});

const entries = [
  [/^(?:dwarka|dwarkadhish temple(?:, dwarka)?)$/i, photo(
    "dwarkadhish", "Dwarkadhish Temple, Dwarka", "Kunalmehra7",
    "Dwarkadhish_Temple,_Dwarka,_Gujarat.JPG", "3.0"
  )],
  [/^(?:somnath|(?:shree )?somnath temple(?:, gujarat)?)$/i, photo(
    "somnath", "Somnath Temple", "Aditya Mahar", "Somnath_Temple_Gujarat.jpg", "4.0"
  )],
  [/^(?:junagadh|girnar(?: parvat| ropeway| hills| temple complex)?(?:, (?:bhavnath taleti, )?junagadh)?)$/i, photo(
    "girnar", "Girnar hills from Junagadh", "Luckyanu6", "Girnar_hills.jpg", "4.0"
  )],
  [/^uparkot fort(?:, junagadh)?$/i, photo(
    "uparkot", "Uparkot Fort, Junagadh", "Uddyotanasuri",
    "Uparkot_fort_of_Junagadh_(29428).jpg", "4.0"
  )],
  [/^mahabat maqbara(?:, junagadh)?$/i, photo(
    "mahabat-maqbara", "Mahabat Maqbara, Junagadh", "Snehrashmi",
    "Mahabat_Maqbara_-_Junagadh_-_Gujarat_-_001.jpg", "4.0"
  )],
];

export function getGujaratPhoto(place) {
  const name = place.trim().replace(/\s+/g, " ");
  return entries.find(([pattern]) => pattern.test(name))?.[1];
}

export function getGujaratGallery(destinations) {
  const locations = new Set(destinations.map(getGujaratPhoto).filter(Boolean));
  if (locations.has(entries[2][1])) {
    locations.add(entries[3][1]);
    locations.add(entries[4][1]);
  }
  return [...locations];
}

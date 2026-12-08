
import { City, State } from "country-state-city";

const COUNTRY_CODE = "IN";

const cities = City.getCitiesOfCountry(COUNTRY_CODE) || [];
const states = State.getStatesOfCountry(COUNTRY_CODE) || {};

const CITY_ALIASES = {
  bangalore: "Bengaluru",
  gurgaon: "Gurugram",
  bombay: "Mumbai",
  calcutta: "Kolkata",
  madras: "Chennai",
  trivandrum: "Thiruvananthapuram",
  cochin: "Kochi",
  mysore: "Mysuru",
  baroda: "Vadodara",
  pondicherry: "Puducherry",
};

const STATE_ALIASES = {
  uttaranchal: "Uttarakhand",
  orissa: "Odisha",
};

function normalizeText(value = "") {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(text, phrase) {
  return ` ${text} `.includes(` ${normalizeText(phrase)} `);
}

// Build state lookup.
const stateNames = new Map(
  states.map((state) => [state.isoCode, state.name])
);

// Build city lookup, including alternative spellings.
const cityEntries = [];

for (const city of cities) {
  const stateName = stateNames.get(city.stateCode);

  if (!city.name || !stateName) continue;

  const originalName = normalizeText(city.name);
  const canonicalName = CITY_ALIASES[originalName] || city.name;

  cityEntries.push({
    name: canonicalName,
    stateName,
    stateCode: city.stateCode,
    searchNames: [originalName],
  });

  // Also allow the preferred canonical spelling.
  const canonicalNormalized = normalizeText(canonicalName);

  if (canonicalNormalized !== originalName) {
    cityEntries[cityEntries.length - 1].searchNames.push(
      canonicalNormalized
    );
  }
}

// Add aliases when the database contains the canonical city name.
for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
  const canonicalNormalized = normalizeText(canonical);

  for (const city of cityEntries) {
    if (normalizeText(city.name) === canonicalNormalized) {
      city.searchNames.push(normalizeText(alias));
    }
  }
}

const SPECIAL_LOCATIONS = [
  {
    aliases: ["delhi ncr", "ncr"],
    location: "Delhi NCR, India",
  },
];

function getStateMatches(text) {
  const matches = [];

  for (const state of states) {
    if (containsPhrase(text, normalizeText(state.name))) {
      matches.push(state.name);
    }
  }

  for (const [alias, canonical] of Object.entries(STATE_ALIASES)) {
    if (containsPhrase(text, normalizeText(alias))) {
      matches.push(canonical);
    }
  }

  return [...new Set(matches)];
}

function getCityMatches(text) {
  const matches = [];

  for (const city of cityEntries) {
    if (city.searchNames.some((name) => containsPhrase(text, name))) {
      matches.push(city);
    }
  }

  const unique = new Map();

  for (const city of matches) {
    const key = `${normalizeText(city.name)}|${city.stateCode}`;
    unique.set(key, city);
  }

  return [...unique.values()];
}

export function detectIndiaLocation(keyword = "") {
  const originalKeyword = String(keyword).trim();
  const text = normalizeText(originalKeyword);

  if (!text) {
    return {
      status: "not_found",
      location: null,
      candidates: [],
      originalKeyword,
    };
  }

  // Check special regions.
  for (const special of SPECIAL_LOCATIONS) {
    if (
      special.aliases.some((alias) =>
        containsPhrase(text, normalizeText(alias))
      )
    ) {
      return {
        status: "matched",
        location: special.location,
        city: "Delhi NCR",
        state: null,
        source: "auto",
        originalKeyword,
      };
    }
  }

  const stateMatches = getStateMatches(text);
  const cityMatches = getCityMatches(text);

  // City detection.
  if (cityMatches.length > 0) {
    const longestLength = Math.max(
      ...cityMatches.map((city) =>
        Math.max(...city.searchNames.map((name) => name.length))
      )
    );

    let bestMatches = cityMatches.filter((city) =>
      city.searchNames.some((name) => name.length === longestLength)
    );

    // Use the state in the keyword to resolve duplicate city names.
    if (stateMatches.length > 0) {
      const filtered = bestMatches.filter((city) =>
        stateMatches.some(
          (state) =>
            normalizeText(state) === normalizeText(city.stateName)
        )
      );

      if (filtered.length > 0) {
        bestMatches = filtered;
      }
    }

    const unique = new Map();

    for (const city of bestMatches) {
      unique.set(
        `${normalizeText(city.name)}|${city.stateCode}`,
        city
      );
    }

    const candidates = [...unique.values()].map((city) => ({
      city: city.name,
      state: city.stateName,
      location: `${city.name}, ${city.stateName}, India`,
    }));

    if (candidates.length === 1) {
      const result = candidates[0];

      return {
        status: "matched",
        location: result.location,
        city: result.city,
        state: result.state,
        source: "auto",
        originalKeyword,
      };
    }

    return {
      status: "ambiguous",
      location: null,
      candidates,
      originalKeyword,
    };
  }

  // State-only detection.
  if (stateMatches.length === 1) {
    return {
      status: "matched",
      location: `${stateMatches[0]}, India`,
      city: null,
      state: stateMatches[0],
      source: "auto",
      originalKeyword,
    };
  }

  if (stateMatches.length > 1) {
    return {
      status: "ambiguous",
      location: null,
      candidates: stateMatches.map((state) => ({
        city: null,
        state,
        location: `${state}, India`,
      })),
      originalKeyword,
    };
  }

  return {
    status: "not_found",
    location: null,
    candidates: [],
    originalKeyword,
  };
}

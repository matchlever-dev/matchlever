/**
 * Friendly timezone display: common name + abbreviation, with optional city
 * context and UTC offset. Prefer this over raw IANA ids in UI copy.
 */

export type TimezoneCommonName = {
  /** Everyday name, e.g. "Pacific Time". */
  name: string;
  /** Common abbreviation, e.g. "PT". */
  abbreviation: string;
  /**
   * City context when the common name alone is ambiguous or city-centric
   * (e.g. São Paulo, London, Dubai). Omit for well-known US named zones.
   */
  city?: string;
};

/** Curated IANA → everyday names for Matchlever preference zones. */
export const TIMEZONE_COMMON_NAMES: Record<string, TimezoneCommonName> = {
  "Pacific/Honolulu": { name: "Hawaii Time", abbreviation: "HST" },
  "America/Anchorage": { name: "Alaska Time", abbreviation: "AKT" },
  "America/Los_Angeles": { name: "Pacific Time", abbreviation: "PT" },
  "America/Denver": { name: "Mountain Time", abbreviation: "MT" },
  "America/Chicago": { name: "Central Time", abbreviation: "CT" },
  "America/New_York": { name: "Eastern Time", abbreviation: "ET" },
  "America/Sao_Paulo": {
    name: "Brasília Time",
    abbreviation: "BRT",
    city: "São Paulo",
  },
  UTC: { name: "Coordinated Universal Time", abbreviation: "UTC" },
  "Europe/London": {
    name: "Greenwich Mean Time",
    abbreviation: "GMT",
    city: "London",
  },
  "Europe/Berlin": { name: "Central European Time", abbreviation: "CET" },
  "Europe/Athens": { name: "Eastern European Time", abbreviation: "EET" },
  "Asia/Dubai": {
    name: "Gulf Standard Time",
    abbreviation: "GST",
    city: "Dubai",
  },
  "Asia/Kolkata": { name: "India Standard Time", abbreviation: "IST" },
  "Asia/Singapore": { name: "Singapore Time", abbreviation: "SGT" },
  "Asia/Tokyo": {
    name: "Japan Standard Time",
    abbreviation: "JST",
    city: "Tokyo",
  },
  "Australia/Sydney": {
    name: "Australian Eastern Time",
    abbreviation: "AET",
    city: "Sydney",
  },
};

/** Display offset as UTC±H or UTC±H:MM (Unicode minus). */
export function formatUtcOffsetLabel(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? "+" : "−";
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return `UTC${sign}${hours}${mins ? `:${String(mins).padStart(2, "0")}` : ""}`;
}

function cityFromIana(timezone: string): string | undefined {
  if (timezone === "UTC" || !timezone.includes("/")) return undefined;
  const raw = timezone.split("/").pop();
  if (!raw) return undefined;
  return raw.replace(/_/g, " ");
}

function looksLikeOffsetAbbreviation(value: string): boolean {
  return /^GMT([+-]\d+(:\d+)?)?$/i.test(value.trim());
}

/**
 * Build "Pacific Time / PT (UTC−8)" or with city:
 * "Japan Standard Time / JST (Tokyo, UTC+9)".
 */
export function formatCommonTimezoneLabel(
  common: TimezoneCommonName,
  offsetMinutes?: number | null
): string {
  const head = `${common.name} / ${common.abbreviation}`;
  if (offsetMinutes == null || Number.isNaN(offsetMinutes)) {
    return common.city ? `${head} (${common.city})` : head;
  }
  const offset = formatUtcOffsetLabel(offsetMinutes);
  if (common.city) return `${head} (${common.city}, ${offset})`;
  return `${head} (${offset})`;
}

function commonNameFromIntl(timezone: string): TimezoneCommonName | null {
  try {
    const long =
      new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        timeZoneName: "longGeneric",
      })
        .formatToParts(new Date())
        .find((part) => part.type === "timeZoneName")?.value ?? null;
    const short =
      new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        timeZoneName: "shortGeneric",
      })
        .formatToParts(new Date())
        .find((part) => part.type === "timeZoneName")?.value ?? null;

    if (!long) return null;

    // Prefer a real abbreviation; fall back to city when Intl only returns GMT±N.
    let abbreviation = short && !looksLikeOffsetAbbreviation(short) ? short : null;
    if (!abbreviation || abbreviation === long) {
      const shortSpecific =
        new Intl.DateTimeFormat("en-US", {
          timeZone: timezone,
          timeZoneName: "short",
        })
          .formatToParts(new Date())
          .find((part) => part.type === "timeZoneName")?.value ?? null;
      if (
        shortSpecific &&
        !looksLikeOffsetAbbreviation(shortSpecific) &&
        shortSpecific !== long
      ) {
        abbreviation = shortSpecific;
      }
    }

    const city = cityFromIana(timezone);
    if (!abbreviation) {
      // e.g. "Brasilia Standard Time" with no clean abbr → lead with city.
      if (city) {
        return { name: long, abbreviation: city };
      }
      return { name: long, abbreviation: "UTC" };
    }

    // When shortGeneric is a locale/city phrase ("Germany Time"), use city abbr context.
    const cityLikeShort =
      abbreviation.endsWith(" Time") || abbreviation === city;
    if (cityLikeShort && city) {
      return { name: long, abbreviation: city };
    }

    return {
      name: long,
      abbreviation,
      city:
        city &&
        !long.toLowerCase().includes(city.toLowerCase()) &&
        !abbreviation.toLowerCase().includes(city.toLowerCase())
          ? city
          : undefined,
    };
  } catch {
    return null;
  }
}

function offsetMinutesForIana(
  timezone: string,
  fallback?: number | null
): number | null {
  if (fallback != null && !Number.isNaN(fallback)) return fallback;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      timeZoneName: "longOffset",
    }).formatToParts(new Date());
    const raw = parts.find((part) => part.type === "timeZoneName")?.value;
    if (!raw) return null;
    // GMT, GMT+5:30, GMT-8
    if (raw === "GMT" || raw === "UTC") return 0;
    const match = raw.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/i);
    if (!match) return null;
    const sign = match[1] === "-" ? -1 : 1;
    const hours = Number(match[2]);
    const mins = Number(match[3] ?? "0");
    return sign * (hours * 60 + mins);
  } catch {
    return null;
  }
}

/**
 * Map an IANA id (or unknown string) to a friendly label.
 * Prefers curated common names; falls back to Intl; then raw offset / id.
 */
export function formatTimezoneCommonDisplay(
  timezone: string | null | undefined,
  offsetMinutes?: number | null
): string | null {
  if (!timezone?.trim()) return null;
  const id = timezone.trim();

  const curated = TIMEZONE_COMMON_NAMES[id];
  if (curated) {
    return formatCommonTimezoneLabel(
      curated,
      offsetMinutes ?? offsetMinutesForIana(id, null)
    );
  }

  const fromIntl = commonNameFromIntl(id);
  if (fromIntl) {
    return formatCommonTimezoneLabel(
      fromIntl,
      offsetMinutes ?? offsetMinutesForIana(id, null)
    );
  }

  if (offsetMinutes != null && !Number.isNaN(offsetMinutes)) {
    return formatUtcOffsetLabel(offsetMinutes);
  }

  return id;
}

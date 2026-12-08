export type TimezoneOption = {
  value: string;
  label: string;
  offsetMinutes: number;
};

/** Common IANA-style labels with UTC offsets for Phase 1 preferences. */
export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  { value: "Pacific/Honolulu", label: "Hawaii (UTC−10)", offsetMinutes: -600 },
  { value: "America/Anchorage", label: "Alaska (UTC−9)", offsetMinutes: -540 },
  { value: "America/Los_Angeles", label: "US Pacific (UTC−8)", offsetMinutes: -480 },
  { value: "America/Denver", label: "US Mountain (UTC−7)", offsetMinutes: -420 },
  { value: "America/Chicago", label: "US Central (UTC−6)", offsetMinutes: -360 },
  { value: "America/New_York", label: "US Eastern (UTC−5)", offsetMinutes: -300 },
  { value: "America/Sao_Paulo", label: "São Paulo (UTC−3)", offsetMinutes: -180 },
  { value: "UTC", label: "UTC", offsetMinutes: 0 },
  { value: "Europe/London", label: "London (UTC+0)", offsetMinutes: 0 },
  { value: "Europe/Berlin", label: "Central Europe (UTC+1)", offsetMinutes: 60 },
  { value: "Europe/Athens", label: "Eastern Europe (UTC+2)", offsetMinutes: 120 },
  { value: "Asia/Dubai", label: "Dubai (UTC+4)", offsetMinutes: 240 },
  { value: "Asia/Kolkata", label: "India (UTC+5:30)", offsetMinutes: 330 },
  { value: "Asia/Singapore", label: "Singapore (UTC+8)", offsetMinutes: 480 },
  { value: "Asia/Tokyo", label: "Tokyo (UTC+9)", offsetMinutes: 540 },
  { value: "Australia/Sydney", label: "Sydney (UTC+10)", offsetMinutes: 600 },
];

export const TIMEZONE_VALUES = TIMEZONE_OPTIONS.map((tz) => tz.value) as [
  string,
  ...string[],
];

export function findTimezoneOption(
  timezone: string | null | undefined
): TimezoneOption | undefined {
  if (!timezone) return undefined;
  return TIMEZONE_OPTIONS.find((tz) => tz.value === timezone);
}

export function timezoneOffsetMinutes(
  timezone: string | null | undefined
): number | null {
  return findTimezoneOption(timezone)?.offsetMinutes ?? null;
}

/** Prefer IANA id; fall back to matching a known offset for legacy rows. */
export function resolveTimezoneOption(
  timezone: string | null | undefined,
  offsetMinutes?: number | null
): TimezoneOption | undefined {
  const byId = findTimezoneOption(timezone);
  if (byId) return byId;
  if (offsetMinutes == null || Number.isNaN(offsetMinutes)) return undefined;
  return TIMEZONE_OPTIONS.find((tz) => tz.offsetMinutes === offsetMinutes);
}

export const VISA_OPTIONS = [
  { value: "none", label: "No visa sponsorship needed" },
  { value: "us_h1b", label: "US — H-1B" },
  { value: "us_opt", label: "US — OPT / STEM OPT" },
  { value: "us_green_card", label: "US — Green Card / Citizen" },
  { value: "eu_work", label: "EU — Work authorization" },
  { value: "uk_skilled", label: "UK — Skilled Worker" },
  { value: "ca_work", label: "Canada — Work permit / PR" },
  { value: "other", label: "Other / Discuss" },
] as const;

export const LOCATION_MODES = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "Onsite" },
] as const;

/** Full-Time / Part-Time preferences (multi-select). */
export const HOURS_TYPE_VALUES = ["full_time", "part_time"] as const;
export type HoursTypeValue = (typeof HOURS_TYPE_VALUES)[number];

export const HOURS_TYPES = [
  { value: "full_time", label: "Full-Time" },
  { value: "part_time", label: "Part-Time" },
] as const;

/** Engagement / job type preferences (multi-select). */
export const JOB_TYPE_VALUES = [
  "employee",
  "contract",
  "temporary",
  "internship",
] as const;
export type JobTypeValue = (typeof JOB_TYPE_VALUES)[number];

export const JOB_TYPES = [
  { value: "employee", label: "Employee" },
  { value: "contract", label: "Contract" },
  { value: "temporary", label: "Temporary" },
  { value: "internship", label: "Internship" },
] as const;

export function formatHoursTypes(values: string[] | null | undefined): string {
  const known = HOURS_TYPES.filter((option) =>
    (values ?? []).includes(option.value)
  ).map((option) => option.label);
  return known.length ? known.join(", ") : "To Be Completed";
}

export function formatJobTypes(values: string[] | null | undefined): string {
  const known = JOB_TYPES.filter((option) =>
    (values ?? []).includes(option.value)
  ).map((option) => option.label);
  return known.length ? known.join(", ") : "To Be Completed";
}

export function normalizeHoursTypes(
  values: string[] | null | undefined
): HoursTypeValue[] {
  const ordered = HOURS_TYPE_VALUES.filter((value) =>
    (values ?? []).includes(value)
  );
  return ordered.length ? [...ordered] : ["full_time"];
}

export function normalizeJobTypes(
  values: string[] | null | undefined
): JobTypeValue[] {
  const ordered = JOB_TYPE_VALUES.filter((value) =>
    (values ?? []).includes(value)
  );
  return ordered.length ? [...ordered] : ["employee"];
}

/** Migration that adds hours_types / job_types on talent_profiles. */
export const TALENT_HOURS_JOB_TYPES_MIGRATION =
  "20261208000000_talent_hours_job_types.sql";

/** True when PostgREST/Postgres rejects missing hours/job type columns. */
export function isMissingTalentHoursJobTypesColumnError(
  message: string | null | undefined
): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return lower.includes("hours_types") || lower.includes("job_types");
}

export function omitTalentHoursJobTypesColumns<
  T extends Record<string, unknown>,
>(payload: T): Omit<T, "hours_types" | "job_types"> {
  const rest = { ...payload };
  delete rest.hours_types;
  delete rest.job_types;
  return rest as Omit<T, "hours_types" | "job_types">;
}

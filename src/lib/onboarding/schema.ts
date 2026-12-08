import {
  formatCommonTimezoneLabel,
  TIMEZONE_COMMON_NAMES,
} from "@/lib/timezone";

export type TimezoneOption = {
  value: string;
  label: string;
  offsetMinutes: number;
};

function timezoneOption(
  value: keyof typeof TIMEZONE_COMMON_NAMES | string,
  offsetMinutes: number
): TimezoneOption {
  const common = TIMEZONE_COMMON_NAMES[value];
  return {
    value,
    offsetMinutes,
    label: common
      ? formatCommonTimezoneLabel(common, offsetMinutes)
      : value,
  };
}

/** Preference zones labeled with common names (e.g. Pacific Time / PT). */
export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  timezoneOption("Pacific/Honolulu", -600),
  timezoneOption("America/Anchorage", -540),
  timezoneOption("America/Los_Angeles", -480),
  timezoneOption("America/Denver", -420),
  timezoneOption("America/Chicago", -360),
  timezoneOption("America/New_York", -300),
  timezoneOption("America/Sao_Paulo", -180),
  timezoneOption("UTC", 0),
  timezoneOption("Europe/London", 0),
  timezoneOption("Europe/Berlin", 60),
  timezoneOption("Europe/Athens", 120),
  timezoneOption("Asia/Dubai", 240),
  timezoneOption("Asia/Kolkata", 330),
  timezoneOption("Asia/Singapore", 480),
  timezoneOption("Asia/Tokyo", 540),
  timezoneOption("Australia/Sydney", 600),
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

export const LOCATION_MODE_VALUES = ["remote", "hybrid", "onsite"] as const;
export type LocationModeValue = (typeof LOCATION_MODE_VALUES)[number];

/** Stable order: remote → hybrid → onsite. Defaults to remote when empty. */
export function normalizeLocationModes(
  values: string[] | null | undefined
): LocationModeValue[] {
  const ordered = LOCATION_MODE_VALUES.filter((value) =>
    (values ?? []).includes(value)
  );
  return ordered.length ? [...ordered] : ["remote"];
}

/** Accept HH:MM or HH:MM:SS for Postgres `time` columns. */
export function normalizeWorkTime(value: string): string {
  if (/^\d{2}:\d{2}$/.test(value)) return `${value}:00`;
  return value;
}

/** Trim Postgres time to HH:MM for form controls. */
export function trimWorkTime(value: string | null | undefined): string {
  if (!value) return "";
  return value.slice(0, 5);
}

/** Migration that drops start < end restriction on talent work hours. */
export const TALENT_WORK_HOURS_ANY_ORDER_MIGRATION =
  "20261209000000_talent_work_hours_any_order.sql";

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

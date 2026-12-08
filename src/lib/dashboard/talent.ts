import { resolveTimezoneOption } from "@/lib/onboarding/schema";
import {
  formatTimezoneCommonDisplay,
  formatUtcOffsetLabel,
} from "@/lib/timezone";

export type TalentAvailability = "actively_looking" | "on_hold";

/** Talent must have this many verified references before appearing in searches. */
export const REQUIRED_VERIFIED_REFERENCES = 3;

export type TalentReferenceRow = {
  id: string;
  reference_email: string;
  reference_linkedin_url: string | null;
  reference_name: string | null;
  relationship: string | null;
  status: string;
  verification_token: string;
};

export function countVerifiedReferences(
  references: Pick<TalentReferenceRow, "status">[]
): number {
  return references.filter((r) => r.status === "verified").length;
}

export function hasCompleteReferences(
  references: Pick<TalentReferenceRow, "status">[]
): boolean {
  return countVerifiedReferences(references) >= REQUIRED_VERIFIED_REFERENCES;
}

export type TalentDashboardData = {
  demo: boolean;
  profileId: string;
  initials: string;
  headline: string;
  selectedTagline: string;
  verifiedSkills: string[];
  globalCity: string;
  globalCountry: string;
  /** IANA timezone id when known (e.g. America/New_York). */
  timezone: string | null;
  timezoneOffset: number | null;
  /** Display label with common name + offset, e.g. "Eastern Time / ET (UTC−5)". */
  timezoneLabel: string;
  payAnnualMin: number | null;
  payAnnualMax: number | null;
  payHourlyMin: number | null;
  payHourlyMax: number | null;
  locationModes: string[];
  workHoursStart: string | null;
  workHoursEnd: string | null;
  hoursTypes: string[];
  jobTypes: string[];
  status: TalentAvailability;
  linkedinUrl: string | null;
  references: TalentReferenceRow[];
};

/** Display offset as UTC±H or UTC±H:MM (never raw minutes). */
export function formatTimezoneOffset(offsetMinutes: number | null): string {
  if (offsetMinutes === null || Number.isNaN(offsetMinutes)) return "Timezone TBD";
  return formatUtcOffsetLabel(offsetMinutes);
}

/**
 * Common timezone name + UTC offset for talent / employer / admin UIs.
 * Prefers everyday names (Pacific Time / PT) over raw IANA ids.
 */
export function formatTimezoneDisplay(
  timezone: string | null | undefined,
  offsetMinutes?: number | null
): string {
  const option = resolveTimezoneOption(timezone, offsetMinutes);
  const friendly = formatTimezoneCommonDisplay(
    option?.value ?? timezone,
    option?.offsetMinutes ?? offsetMinutes
  );
  if (friendly) return friendly;
  if (offsetMinutes != null && !Number.isNaN(offsetMinutes)) {
    return formatTimezoneOffset(offsetMinutes);
  }
  return "Timezone TBD";
}

/** Resolve a stored timezone id, falling back from offset for legacy rows. */
export function resolveTimezoneId(
  timezone: string | null | undefined,
  offsetMinutes?: number | null
): string | null {
  return resolveTimezoneOption(timezone, offsetMinutes)?.value ?? null;
}

export function initialsFromName(name: string | null | undefined): string {
  if (!name?.trim()) return "ML";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export const DEMO_TALENT_DASHBOARD: TalentDashboardData = {
  demo: true,
  profileId: "demo-profile",
  initials: "SP",
  headline: "Staff Platform Engineer",
  selectedTagline: "Cut p99 latency 62% on a multi-region event bus",
  verifiedSkills: ["Go", "Kubernetes", "Kafka", "TypeScript"],
  globalCity: "Austin",
  globalCountry: "United States",
  timezone: "America/Chicago",
  timezoneOffset: -360,
  timezoneLabel: "Central Time / CT (UTC−6)",
  payAnnualMin: 160000,
  payAnnualMax: 200000,
  payHourlyMin: null,
  payHourlyMax: null,
  locationModes: ["remote", "hybrid"],
  workHoursStart: "09:00",
  workHoursEnd: "17:00",
  hoursTypes: ["full_time"],
  jobTypes: ["employee", "contract"],
  status: "on_hold",
  linkedinUrl: "https://www.linkedin.com/in/sam-patel",
  references: [
    {
      id: "ref-1",
      reference_email: "manager.one@example.com",
      reference_linkedin_url: "https://www.linkedin.com/in/jordan-lee",
      reference_name: "Jordan Lee",
      relationship: "manager",
      status: "verified",
      verification_token: "demo-token-ref-one-aaaa",
    },
    {
      id: "ref-2",
      reference_email: "peer.two@example.com",
      reference_linkedin_url: "https://www.linkedin.com/in/peer-two",
      reference_name: null,
      relationship: "peer",
      status: "verified",
      verification_token: "demo-token-ref-two-bbbb",
    },
    {
      id: "ref-3",
      reference_email: "director@example.com",
      reference_linkedin_url: "https://www.linkedin.com/in/director-example",
      reference_name: null,
      relationship: "skip_level",
      status: "pending",
      verification_token: "demo-token-ref-three-cccc",
    },
  ],
};

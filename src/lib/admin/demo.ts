import { REQUIRED_VERIFIED_REFERENCES } from "@/lib/dashboard/talent";

/** Shared demo payloads + helpers for admin / superuser portals. */

export type AdminUserRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  is_admin: boolean;
  is_superuser: boolean;
  created_at: string;
};

export type AdminReferenceRow = {
  id: string;
  reference_email: string;
  reference_name: string | null;
  relationship: string | null;
  reference_linkedin_url: string | null;
  authenticity_score: number | null;
  authenticity_flags: string[];
  status: string;
  lowTrust: boolean;
  /** Last successful resend of the invite/reminder email; null if never resent. */
  last_resent_at: string | null;
};

export type AdminTalentRow = {
  id: string;
  user_id: string;
  /** False when the user has logged in but never finished creating a talent_profiles row. */
  has_talent_profile: boolean;
  headline: string | null;
  selected_tagline: string | null;
  verified_skills: string[];
  status: string;
  /**
   * Derived from match_handshakes — true when this talent has at least one
   * job match (manual or AI). Orthogonal to Active / On Hold availability.
   */
  is_matched: boolean;
  /** True when any handshake for this talent has match_source === "ai". */
  has_ai_match: boolean;
  global_city: string | null;
  global_country: string | null;
  timezone: string | null;
  timezone_offset: number | null;
  work_hours_start: string | null;
  work_hours_end: string | null;
  location_modes: string[];
  hours_types: string[];
  job_types: string[];
  pay_annual_min: number | null;
  pay_annual_max: number | null;
  pay_hourly_min: number | null;
  pay_hourly_max: number | null;
  pay_type: string | null;
  min_salary: number | null;
  raw_resume_text: string | null;
  sanitized_summary: string | null;
  email: string | null;
  full_name: string | null;
  linkedin_url: string | null;
  /** Prefer talent_profiles.created_at; fall back to user_profiles.created_at. */
  created_at: string;
  updated_at: string;
  /** Mean authenticity score across scored references; null if none scored. */
  avg_authenticity_score: number | null;
  references: AdminReferenceRow[];
  missing: {
    resume: boolean;
    profile: boolean;
    references: boolean;
  };
};

export type AdminEmployerRow = {
  id: string;
  user_id: string;
  email: string | null;
  full_name: string | null;
  linkedin_url: string | null;
  company_name: string;
  title: string | null;
  status: string;
  user_role: string | null;
  company_website: string | null;
  industry: string | null;
  company_size: string | null;
  estimated_roles: number | null;
  hiring_departments: string[];
  work_arrangement: string | null;
  first_match_free_claimed: boolean;
  created_at: string;
  updated_at: string;
};

export function computeTalentMissing(input: {
  has_talent_profile: boolean;
  headline: string | null;
  global_city: string | null;
  global_country: string | null;
  work_hours_start: string | null;
  work_hours_end: string | null;
  raw_resume_text: string | null;
  sanitized_summary: string | null;
  references: Pick<AdminReferenceRow, "status">[];
}): AdminTalentRow["missing"] {
  const hasResume = Boolean(
    input.raw_resume_text?.trim() || input.sanitized_summary?.trim()
  );
  const hasProfileInfo =
    input.has_talent_profile &&
    Boolean(input.headline?.trim()) &&
    Boolean(input.global_city?.trim()) &&
    Boolean(input.global_country?.trim()) &&
    Boolean(input.work_hours_start) &&
    Boolean(input.work_hours_end);
  const verifiedRefs = input.references.filter(
    (r) => r.status === "verified"
  ).length;
  return {
    resume: !hasResume,
    profile: !hasProfileInfo,
    references: verifiedRefs < REQUIRED_VERIFIED_REFERENCES,
  };
}

/** Privilege rank for admin Users "Score" sort: superuser > admin > none. */
export function userPrivilegeScore(user: Pick<AdminUserRow, "is_admin" | "is_superuser">): number {
  if (user.is_superuser) return 2;
  if (user.is_admin) return 1;
  return 0;
}

/** Display-only account types for the admin Users table. A user can be Talent and Employer. */
export function userAccountTypeLabels(role: string): {
  talent: string | null;
  employer: string | null;
} {
  switch (role.trim().toLowerCase()) {
    case "both":
      return { talent: "Talent", employer: "Employer" };
    case "talent":
      return { talent: "Talent", employer: null };
    case "employer":
      return { talent: null, employer: "Employer" };
    case "staff":
      return { talent: "Staff", employer: null };
    default:
      return { talent: role || null, employer: null };
  }
}

export function userMatchesAccountTypeFilter(
  role: string,
  filter: string
): boolean {
  if (filter === "talent") return role === "talent" || role === "both";
  if (filter === "employer") return role === "employer" || role === "both";
  if (filter === "staff") return role === "staff";
  return true;
}

export function averageAuthenticityScore(
  references: Pick<AdminReferenceRow, "authenticity_score">[]
): number | null {
  const scores = references
    .map((r) => r.authenticity_score)
    .filter((s): s is number => typeof s === "number" && !Number.isNaN(s));
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

export type DirectoryPerson = {
  id: string;
  kind: "talent" | "employer";
  email: string | null;
  full_name: string | null;
  title: string | null;
  company: string | null;
  location: string | null;
  status: string | null;
  created_at: string;
  /** Mean authenticity score for talent; null for employers / unscored. */
  avg_authenticity_score: number | null;
};

export type ActiveTalentOption = {
  id: string;
  headline: string | null;
  email: string | null;
  full_name: string | null;
  status: string;
  /** 1-based AI rank when scored on Job Opening detail load. */
  matchRank?: number;
  /** 0–100 composite display score. */
  matchScore?: number;
  /** Brief why signals for the assign pulldown. */
  matchReasons?: string[];
};

export type AdminJobOpeningRow = {
  id: string;
  title: string;
  status: string;
  company_name: string | null;
  employer_name: string | null;
  employer_email: string | null;
  match_count: number;
  accepted_count: number;
  passed_count: number;
  free_match_count: number;
  invoiced_match_count: number;
  location_modes: string[];
  global_city: string | null;
  pay_type?: string | null;
  min_salary: number | null;
  created_at: string;
  updated_at: string;
};

export type AdminJobMatchRow = {
  id: string;
  talent_profile_id: string;
  talent_headline: string | null;
  talent_name: string | null;
  talent_status: string;
  match_source: "manual" | "ai";
  match_index: number;
  billing_status: "free" | "invoiced";
  invoice_cycle: number;
  employer_response: "pending" | "accepted" | "passed";
  accepted: boolean;
  accepted_at: string | null;
  passed_at: string | null;
  employer_notified_at: string | null;
  linkedin_sent_at: string | null;
  kanban_column: string;
  notes: string | null;
  created_at: string;
};

export const LOW_TRUST_AUTHENTICITY_THRESHOLD = 55;

export function isLowTrustScore(
  score: number | null,
  flags: unknown
): boolean {
  const flagCount = Array.isArray(flags) ? flags.length : 0;
  if (score === null || score === undefined) return flagCount > 0;
  return score < LOW_TRUST_AUTHENTICITY_THRESHOLD || flagCount > 0;
}

export const DEMO_ADMIN_USERS: AdminUserRow[] = [
  {
    id: "user-1",
    email: "alex@matchlever.demo",
    full_name: "Alex Rivera",
    role: "staff",
    is_admin: true,
    is_superuser: true,
    created_at: "2026-06-01T12:00:00.000Z",
  },
  {
    id: "user-2",
    email: "sam.talent@example.com",
    full_name: "Sam Patel",
    role: "talent",
    is_admin: false,
    is_superuser: false,
    created_at: "2026-06-12T15:30:00.000Z",
  },
  {
    id: "user-3",
    email: "jordan.employer@acme.io",
    full_name: "Jordan Lee",
    role: "employer",
    is_admin: false,
    is_superuser: false,
    created_at: "2026-06-18T09:10:00.000Z",
  },
  {
    id: "user-4",
    email: "ops@matchlever.demo",
    full_name: "Casey Ops",
    role: "staff",
    is_admin: true,
    is_superuser: false,
    created_at: "2026-07-01T11:00:00.000Z",
  },
  {
    id: "user-5",
    email: "super@matchlever.demo",
    full_name: "Riley Super",
    role: "staff",
    is_admin: false,
    is_superuser: true,
    created_at: "2026-07-08T08:45:00.000Z",
  },
  {
    id: "user-8",
    email: "morgan.both@example.com",
    full_name: "Morgan Ellis",
    role: "both",
    is_admin: false,
    is_superuser: false,
    created_at: "2026-07-15T10:20:00.000Z",
  },
];

export const DEMO_ADMIN_TALENT: AdminTalentRow[] = [
  {
    id: "cand-1",
    user_id: "user-2",
    has_talent_profile: true,
    headline: "Staff Platform Engineer",
    selected_tagline: "Builds resilient ERP integrations and platform APIs at scale.",
    verified_skills: ["NetSuite", "ERP", "Kafka", "Postgres"],
    status: "matched",
    is_matched: true,
    has_ai_match: false,
    global_city: "Austin",
    global_country: "United States",
    timezone: "America/New_York",
    timezone_offset: -300,
    work_hours_start: "09:00:00",
    work_hours_end: "17:00:00",
    location_modes: ["remote", "hybrid"],
    hours_types: ["full_time"],
    job_types: ["employee", "contract"],
    pay_annual_min: 160000,
    pay_annual_max: 200000,
    pay_hourly_min: null,
    pay_hourly_max: null,
    pay_type: "annual",
    min_salary: 160000,
    raw_resume_text:
      "Sam Patel\nsam.talent@example.com\n+1 512-555-0199\nBuilt Kafka pipelines at Acme…",
    sanitized_summary:
      "Staff platform engineer who cut p99 latency 62% on a multi-region event bus.",
    email: "sam.talent@example.com",
    full_name: "Sam Patel",
    linkedin_url: "https://www.linkedin.com/in/sam-patel",
    created_at: "2026-06-12T15:30:00.000Z",
    updated_at: "2026-07-20T16:00:00.000Z",
    avg_authenticity_score: 65,
    references: [
      {
        id: "ref-a",
        reference_email: "manager.one@example.com",
        reference_name: "Jordan Lee",
        relationship: "manager",
        reference_linkedin_url: "https://linkedin.com/in/manager-one",
        authenticity_score: 88,
        authenticity_flags: [],
        status: "verified",
        lowTrust: false,
        last_resent_at: null,
      },
      {
        id: "ref-b",
        reference_email: "peer.two@example.com",
        reference_name: null,
        relationship: "peer",
        reference_linkedin_url: "https://linkedin.com/in/peer-two",
        authenticity_score: 41,
        authenticity_flags: ["linkedin_mismatch", "tenure_gap"],
        status: "verified",
        lowTrust: true,
        last_resent_at: "2026-07-05T14:20:00.000Z",
      },
    ],
    missing: { resume: false, profile: false, references: true },
  },
  {
    id: "cand-2",
    user_id: "user-5",
    has_talent_profile: true,
    headline: "Senior Backend Engineer",
    selected_tagline: "Improves large-scale data systems with pragmatic product sense.",
    verified_skills: ["Postgres", "Go", "APIs"],
    status: "actively_looking",
    is_matched: false,
    has_ai_match: false,
    global_city: "Berlin",
    global_country: "Germany",
    timezone: "Europe/Athens",
    timezone_offset: 120,
    work_hours_start: "10:00:00",
    work_hours_end: "18:00:00",
    location_modes: ["onsite"],
    hours_types: ["full_time", "part_time"],
    job_types: ["employee"],
    pay_annual_min: null,
    pay_annual_max: null,
    pay_hourly_min: 85,
    pay_hourly_max: 110,
    pay_type: "hourly",
    min_salary: 85,
    raw_resume_text: "Resume PDF extract with personal identifiers…",
    sanitized_summary:
      "Backend engineer specializing in Postgres performance and API design.",
    email: "taylor@example.com",
    full_name: "Taylor Nguyen",
    linkedin_url: "https://www.linkedin.com/in/taylor-nguyen",
    created_at: "2026-07-01T11:00:00.000Z",
    updated_at: "2026-07-10T09:00:00.000Z",
    avg_authenticity_score: null,
    references: [
      {
        id: "ref-c",
        reference_email: "dir@example.com",
        reference_name: null,
        relationship: "skip_level",
        reference_linkedin_url: null,
        authenticity_score: null,
        authenticity_flags: ["awaiting_linkedin"],
        status: "pending",
        lowTrust: true,
        last_resent_at: "2026-07-08T16:45:00.000Z",
      },
    ],
    missing: { resume: false, profile: false, references: true },
  },
  {
    id: "cand-3",
    user_id: "user-6",
    has_talent_profile: true,
    headline: "Product Designer",
    selected_tagline: null,
    verified_skills: ["Figma", "Design Systems"],
    status: "matched",
    is_matched: true,
    has_ai_match: true,
    global_city: "Toronto",
    global_country: "Canada",
    timezone: null,
    timezone_offset: -240,
    work_hours_start: "09:00:00",
    work_hours_end: "17:00:00",
    location_modes: ["remote"],
    hours_types: ["part_time"],
    job_types: ["contract", "temporary"],
    pay_annual_min: 120000,
    pay_annual_max: null,
    pay_hourly_min: 70,
    pay_hourly_max: null,
    pay_type: "annual",
    min_salary: 120000,
    raw_resume_text: null,
    sanitized_summary: null,
    email: "riley@example.com",
    full_name: "Riley Chen",
    linkedin_url: null,
    created_at: "2026-07-08T08:45:00.000Z",
    updated_at: "2026-07-28T12:00:00.000Z",
    avg_authenticity_score: null,
    references: [],
    missing: { resume: true, profile: false, references: true },
  },
  {
    id: "user-7",
    user_id: "user-7",
    has_talent_profile: false,
    headline: null,
    selected_tagline: null,
    verified_skills: [],
    status: "incomplete",
    is_matched: false,
    has_ai_match: false,
    global_city: null,
    global_country: null,
    timezone: null,
    timezone_offset: null,
    work_hours_start: null,
    work_hours_end: null,
    location_modes: [],
    hours_types: [],
    job_types: [],
    pay_annual_min: null,
    pay_annual_max: null,
    pay_hourly_min: null,
    pay_hourly_max: null,
    pay_type: null,
    min_salary: null,
    raw_resume_text: null,
    sanitized_summary: null,
    email: "morgan@example.com",
    full_name: "Morgan Ellis",
    linkedin_url: null,
    created_at: "2026-08-01T08:00:00.000Z",
    updated_at: "2026-08-01T08:00:00.000Z",
    avg_authenticity_score: null,
    references: [],
    missing: { resume: true, profile: true, references: true },
  },
];

export const DEMO_DIRECTORY: DirectoryPerson[] = [
  {
    id: "dir-s1",
    kind: "talent",
    email: "sam.talent@example.com",
    full_name: "Sam Patel",
    title: "Staff Platform Engineer",
    company: null,
    location: "Austin, United States",
    status: "actively_looking",
    created_at: "2026-06-12T15:30:00.000Z",
    avg_authenticity_score: 65,
  },
  {
    id: "dir-s2",
    kind: "talent",
    email: "taylor@example.com",
    full_name: "Taylor Nguyen",
    title: "Senior Backend Engineer",
    company: null,
    location: "Berlin, Germany",
    status: "on_hold",
    created_at: "2026-06-20T10:00:00.000Z",
    avg_authenticity_score: null,
  },
  {
    id: "dir-h1",
    kind: "employer",
    email: "jordan.employer@acme.io",
    full_name: "Jordan Lee",
    title: "VP Engineering",
    company: "Acme Systems",
    location: "San Francisco, United States",
    status: "active",
    created_at: "2026-06-18T09:10:00.000Z",
    avg_authenticity_score: null,
  },
  {
    id: "dir-h2",
    kind: "employer",
    email: "priya@northwind.dev",
    full_name: "Priya Shah",
    title: "Head of Talent",
    company: "Northwind",
    location: "Toronto, Canada",
    status: "active",
    created_at: "2026-07-02T14:00:00.000Z",
    avg_authenticity_score: null,
  },
];

export const DEMO_ADMIN_EMPLOYERS: AdminEmployerRow[] = [
  {
    id: "emp-1",
    user_id: "user-h1",
    email: "jordan.employer@acme.io",
    full_name: "Jordan Lee",
    linkedin_url: "https://www.linkedin.com/in/jordan-lee",
    company_name: "Acme Systems",
    title: "Head of Talent",
    status: "active",
    user_role: "recruiter",
    company_website: "https://acme.example.com",
    industry: "Enterprise Software",
    company_size: "51-200",
    estimated_roles: 4,
    hiring_departments: ["Engineering", "Product"],
    work_arrangement: "hybrid",
    first_match_free_claimed: true,
    created_at: "2026-07-10T10:00:00.000Z",
    updated_at: "2026-07-10T10:00:00.000Z",
  },
  {
    id: "emp-2",
    user_id: "user-h2",
    email: "priya@northwind.dev",
    full_name: "Priya Shah",
    linkedin_url: "https://www.linkedin.com/in/priya-shah",
    company_name: "Northwind",
    title: "VP Engineering",
    status: "active",
    user_role: "hiring_manager",
    company_website: "https://northwind.dev",
    industry: "Developer Tools",
    company_size: "11-50",
    estimated_roles: 2,
    hiring_departments: ["Engineering"],
    work_arrangement: "remote",
    first_match_free_claimed: true,
    created_at: "2026-06-18T09:10:00.000Z",
    updated_at: "2026-07-02T14:00:00.000Z",
  },
];

export const DEMO_ACTIVE_TALENT: ActiveTalentOption[] =
  DEMO_ADMIN_TALENT.filter(
    (c) =>
      c.status === "actively_looking" ||
      c.status === "matched" ||
      c.status === "on_hold"
  ).map((c) => ({
    id: c.id,
    headline: c.headline,
    email: c.email,
    full_name: c.full_name,
    status: c.status,
  }));

export const DEMO_ADMIN_JOB_OPENINGS: AdminJobOpeningRow[] = [
  {
    id: "job-1",
    title: "Staff Platform Engineer",
    status: "active",
    company_name: "Acme Systems",
    employer_name: "Jordan Lee",
    employer_email: "jordan.employer@acme.io",
    match_count: 1,
    accepted_count: 0,
    passed_count: 0,
    free_match_count: 1,
    invoiced_match_count: 0,
    location_modes: ["remote", "hybrid"],
    global_city: "Austin",
    pay_type: "annual",
    min_salary: 180000,
    created_at: "2026-07-10T10:00:00.000Z",
    updated_at: "2026-07-18T12:00:00.000Z",
  },
  {
    id: "job-2",
    title: "Senior Backend Engineer",
    status: "active",
    company_name: "Northwind",
    employer_name: "Priya Shah",
    employer_email: "priya@northwind.dev",
    match_count: 0,
    accepted_count: 0,
    passed_count: 0,
    free_match_count: 0,
    invoiced_match_count: 0,
    location_modes: ["remote"],
    global_city: "Austin",
    pay_type: "annual",
    min_salary: 160000,
    created_at: "2026-07-05T09:00:00.000Z",
    updated_at: "2026-07-12T09:30:00.000Z",
  },
];

export const DEMO_ADMIN_JOB_MATCHES: Record<string, AdminJobMatchRow[]> = {
  "job-1": [
    {
      id: "hs-1",
      talent_profile_id: "cand-1",
      talent_headline: "Staff Platform Engineer",
      talent_name: "Sam Patel",
      talent_status: "actively_looking",
      match_source: "manual",
      match_index: 1,
      billing_status: "free",
      invoice_cycle: 1,
      employer_response: "pending",
      accepted: false,
      accepted_at: null,
      passed_at: null,
      employer_notified_at: "2026-07-18T12:05:00.000Z",
      linkedin_sent_at: null,
      kanban_column: "sourced",
      notes: "Manual match",
      created_at: "2026-07-18T12:05:00.000Z",
    },
  ],
  "job-2": [],
};

export type DemoContactRequest = {
  id: string;
  email: string;
  topic: string;
  message: string;
  attachment_url: string | null;
  attachment_download_url: string | null;
  admin_notes: string | null;
  status: "New" | "Active" | "Closed";
  created_at: string;
  updated_at: string;
};

export const DEMO_CONTACT_REQUESTS: DemoContactRequest[] = [
  {
    id: "contact-1",
    email: "jane@example.com",
    topic: "Report an issue",
    message:
      "I can't finish onboarding — the references step keeps spinning after I hit send.",
    attachment_url: "contact-1/screenshot.png",
    attachment_download_url: null,
    admin_notes: null,
    status: "New",
    created_at: "2026-07-27T18:22:00.000Z",
    updated_at: "2026-07-27T18:22:00.000Z",
  },
  {
    id: "contact-2",
    email: "ops@acme.io",
    topic: "Partnership",
    message:
      "We're a 40-person hiring team interested in early employer access this quarter.",
    attachment_url: null,
    attachment_download_url: null,
    admin_notes: "Forwarded to partnerships — waiting on calendar hold.",
    status: "Active",
    created_at: "2026-07-25T11:05:00.000Z",
    updated_at: "2026-07-26T09:40:00.000Z",
  },
  {
    id: "contact-3",
    email: "sam.talent@example.com",
    topic: "Account help",
    message: "Please confirm whether deleting my talent profile also removes references.",
    attachment_url: null,
    attachment_download_url: null,
    admin_notes: "Replied with privacy FAQ link.",
    status: "Closed",
    created_at: "2026-07-20T14:12:00.000Z",
    updated_at: "2026-07-21T08:00:00.000Z",
  },
];

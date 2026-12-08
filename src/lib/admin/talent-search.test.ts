import assert from "node:assert/strict";
import { test } from "node:test";

import type { AdminTalentRow } from "@/lib/admin/demo";
import { filterAndRankAdminTalent } from "@/lib/admin/talent-search";

function talent(
  overrides: Partial<AdminTalentRow> & { id: string; user_id: string }
): AdminTalentRow {
  return {
    id: overrides.id,
    user_id: overrides.user_id,
    has_talent_profile: true,
    headline: "Software Engineer",
    selected_tagline: null,
    verified_skills: [],
    status: "actively_looking",
    is_matched: false,
    has_ai_match: false,
    global_city: "Austin",
    global_country: "United States",
    timezone: null,
    timezone_offset: null,
    work_hours_start: "09:00:00",
    work_hours_end: "17:00:00",
    location_modes: ["remote"],
    hours_types: ["full_time"],
    job_types: ["employee"],
    pay_annual_min: 140000,
    pay_annual_max: null,
    pay_hourly_min: null,
    pay_hourly_max: null,
    pay_type: "annual",
    min_salary: 140000,
    raw_resume_text: null,
    sanitized_summary: null,
    email: "talent@example.com",
    full_name: "Default Talent",
    linkedin_url: null,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    avg_authenticity_score: null,
    references: [],
    missing: { resume: false, profile: false, references: false },
    ...overrides,
  };
}

test("resume and summary keywords outrank email-only matches", () => {
  const ranked = filterAndRankAdminTalent(
    [
      talent({
        id: "resume-hit",
        user_id: "resume-hit",
        full_name: "Priya Shah",
        headline: "ERP Consultant",
        selected_tagline: "Leads NetSuite implementation and finance systems work.",
        verified_skills: ["NetSuite", "ERP"],
        sanitized_summary:
          "NetSuite administrator with deep ERP implementation and integration experience.",
        raw_resume_text:
          "Managed NetSuite ERP rollouts, financial systems migrations, and order-to-cash operations.",
        email: "priya@example.com",
      }),
      talent({
        id: "email-hit",
        user_id: "email-hit",
        full_name: "Taylor Nguyen",
        email: "netsuite.person@example.com",
        headline: "Backend Engineer",
      }),
    ],
    "NetSuite"
  );

  assert.equal(ranked[0]?.id, "resume-hit");
  assert.equal(ranked[1]?.id, "email-hit");
});

test("multi-token keyword search uses profile content coverage", () => {
  const ranked = filterAndRankAdminTalent(
    [
      talent({
        id: "full-match",
        user_id: "full-match",
        full_name: "Sam Patel",
        verified_skills: ["NetSuite", "ERP", "Finance Systems"],
        sanitized_summary:
          "Implements NetSuite ERP workflows for accounting, procurement, and reporting teams.",
      }),
      talent({
        id: "partial-match",
        user_id: "partial-match",
        full_name: "Morgan Ellis",
        verified_skills: ["NetSuite"],
        sanitized_summary: "Owns CRM and integration automation.",
      }),
    ],
    "NetSuite ERP"
  );

  assert.equal(ranked[0]?.id, "full-match");
  assert.equal(ranked[1]?.id, "partial-match");
});

test("name search remains a strong primary signal", () => {
  const ranked = filterAndRankAdminTalent(
    [
      talent({
        id: "target",
        user_id: "target",
        full_name: "Jordan Lee",
        email: "jordan@example.com",
      }),
      talent({
        id: "other",
        user_id: "other",
        full_name: "Pat Morgan",
        sanitized_summary: "Worked closely with Jordan on ERP programs.",
      }),
    ],
    "Jordan Lee"
  );

  assert.equal(ranked[0]?.id, "target");
});

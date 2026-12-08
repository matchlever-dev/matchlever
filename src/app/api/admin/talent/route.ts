import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/api-guards";
import {
  linkedinUrlFromAuthUser,
  resolveTalentLinkedInUrl,
} from "@/lib/auth/linkedin-url";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEMO_ADMIN_TALENT,
  averageAuthenticityScore,
  computeTalentMissing,
  isLowTrustScore,
  type AdminTalentRow,
  type AdminReferenceRow,
} from "@/lib/admin/demo";
import { filterAndRankAdminTalent } from "@/lib/admin/talent-search";
import {
  HOURS_TYPE_VALUES,
  JOB_TYPE_VALUES,
  LOCATION_MODE_VALUES,
  TIMEZONE_VALUES,
  isMissingTalentHoursJobTypesColumnError,
  normalizeHoursTypes,
  normalizeJobTypes,
  normalizeLocationModes,
  normalizeWorkTime,
  timezoneOffsetMinutes,
} from "@/lib/onboarding/schema";
import {
  isMissingTalentPayRangeColumnError,
  normalizeTalentPayRequirement,
  refineTalentPayRequirement,
  talentPayRequirementFieldsSchema,
  talentPayRequirementFromRow,
  talentPayRequirementToDb,
} from "@/lib/pay";
import { toPostgresText } from "@/lib/postgres-text";
import { createClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/types/database";

type TalentProfileUpdate =
  Database["public"]["Tables"]["talent_profiles"]["Update"];

function flagsFromJson(value: Json): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) =>
    typeof v === "string" ? v : JSON.stringify(v)
  );
}

function locationModesFromProfile(profile: {
  location_modes?: string[] | null;
  location_mode?: string | null;
} | null): string[] {
  const modes = (profile?.location_modes ?? []).filter(Boolean);
  if (modes.length) return modes;
  if (profile?.location_mode) return [profile.location_mode];
  return [];
}

function skillsFromJson(value: Json): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(String).filter(Boolean);
}

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const keyword = new URL(request.url).searchParams.get("q") ?? "";

  if (auth.actor.demo) {
    return NextResponse.json({
      demo: true,
      talent: filterAndRankAdminTalent(DEMO_ADMIN_TALENT, keyword),
    });
  }

  const supabase = await createClient();

  // Every logged-in user has a user_profiles row; talent_profiles may be absent
  // until onboarding completes.
  let { data: users, error: usersError } = await supabase
    .from("user_profiles")
    .select("id, email, full_name, linkedin_url, created_at, updated_at")
    .order("updated_at", { ascending: false });

  if (usersError?.message?.includes("linkedin_url")) {
    const fallback = await supabase
      .from("user_profiles")
      .select("id, email, full_name, created_at, updated_at")
      .order("updated_at", { ascending: false });
    users = (fallback.data ?? []).map((user) => ({
      ...user,
      linkedin_url: null as string | null,
    }));
    usersError = fallback.error;
  }

  if (usersError) {
    console.error("[admin talent users]", usersError.message);
    return NextResponse.json(
      { error: "Unable to load talent" },
      { status: 500 }
    );
  }

  const linkedInFromAuth = new Map<string, string>();
  const admin = createAdminClient();
  if (admin) {
    for (let page = 1; page <= 20; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error || !data?.users?.length) break;
      for (const authUser of data.users) {
        const url = linkedinUrlFromAuthUser(authUser);
        if (url) linkedInFromAuth.set(authUser.id, url);
      }
      if (data.users.length < 200) break;
    }
    const missingStored = (users ?? []).filter(
      (row) => !row.linkedin_url && linkedInFromAuth.has(row.id)
    );
    if (missingStored.length) {
      await Promise.all(
        missingStored.map((row) =>
          admin
            .from("user_profiles")
            .update({ linkedin_url: linkedInFromAuth.get(row.id)! })
            .eq("id", row.id)
        )
      );
    }
  }

  const userIds = (users ?? []).map((u) => u.id);

  type AdminTalentProfileRow = {
    id: string;
    user_id: string;
    headline: string | null;
    selected_tagline: string | null;
    verified_skills: Json;
    status: string;
    global_city: string | null;
    global_country: string | null;
    timezone: string | null;
    timezone_offset: number | null;
    work_hours_start: string | null;
    work_hours_end: string | null;
    location_modes: string[] | null;
    location_mode: string | null;
    hours_types: string[] | null;
    job_types: string[] | null;
    pay_type: string | null;
    min_salary: number | null;
    pay_annual_min: number | null;
    pay_annual_max: number | null;
    pay_hourly_min: number | null;
    pay_hourly_max: number | null;
    raw_resume_text: string | null;
    sanitized_summary: string | null;
    created_at: string;
    updated_at: string;
  };

  const profileSelectFull =
    "id, user_id, headline, selected_tagline, verified_skills, status, global_city, global_country, timezone, timezone_offset, work_hours_start, work_hours_end, location_modes, location_mode, hours_types, job_types, pay_type, min_salary, pay_annual_min, pay_annual_max, pay_hourly_min, pay_hourly_max, raw_resume_text, sanitized_summary, created_at, updated_at";
  const profileSelectWithoutHoursJob =
    "id, user_id, headline, selected_tagline, verified_skills, status, global_city, global_country, timezone, timezone_offset, work_hours_start, work_hours_end, location_modes, location_mode, pay_type, min_salary, pay_annual_min, pay_annual_max, pay_hourly_min, pay_hourly_max, raw_resume_text, sanitized_summary, created_at, updated_at";
  const profileSelectWithoutPayRanges =
    "id, user_id, headline, selected_tagline, verified_skills, status, global_city, global_country, timezone, timezone_offset, work_hours_start, work_hours_end, location_modes, location_mode, pay_type, min_salary, raw_resume_text, sanitized_summary, created_at, updated_at";
  const profileSelectWithoutTimezone =
    "id, user_id, headline, selected_tagline, verified_skills, status, global_city, global_country, timezone_offset, work_hours_start, work_hours_end, location_modes, location_mode, pay_type, min_salary, raw_resume_text, sanitized_summary, created_at, updated_at";

  let profiles: AdminTalentProfileRow[] = [];
  let profilesError: { message: string } | null = null;

  if (userIds.length) {
    const initial = await supabase
      .from("talent_profiles")
      .select(profileSelectFull)
      .in("user_id", userIds);
    profiles = (initial.data as AdminTalentProfileRow[] | null) ?? [];
    profilesError = initial.error;

    if (isMissingTalentHoursJobTypesColumnError(profilesError?.message)) {
      const fallback = await supabase
        .from("talent_profiles")
        .select(profileSelectWithoutHoursJob)
        .in("user_id", userIds);
      profiles = ((fallback.data ?? []) as Omit<
        AdminTalentProfileRow,
        "hours_types" | "job_types"
      >[]).map((profile) => ({
        ...profile,
        hours_types: null,
        job_types: null,
      }));
      profilesError = fallback.error;
    }

    if (isMissingTalentPayRangeColumnError(profilesError?.message)) {
      const fallback = await supabase
        .from("talent_profiles")
        .select(profileSelectWithoutPayRanges)
        .in("user_id", userIds);
      profiles = ((fallback.data ?? []) as Array<
        Omit<
          AdminTalentProfileRow,
          | "hours_types"
          | "job_types"
          | "pay_annual_min"
          | "pay_annual_max"
          | "pay_hourly_min"
          | "pay_hourly_max"
        > & {
          hours_types?: string[] | null;
          job_types?: string[] | null;
        }
      >).map((profile) => ({
        ...profile,
        hours_types: profile.hours_types ?? null,
        job_types: profile.job_types ?? null,
        pay_annual_min: null,
        pay_annual_max: null,
        pay_hourly_min: null,
        pay_hourly_max: null,
      }));
      profilesError = fallback.error;
    }

    if (profilesError?.message?.includes("timezone")) {
      const fallback = await supabase
        .from("talent_profiles")
        .select(profileSelectWithoutTimezone)
        .in("user_id", userIds);
      profiles = ((fallback.data ?? []) as Array<
        Omit<
          AdminTalentProfileRow,
          | "timezone"
          | "hours_types"
          | "job_types"
          | "pay_annual_min"
          | "pay_annual_max"
          | "pay_hourly_min"
          | "pay_hourly_max"
        >
      >).map((profile) => ({
        ...profile,
        timezone: null,
        hours_types: null,
        job_types: null,
        pay_annual_min: null,
        pay_annual_max: null,
        pay_hourly_min: null,
        pay_hourly_max: null,
      }));
      profilesError = fallback.error;
    }
  }

  if (profilesError) {
    console.error("[admin talent profiles]", profilesError.message);
    return NextResponse.json(
      { error: "Unable to load talent" },
      { status: 500 }
    );
  }

  const profileByUser = new Map((profiles ?? []).map((p) => [p.user_id, p]));
  const profileIds = (profiles ?? []).map((p) => p.id);

  const refsSelectWithResent =
    "id, talent_profile_id, reference_email, reference_name, relationship, reference_linkedin_url, authenticity_score, authenticity_flags, status, last_resent_at";
  const refsSelectWithoutResent =
    "id, talent_profile_id, reference_email, reference_name, relationship, reference_linkedin_url, authenticity_score, authenticity_flags, status";

  let references: Array<{
    id: string;
    talent_profile_id: string;
    reference_email: string;
    reference_name: string | null;
    relationship: string | null;
    reference_linkedin_url: string | null;
    authenticity_score: number | null;
    authenticity_flags: Json;
    status: string;
    last_resent_at?: string | null;
  }> = [];

  if (profileIds.length) {
    const withResent = await supabase
      .from("talent_references")
      .select(refsSelectWithResent)
      .in("talent_profile_id", profileIds);
    if (withResent.error?.message?.includes("last_resent_at")) {
      const fallback = await supabase
        .from("talent_references")
        .select(refsSelectWithoutResent)
        .in("talent_profile_id", profileIds);
      references = (fallback.data ?? []).map((ref) => ({
        ...ref,
        last_resent_at: null as string | null,
      }));
    } else if (withResent.error) {
      console.error("[admin talent references]", withResent.error.message);
    } else {
      references = withResent.data ?? [];
    }
  }

  const refsByTalent = new Map<string, AdminReferenceRow[]>();

  for (const ref of references) {
    const flags = flagsFromJson(ref.authenticity_flags);
    const score =
      ref.authenticity_score === null
        ? null
        : Number(ref.authenticity_score);
    const row: AdminReferenceRow = {
      id: ref.id,
      reference_email: ref.reference_email,
      reference_name: ref.reference_name,
      relationship: ref.relationship,
      reference_linkedin_url: ref.reference_linkedin_url,
      authenticity_score: score,
      authenticity_flags: flags,
      status: ref.status,
      lowTrust: isLowTrustScore(score, flags),
      last_resent_at: ref.last_resent_at ?? null,
    };
    const list = refsByTalent.get(ref.talent_profile_id) ?? [];
    list.push(row);
    refsByTalent.set(ref.talent_profile_id, list);
  }

  // Matched is derived from handshakes — not a talent_profiles.status value.
  const matchFlagsByTalent = new Map<
    string,
    { is_matched: boolean; has_ai_match: boolean }
  >();
  if (profileIds.length) {
    const { data: handshakes, error: handshakesError } = await supabase
      .from("match_handshakes")
      .select("talent_profile_id, match_source")
      .in("talent_profile_id", profileIds);

    if (handshakesError) {
      console.error("[admin talent matches]", handshakesError.message);
    } else {
      for (const row of handshakes ?? []) {
        const prev = matchFlagsByTalent.get(row.talent_profile_id) ?? {
          is_matched: false,
          has_ai_match: false,
        };
        prev.is_matched = true;
        if (row.match_source === "ai") prev.has_ai_match = true;
        matchFlagsByTalent.set(row.talent_profile_id, prev);
      }
    }
  }

  const talent: AdminTalentRow[] = (users ?? []).map((user) => {
    const profile = profileByUser.get(user.id) ?? null;
    const refs = profile ? refsByTalent.get(profile.id) ?? [] : [];
    const matchFlags = profile
      ? matchFlagsByTalent.get(profile.id) ?? {
          is_matched: false,
          has_ai_match: false,
        }
      : { is_matched: false, has_ai_match: false };
    const hasProfile = Boolean(profile);
    const payReq = talentPayRequirementFromRow({
      pay_annual_min: profile?.pay_annual_min ?? null,
      pay_annual_max: profile?.pay_annual_max ?? null,
      pay_hourly_min: profile?.pay_hourly_min ?? null,
      pay_hourly_max: profile?.pay_hourly_max ?? null,
      pay_type: profile?.pay_type ?? null,
      min_salary: profile?.min_salary ?? null,
    });
    const base = {
      has_talent_profile: hasProfile,
      headline: profile?.headline ?? null,
      selected_tagline: profile?.selected_tagline ?? null,
      verified_skills: skillsFromJson(profile?.verified_skills ?? []),
      global_city: profile?.global_city ?? null,
      global_country: profile?.global_country ?? null,
      work_hours_start: profile?.work_hours_start ?? null,
      work_hours_end: profile?.work_hours_end ?? null,
      raw_resume_text: profile?.raw_resume_text ?? null,
      sanitized_summary: profile?.sanitized_summary ?? null,
      references: refs,
    };

    return {
      // Prefer talent profile id when present; otherwise key by user id.
      id: profile?.id ?? user.id,
      user_id: user.id,
      has_talent_profile: hasProfile,
      headline: base.headline,
      selected_tagline: base.selected_tagline,
      verified_skills: base.verified_skills,
      status: profile?.status ?? "incomplete",
      is_matched:
        matchFlags.is_matched || profile?.status === "matched",
      has_ai_match: matchFlags.has_ai_match,
      global_city: base.global_city,
      global_country: base.global_country,
      timezone: profile?.timezone ?? null,
      timezone_offset: profile?.timezone_offset ?? null,
      work_hours_start: base.work_hours_start,
      work_hours_end: base.work_hours_end,
      location_modes: locationModesFromProfile(profile),
      hours_types:
        Array.isArray(profile?.hours_types) && profile.hours_types.length
          ? normalizeHoursTypes(profile.hours_types)
          : [],
      job_types:
        Array.isArray(profile?.job_types) && profile.job_types.length
          ? normalizeJobTypes(profile.job_types)
          : [],
      pay_annual_min: payReq.payAnnualMin,
      pay_annual_max: payReq.payAnnualMax,
      pay_hourly_min: payReq.payHourlyMin,
      pay_hourly_max: payReq.payHourlyMax,
      pay_type: profile?.pay_type ?? null,
      min_salary: profile?.min_salary ?? null,
      raw_resume_text: base.raw_resume_text,
      sanitized_summary: base.sanitized_summary,
      email: user.email,
      full_name: user.full_name,
      linkedin_url: resolveTalentLinkedInUrl({
        stored: user.linkedin_url || linkedInFromAuth.get(user.id) || null,
        resumeText: profile?.raw_resume_text,
      }),
      created_at:
        profile?.created_at ?? user.created_at ?? user.updated_at,
      updated_at: profile?.updated_at ?? user.updated_at ?? user.created_at,
      avg_authenticity_score: averageAuthenticityScore(refs),
      references: refs,
      missing: computeTalentMissing(base),
    };
  });

  talent.sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  if (admin) {
    const storedById = new Map(
      (users ?? []).map((row) => [row.id, row.linkedin_url])
    );
    void Promise.all(
      talent
        .filter(
          (row) =>
            Boolean(row.linkedin_url) &&
            row.linkedin_url !== storedById.get(row.user_id)
        )
        .map((row) =>
          admin
            .from("user_profiles")
            .update({ linkedin_url: row.linkedin_url })
            .eq("id", row.user_id)
        )
    );
  }

  return NextResponse.json({
    demo: false,
    talent: filterAndRankAdminTalent(talent, keyword),
  });
}

const locationPayHoursSchema = z
  .object({
    action: z.literal("update_location_pay_hours"),
    talentId: z.string().min(1),
    globalCity: z.string().trim().min(1).max(80),
    globalCountry: z.string().trim().min(1).max(80),
    timezone: z.enum(TIMEZONE_VALUES).nullable(),
    workHoursStart: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Start time is required"),
    workHoursEnd: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, "End time is required"),
    locationModes: z
      .array(z.enum(LOCATION_MODE_VALUES))
      .min(1, "Select at least one location mode"),
    hoursTypes: z
      .array(z.enum(HOURS_TYPE_VALUES))
      .min(1, "Select Full-Time and/or Part-Time"),
    jobTypes: z
      .array(z.enum(JOB_TYPE_VALUES))
      .min(1, "Select at least one job type"),
    ...talentPayRequirementFieldsSchema.shape,
  })
  .superRefine((data, ctx) => refineTalentPayRequirement(data, ctx));

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_status"),
    talentId: z.string().min(1),
    status: z.enum(["actively_looking", "on_hold", "matched"]),
  }),
  z.object({
    action: z.literal("delete"),
    talentId: z.string().min(1),
  }),
  locationPayHoursSchema,
]);

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const parsed = actionSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (auth.actor.demo) {
    return NextResponse.json({ ok: true, demo: true, ...parsed.data });
  }

  const supabase = await createClient();

  if (parsed.data.action === "delete") {
    // Destructive deletes are admin-only (Admin Portal). Superuser portal has no delete UI.
    if (!auth.actor.hasAdminFlag) {
      return NextResponse.json(
        { error: "Only admins can delete talent profiles" },
        { status: 403 }
      );
    }

    const { error } = await supabase
      .from("talent_profiles")
      .delete()
      .eq("id", parsed.data.talentId);
    if (error) {
      console.error("[admin talent delete]", error.message);
      return NextResponse.json(
        { error: "Unable to delete talent" },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true, deleted: true });
  }

  if (parsed.data.action === "update_location_pay_hours") {
    // Location / Pay / Hours writes are Admin Portal only (not Superuser-only).
    if (!auth.actor.hasAdminFlag) {
      return NextResponse.json(
        { error: "Only admins can update Location, Pay & Hours" },
        { status: 403 }
      );
    }

    const orderedModes = normalizeLocationModes(parsed.data.locationModes);
    const timezone = parsed.data.timezone;
    const payDb = talentPayRequirementToDb(
      normalizeTalentPayRequirement({
        wantAnnual: parsed.data.wantAnnual,
        wantHourly: parsed.data.wantHourly,
        payAnnualMin: parsed.data.payAnnualMin,
        payAnnualMax: parsed.data.payAnnualMax,
        payHourlyMin: parsed.data.payHourlyMin,
        payHourlyMax: parsed.data.payHourlyMax,
      })
    );

    const update: TalentProfileUpdate = {
      global_city: toPostgresText(parsed.data.globalCity),
      global_country: toPostgresText(parsed.data.globalCountry),
      timezone: timezone ? toPostgresText(timezone) : null,
      timezone_offset: timezoneOffsetMinutes(timezone),
      work_hours_start: normalizeWorkTime(parsed.data.workHoursStart),
      work_hours_end: normalizeWorkTime(parsed.data.workHoursEnd),
      location_modes: orderedModes,
      location_mode: orderedModes[0],
      hours_types: normalizeHoursTypes(parsed.data.hoursTypes),
      job_types: normalizeJobTypes(parsed.data.jobTypes),
      ...payDb,
    };

    const { error } = await supabase
      .from("talent_profiles")
      .update(update)
      .eq("id", parsed.data.talentId);

    if (error) {
      console.error("[admin talent location/pay/hours]", error.message);
      return NextResponse.json(
        { error: "Unable to update Location, Pay & Hours" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      locationPayHours: {
        global_city: parsed.data.globalCity,
        global_country: parsed.data.globalCountry,
        timezone,
        timezone_offset: timezoneOffsetMinutes(timezone),
        work_hours_start: normalizeWorkTime(parsed.data.workHoursStart),
        work_hours_end: normalizeWorkTime(parsed.data.workHoursEnd),
        location_modes: orderedModes,
        hours_types: normalizeHoursTypes(parsed.data.hoursTypes),
        job_types: normalizeJobTypes(parsed.data.jobTypes),
        ...payDb,
      },
    });
  }

  const { error } = await supabase
    .from("talent_profiles")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.talentId);

  if (error) {
    console.error("[admin talent status]", error.message);
    return NextResponse.json(
      { error: "Unable to update status" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, status: parsed.data.status });
}

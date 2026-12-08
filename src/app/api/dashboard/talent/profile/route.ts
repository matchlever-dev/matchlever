import { NextResponse } from "next/server";
import { z } from "zod";

import {
  formatTimezoneDisplay,
  resolveTimezoneId,
} from "@/lib/dashboard/talent";
import {
  HOURS_TYPE_VALUES,
  JOB_TYPE_VALUES,
  LOCATION_MODE_VALUES,
  isMissingTalentHoursJobTypesColumnError,
  normalizeHoursTypes,
  normalizeJobTypes,
  normalizeLocationModes,
  normalizeWorkTime,
  omitTalentHoursJobTypesColumns,
  TALENT_HOURS_JOB_TYPES_MIGRATION,
  TIMEZONE_VALUES,
  timezoneOffsetMinutes,
} from "@/lib/onboarding/schema";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  toPostgresStringArray,
  toPostgresText,
  toPostgresTextOrNull,
} from "@/lib/postgres-text";
import {
  isMissingTalentPayRangeColumnError,
  normalizeTalentPayRequirement,
  omitTalentPayRangeColumns,
  refineTalentPayRequirement,
  TALENT_PAY_RANGE_MIGRATION,
  talentPayRequirementFieldsSchema,
  talentPayRequirementToDb,
} from "@/lib/pay";
import {
  SUPERPOWER_TAGLINE_MAX_LENGTH,
  SUPERPOWER_TAGLINE_MIN_LENGTH,
} from "@/lib/taglines";
import type { Database } from "@/types/database";

type TalentProfileUpdate =
  Database["public"]["Tables"]["talent_profiles"]["Update"];

const taglineField = z
  .string()
  .trim()
  .min(SUPERPOWER_TAGLINE_MIN_LENGTH)
  .max(SUPERPOWER_TAGLINE_MAX_LENGTH);

const editSchema = z
  .object({
    headline: z.string().trim().min(2).max(120),
    selectedTagline: taglineField,
    globalCity: z.string().trim().min(1).max(80),
    globalCountry: z.string().trim().min(1).max(80),
    timezone: z.enum(TIMEZONE_VALUES).nullable(),
    verifiedSkills: z.array(z.string().trim().min(1)).max(20),
    suggestedTaglines: z.array(taglineField).max(5).optional(),
    sanitizedSummary: z.string().trim().max(4000).nullable().optional(),
    rawResumeText: z.string().trim().max(60_000).nullable().optional(),
    yearsExperience: z.number().int().min(0).max(60).nullable().optional(),
    locationModes: z
      .array(z.enum(LOCATION_MODE_VALUES))
      .min(1, "Select at least one location mode"),
    workHoursStart: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Start time is required"),
    workHoursEnd: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, "End time is required"),
    hoursTypes: z
      .array(z.enum(HOURS_TYPE_VALUES))
      .min(1, "Select Full-Time and/or Part-Time"),
    jobTypes: z
      .array(z.enum(JOB_TYPE_VALUES))
      .min(1, "Select at least one job type"),
    ...talentPayRequirementFieldsSchema.shape,
  })
  .superRefine((data, ctx) => refineTalentPayRequirement(data, ctx));

export async function PATCH(request: Request) {
  try {
    const parsed = editSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const timezone = parsed.data.timezone;
      return NextResponse.json({
        ok: true,
        demo: true,
        profile: {
          ...parsed.data,
          timezoneOffset: timezoneOffsetMinutes(timezone),
          timezoneLabel: formatTimezoneDisplay(timezone),
        },
      });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const timezone = resolveTimezoneId(parsed.data.timezone);
    const orderedModes = normalizeLocationModes(parsed.data.locationModes);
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
      headline: toPostgresText(parsed.data.headline),
      selected_tagline: toPostgresText(parsed.data.selectedTagline),
      global_city: toPostgresText(parsed.data.globalCity),
      global_country: toPostgresText(parsed.data.globalCountry),
      timezone: timezone ? toPostgresText(timezone) : null,
      timezone_offset: timezoneOffsetMinutes(timezone),
      verified_skills: toPostgresStringArray(parsed.data.verifiedSkills),
      location_modes: orderedModes,
      location_mode: orderedModes[0],
      work_hours_start: normalizeWorkTime(parsed.data.workHoursStart),
      work_hours_end: normalizeWorkTime(parsed.data.workHoursEnd),
      hours_types: normalizeHoursTypes(parsed.data.hoursTypes),
      job_types: normalizeJobTypes(parsed.data.jobTypes),
      ...payDb,
      ...(parsed.data.suggestedTaglines
        ? { suggested_taglines: toPostgresStringArray(parsed.data.suggestedTaglines) }
        : {}),
      ...(parsed.data.sanitizedSummary !== undefined
        ? { sanitized_summary: toPostgresTextOrNull(parsed.data.sanitizedSummary) }
        : {}),
      ...(parsed.data.rawResumeText !== undefined
        ? {
            raw_resume_text:
              toPostgresTextOrNull(parsed.data.rawResumeText)?.slice(0, 60_000) ??
              null,
          }
        : {}),
      ...(parsed.data.yearsExperience !== undefined
        ? { years_experience: parsed.data.yearsExperience }
        : {}),
    };

    let updatePayload: TalentProfileUpdate = { ...update };
    let { error } = await supabase
      .from("talent_profiles")
      .update(updatePayload)
      .eq("user_id", user.id);

    // Pre-migration DBs may lack pay-range, hours/job type, and/or timezone columns.
    for (let attempt = 0; attempt < 3 && error; attempt++) {
      let changed = false;
      if (isMissingTalentPayRangeColumnError(error.message)) {
        updatePayload = omitTalentPayRangeColumns({
          ...updatePayload,
        }) as TalentProfileUpdate;
        changed = true;
        console.warn(
          "[talent edit] pay range columns missing; falling back to pay_type/min_salary. Apply",
          TALENT_PAY_RANGE_MIGRATION
        );
      }
      if (isMissingTalentHoursJobTypesColumnError(error.message)) {
        updatePayload = omitTalentHoursJobTypesColumns({
          ...updatePayload,
        }) as TalentProfileUpdate;
        changed = true;
        console.warn(
          "[talent edit] hours/job type columns missing; retrying without them. Apply",
          TALENT_HOURS_JOB_TYPES_MIGRATION
        );
      }
      if (error.message.includes("timezone") && "timezone" in updatePayload) {
        const withoutTimezone = { ...updatePayload };
        delete withoutTimezone.timezone;
        updatePayload = withoutTimezone;
        changed = true;
        console.warn("[talent edit] timezone column missing; retrying without it");
      }
      if (!changed) break;
      ({ error } = await supabase
        .from("talent_profiles")
        .update(updatePayload)
        .eq("user_id", user.id));
    }

    if (error) {
      console.error(
        "[talent edit]",
        error.message,
        error.code,
        error.details,
        error.hint
      );
      return NextResponse.json(
        { error: "Unable to update profile" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to update profile";
    console.error("[/api/dashboard/talent/profile PATCH]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({
        ok: true,
        demo: true,
        message: "Demo delete acknowledged.",
      });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Remove app profile data (cascades references via FK).
    const { error: profileError } = await supabase
      .from("talent_profiles")
      .delete()
      .eq("user_id", user.id);

    if (profileError) {
      console.error("[talent delete profile]", profileError.message);
      return NextResponse.json(
        { error: "Unable to delete talent profile" },
        { status: 500 }
      );
    }

    const { error: userProfileError } = await supabase
      .from("user_profiles")
      .delete()
      .eq("id", user.id);

    if (userProfileError) {
      console.error("[talent delete user_profile]", userProfileError.message);
    }

    // Auth user deletion requires service role.
    const admin = createAdminClient();
    if (admin) {
      const { error: authError } = await admin.auth.admin.deleteUser(user.id);
      if (authError) {
        console.error("[talent delete auth]", authError.message);
        return NextResponse.json(
          {
            ok: true,
            warning:
              "Profile removed, but auth user deletion failed. Contact support.",
          },
          { status: 200 }
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to delete account";
    console.error("[/api/dashboard/talent/profile DELETE]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

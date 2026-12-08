import { z } from "zod";

import { OTHER_CITY_VALUE } from "@/lib/onboarding/locations";
import {
  HOURS_TYPE_VALUES,
  JOB_TYPE_VALUES,
  type HoursTypeValue,
  type JobTypeValue,
} from "@/lib/onboarding/schema";
import {
  DEFAULT_ANNUAL_PAY,
  refineTalentPayRequirement,
  talentPayRequirementFieldsSchema,
} from "@/lib/pay";
import {
  referenceRelationshipSchema,
  UNSELECTED_RELATIONSHIP,
} from "@/lib/reference/relationship";
import { linkedInUrlSchema } from "@/lib/reference/schema";
import {
  SUPERPOWER_TAGLINE_MAX_LENGTH,
  SUPERPOWER_TAGLINE_MIN_LENGTH,
} from "@/lib/taglines";
import { tryParseHttpUrl } from "@/lib/url";

export const ONBOARDING_STEPS = [
  { id: 1, key: "auth", title: "Identity", description: "Sign in privately" },
  { id: 2, key: "resume", title: "Resume", description: "Sanitize profile" },
  { id: 3, key: "preferences", title: "Preferences", description: "Work window" },
  { id: 4, key: "references", title: "References", description: "Verify trust" },
] as const;

export type OnboardingStepId = (typeof ONBOARDING_STEPS)[number]["id"];

export const LOCATION_MODE_VALUES = ["remote", "hybrid", "onsite"] as const;
export type LocationModeValue = (typeof LOCATION_MODE_VALUES)[number];

const locationModeSchema = z.enum(LOCATION_MODE_VALUES);
const hoursTypeSchema = z.enum(HOURS_TYPE_VALUES);
const jobTypeSchema = z.enum(JOB_TYPE_VALUES);

function needsCommuteFields(modes: LocationModeValue[]) {
  return modes.includes("hybrid") || modes.includes("onsite");
}

export const onboardingFormObjectSchema = z.object({
  talentTosAgreed: z.boolean(),
  linkedInConnected: z.boolean(),
  talentLinkedInUrl: z.string(),
  incognitoAgreed: z.boolean(),
  resumeFileName: z.string(),
  anonymousTitle: z.string().optional(),
  sanitizedSummary: z.string().optional(),
  rawResumeText: z.string().optional(),
  verifiedSkills: z.array(z.string()),
  yearsExperience: z.number().int().nonnegative().optional(),
  suggestedTaglines: z.array(z.string()),
  locationModes: z
    .array(locationModeSchema)
    .min(1, "Select at least one location mode"),
  maxCommuteMiles: z.number().int().min(1).max(500).nullable(),
  openToRelocation: z.boolean().nullable(),
  globalCity: z.string().min(1, "Closest city is required"),
  globalCountry: z.string().min(1, "Country is required"),
  customCity: z.string().optional(),
  timezone: z.string().min(1, "Timezone is required"),
  workHoursStart: z.string().min(1, "Start time is required"),
  workHoursEnd: z.string().min(1, "End time is required"),
  hoursTypes: z
    .array(hoursTypeSchema)
    .min(1, "Select Full-Time and/or Part-Time"),
  jobTypes: z
    .array(jobTypeSchema)
    .min(1, "Select at least one job type"),
  ...talentPayRequirementFieldsSchema.shape,
  visaStatus: z.string().min(1, "Select a visa option"),
  selectedTagline: z.string().min(1, "Select a Superpower Tagline"),
  references: z
    .array(
      z.object({
        email: z.string().email("Enter a valid email address"),
        linkedInUrl: linkedInUrlSchema,
        relationship: referenceRelationshipSchema,
      })
    )
    .length(3)
    .superRefine((refs, ctx) => {
      const seenLinkedIn = new Set<string>();
      const seenEmail = new Set<string>();
      refs.forEach((ref, index) => {
        const email = ref.email.trim().toLowerCase();
        if (email && seenEmail.has(email)) {
          ctx.addIssue({
            code: "custom",
            message: "Each reference needs a unique email",
            path: [index, "email"],
          });
        }
        seenEmail.add(email);

        const parsedUrl = tryParseHttpUrl(ref.linkedInUrl);
        if (!parsedUrl) return;
        const key = parsedUrl.pathname.replace(/\/+$/, "").toLowerCase();
        if (key && seenLinkedIn.has(key)) {
          ctx.addIssue({
            code: "custom",
            message: "Each reference needs a unique LinkedIn profile",
            path: [index, "linkedInUrl"],
          });
        }
        seenLinkedIn.add(key);
      });
    }),
});

function refinePreferences(
  data: {
    locationModes: LocationModeValue[];
    maxCommuteMiles: number | null;
    openToRelocation: boolean | null;
    globalCity: string;
    globalCountry: string;
    customCity?: string;
    suggestedTaglines: string[];
    selectedTagline: string;
    hoursTypes: HoursTypeValue[];
    jobTypes: JobTypeValue[];
    wantAnnual: boolean;
    wantHourly: boolean;
    payAnnualMin?: number | null;
    payAnnualMax?: number | null;
    payHourlyMin?: number | null;
    payHourlyMax?: number | null;
  },
  ctx: z.RefinementCtx
) {
  refineTalentPayRequirement(data, ctx);

  if (!data.hoursTypes.length) {
    ctx.addIssue({
      code: "custom",
      message: "Select Full-Time and/or Part-Time",
      path: ["hoursTypes"],
    });
  }
  if (!data.jobTypes.length) {
    ctx.addIssue({
      code: "custom",
      message: "Select at least one job type",
      path: ["jobTypes"],
    });
  }

  if (needsCommuteFields(data.locationModes)) {
    if (data.maxCommuteMiles == null) {
      ctx.addIssue({
        code: "custom",
        message: "Enter max commute in miles",
        path: ["maxCommuteMiles"],
      });
    }
    if (data.openToRelocation == null) {
      ctx.addIssue({
        code: "custom",
        message: "Say whether you are open to relocation",
        path: ["openToRelocation"],
      });
    }
  }

  if (data.globalCountry === "Other" || data.globalCity === OTHER_CITY_VALUE) {
    if (!data.customCity?.trim()) {
      ctx.addIssue({
        code: "custom",
        message: "Enter your closest city",
        path: ["customCity"],
      });
    }
  }

  const trimmedTaglines = data.suggestedTaglines.map((t) => t.trim());
  if (
    trimmedTaglines.length !== 3 ||
    trimmedTaglines.some((t) => t.length < SUPERPOWER_TAGLINE_MIN_LENGTH)
  ) {
    ctx.addIssue({
      code: "custom",
      message: "Each Superpower Tagline needs at least 8 characters",
      path: ["suggestedTaglines"],
    });
  } else if (
    trimmedTaglines.some((t) => t.length > SUPERPOWER_TAGLINE_MAX_LENGTH)
  ) {
    ctx.addIssue({
      code: "custom",
      message: `Each Superpower Tagline must be at most ${SUPERPOWER_TAGLINE_MAX_LENGTH} characters`,
      path: ["suggestedTaglines"],
    });
  }

  if (
    data.selectedTagline &&
    !trimmedTaglines.includes(data.selectedTagline.trim())
  ) {
    ctx.addIssue({
      code: "custom",
      message: "Select one of your Superpower Taglines",
      path: ["selectedTagline"],
    });
  }
}

export const onboardingFormSchema = onboardingFormObjectSchema
  .superRefine((data, ctx) => {
    if (!data.talentTosAgreed) {
      ctx.addIssue({
        code: "custom",
        message: "Agree to the Talent Terms of Service to continue",
        path: ["talentTosAgreed"],
      });
    }
    const linkedIn = linkedInUrlSchema.safeParse(data.talentLinkedInUrl);
    if (!linkedIn.success) {
      ctx.addIssue({
        code: "custom",
        message:
          "Add your public LinkedIn profile URL (https://www.linkedin.com/in/...)",
        path: ["talentLinkedInUrl"],
      });
    }
    refinePreferences(data, ctx);
  });

export type OnboardingFormValues = z.infer<typeof onboardingFormObjectSchema>;

export const defaultOnboardingValues: OnboardingFormValues = {
  talentTosAgreed: false,
  linkedInConnected: false,
  talentLinkedInUrl: "",
  incognitoAgreed: false,
  resumeFileName: "",
  anonymousTitle: "",
  sanitizedSummary: "",
  rawResumeText: "",
  verifiedSkills: [],
  yearsExperience: undefined,
  suggestedTaglines: [],
  locationModes: ["remote"],
  maxCommuteMiles: null,
  openToRelocation: null,
  globalCity: "",
  globalCountry: "",
  customCity: "",
  timezone: "America/New_York",
  workHoursStart: "09:00",
  workHoursEnd: "17:00",
  hoursTypes: ["full_time"],
  jobTypes: ["employee"],
  wantAnnual: true,
  wantHourly: false,
  payAnnualMin: DEFAULT_ANNUAL_PAY,
  payAnnualMax: null,
  payHourlyMin: null,
  payHourlyMax: null,
  visaStatus: "none",
  selectedTagline: "",
  references: [
    { email: "", linkedInUrl: "", relationship: UNSELECTED_RELATIONSHIP },
    { email: "", linkedInUrl: "", relationship: UNSELECTED_RELATIONSHIP },
    { email: "", linkedInUrl: "", relationship: UNSELECTED_RELATIONSHIP },
  ],
};

export function resolveOnboardingCity(data: OnboardingFormValues): string {
  if (
    data.globalCountry === "Other" ||
    data.globalCity === OTHER_CITY_VALUE
  ) {
    return data.customCity?.trim() || "";
  }
  return data.globalCity.trim();
}

export function getStepSchema(step: OnboardingStepId) {
  switch (step) {
    case 1:
      return z
        .object({
          talentTosAgreed: z.boolean(),
          linkedInConnected: z.boolean(),
          talentLinkedInUrl: z.string(),
          incognitoAgreed: z.boolean(),
        })
        .superRefine((data, ctx) => {
          if (!data.talentTosAgreed) {
            ctx.addIssue({
              code: "custom",
              message: "Agree to the Talent Terms of Service to continue",
              path: ["talentTosAgreed"],
            });
          }
          if (!data.linkedInConnected) {
            ctx.addIssue({
              code: "custom",
              message: "Connect LinkedIn to continue",
              path: ["linkedInConnected"],
            });
          }
          const linkedIn = linkedInUrlSchema.safeParse(data.talentLinkedInUrl);
          if (!linkedIn.success) {
            ctx.addIssue({
              code: "custom",
              message:
                "Add your public LinkedIn profile URL (https://www.linkedin.com/in/...)",
              path: ["talentLinkedInUrl"],
            });
          }
          if (!data.incognitoAgreed) {
            ctx.addIssue({
              code: "custom",
              message: "Agree to Incognito Privacy Mode to continue",
              path: ["incognitoAgreed"],
            });
          }
        });
    case 2:
      return z
        .object({
          resumeFileName: z.string(),
          suggestedTaglines: z.array(z.string()),
        })
        .superRefine((data, ctx) => {
          if (!data.resumeFileName) {
            ctx.addIssue({
              code: "custom",
              message: "Upload and sanitize a resume",
              path: ["resumeFileName"],
            });
          }
          const trimmedTaglines = data.suggestedTaglines.map((t) => t.trim());
          if (
            trimmedTaglines.length !== 3 ||
            trimmedTaglines.some(
              (t) => t.length < SUPERPOWER_TAGLINE_MIN_LENGTH
            )
          ) {
            ctx.addIssue({
              code: "custom",
              message: "Each Superpower Tagline needs at least 8 characters",
              path: ["suggestedTaglines"],
            });
          } else if (
            trimmedTaglines.some(
              (t) => t.length > SUPERPOWER_TAGLINE_MAX_LENGTH
            )
          ) {
            ctx.addIssue({
              code: "custom",
              message: `Each Superpower Tagline must be at most ${SUPERPOWER_TAGLINE_MAX_LENGTH} characters`,
              path: ["suggestedTaglines"],
            });
          }
        });
    case 3:
      return onboardingFormObjectSchema
        .pick({
          locationModes: true,
          maxCommuteMiles: true,
          openToRelocation: true,
          globalCity: true,
          globalCountry: true,
          customCity: true,
          timezone: true,
          workHoursStart: true,
          workHoursEnd: true,
          hoursTypes: true,
          jobTypes: true,
          wantAnnual: true,
          wantHourly: true,
          payAnnualMin: true,
          payAnnualMax: true,
          payHourlyMin: true,
          payHourlyMax: true,
          visaStatus: true,
          suggestedTaglines: true,
          selectedTagline: true,
        })
        .superRefine((data, ctx) => refinePreferences(data, ctx));
    case 4:
      return onboardingFormObjectSchema.pick({
        references: true,
      });
  }
}

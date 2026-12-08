"use client";

import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileUp, Loader2 } from "lucide-react";

import {
  formatTimezoneDisplay,
  resolveTimezoneId,
  type TalentDashboardData,
} from "@/lib/dashboard/talent";
import {
  HOURS_TYPES,
  JOB_TYPES,
  LOCATION_MODES,
  TIMEZONE_OPTIONS,
  TIMEZONE_VALUES,
  normalizeHoursTypes,
  normalizeJobTypes,
  normalizeLocationModes,
  trimWorkTime,
  timezoneOffsetMinutes,
  type HoursTypeValue,
  type JobTypeValue,
  type LocationModeValue,
} from "@/lib/onboarding/schema";
import {
  coerceOptionalPayAmount,
  DEFAULT_ANNUAL_PAY,
  DEFAULT_HOURLY_PAY,
  refineTalentPayRequirement,
  talentPayRequirementFieldsSchema,
} from "@/lib/pay";
import {
  SUPERPOWER_TAGLINE_MAX_LENGTH,
  SUPERPOWER_TAGLINE_MIN_LENGTH,
} from "@/lib/taglines";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const editSchema = z
  .object({
    headline: z.string().trim().min(2).max(120),
    selectedTagline: z
      .string()
      .trim()
      .min(SUPERPOWER_TAGLINE_MIN_LENGTH)
      .max(SUPERPOWER_TAGLINE_MAX_LENGTH),
    globalCity: z.string().trim().min(1).max(80),
    globalCountry: z.string().trim().min(1).max(80),
    timezone: z.enum(TIMEZONE_VALUES, { error: "Select a timezone" }),
    verifiedSkills: z.string(),
    locationModes: z
      .array(z.enum(["remote", "hybrid", "onsite"]))
      .min(1, "Select at least one location mode"),
    workHoursStart: z.string().min(1, "Start time is required"),
    workHoursEnd: z.string().min(1, "End time is required"),
    hoursTypes: z
      .array(z.enum(["full_time", "part_time"]))
      .min(1, "Select Full-Time and/or Part-Time"),
    jobTypes: z
      .array(z.enum(["employee", "contract", "temporary", "internship"]))
      .min(1, "Select at least one job type"),
    ...talentPayRequirementFieldsSchema.shape,
  })
  .superRefine((data, ctx) => refineTalentPayRequirement(data, ctx));

type EditValues = z.infer<typeof editSchema>;

type SanitizeResponse = {
  anonymous_title: string;
  sanitized_summary: string;
  verified_skills: string[];
  years_experience: number;
  suggested_taglines: string[];
  raw_resume_text?: string;
  error?: string;
};

export function EditProfileModal({
  open,
  onOpenChange,
  data,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: TalentDashboardData;
  onSaved: (next: Partial<TalentDashboardData>) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [resumeName, setResumeName] = useState<string | null>(null);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [suggestedTaglines, setSuggestedTaglines] = useState<string[]>([]);
  const [sanitizedSummary, setSanitizedSummary] = useState<string | null>(null);
  const [rawResumeText, setRawResumeText] = useState<string | null>(null);
  const [yearsExperience, setYearsExperience] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { isSubmitting, errors },
  } = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: toFormValues(data),
  });

  const selectedTagline = watch("selectedTagline");
  const locationModes = watch("locationModes");
  const hoursTypes = watch("hoursTypes");
  const jobTypes = watch("jobTypes");
  const timezone = watch("timezone");
  const wantAnnual = watch("wantAnnual");
  const wantHourly = watch("wantHourly");
  const payAnnualMin = watch("payAnnualMin");
  const payHourlyMin = watch("payHourlyMin");

  function toggleLocationMode(value: LocationModeValue) {
    const next = locationModes.includes(value)
      ? locationModes.filter((item) => item !== value)
      : [...locationModes, value];
    if (next.length === 0) return;
    setValue("locationModes", next, { shouldValidate: true });
  }

  function toggleHoursType(value: HoursTypeValue) {
    const next = hoursTypes.includes(value)
      ? hoursTypes.filter((item) => item !== value)
      : [...hoursTypes, value];
    if (next.length === 0) return;
    setValue("hoursTypes", next, { shouldValidate: true });
  }

  function toggleJobType(value: JobTypeValue) {
    const next = jobTypes.includes(value)
      ? jobTypes.filter((item) => item !== value)
      : [...jobTypes, value];
    if (next.length === 0) return;
    setValue("jobTypes", next, { shouldValidate: true });
  }

  function toggleWantAnnual(next: boolean) {
    setValue("wantAnnual", next, { shouldValidate: true });
    if (next && (payAnnualMin == null || !Number.isFinite(payAnnualMin))) {
      setValue("payAnnualMin", DEFAULT_ANNUAL_PAY, { shouldValidate: true });
    }
    if (!next) {
      setValue("payAnnualMin", null, { shouldValidate: true });
      setValue("payAnnualMax", null, { shouldValidate: true });
    }
  }

  function toggleWantHourly(next: boolean) {
    setValue("wantHourly", next, { shouldValidate: true });
    if (next && (payHourlyMin == null || !Number.isFinite(payHourlyMin))) {
      setValue("payHourlyMin", DEFAULT_HOURLY_PAY, { shouldValidate: true });
    }
    if (!next) {
      setValue("payHourlyMin", null, { shouldValidate: true });
      setValue("payHourlyMax", null, { shouldValidate: true });
    }
  }

  useEffect(() => {
    if (open) {
      reset(toFormValues(data));
      setError(null);
      setResumeName(null);
      setSuggestedTaglines([]);
      setSanitizedSummary(null);
      setRawResumeText(null);
      setYearsExperience(null);
      setResumeBusy(false);
      setDragging(false);
    }
  }, [open, data, reset]);

  async function uploadResume(file: File) {
    setResumeBusy(true);
    setError(null);
    setResumeName(file.name);

    const body = new FormData();
    body.append("resume", file);

    try {
      const res = await fetch("/api/talent/sanitize", {
        method: "POST",
        body,
      });
      const raw = await res.text();
      let json: SanitizeResponse;
      try {
        json = JSON.parse(raw) as SanitizeResponse;
      } catch {
        throw new Error(
          res.ok
            ? "Resume API returned an unexpected response."
            : `Resume sanitize failed (${res.status}).`
        );
      }
      if (!res.ok) {
        throw new Error(json.error || "Unable to sanitize resume");
      }

      const taglines = json.suggested_taglines ?? [];
      setSuggestedTaglines(taglines);
      setSanitizedSummary(json.sanitized_summary ?? null);
      setRawResumeText(json.raw_resume_text ?? null);
      setYearsExperience(
        typeof json.years_experience === "number" ? json.years_experience : null
      );
      setValue("headline", json.anonymous_title || "", {
        shouldValidate: true,
        shouldDirty: true,
      });
      setValue("verifiedSkills", (json.verified_skills ?? []).join(", "), {
        shouldValidate: true,
        shouldDirty: true,
      });
      setValue("selectedTagline", taglines[0] ?? "", {
        shouldValidate: true,
        shouldDirty: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sanitize resume");
      setResumeName(null);
    } finally {
      setResumeBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function onFileChange(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    void uploadResume(file);
  }

  async function onSubmit(values: EditValues) {
    setError(null);
    const timezone = values.timezone;
    const offset = timezoneOffsetMinutes(timezone);
    const verifiedSkills = values.verifiedSkills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch("/api/dashboard/talent/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        headline: values.headline,
        selectedTagline: values.selectedTagline,
        globalCity: values.globalCity,
        globalCountry: values.globalCountry,
        timezone,
        verifiedSkills,
        locationModes: values.locationModes,
        workHoursStart: values.workHoursStart,
        workHoursEnd: values.workHoursEnd,
        hoursTypes: values.hoursTypes,
        jobTypes: values.jobTypes,
        wantAnnual: values.wantAnnual,
        wantHourly: values.wantHourly,
        payAnnualMin: values.wantAnnual ? values.payAnnualMin : null,
        payAnnualMax: values.wantAnnual ? values.payAnnualMax : null,
        payHourlyMin: values.wantHourly ? values.payHourlyMin : null,
        payHourlyMax: values.wantHourly ? values.payHourlyMax : null,
        ...(suggestedTaglines.length > 0
          ? { suggestedTaglines }
          : {}),
        ...(sanitizedSummary !== null ? { sanitizedSummary } : {}),
        ...(rawResumeText !== null ? { rawResumeText } : {}),
        ...(yearsExperience !== null ? { yearsExperience } : {}),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Unable to save profile");
      return;
    }
    onOpenChange(false);
    onSaved({
      headline: values.headline,
      selectedTagline: values.selectedTagline,
      globalCity: values.globalCity,
      globalCountry: values.globalCountry,
      timezone,
      timezoneOffset: offset,
      timezoneLabel: formatTimezoneDisplay(timezone, offset),
      verifiedSkills,
      locationModes: values.locationModes,
      workHoursStart: values.workHoursStart,
      workHoursEnd: values.workHoursEnd,
      hoursTypes: values.hoursTypes,
      jobTypes: values.jobTypes,
      payAnnualMin: values.wantAnnual ? values.payAnnualMin ?? null : null,
      payAnnualMax: values.wantAnnual ? values.payAnnualMax ?? null : null,
      payHourlyMin: values.wantHourly ? values.payHourlyMin ?? null : null,
      payHourlyMax: values.wantHourly ? values.payHourlyMax ?? null : null,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[#2B5B84]">Edit profile</DialogTitle>
          <DialogDescription>
            Update the anonymous employer-facing card details, or reload a new
            resume to refresh headline, skills, and taglines.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit(onSubmit)}>
          <div className="grid gap-2">
            <Label>Reload resume</Label>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                onFileChange(e.dataTransfer.files);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition ${
                dragging
                  ? "border-[#E87A5D] bg-[#E87A5D]/10"
                  : "border-[#2B5B84]/30 bg-[#F7F6F3] hover:border-[#2B5B84]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                disabled={resumeBusy || isSubmitting}
                onChange={(e) => onFileChange(e.target.files)}
              />
              {resumeBusy ? (
                <Loader2 className="size-5 animate-spin text-[#2B5B84]" />
              ) : (
                <FileUp className="size-5 text-[#2B5B84]" />
              )}
              <div>
                <p className="text-sm font-medium text-[#2A2D34]">
                  {resumeBusy
                    ? "Extracting & sanitizing…"
                    : resumeName || "Drop a new PDF or DOCX, or click to browse"}
                </p>
                <p className="mt-1 text-xs text-[#2A2D34]/55">
                  Prefills headline, skills, and Superpower Taglines
                </p>
              </div>
            </label>
          </div>

          <Field label="Headline" id="headline">
            <Input id="headline" {...register("headline")} />
          </Field>
          <Field label="Selected tagline" id="selectedTagline">
            <Textarea
              id="selectedTagline"
              rows={3}
              maxLength={SUPERPOWER_TAGLINE_MAX_LENGTH}
              {...register("selectedTagline")}
            />
            <p className="text-right text-xs text-[#2A2D34]/55">
              {(selectedTagline ?? "").length}/{SUPERPOWER_TAGLINE_MAX_LENGTH}
            </p>
          </Field>
          {suggestedTaglines.length > 0 && (
            <div className="grid gap-2">
              <Label>Suggested taglines from resume</Label>
              <ul className="space-y-2">
                {suggestedTaglines.map((line) => {
                  const selected = selectedTagline === line;
                  return (
                    <li key={line}>
                      <button
                        type="button"
                        onClick={() =>
                          setValue("selectedTagline", line, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                        }
                        className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                          selected
                            ? "border-[#2B5B84] bg-[#2B5B84]/10 text-[#2B5B84]"
                            : "border-[#2B5B84]/15 bg-white text-[#2A2D34] hover:border-[#2B5B84]/40"
                        }`}
                      >
                        {line}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Closest city" id="globalCity">
              <Input id="globalCity" {...register("globalCity")} />
            </Field>
            <Field label="Country" id="globalCountry">
              <Input id="globalCountry" {...register("globalCountry")} />
            </Field>
          </div>
          <div className="grid gap-2">
            <Label>Location mode</Label>
            <p className="text-xs text-[#5B616B]">
              Onsite, remote, and/or hybrid — select all that apply.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {LOCATION_MODES.map((mode) => {
                const selected = locationModes.includes(mode.value);
                return (
                  <button
                    key={mode.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleLocationMode(mode.value)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      selected
                        ? "border-[#2B5B84] bg-[#2B5B84] text-white"
                        : "border-[#2B5B84]/20 bg-white text-[#2A2D34] hover:border-[#2B5B84]/50"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
            {errors.locationModes && (
              <p className="text-xs text-destructive">
                {errors.locationModes.message}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="timezone">Timezone</Label>
            <Controller
              control={control}
              name="timezone"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => field.onChange(value ?? field.value)}
                >
                  <SelectTrigger id="timezone" className="w-full min-w-0">
                    <SelectValue placeholder="Select timezone" />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <SelectItem key={tz.value} value={tz.value}>
                        {tz.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.timezone && (
              <p className="text-xs text-destructive">
                {errors.timezone.message}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label>Working hours</Label>
            <p className="text-xs text-[#5B616B]">
              Choose any start and end hour in{" "}
              {formatTimezoneDisplay(timezone) || "your selected timezone"}.
              Overnight windows are allowed.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start" id="workHoursStart">
                <Input
                  id="workHoursStart"
                  type="time"
                  {...register("workHoursStart")}
                />
                {errors.workHoursStart && (
                  <p className="text-xs text-destructive">
                    {errors.workHoursStart.message}
                  </p>
                )}
              </Field>
              <Field label="End" id="workHoursEnd">
                <Input
                  id="workHoursEnd"
                  type="time"
                  {...register("workHoursEnd")}
                />
                {errors.workHoursEnd && (
                  <p className="text-xs text-destructive">
                    {errors.workHoursEnd.message}
                  </p>
                )}
              </Field>
            </div>
          </div>

          <Field label="Verified skills (comma-separated)" id="verifiedSkills">
            <Input
              id="verifiedSkills"
              placeholder="TypeScript, PostgreSQL"
              {...register("verifiedSkills")}
            />
          </Field>

          <div className="grid gap-2">
            <Label>Hours</Label>
            <p className="text-xs text-[#5B616B]">
              Full-Time and/or Part-Time — select all that apply.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {HOURS_TYPES.map((option) => {
                const selected = hoursTypes.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleHoursType(option.value)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      selected
                        ? "border-[#2B5B84] bg-[#2B5B84] text-white"
                        : "border-[#2B5B84]/20 bg-white text-[#2A2D34] hover:border-[#2B5B84]/50"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {errors.hoursTypes && (
              <p className="text-xs text-destructive">
                {errors.hoursTypes.message}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label>Job type</Label>
            <p className="text-xs text-[#5B616B]">
              Employee, contract, temporary, or internship — select all that
              apply.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {JOB_TYPES.map((option) => {
                const selected = jobTypes.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleJobType(option.value)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      selected
                        ? "border-[#2B5B84] bg-[#2B5B84] text-white"
                        : "border-[#2B5B84]/20 bg-white text-[#2A2D34] hover:border-[#2B5B84]/50"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {errors.jobTypes && (
              <p className="text-xs text-destructive">
                {errors.jobTypes.message}
              </p>
            )}
          </div>

          <div className="grid gap-3 rounded-lg border border-[#2B5B84]/15 bg-[#F8F9FA] p-3">
            <div className="grid gap-1">
              <Label>Pay requirement</Label>
              <p className="text-xs text-[#5B616B]">
                Annual and/or hourly range — used as hard-fit against job pay.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={wantAnnual}
                onClick={() => toggleWantAnnual(!wantAnnual)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  wantAnnual
                    ? "border-[#2B5B84] bg-[#2B5B84] text-white"
                    : "border-[#2B5B84]/20 bg-white text-[#2A2D34] hover:border-[#2B5B84]/50"
                }`}
              >
                Annual salary
              </button>
              <button
                type="button"
                aria-pressed={wantHourly}
                onClick={() => toggleWantHourly(!wantHourly)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  wantHourly
                    ? "border-[#2B5B84] bg-[#2B5B84] text-white"
                    : "border-[#2B5B84]/20 bg-white text-[#2A2D34] hover:border-[#2B5B84]/50"
                }`}
              >
                Hourly rate
              </button>
            </div>
            {errors.wantAnnual && (
              <p className="text-xs text-destructive">
                {errors.wantAnnual.message}
              </p>
            )}
            {wantAnnual ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Annual min (USD)" id="payAnnualMin">
                  <Input
                    id="payAnnualMin"
                    type="number"
                    min={1}
                    step={1000}
                    {...register("payAnnualMin", {
                      setValueAs: coerceOptionalPayAmount,
                    })}
                  />
                  {errors.payAnnualMin && (
                    <p className="text-xs text-destructive">
                      {errors.payAnnualMin.message}
                    </p>
                  )}
                </Field>
                <Field label="Annual max (optional)" id="payAnnualMax">
                  <Input
                    id="payAnnualMax"
                    type="number"
                    min={1}
                    step={1000}
                    {...register("payAnnualMax", {
                      setValueAs: coerceOptionalPayAmount,
                    })}
                  />
                  {errors.payAnnualMax && (
                    <p className="text-xs text-destructive">
                      {errors.payAnnualMax.message}
                    </p>
                  )}
                </Field>
              </div>
            ) : null}
            {wantHourly ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Hourly min (USD)" id="payHourlyMin">
                  <Input
                    id="payHourlyMin"
                    type="number"
                    min={1}
                    step={1}
                    {...register("payHourlyMin", {
                      setValueAs: coerceOptionalPayAmount,
                    })}
                  />
                  {errors.payHourlyMin && (
                    <p className="text-xs text-destructive">
                      {errors.payHourlyMin.message}
                    </p>
                  )}
                </Field>
                <Field label="Hourly max (optional)" id="payHourlyMax">
                  <Input
                    id="payHourlyMax"
                    type="number"
                    min={1}
                    step={1}
                    {...register("payHourlyMax", {
                      setValueAs: coerceOptionalPayAmount,
                    })}
                  />
                  {errors.payHourlyMax && (
                    <p className="text-xs text-destructive">
                      {errors.payHourlyMax.message}
                    </p>
                  )}
                </Field>
              </div>
            ) : null}
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <DialogFooter className="mx-0 mb-0 border-0 bg-transparent p-0">
            <Button
              type="submit"
              disabled={isSubmitting || resumeBusy}
              className="bg-[#2B5B84] text-white hover:bg-[#244e71]"
            >
              {isSubmitting ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/talent/profile", {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      onOpenChange(false);
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setConfirmText("");
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-[#2B5B84]">Delete account</DialogTitle>
          <DialogDescription>
            This permanently removes your talent profile and reference data.
            Type <strong>DELETE</strong> to confirm.
          </DialogDescription>
        </DialogHeader>
        <Input
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder="DELETE"
          className="h-11"
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
        <DialogFooter className="mx-0 mb-0 border-0 bg-transparent p-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={confirmText !== "DELETE" || busy}
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={() => void onDelete()}
          >
            {busy ? "Deleting…" : "Delete account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  id,
  children,
}: {
  label: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function toFormValues(data: TalentDashboardData): EditValues {
  const wantAnnual = data.payAnnualMin != null || data.payAnnualMax != null;
  const wantHourly = data.payHourlyMin != null || data.payHourlyMax != null;
  return {
    headline: data.headline,
    selectedTagline: data.selectedTagline,
    globalCity: data.globalCity,
    globalCountry: data.globalCountry,
    timezone:
      (resolveTimezoneId(data.timezone, data.timezoneOffset) as EditValues["timezone"]) ??
      "America/New_York",
    verifiedSkills: data.verifiedSkills.join(", "),
    locationModes: normalizeLocationModes(data.locationModes),
    workHoursStart: trimWorkTime(data.workHoursStart) || "09:00",
    workHoursEnd: trimWorkTime(data.workHoursEnd) || "17:00",
    hoursTypes: normalizeHoursTypes(data.hoursTypes),
    jobTypes: normalizeJobTypes(data.jobTypes),
    wantAnnual: wantAnnual || (!wantAnnual && !wantHourly),
    wantHourly,
    payAnnualMin:
      data.payAnnualMin ??
      (wantAnnual || (!wantAnnual && !wantHourly) ? DEFAULT_ANNUAL_PAY : null),
    payAnnualMax: data.payAnnualMax,
    payHourlyMin: data.payHourlyMin,
    payHourlyMax: data.payHourlyMax,
  };
}

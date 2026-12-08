"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Send } from "lucide-react";

import { ADMIN_LINKS } from "@/lib/admin/admin-nav";
import type { AdminTalentRow, AdminReferenceRow } from "@/lib/admin/demo";
import { SUPERUSER_LINKS } from "@/lib/admin/superuser-nav";
import {
  REQUIRED_VERIFIED_REFERENCES,
  formatTimezoneDisplay,
  resolveTimezoneId,
} from "@/lib/dashboard/talent";
import {
  HOURS_TYPES,
  JOB_TYPES,
  LOCATION_MODES,
  TIMEZONE_OPTIONS,
  formatHoursTypes,
  formatJobTypes,
  normalizeHoursTypes,
  normalizeJobTypes,
  normalizeLocationModes,
  trimWorkTime,
  type HoursTypeValue,
  type JobTypeValue,
  type LocationModeValue,
} from "@/lib/onboarding/schema";
import {
  DEFAULT_ANNUAL_PAY,
  DEFAULT_HOURLY_PAY,
  coerceOptionalPayAmount,
  formatTalentPayRequirement,
  talentPayRequirementFromRow,
} from "@/lib/pay";
import { relationshipLabel } from "@/lib/reference/relationship";
import {
  AdminListControls,
  type AdminListSortOption,
} from "@/components/admin/admin-list-controls";
import { AdminPortalShell } from "@/components/admin/admin-portal-shell";
import { PortalShell } from "@/components/admin/portal-shell";
import { ReferrerLinkedInLink } from "@/components/reference/referrer-linkedin-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TALENT_STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "matched", label: "Matched" },
  { value: "actively_looking", label: "Active" },
  { value: "on_hold", label: "On Hold" },
  { value: "incomplete", label: "Incomplete" },
];

type TalentSortMode = "most_recent" | "name" | "title";

const SORT_OPTIONS: ReadonlyArray<AdminListSortOption<TalentSortMode>> = [
  { value: "most_recent", label: "Most Recent" },
  { value: "name", label: "Name" },
  { value: "title", label: "Title" },
];

function missingLabels(missing: AdminTalentRow["missing"]): string[] {
  const labels: string[] = [];
  if (missing.resume) labels.push("Resume");
  if (missing.profile) labels.push("Profile");
  if (missing.references) labels.push("References");
  return labels;
}

function statusLabel(status: string) {
  if (status === "actively_looking") return "Active";
  if (status === "matched") return "Matched";
  if (status === "on_hold") return "On Hold";
  if (status === "incomplete") return "Incomplete";
  return status.replaceAll("_", " ");
}

type AdminTalentStatus = "actively_looking" | "on_hold" | "matched";

function formatAdminDate(value: string | null | undefined) {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function formatAdminDateTime(value: string | null | undefined) {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function formatLocationPreference(modes: string[]) {
  const known = LOCATION_MODES.filter((mode) => modes.includes(mode.value)).map(
    (mode) => mode.label
  );
  const extras = modes.filter(
    (mode) => !LOCATION_MODES.some((option) => option.value === mode)
  );
  const labels = [...known, ...extras];
  return labels.length ? labels.join(", ") : "To Be Completed";
}

function formatAdminPayRequirement(row: AdminTalentRow): string {
  return (
    formatTalentPayRequirement(
      talentPayRequirementFromRow({
        pay_annual_min: row.pay_annual_min,
        pay_annual_max: row.pay_annual_max,
        pay_hourly_min: row.pay_hourly_min,
        pay_hourly_max: row.pay_hourly_max,
        pay_type: row.pay_type,
        min_salary: row.min_salary,
      })
    ) || "To Be Completed"
  );
}

function formatAdminPayDetail(row: AdminTalentRow): string[] {
  const req = talentPayRequirementFromRow({
    pay_annual_min: row.pay_annual_min,
    pay_annual_max: row.pay_annual_max,
    pay_hourly_min: row.pay_hourly_min,
    pay_hourly_max: row.pay_hourly_max,
    pay_type: row.pay_type,
    min_salary: row.min_salary,
  });
  const lines: string[] = [];
  if (req.payAnnualMin != null || req.payAnnualMax != null) {
    const min =
      req.payAnnualMin != null
        ? `$${req.payAnnualMin.toLocaleString("en-US")}/yr`
        : null;
    const max =
      req.payAnnualMax != null
        ? `$${req.payAnnualMax.toLocaleString("en-US")}/yr`
        : null;
    if (min && max) lines.push(`Annual salary: ${min} – ${max}`);
    else if (min) lines.push(`Annual salary: ${min}+`);
    else if (max) lines.push(`Annual salary: up to ${max}`);
  }
  if (req.payHourlyMin != null || req.payHourlyMax != null) {
    const min =
      req.payHourlyMin != null
        ? `$${req.payHourlyMin.toLocaleString("en-US")}/hr`
        : null;
    const max =
      req.payHourlyMax != null
        ? `$${req.payHourlyMax.toLocaleString("en-US")}/hr`
        : null;
    if (min && max) lines.push(`Hourly rate: ${min} – ${max}`);
    else if (min) lines.push(`Hourly rate: ${min}+`);
    else if (max) lines.push(`Hourly rate: up to ${max}`);
  }
  return lines;
}

export function AdminTalentsPage() {
  return (
    <TalentProfilesPage
      portalTitle="Admin Portal"
      links={ADMIN_LINKS}
      accent="admin"
      allowDelete
      allowEditPreferences
    />
  );
}

export function SuperuserTalentPage() {
  return (
    <TalentProfilesPage
      portalTitle="Superuser Portal"
      links={SUPERUSER_LINKS}
      accent="superuser"
      allowDelete={false}
      allowEditPreferences={false}
    />
  );
}

function TalentProfilesPage({
  portalTitle,
  links,
  accent,
  allowDelete,
  allowEditPreferences,
}: {
  portalTitle: string;
  links: readonly { href: string; label: string }[];
  accent: "admin" | "superuser";
  allowDelete: boolean;
  allowEditPreferences: boolean;
}) {
  const [talent, setTalent] = useState<AdminTalentRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<TalentSortMode>("most_recent");
  const [statusFilter, setStatusFilter] = useState("all");
  const [keyword, setKeyword] = useState("");

  const load = useCallback(async (searchKeyword = "", signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (searchKeyword.trim()) params.set("q", searchKeyword.trim());
      const res = await fetch(
        params.size ? `/api/admin/talent?${params}` : "/api/admin/talent",
        { signal }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load talent");
      const list = (json.talent ?? []) as AdminTalentRow[];
      setTalent(list);
      setDemo(Boolean(json.demo));
      setSelectedId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void load(keyword, controller.signal);
    }, keyword.trim() ? 250 : 0);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [keyword, load]);

  const filtered = useMemo(() => {
    const list = talent.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) {
        return false;
      }
      return true;
    });

    if (keyword.trim()) return list;

    return [...list].sort((a, b) => {
      if (sort === "name") {
        const nameA = a.full_name || a.email || "";
        const nameB = b.full_name || b.email || "";
        const byName = nameA.localeCompare(nameB, undefined, {
          sensitivity: "base",
        });
        if (byName !== 0) return byName;
        return (a.headline || "").localeCompare(b.headline || "", undefined, {
          sensitivity: "base",
        });
      }
      if (sort === "title") {
        const titleA = a.headline || "";
        const titleB = b.headline || "";
        const byTitle = titleA.localeCompare(titleB, undefined, {
          sensitivity: "base",
        });
        if (byTitle !== 0) return byTitle;
        return (a.full_name || a.email || "").localeCompare(
          b.full_name || b.email || "",
          undefined,
          { sensitivity: "base" }
        );
      }
      // Most Recent — creation date, not updated_at
      return b.created_at.localeCompare(a.created_at);
    });
  }, [talent, keyword, sort, statusFilter]);

  const selected = filtered.find((c) => c.id === selectedId) ?? null;

  useEffect(() => {
    if (filtered.length === 0) return;
    if (!filtered.some((c) => c.id === selectedId)) {
      setSelectedId(filtered[0].id);
    }
  }, [filtered, selectedId]);

  async function setStatus(status: AdminTalentStatus) {
    if (!selected?.has_talent_profile) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/talent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_status",
          talentId: selected.id,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Status update failed");
      setTalent((prev) =>
        prev.map((c) =>
          c.id === selected.id
            ? {
                ...c,
                status,
                // Status Matched implies matched for list/filter; handshake flag stays.
                is_matched: status === "matched" ? true : c.is_matched,
              }
            : c
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTalent() {
    if (!allowDelete || !selected?.has_talent_profile) return;
    if (
      !window.confirm(
        `Delete talent profile for ${selected.full_name || selected.headline}?`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/talent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", talentId: selected.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      // Keep the login user in the list, now without a talent profile.
      setTalent((prev) =>
        prev.map((c) =>
          c.id === selected.id
            ? {
                ...c,
                id: c.user_id,
                has_talent_profile: false,
                headline: null,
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
                avg_authenticity_score: null,
                references: [],
                missing: { resume: true, profile: true, references: true },
              }
            : c
        )
      );
      setSelectedId(selected.user_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  const pageContent = (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-[11px] font-semibold tracking-[0.22em] text-[#E87A5D] uppercase">
            Operations
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-[#2B5B84]">
            Talent profiles
          </h1>
          <p className="mt-2 text-sm text-[#5B616B]">
            Every logged-in user, with missing resume, profile, or references
            called out.
          </p>
        </div>
        {demo && (
          <Badge variant="secondary" className="bg-[#E87A5D]/15 text-[#E87A5D]">
            Demo mode
          </Badge>
        )}
      </div>

      <AdminListControls
        sort={sort}
        onSortChange={setSort}
        sortOptions={SORT_OPTIONS}
        status={statusFilter}
        onStatusChange={setStatusFilter}
        statusOptions={TALENT_STATUS_OPTIONS}
        keyword={keyword}
        onKeywordChange={setKeyword}
        keywordPlaceholder="Search name, headline, skills, summary, resume text…"
      />

      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}

      {loading ? (
        <p className="text-sm text-[#5B616B]">Loading talent…</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <aside className="space-y-2 border border-[#2B5B84]/15 bg-white p-3">
            {filtered.map((c) => {
              const missing = missingLabels(c.missing);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full border px-3 py-2 text-left transition-colors ${
                    selected?.id === c.id
                      ? "border-[#2B5B84] bg-[#2B5B84]/8"
                      : "border-transparent hover:bg-[#F7F6F3]"
                  }`}
                >
                  <p className="truncate text-sm font-medium text-[#2A2D34]">
                    {c.full_name || c.email || "Unnamed user"}
                  </p>
                  <p className="truncate text-xs text-[#5B616B]">
                    {c.headline ||
                      (c.has_talent_profile
                        ? "No headline"
                        : "Onboarding not started")}
                  </p>
                  {c.has_talent_profile ? (
                    <p className="mt-1 truncate text-[11px] text-[#5B616B]">
                      Pay requirement · {formatAdminPayRequirement(c)}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        c.status === "actively_looking" || c.status === "matched"
                          ? "default"
                          : "secondary"
                      }
                      className={
                        c.status === "matched" && c.has_ai_match
                          ? "border border-[#E87A5D]/50 bg-[#E87A5D] text-white"
                          : c.status === "matched"
                            ? "bg-[#2B5B84] text-white"
                            : undefined
                      }
                    >
                      {c.status === "matched" && c.has_ai_match
                        ? "Matched · AI"
                        : statusLabel(c.status)}
                    </Badge>
                    <span className="text-[11px] text-[#5B616B]">
                      Refs{" "}
                      {
                        c.references.filter((r) => r.status === "verified")
                          .length
                      }
                      /{REQUIRED_VERIFIED_REFERENCES}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#5B616B]">
                    Created {formatAdminDate(c.created_at)}
                  </p>
                  {missing.length > 0 && (
                    <p className="mt-1.5 text-[11px] text-[#E87A5D]">
                      Missing: {missing.join(", ")}
                    </p>
                  )}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="p-2 text-sm text-[#5B616B]">
                {talent.length === 0
                  ? "No users yet."
                  : "No talent match these filters."}
              </p>
            )}
          </aside>

          {selected && (
            <section className="border border-[#2B5B84]/15 bg-white p-5 sm:p-6">
              {/* Identity block — name / email / title / LinkedIn */}
              <div>
                <h2 className="font-display text-xl font-semibold text-[#2B5B84]">
                  {selected.full_name ||
                    selected.headline ||
                    "Logged-in user"}
                </h2>
                <p className="mt-1 text-sm text-[#5B616B]">
                  {selected.email}
                  {selected.headline ? ` · ${selected.headline}` : ""}
                </p>
                <p className="mt-1 text-sm text-[#5B616B]">
                  LinkedIn ·{" "}
                  <ReferrerLinkedInLink
                    url={selected.linkedin_url}
                    className="text-sm break-all"
                  />
                </p>
              </div>

              {/* Status actions — always a full-width row under identity,
                  above Resume/Profile/References cards (admin + superuser). */}
              <div className="mt-3 flex w-full flex-wrap justify-start gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={
                    selected.status === "matched" ? "default" : "outline"
                  }
                  disabled={
                    busy ||
                    !selected.has_talent_profile ||
                    selected.status === "matched" ||
                    selected.status === "on_hold" ||
                    selected.status === "incomplete"
                  }
                  title={
                    selected.status === "matched"
                      ? selected.has_ai_match
                        ? "Matched by AI to a job opening"
                        : "Talent status is Matched"
                      : selected.status === "actively_looking"
                        ? "Set status to Matched"
                        : "Set Active first, then Matched"
                  }
                  aria-pressed={selected.status === "matched"}
                  className={
                    selected.status === "matched" && selected.has_ai_match
                      ? "border border-[#E87A5D] bg-[#E87A5D] text-white opacity-100 hover:bg-[#d96a4e] disabled:opacity-100"
                      : selected.status === "matched"
                        ? "bg-[#2B5B84] text-white opacity-100 hover:bg-[#244e71] disabled:opacity-100"
                        : undefined
                  }
                  onClick={() => void setStatus("matched")}
                >
                  {selected.status === "matched" && selected.has_ai_match
                    ? "Matched · AI"
                    : "Matched"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    busy ||
                    !selected.has_talent_profile ||
                    selected.status === "actively_looking"
                  }
                  className="bg-[#2B5B84] text-white hover:bg-[#244e71]"
                  onClick={() => void setStatus("actively_looking")}
                >
                  Active
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    busy ||
                    !selected.has_talent_profile ||
                    selected.status === "on_hold"
                  }
                  onClick={() => void setStatus("on_hold")}
                >
                  On Hold
                </Button>
                {allowDelete && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || !selected.has_talent_profile}
                    className="border-destructive/40 text-destructive"
                    onClick={() => void deleteTalent()}
                  >
                    Delete
                  </Button>
                )}
              </div>

              <MissingChecklist missing={selected.missing} />

              <Tabs defaultValue="resume" className="mt-6">
                <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-[#F7F6F3] p-1">
                  <TabsTrigger value="resume">Resume vs Summary</TabsTrigger>
                  <TabsTrigger value="location">
                    Location, Pay & Hours
                  </TabsTrigger>
                  <TabsTrigger value="references">Reference Audit</TabsTrigger>
                </TabsList>

                <TabsContent
                  value="resume"
                  className="mt-4 grid gap-4 md:grid-cols-2"
                >
                  <AuditBlock title="Un-sanitized Resume">
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#2A2D34]">
                      {selected.raw_resume_text ||
                        (selected.missing.resume
                          ? "To Be Completed — no resume uploaded yet."
                          : "No raw resume stored.")}
                    </pre>
                  </AuditBlock>
                  <AuditBlock title="Sanitized Summary">
                    <p className="text-sm leading-relaxed text-[#2A2D34]">
                      {selected.sanitized_summary ||
                        "To Be Completed — no sanitized summary yet."}
                    </p>
                  </AuditBlock>
                </TabsContent>

                <TabsContent value="location" className="mt-4">
                  {!selected.has_talent_profile ? (
                    <p className="text-sm text-[#5B616B]">
                      To Be Completed — this user has not finished onboarding,
                      so there is no talent profile yet.
                    </p>
                  ) : allowEditPreferences ? (
                    <LocationPayHoursEditor
                      talent={selected}
                      busy={busy}
                      onBusy={setBusy}
                      onError={setError}
                      onSaved={(patch) => {
                        setTalent((prev) =>
                          prev.map((row) =>
                            row.id === selected.id ? { ...row, ...patch } : row
                          )
                        );
                      }}
                    />
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <AuditBlock title="Pay requirement">
                        {formatAdminPayDetail(selected).length ? (
                          <ul className="space-y-1 text-sm">
                            {formatAdminPayDetail(selected).map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm">To Be Completed</p>
                        )}
                      </AuditBlock>
                      <AuditBlock title="Hours">
                        <p className="text-sm">
                          {formatHoursTypes(selected.hours_types)}
                        </p>
                      </AuditBlock>
                      <AuditBlock title="Job type">
                        <p className="text-sm">
                          {formatJobTypes(selected.job_types)}
                        </p>
                      </AuditBlock>
                      <AuditBlock title="Global location">
                        <p className="text-sm">
                          {[selected.global_city, selected.global_country]
                            .filter(Boolean)
                            .join(", ") || "To Be Completed"}
                        </p>
                      </AuditBlock>
                      <AuditBlock title="Timezone">
                        <p className="text-sm">
                          {selected.timezone == null &&
                          selected.timezone_offset == null
                            ? "To Be Completed"
                            : formatTimezoneDisplay(
                                selected.timezone,
                                selected.timezone_offset
                              )}
                        </p>
                      </AuditBlock>
                      <AuditBlock title="Working hours">
                        <p className="text-sm">
                          {selected.work_hours_start && selected.work_hours_end
                            ? `${selected.work_hours_start.slice(0, 5)} – ${selected.work_hours_end.slice(0, 5)}`
                            : "To Be Completed"}
                        </p>
                        <p className="mt-1 text-xs text-[#5B616B]">
                          Times are in the talent&apos;s selected timezone
                          {selected.timezone == null &&
                          selected.timezone_offset == null
                            ? ""
                            : ` (${formatTimezoneDisplay(
                                selected.timezone,
                                selected.timezone_offset
                              )})`}
                          .
                        </p>
                      </AuditBlock>
                      <AuditBlock title="Onsite / Remote / Hybrid">
                        <p className="text-sm">
                          {formatLocationPreference(selected.location_modes)}
                        </p>
                      </AuditBlock>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="references" className="mt-4 space-y-3">
                  <p className="text-xs text-[#5B616B]">
                    {
                      selected.references.filter((r) => r.status === "verified")
                        .length
                    }{" "}
                    of {REQUIRED_VERIFIED_REFERENCES} references verified
                  </p>
                  {padReferenceSlots(selected.references).map((slot, index) =>
                    slot ? (
                      <ReferenceCard key={slot.id} refRow={slot} />
                    ) : (
                      <EmptyReferenceSlot
                        key={`empty-${index}`}
                        slotNumber={index + 1}
                      />
                    )
                  )}
                </TabsContent>
              </Tabs>
            </section>
          )}
        </div>
      )}
    </>
  );

  if (accent === "admin") {
    return <AdminPortalShell title="Talent">{pageContent}</AdminPortalShell>;
  }

  return (
    <PortalShell title={portalTitle} links={links} accent={accent}>
      {pageContent}
    </PortalShell>
  );
}

function MissingChecklist({
  missing,
}: {
  missing: AdminTalentRow["missing"];
}) {
  const items = [
    { key: "resume", label: "Resume", missing: missing.resume },
    { key: "profile", label: "Profile info", missing: missing.profile },
    { key: "references", label: "References", missing: missing.references },
  ] as const;

  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-3">
      {items.map((item) => (
        <div
          key={item.key}
          className={`border px-3 py-2 text-sm ${
            item.missing
              ? "border-[#E87A5D]/35 bg-[#E87A5D]/08 text-[#E87A5D]"
              : "border-[#2B5B84]/15 bg-[#F7F6F3] text-[#2A2D34]"
          }`}
        >
          <p className="font-display text-[10px] font-semibold tracking-[0.18em] uppercase">
            {item.label}
          </p>
          <p className="mt-1 text-xs">
            {item.missing ? "Missing — To Be Completed" : "Complete"}
          </p>
        </div>
      ))}
    </div>
  );
}

function padReferenceSlots(
  references: AdminReferenceRow[]
): Array<AdminReferenceRow | null> {
  const slots: Array<AdminReferenceRow | null> = [...references];
  while (slots.length < REQUIRED_VERIFIED_REFERENCES) {
    slots.push(null);
  }
  return slots;
}

function ReferenceCard({ refRow }: { refRow: AdminReferenceRow }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastResentAt, setLastResentAt] = useState<string | null>(
    refRow.last_resent_at
  );
  const verified = refRow.status === "verified";
  const referrerName = refRow.reference_name || refRow.reference_email;
  const relationship = relationshipLabel(refRow.relationship);

  useEffect(() => {
    setLastResentAt(refRow.last_resent_at);
  }, [refRow.last_resent_at]);

  async function resend() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/talent/references/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceId: refRow.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Resend failed");
      if (typeof json.last_resent_at === "string") {
        setLastResentAt(json.last_resent_at);
      } else {
        setLastResentAt(new Date().toISOString());
      }
      setMessage(
        json.demo
          ? "Demo: reminder logged (add RESEND_API_KEY to send for real)."
          : `Reminder sent to ${refRow.reference_email}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resend failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`border p-4 ${
        refRow.lowTrust
          ? "border-[#E87A5D]/40 bg-[#E87A5D]/08"
          : "border-[#2B5B84]/10 bg-[#F7F6F3]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{referrerName}</p>
          {relationship ? (
            <p className="mt-0.5 text-xs text-[#5B616B]">{relationship}</p>
          ) : null}
          {refRow.reference_name ? (
            <p className="mt-0.5 text-xs text-[#5B616B]">
              {refRow.reference_email}
            </p>
          ) : null}
          <ReferrerLinkedInLink
            url={refRow.reference_linkedin_url}
            className="mt-1 block max-w-full truncate text-xs"
          />
        </div>
        <div className="text-right">
          <p className="font-display text-sm font-semibold text-[#2B5B84]">
            AI score:{" "}
            {refRow.authenticity_score === null
              ? "—"
              : refRow.authenticity_score}
          </p>
          <p className="text-[11px] text-[#5B616B] capitalize">
            {refRow.status}
          </p>
        </div>
      </div>
      {refRow.lowTrust && (
        <div className="mt-3 flex items-start gap-2 text-xs text-[#E87A5D]">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Low-trust warning
            {refRow.authenticity_flags.length
              ? `: ${refRow.authenticity_flags.join(", ")}`
              : "."}
          </span>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || verified}
          onClick={() => void resend()}
          className="h-8 gap-1.5 border-[#2B5B84]/25 text-[#2B5B84]"
        >
          <Send className="size-3.5" />
          {busy ? "Sending…" : "Resend Email"}
        </Button>
        {verified ? (
          <p className="text-[11px] text-[#5B616B]">Already verified</p>
        ) : (
          <p className="text-[11px] text-[#5B616B]">
            Last resent {formatAdminDateTime(lastResentAt)}
          </p>
        )}
      </div>
      {message && (
        <p className="mt-2 text-xs text-[#2B5B84]">{message}</p>
      )}
      {error && <p className="mt-2 text-xs text-[#E87A5D]">{error}</p>}
    </div>
  );
}

function EmptyReferenceSlot({ slotNumber }: { slotNumber: number }) {
  return (
    <div className="border border-dashed border-[#2B5B84]/25 bg-[#F7F6F3]/60 p-4">
      <p className="font-display text-[10px] font-semibold tracking-[0.2em] text-[#5B616B] uppercase">
        Reference {slotNumber}
      </p>
      <p className="mt-2 text-sm text-[#5B616B]">To Be Completed</p>
    </div>
  );
}

type LocationPayHoursForm = {
  globalCity: string;
  globalCountry: string;
  timezone: string;
  workHoursStart: string;
  workHoursEnd: string;
  locationModes: LocationModeValue[];
  hoursTypes: HoursTypeValue[];
  jobTypes: JobTypeValue[];
  wantAnnual: boolean;
  wantHourly: boolean;
  payAnnualMin: number | null;
  payAnnualMax: number | null;
  payHourlyMin: number | null;
  payHourlyMax: number | null;
};

function formFromTalent(talent: AdminTalentRow): LocationPayHoursForm {
  const pay = talentPayRequirementFromRow({
    pay_annual_min: talent.pay_annual_min,
    pay_annual_max: talent.pay_annual_max,
    pay_hourly_min: talent.pay_hourly_min,
    pay_hourly_max: talent.pay_hourly_max,
    pay_type: talent.pay_type,
    min_salary: talent.min_salary,
  });
  const wantAnnual = pay.payAnnualMin != null || pay.payAnnualMax != null;
  const wantHourly = pay.payHourlyMin != null || pay.payHourlyMax != null;
  return {
    globalCity: talent.global_city ?? "",
    globalCountry: talent.global_country ?? "",
    timezone:
      resolveTimezoneId(talent.timezone, talent.timezone_offset) ??
      "America/New_York",
    workHoursStart: trimWorkTime(talent.work_hours_start) || "09:00",
    workHoursEnd: trimWorkTime(talent.work_hours_end) || "17:00",
    locationModes: normalizeLocationModes(talent.location_modes),
    hoursTypes: normalizeHoursTypes(talent.hours_types),
    jobTypes: normalizeJobTypes(talent.job_types),
    wantAnnual: wantAnnual || (!wantAnnual && !wantHourly),
    wantHourly,
    payAnnualMin:
      pay.payAnnualMin ??
      (wantAnnual || (!wantAnnual && !wantHourly) ? DEFAULT_ANNUAL_PAY : null),
    payAnnualMax: pay.payAnnualMax,
    payHourlyMin: pay.payHourlyMin,
    payHourlyMax: pay.payHourlyMax,
  };
}

function LocationPayHoursEditor({
  talent,
  busy,
  onBusy,
  onError,
  onSaved,
}: {
  talent: AdminTalentRow;
  busy: boolean;
  onBusy: (next: boolean) => void;
  onError: (message: string | null) => void;
  onSaved: (patch: Partial<AdminTalentRow>) => void;
}) {
  const [form, setForm] = useState<LocationPayHoursForm>(() =>
    formFromTalent(talent)
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    setForm(formFromTalent(talent));
    setSaveMessage(null);
  }, [talent]);

  function toggleLocationMode(value: LocationModeValue) {
    setForm((prev) => {
      const next = prev.locationModes.includes(value)
        ? prev.locationModes.filter((mode) => mode !== value)
        : [...prev.locationModes, value];
      if (next.length === 0) return prev;
      return { ...prev, locationModes: normalizeLocationModes(next) };
    });
  }

  function toggleHoursType(value: HoursTypeValue) {
    setForm((prev) => {
      const next = prev.hoursTypes.includes(value)
        ? prev.hoursTypes.filter((item) => item !== value)
        : [...prev.hoursTypes, value];
      if (next.length === 0) return prev;
      return { ...prev, hoursTypes: normalizeHoursTypes(next) };
    });
  }

  function toggleJobType(value: JobTypeValue) {
    setForm((prev) => {
      const next = prev.jobTypes.includes(value)
        ? prev.jobTypes.filter((item) => item !== value)
        : [...prev.jobTypes, value];
      if (next.length === 0) return prev;
      return { ...prev, jobTypes: normalizeJobTypes(next) };
    });
  }

  async function onSave() {
    onBusy(true);
    onError(null);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/admin/talent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_location_pay_hours",
          talentId: talent.id,
          globalCity: form.globalCity.trim(),
          globalCountry: form.globalCountry.trim(),
          timezone: form.timezone,
          workHoursStart: form.workHoursStart,
          workHoursEnd: form.workHoursEnd,
          locationModes: form.locationModes,
          hoursTypes: form.hoursTypes,
          jobTypes: form.jobTypes,
          wantAnnual: form.wantAnnual,
          wantHourly: form.wantHourly,
          payAnnualMin: form.wantAnnual ? form.payAnnualMin : null,
          payAnnualMax: form.wantAnnual ? form.payAnnualMax : null,
          payHourlyMin: form.wantHourly ? form.payHourlyMin : null,
          payHourlyMax: form.wantHourly ? form.payHourlyMax : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Unable to save Location, Pay & Hours");
      }
      const saved = json.locationPayHours as
        | Partial<AdminTalentRow>
        | undefined;
      if (saved) {
        onSaved({
          global_city: saved.global_city ?? form.globalCity.trim(),
          global_country: saved.global_country ?? form.globalCountry.trim(),
          timezone: saved.timezone ?? form.timezone,
          timezone_offset:
            typeof saved.timezone_offset === "number"
              ? saved.timezone_offset
              : talent.timezone_offset,
          work_hours_start:
            saved.work_hours_start ?? `${form.workHoursStart}:00`.slice(0, 8),
          work_hours_end:
            saved.work_hours_end ?? `${form.workHoursEnd}:00`.slice(0, 8),
          location_modes: Array.isArray(saved.location_modes)
            ? saved.location_modes
            : form.locationModes,
          hours_types: Array.isArray(saved.hours_types)
            ? saved.hours_types
            : form.hoursTypes,
          job_types: Array.isArray(saved.job_types)
            ? saved.job_types
            : form.jobTypes,
          pay_annual_min:
            saved.pay_annual_min !== undefined
              ? saved.pay_annual_min
              : form.wantAnnual
                ? form.payAnnualMin
                : null,
          pay_annual_max:
            saved.pay_annual_max !== undefined
              ? saved.pay_annual_max
              : form.wantAnnual
                ? form.payAnnualMax
                : null,
          pay_hourly_min:
            saved.pay_hourly_min !== undefined
              ? saved.pay_hourly_min
              : form.wantHourly
                ? form.payHourlyMin
                : null,
          pay_hourly_max:
            saved.pay_hourly_max !== undefined
              ? saved.pay_hourly_max
              : form.wantHourly
                ? form.payHourlyMax
                : null,
          pay_type:
            saved.pay_type !== undefined
              ? saved.pay_type
              : form.wantHourly && !form.wantAnnual
                ? "hourly"
                : "annual",
          min_salary:
            saved.min_salary !== undefined ? saved.min_salary : talent.min_salary,
        });
      } else {
        // Demo mode: apply form values locally.
        onSaved({
          global_city: form.globalCity.trim(),
          global_country: form.globalCountry.trim(),
          timezone: form.timezone,
          work_hours_start: form.workHoursStart,
          work_hours_end: form.workHoursEnd,
          location_modes: form.locationModes,
          hours_types: form.hoursTypes,
          job_types: form.jobTypes,
          pay_annual_min: form.wantAnnual ? form.payAnnualMin : null,
          pay_annual_max: form.wantAnnual ? form.payAnnualMax : null,
          pay_hourly_min: form.wantHourly ? form.payHourlyMin : null,
          pay_hourly_max: form.wantHourly ? form.payHourlyMax : null,
        });
      }
      setSaveMessage("Saved Location, Pay & Hours.");
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : "Unable to save Location, Pay & Hours"
      );
    } finally {
      onBusy(false);
    }
  }

  const timezoneLabel = formatTimezoneDisplay(form.timezone);

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#5B616B]">
        Admin can update any Location, Pay &amp; Hours setting. All selected
        Onsite / Remote / Hybrid values are kept.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="admin-global-city">Closest city</Label>
          <Input
            id="admin-global-city"
            value={form.globalCity}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, globalCity: e.target.value }))
            }
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-global-country">Country</Label>
          <Input
            id="admin-global-country"
            value={form.globalCountry}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, globalCountry: e.target.value }))
            }
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label>Onsite / Remote / Hybrid</Label>
        <p className="text-xs text-[#5B616B]">Select all that apply.</p>
        <div className="grid grid-cols-3 gap-2">
          {LOCATION_MODES.map((mode) => {
            const selected = form.locationModes.includes(mode.value);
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
        <p className="text-xs text-[#5B616B]">
          Selected: {formatLocationPreference(form.locationModes)}
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="admin-timezone">Timezone</Label>
        <Select
          value={form.timezone}
          onValueChange={(value) => {
            if (!value) return;
            setForm((prev) => ({ ...prev, timezone: value }));
          }}
        >
          <SelectTrigger id="admin-timezone" className="w-full min-w-0">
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
      </div>

      <div className="grid gap-2">
        <Label>Working hours</Label>
        <p className="text-xs text-[#5B616B]">
          Choose any start and end hour. Times are in the talent&apos;s selected
          timezone ({timezoneLabel}). Overnight windows are allowed.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="admin-work-start">Start</Label>
            <Input
              id="admin-work-start"
              type="time"
              value={form.workHoursStart}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  workHoursStart: e.target.value,
                }))
              }
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="admin-work-end">End</Label>
            <Input
              id="admin-work-end"
              type="time"
              value={form.workHoursEnd}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, workHoursEnd: e.target.value }))
              }
            />
          </div>
        </div>
      </div>

      <div className="grid gap-2">
        <Label>Hours</Label>
        <div className="grid grid-cols-2 gap-2">
          {HOURS_TYPES.map((option) => {
            const selected = form.hoursTypes.includes(option.value);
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
      </div>

      <div className="grid gap-2">
        <Label>Job type</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {JOB_TYPES.map((option) => {
            const selected = form.jobTypes.includes(option.value);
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
      </div>

      <div className="grid gap-3 rounded-lg border border-[#2B5B84]/15 bg-[#F8F9FA] p-3">
        <div className="grid gap-1">
          <Label>Pay requirement</Label>
          <p className="text-xs text-[#5B616B]">
            Annual and/or hourly range used for matching.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={form.wantAnnual}
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                wantAnnual: !prev.wantAnnual,
                payAnnualMin:
                  !prev.wantAnnual && prev.payAnnualMin == null
                    ? DEFAULT_ANNUAL_PAY
                    : prev.wantAnnual
                      ? null
                      : prev.payAnnualMin,
                payAnnualMax: !prev.wantAnnual ? prev.payAnnualMax : null,
              }))
            }
            className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
              form.wantAnnual
                ? "border-[#2B5B84] bg-[#2B5B84] text-white"
                : "border-[#2B5B84]/20 bg-white text-[#2A2D34] hover:border-[#2B5B84]/50"
            }`}
          >
            Annual salary
          </button>
          <button
            type="button"
            aria-pressed={form.wantHourly}
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                wantHourly: !prev.wantHourly,
                payHourlyMin:
                  !prev.wantHourly && prev.payHourlyMin == null
                    ? DEFAULT_HOURLY_PAY
                    : prev.wantHourly
                      ? null
                      : prev.payHourlyMin,
                payHourlyMax: !prev.wantHourly ? prev.payHourlyMax : null,
              }))
            }
            className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
              form.wantHourly
                ? "border-[#2B5B84] bg-[#2B5B84] text-white"
                : "border-[#2B5B84]/20 bg-white text-[#2A2D34] hover:border-[#2B5B84]/50"
            }`}
          >
            Hourly rate
          </button>
        </div>
        {form.wantAnnual ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="admin-pay-annual-min">Annual min (USD)</Label>
              <Input
                id="admin-pay-annual-min"
                type="number"
                min={1}
                step={1000}
                value={form.payAnnualMin ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    payAnnualMin:
                      coerceOptionalPayAmount(e.target.value) ?? null,
                  }))
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-pay-annual-max">Annual max (optional)</Label>
              <Input
                id="admin-pay-annual-max"
                type="number"
                min={1}
                step={1000}
                value={form.payAnnualMax ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    payAnnualMax:
                      coerceOptionalPayAmount(e.target.value) ?? null,
                  }))
                }
              />
            </div>
          </div>
        ) : null}
        {form.wantHourly ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="admin-pay-hourly-min">Hourly min (USD)</Label>
              <Input
                id="admin-pay-hourly-min"
                type="number"
                min={1}
                step={1}
                value={form.payHourlyMin ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    payHourlyMin:
                      coerceOptionalPayAmount(e.target.value) ?? null,
                  }))
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-pay-hourly-max">Hourly max (optional)</Label>
              <Input
                id="admin-pay-hourly-max"
                type="number"
                min={1}
                step={1}
                value={form.payHourlyMax ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    payHourlyMax:
                      coerceOptionalPayAmount(e.target.value) ?? null,
                  }))
                }
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={busy}
          className="bg-[#2B5B84] text-white hover:bg-[#244e71]"
          onClick={() => void onSave()}
        >
          {busy ? "Saving…" : "Save Location, Pay & Hours"}
        </Button>
        {saveMessage ? (
          <p className="text-xs text-[#2B5B84]">{saveMessage}</p>
        ) : null}
      </div>
    </div>
  );
}

function AuditBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-[#2B5B84]/10 bg-[#F7F6F3] p-4">
      <p className="font-display text-[10px] font-semibold tracking-[0.2em] text-[#5B616B] uppercase">
        {title}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

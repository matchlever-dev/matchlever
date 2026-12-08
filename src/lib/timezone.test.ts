import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatTimezoneDisplay } from "@/lib/dashboard/talent";
import { TIMEZONE_OPTIONS } from "@/lib/onboarding/schema";
import {
  formatTimezoneCommonDisplay,
  formatUtcOffsetLabel,
} from "@/lib/timezone";

describe("formatUtcOffsetLabel", () => {
  it("formats whole hours with unicode minus", () => {
    assert.equal(formatUtcOffsetLabel(-480), "UTC−8");
    assert.equal(formatUtcOffsetLabel(60), "UTC+1");
    assert.equal(formatUtcOffsetLabel(0), "UTC+0");
  });

  it("formats half-hour offsets", () => {
    assert.equal(formatUtcOffsetLabel(330), "UTC+5:30");
  });
});

describe("formatTimezoneCommonDisplay", () => {
  it("maps America/Los_Angeles to Pacific Time / PT", () => {
    assert.equal(
      formatTimezoneCommonDisplay("America/Los_Angeles", -480),
      "Pacific Time / PT (UTC−8)"
    );
  });

  it("includes city context when curated", () => {
    assert.equal(
      formatTimezoneCommonDisplay("Asia/Tokyo", 540),
      "Japan Standard Time / JST (Tokyo, UTC+9)"
    );
    assert.equal(
      formatTimezoneCommonDisplay("Europe/London", 0),
      "Greenwich Mean Time / GMT (London, UTC+0)"
    );
  });

  it("does not expose raw IANA for known zones", () => {
    const label = formatTimezoneCommonDisplay("America/Chicago", -360);
    assert.ok(label);
    assert.equal(label.includes("America/"), false);
    assert.match(label!, /Central Time \/ CT/);
  });
});

describe("formatTimezoneDisplay", () => {
  it("leads with common names across preference zones", () => {
    for (const tz of TIMEZONE_OPTIONS) {
      const label = formatTimezoneDisplay(tz.value, tz.offsetMinutes);
      assert.equal(label, tz.label);
      assert.equal(label.includes("/"), true);
      // Prefer common names over raw region/city IANA paths.
      assert.equal(label.includes("America/"), false);
      assert.equal(label.includes("Europe/"), false);
      assert.equal(label.includes("Asia/"), false);
      assert.equal(label.includes("Australia/"), false);
      assert.equal(label.includes("Pacific/"), false);
      assert.match(label, / \/ .+ \(/);
    }
  });

  it("returns TBD when neither timezone nor offset is known", () => {
    assert.equal(formatTimezoneDisplay(undefined, null), "Timezone TBD");
    assert.equal(formatTimezoneDisplay(null, null), "Timezone TBD");
  });

  it("resolves legacy offset-only rows via preference list", () => {
    assert.match(formatTimezoneDisplay(null, -480), /Pacific Time \/ PT/);
    assert.match(formatTimezoneDisplay(null, -300), /Eastern Time \/ ET/);
  });
});

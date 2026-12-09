import test from "node:test";
import assert from "node:assert/strict";
import {
  auditCvForMercor,
  buildMercorMasterCvMarkdown,
  classifyApplyCompatibility,
} from "./mercorEngine";
import { INITIAL_WORKSPACE_STATE } from "./seedData";

test("classifyApplyCompatibility marks board directories and AI portals as manual instead of auto-apply", () => {
  const dirCheck = classifyApplyCompatibility(
    "https://www.arbeitnow.com/visa-sponsorship-jobs",
  );
  assert.equal(dirCheck.autoApplySupported, false);
  assert.equal(dirCheck.mode, "Manual Portal / Email");

  const mercorCheck = classifyApplyCompatibility(
    "https://work.mercor.com/explore",
    "AI Platform",
  );
  assert.equal(mercorCheck.autoApplySupported, false);
  assert.equal(mercorCheck.mode, "Manual Portal / Email");

  const bareLever = classifyApplyCompatibility(
    "https://jobs.lever.co/",
    "Lever",
  );
  assert.equal(bareLever.autoApplySupported, false);
  assert.equal(bareLever.mode, "Manual Portal / Email");

  const ghCheck = classifyApplyCompatibility(
    "https://boards.greenhouse.io/acme/jobs/12345",
    "Greenhouse",
  );
  assert.equal(ghCheck.autoApplySupported, true);
  assert.equal(ghCheck.mode, "Direct ATS Form");
});

test("auditCvForMercor flags unquantified bullets and extracts testable technical claims", () => {
  const fullstackCv = INITIAL_WORKSPACE_STATE.cvs[0];
  const audit = auditCvForMercor(fullstackCv, INITIAL_WORKSPACE_STATE.profile);

  assert.ok(audit.readinessScore >= 50 && audit.readinessScore <= 96);
  assert.ok(
    audit.vagueBullets.length > 0,
    "Expected unquantified seed bullets to be flagged",
  );
  assert.ok(
    audit.testableClaims.some((c) => /locking/i.test(c.claim)),
    "Expected row-level locking claim to be extracted for defense prep",
  );
  assert.ok(
    audit.goldenRulesReminders.some((r) => /ONE Mercor account/i.test(r)),
    "Expected duplicate-account rule reminder",
  );
});

test("buildMercorMasterCvMarkdown preserves real user metrics without inventing fake ones", () => {
  const md = buildMercorMasterCvMarkdown(
    INITIAL_WORKSPACE_STATE.profile,
    INITIAL_WORKSPACE_STATE.cvs[0],
    {
      accreditScale: "450+ registered attendees across 3 live events",
      gmindImpact: "12+ reusable React/TypeScript dashboard views",
      quickTrendsScale: "",
      teamLeadSize: "6 accreditation staff",
    },
  );

  assert.match(md, /450\+ registered attendees across 3 live events/);
  assert.match(md, /12\+ reusable React\/TypeScript dashboard views/);
  assert.match(md, /Coordinated 6 accreditation staff/);
  assert.match(md, /Subject Expertise:/);
  // Empty metric should fall back cleanly without placeholder numbers
  assert.doesNotMatch(md, /undefined|\[INSERT/);
});

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  ShieldCheck,
  Wand2,
} from "lucide-react";
import {
  auditCvForMercor,
  buildMercorMasterCvMarkdown,
  buildMercorPromptPackText,
  MercorGuideMetricsInput,
} from "../lib/mercorEngine";
import { CandidateProfile, CVVariant } from "../types";

interface MercorGuideStudioProps {
  profile: CandidateProfile;
  cv: CVVariant;
}

type MercorPromptMode =
  | "prompt1"
  | "prompt2"
  | "prompt3"
  | "prompt4"
  | "prompt5"
  | "prompt6";

const PROMPT_OPTIONS: Array<{
  id: MercorPromptMode;
  label: string;
  hint: string;
}> = [
  {
    id: "prompt1",
    label: "Prompt 1: General Improvement",
    hint: "Top areas, 4-sentence summary & grouped skills",
  },
  {
    id: "prompt2",
    label: "Prompt 2: Match Role / Dawn",
    hint: "Compare CV honestly to a specific Mercor role",
  },
  {
    id: "prompt3",
    label: "Prompt 3: Bullets -> Proof",
    hint: "Convert vague duties to Action + Tool + Result",
  },
  {
    id: "prompt4",
    label: "Prompt 4: Add Skill Check",
    hint: "Check if you can honestly list a skill",
  },
  {
    id: "prompt5",
    label: "Prompt 5: Honesty Check",
    hint: "List every claim Mercor can test + tough questions",
  },
  {
    id: "prompt6",
    label: "Prompt 6: Format Check",
    hint: "Check single-column, headings & date issues",
  },
];

export function MercorGuideStudio({ profile, cv }: MercorGuideStudioProps) {
  const [metrics, setMetrics] = useState<MercorGuideMetricsInput>({
    accreditScale: "",
    gmindImpact: "",
    quickTrendsScale: "",
    teamLeadSize: "",
  });
  const [roleDescription, setRoleDescription] = useState(
    "Project Dawn / Generalist Software Engineer & Code Evaluation — React, TypeScript, Node.js, SQL debugging, writing clean unit tests, evaluating code quality, and explaining technical reasoning clearly.",
  );
  const [skillToCheck, setSkillToCheck] = useState(
    "PostgreSQL / Automated Testing",
  );
  const [promptMode, setPromptMode] = useState<MercorPromptMode>("prompt1");
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [copiedCv, setCopiedCv] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const audit = useMemo(() => auditCvForMercor(cv, profile), [cv, profile]);
  const cleanCvMarkdown = useMemo(
    () => buildMercorMasterCvMarkdown(profile, cv, metrics),
    [profile, cv, metrics],
  );

  const promptPack = useMemo(
    () => buildMercorPromptPackText(cleanCvMarkdown, roleDescription),
    [cleanCvMarkdown, roleDescription],
  );

  const handleRunGuidePrompt = async () => {
    setLoadingAi(true);
    setAiError(null);
    try {
      const extraContext = [
        metrics.accreditScale && `Accredit scale: ${metrics.accreditScale}`,
        metrics.gmindImpact && `GMIND AI impact: ${metrics.gmindImpact}`,
        metrics.quickTrendsScale &&
          `Quick Trends scale: ${metrics.quickTrendsScale}`,
        metrics.teamLeadSize && `Staff supervised: ${metrics.teamLeadSize}`,
      ]
        .filter(Boolean)
        .join("; ");

      const res = await fetch("/api/ai/mercor-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptMode,
          cvText: cleanCvMarkdown,
          roleDescription,
          skillToCheck,
          extraContext,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || "Could not run Mercor Guide prompt.");
      setAiOutput(data.output);
    } catch (err: any) {
      setAiError(err?.message || "Mercor Guide AI unavailable right now.");
    } finally {
      setLoadingAi(false);
    }
  };

  const handleCopyCv = async () => {
    await navigator.clipboard.writeText(cleanCvMarkdown);
    setCopiedCv(true);
    setTimeout(() => setCopiedCv(false), 1800);
  };

  const handleCopyRawPrompt = async () => {
    const key = promptMode === "prompt4" ? "prompt2" : promptMode;
    const rawText = promptPack[key] || promptPack.prompt1;
    await navigator.clipboard.writeText(rawText);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const handleDownloadPrintableHtml = () => {
    const escaped = cleanCvMarkdown
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${profile.fullName} — Mercor Clean CV</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; max-width: 780px; margin: 36px auto; padding: 0 24px; line-height: 1.48; font-size: 13.5px; }
  pre { white-space: pre-wrap; font-family: inherit; margin: 0; }
  .hint { background: #eff6ff; border: 1px solid #bfdbfe; padding: 10px 14px; border-radius: 6px; margin-bottom: 18px; font-size: 12px; color: #1e3a8a; }
  @media print { .hint { display: none; } body { margin: 16px auto; } }
</style>
</head>
<body>
<div class="hint"><strong>Mercor Checklist Tip:</strong> Press <strong>Ctrl + P</strong> in Chrome and pick <strong>Save as PDF</strong> to export this single-column resume (no photos, tables, or skill bars).</div>
<pre>${escaped}</pre>
</body>
</html>`;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${profile.fullName.toLowerCase().replace(/\s+/g, "-")}-mercor-cv.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Diagnostic & Golden Rules */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 xl:col-span-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Mercor CV Ready-Check ({cv.name})
              </h2>
              <p className="text-xs text-slate-500">
                Automated check built directly from your uploaded Mercor CV
                Guide
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Readiness</span>
              <p
                data-testid="mercor-readiness-score"
                className={`font-mono text-2xl font-semibold tabular-nums ${
                  audit.readinessScore >= 80
                    ? "text-emerald-700"
                    : audit.readinessScore >= 65
                      ? "text-amber-700"
                      : "text-rose-700"
                }`}
              >
                {audit.readinessScore}%
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Detected Core Subject Areas
            </p>
            <p className="mt-1 text-xs font-medium text-slate-800">
              {audit.subjectAreas.join(" · ")}
            </p>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {audit.formattingChecks.map((check) => (
              <div
                key={check.label}
                className="py-2.5 flex items-start gap-2.5"
              >
                {check.passed ? (
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="h-4 w-4 text-amber-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <p className="text-xs font-medium text-slate-900">
                    {check.label}
                  </p>
                  <p className="text-xs text-slate-500">{check.detail}</p>
                </div>
              </div>
            ))}
          </div>

          {audit.vagueBullets.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-amber-900">
                Bullets Missing Proof / Real Numbers (
                {audit.vagueBullets.length} detected)
              </p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-amber-900/90">
                {audit.vagueBullets.slice(0, 3).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Golden Rules + Step 1 Real Facts Inputs */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 xl:col-span-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Step 1: Add Your Real Numbers (Zero Invention)
            </h2>
          </div>

          <ul className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
            {audit.goldenRulesReminders.map((rule, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="font-mono font-semibold text-slate-500">
                  {i + 1}.
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="metric-accredit"
                className="block text-xs font-medium text-slate-700"
              >
                Accredit Interactive Scale (Real Estimate)
              </label>
              <input
                id="metric-accredit"
                type="text"
                value={metrics.accreditScale}
                onChange={(e) =>
                  setMetrics((p) => ({ ...p, accreditScale: e.target.value }))
                }
                placeholder="e.g. 500+ attendees across 3 events"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="metric-staff"
                className="block text-xs font-medium text-slate-700"
              >
                Onsite Team Size Supervised
              </label>
              <input
                id="metric-staff"
                type="text"
                value={metrics.teamLeadSize}
                onChange={(e) =>
                  setMetrics((p) => ({ ...p, teamLeadSize: e.target.value }))
                }
                placeholder="e.g. 6 accreditation staff"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="metric-gmind"
                className="block text-xs font-medium text-slate-700"
              >
                GMIND AI Output (Real Components / APIs)
              </label>
              <input
                id="metric-gmind"
                type="text"
                value={metrics.gmindImpact}
                onChange={(e) =>
                  setMetrics((p) => ({ ...p, gmindImpact: e.target.value }))
                }
                placeholder="e.g. 12+ reusable UI modules & billing APIs"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="metric-quicktrends"
                className="block text-xs font-medium text-slate-700"
              >
                Quick Trends Data / Endpoints
              </label>
              <input
                id="metric-quicktrends"
                type="text"
                value={metrics.quickTrendsScale}
                onChange={(e) =>
                  setMetrics((p) => ({
                    ...p,
                    quickTrendsScale: e.target.value,
                  }))
                }
                placeholder="e.g. 30+ NBA team scoring logs via REST API"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadPrintableHtml}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Printable Clean CV (Save as PDF)
            </button>
            <button
              type="button"
              onClick={handleCopyCv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              {copiedCv ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedCv ? "Copied CV Text" : "Copy Clean CV Text"}
            </button>
          </div>
        </section>
      </div>

      {/* Step 2: Interactive Prompt Runner + Step 3 Prompt 5 Defense Claims */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 xl:col-span-7">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Step 2: Run the 6 Mercor CV Guide Prompts
            </h2>
            <p className="text-xs text-slate-500">
              Run directly with Gemini or copy the pre-filled prompt into Claude
              / ChatGPT.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PROMPT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPromptMode(opt.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  promptMode === opt.id
                    ? "border-blue-600 bg-blue-50 text-blue-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <p className="text-xs font-semibold">{opt.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                  {opt.hint}
                </p>
              </button>
            ))}
          </div>

          {(promptMode === "prompt2" || promptMode === "prompt4") && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="mercor-role-desc"
                  className="block text-xs font-medium text-slate-700"
                >
                  Mercor Role / Project Description (e.g. Project Dawn or
                  Explore Listing)
                </label>
                <textarea
                  id="mercor-role-desc"
                  rows={2}
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              {promptMode === "prompt4" && (
                <div className="sm:col-span-2">
                  <label
                    htmlFor="mercor-skill-check"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Skill / Tool You Want Checked Honestly
                  </label>
                  <input
                    id="mercor-skill-check"
                    type="text"
                    value={skillToCheck}
                    onChange={(e) => setSkillToCheck(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRunGuidePrompt}
              disabled={loadingAi}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              {loadingAi
                ? "Running Mercor Reviewer..."
                : "Run Selected Prompt with Gemini"}
            </button>

            <button
              type="button"
              onClick={handleCopyRawPrompt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedPrompt ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedPrompt ? "Copied Exact Prompt" : "Copy Guide Prompt"}
            </button>
          </div>

          {aiError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              {aiError}
            </div>
          )}

          {aiOutput && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-700 mb-1.5">
                Mercor Reviewer Output
              </p>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800">
                {aiOutput}
              </pre>
            </div>
          )}
        </section>

        {/* Testable Claims & Clean CV Preview */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 xl:col-span-5">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Claims Mercor Can Grill You On Tonight
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Be ready to answer these out loud without notes before uploading
            your CV:
          </p>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
            {audit.testableClaims.map((item) => (
              <div key={item.claim} className="py-2.5 space-y-1">
                <p className="text-xs font-semibold text-slate-900">
                  {item.claim}
                </p>
                <p className="text-xs text-slate-600">{item.likelyQuestion}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs font-semibold text-slate-700 mb-1.5">
              Single-Column Mercor CV Preview
            </p>
            <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-[11px] leading-relaxed text-slate-700">
              {cleanCvMarkdown}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}

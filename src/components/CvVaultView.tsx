import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Plus, Trash2, Wand2 } from "lucide-react";
import { analyzeJobMatch } from "../lib/atsEngine";
import { CandidateProfile, CVVariant, RoleTrack } from "../types";
import { MercorGuideStudio } from "./MercorGuideStudio";

export interface TailorDraftTarget {
  jobTitle: string;
  company: string;
  jobDescription: string;
  cvId?: string;
}

interface CvVaultViewProps {
  profile: CandidateProfile;
  cvs: CVVariant[];
  initialDraft?: TailorDraftTarget | null;
  onSaveCv: (cv: CVVariant) => void;
  onCreateCv: (cv: CVVariant) => void;
  onDeleteCv: (id: string) => void;
  onSaveTailoredCoverLetter?: (
    jobTitle: string,
    company: string,
    coverLetter: string,
  ) => void;
}

interface AiTailorOutput {
  tailoredHeadline: string;
  tailoredSummary: string;
  tailoredBullets: string[];
  coverLetter: string;
  priorityKeywords: string[];
  fitAssessment: string;
}

export function CvVaultView({
  profile,
  cvs,
  initialDraft,
  onSaveCv,
  onCreateCv,
  onDeleteCv,
}: CvVaultViewProps) {
  const [studioMode, setStudioMode] = useState<"ats-editor" | "mercor-guide">(
    "ats-editor",
  );
  const [selectedId, setSelectedId] = useState<string>(
    initialDraft?.cvId || cvs[0]?.id || "",
  );
  const selectedCv = useMemo(
    () => cvs.find((c) => c.id === selectedId) ?? cvs[0],
    [cvs, selectedId],
  );

  const [name, setName] = useState(selectedCv?.name ?? "");
  const [track, setTrack] = useState<RoleTrack>(
    selectedCv?.track ?? "Full-Stack",
  );
  const [headline, setHeadline] = useState(selectedCv?.headline ?? "");
  const [summary, setSummary] = useState(selectedCv?.summary ?? "");
  const [skillsText, setSkillsText] = useState(
    (selectedCv?.skills ?? []).join(", "),
  );
  const [experience, setExperience] = useState(selectedCv?.experience ?? "");
  const [projects, setProjects] = useState(selectedCv?.projects ?? "");
  const [savedNotice, setSavedNotice] = useState(false);

  // Optimizer / Tailor state
  const [targetTitle, setTargetTitle] = useState(
    initialDraft?.jobTitle || "Full-Stack Software Engineer",
  );
  const [targetCompany, setTargetCompany] = useState(
    initialDraft?.company || "Remote SaaS Startup",
  );
  const [jobDescription, setJobDescription] = useState(
    initialDraft?.jobDescription ||
      "We are hiring a Mid-Level Full-Stack Engineer experienced in React, TypeScript, Next.js, Node.js, PostgreSQL, REST APIs, Docker, CI/CD, and automated Playwright or Jest testing to work async across EMEA timezones.",
  );

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiTailorOutput | null>(null);
  const [copiedLetter, setCopiedLetter] = useState(false);

  useEffect(() => {
    if (initialDraft) {
      setTargetTitle(initialDraft.jobTitle);
      setTargetCompany(initialDraft.company);
      setJobDescription(initialDraft.jobDescription);
      if (initialDraft.cvId) setSelectedId(initialDraft.cvId);
    }
  }, [initialDraft]);

  useEffect(() => {
    if (!selectedCv) return;
    setName(selectedCv.name);
    setTrack(selectedCv.track);
    setHeadline(selectedCv.headline);
    setSummary(selectedCv.summary);
    setSkillsText(selectedCv.skills.join(", "));
    setExperience(selectedCv.experience);
    setProjects(selectedCv.projects);
  }, [selectedCv]);

  const parsedSkills = useMemo(
    () =>
      skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [skillsText],
  );

  const keywordAnalysis = useMemo(() => {
    const cvBlob = `${headline}\n${summary}\n${experience}\n${projects}`;
    return analyzeJobMatch(cvBlob, parsedSkills, jobDescription);
  }, [headline, summary, experience, projects, parsedSkills, jobDescription]);

  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCv || !name.trim()) return;
    onSaveCv({
      ...selectedCv,
      name: name.trim(),
      track,
      headline: headline.trim(),
      summary: summary.trim(),
      skills: parsedSkills,
      experience: experience.trim(),
      projects: projects.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleAddVariant = () => {
    const id = `cv-${Date.now()}`;
    const next: CVVariant = {
      id,
      name: "New Role CV Variant",
      track: "Full-Stack",
      headline: "Software Engineer — React, TypeScript & Node.js",
      summary:
        summary || "Remote software engineer building reliable web apps.",
      skills:
        parsedSkills.length > 0
          ? parsedSkills
          : ["React", "TypeScript", "Node.js"],
      experience:
        experience ||
        "• Shipped full-stack web features in distributed remote teams.",
      projects:
        projects || "• Personal portfolio and open-source developer tools.",
      updatedAt: new Date().toISOString().slice(0, 10),
      targetPlatforms: ["Remotive", "Arbeitnow", "Himalayas"],
    };
    onCreateCv(next);
    setSelectedId(id);
  };

  const handleRunAiTailor = async () => {
    if (!jobDescription.trim()) {
      setAiError("Paste a job description first.");
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/tailor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cv: {
            name,
            track,
            headline,
            summary,
            skills: parsedSkills,
            experience,
            projects,
          },
          profile,
          jobTitle: targetTitle,
          company: targetCompany,
          jobDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "AI tailoring failed.");
      }
      setAiResult(data.result);
    } catch (err: any) {
      setAiError(err.message || "Unable to run AI tailoring.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadPack = () => {
    const tailoredText = aiResult
      ? `# ${profile.fullName}\n${profile.location} · ${profile.email}\n${profile.githubUrl} · ${profile.linkedinUrl}\n\n## ${aiResult.tailoredHeadline}\n${aiResult.tailoredSummary}\n\n### Core Skills\n${parsedSkills.concat(aiResult.priorityKeywords).join(", ")}\n\n### Tailored Experience Highlights\n${aiResult.tailoredBullets.map((b) => `- ${b}`).join("\n")}\n\n${experience}\n\n### Projects\n${projects}\n\n---\n\n# Cover Letter — ${targetTitle} @ ${targetCompany}\n\n${aiResult.coverLetter}\n`
      : `# ${profile.fullName}\n${profile.location} · ${profile.email}\n\n## ${headline}\n${summary}\n\n### Skills\n${parsedSkills.join(", ")}\n\n### Experience\n${experience}\n\n### Projects\n${projects}\n`;

    const blob = new Blob([tailoredText], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${targetCompany.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-cv-pack.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCoverLetter = async () => {
    const text = aiResult?.coverLetter;
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedLetter(true);
    setTimeout(() => setCopiedLetter(false), 1800);
  };

  const handleInsertMissingKeywords = () => {
    if (keywordAnalysis.missingKeywords.length === 0) return;
    const merged = Array.from(
      new Set([...parsedSkills, ...keywordAnalysis.missingKeywords]),
    );
    setSkillsText(merged.join(", "));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Multi-Role CV Library · Deterministic ATS Scorer + Gemini Deep
            Tailoring
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Multi-CV Vault & Resume Keyword Optimizer
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setStudioMode("ats-editor")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                studioMode === "ats-editor"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              ATS Tailor &amp; Editor
            </button>
            <button
              type="button"
              onClick={() => setStudioMode("mercor-guide")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                studioMode === "mercor-guide"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Mercor CV Guide Studio
            </button>
          </div>

          <button
            type="button"
            onClick={handleAddVariant}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Role CV
          </button>
        </div>
      </div>

      {/* CV Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {cvs.map((cv) => (
          <button
            key={cv.id}
            type="button"
            onClick={() => setSelectedId(cv.id)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              cv.id === selectedCv?.id
                ? "border-blue-600 bg-blue-50 text-blue-800"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {cv.name} ({cv.track})
          </button>
        ))}
      </div>

      {studioMode === "mercor-guide" && selectedCv ? (
        <MercorGuideStudio profile={profile} cv={selectedCv} />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Active CV Editor */}
          <form
            onSubmit={handleSaveChanges}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 xl:col-span-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Master CV Editor
              </h2>
              {cvs.length > 1 && selectedCv && (
                <button
                  type="button"
                  onClick={() => onDeleteCv(selectedCv.id)}
                  aria-label={`Delete ${selectedCv.name}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete Variant
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cv-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  CV Variant Name
                </label>
                <input
                  id="cv-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cv-track"
                  className="block text-xs font-medium text-slate-700"
                >
                  Target Role Track
                </label>
                <select
                  id="cv-track"
                  value={track}
                  onChange={(e) => setTrack(e.target.value as RoleTrack)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Frontend">Frontend</option>
                  <option value="Backend">Backend</option>
                  <option value="Full-Stack">Full-Stack</option>
                  <option value="AI Training">AI Training</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="cv-headline"
                className="block text-xs font-medium text-slate-700"
              >
                CV Headline
              </label>
              <input
                id="cv-headline"
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cv-summary"
                className="block text-xs font-medium text-slate-700"
              >
                Professional Summary
              </label>
              <textarea
                id="cv-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cv-skills"
                className="block text-xs font-medium text-slate-700"
              >
                Skills (comma-separated for ATS matching)
              </label>
              <input
                id="cv-skills"
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cv-exp"
                className="block text-xs font-medium text-slate-700"
              >
                Experience Bullets
              </label>
              <textarea
                id="cv-exp"
                rows={5}
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cv-projects"
                className="block text-xs font-medium text-slate-700"
              >
                Key Projects
              </label>
              <textarea
                id="cv-projects"
                rows={2}
                value={projects}
                onChange={(e) => setProjects(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500">
                {savedNotice
                  ? "Saved to workspace."
                  : `Last updated: ${selectedCv?.updatedAt}`}
              </span>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Save CV Variant
              </button>
            </div>
          </form>

          {/* Right: ATS Keyword Optimizer & Cover Letter Tailor */}
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 xl:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  ATS Keyword Optimizer & Cover Letter Generator
                </h2>
                <p className="text-xs text-slate-500">
                  Instant offline keyword gap check + AI deep CV & cover letter
                  tailoring
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500">ATS Match</span>
                <p
                  data-testid="ats-match-score"
                  className={`font-mono text-2xl font-semibold tabular-nums ${
                    keywordAnalysis.score >= 75
                      ? "text-emerald-700"
                      : keywordAnalysis.score >= 55
                        ? "text-amber-700"
                        : "text-rose-700"
                  }`}
                >
                  {keywordAnalysis.score}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="target-title"
                  className="block text-xs font-medium text-slate-700"
                >
                  Target Job Title
                </label>
                <input
                  id="target-title"
                  type="text"
                  value={targetTitle}
                  onChange={(e) => setTargetTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="target-company"
                  className="block text-xs font-medium text-slate-700"
                >
                  Target Company
                </label>
                <input
                  id="target-company"
                  type="text"
                  value={targetCompany}
                  onChange={(e) => setTargetCompany(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="jd-input"
                className="block text-xs font-medium text-slate-700"
              >
                Paste Target Job Description
              </label>
              <textarea
                id="jd-input"
                rows={5}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the full job description here..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Deterministic Keyword Analysis Output */}
            <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Detected Role:{" "}
                  <strong className="text-slate-800">
                    {keywordAnalysis.detectedTrack}
                  </strong>{" "}
                  ·{" "}
                  <strong className="text-slate-800">
                    {keywordAnalysis.detectedSeniority}
                  </strong>
                </span>
                {keywordAnalysis.missingKeywords.length > 0 && (
                  <button
                    type="button"
                    onClick={handleInsertMissingKeywords}
                    className="font-medium text-blue-600 hover:text-blue-700"
                  >
                    + Add missing keywords to CV draft
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-emerald-700">
                    Matched Keywords ({keywordAnalysis.matchedKeywords.length})
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {keywordAnalysis.matchedKeywords.length > 0
                      ? keywordAnalysis.matchedKeywords.join(" · ")
                      : "None detected yet"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-amber-700">
                    Missing Keywords ({keywordAnalysis.missingKeywords.length})
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {keywordAnalysis.missingKeywords.length > 0
                      ? keywordAnalysis.missingKeywords.join(" · ")
                      : "All detected JD keywords covered"}
                  </p>
                </div>
              </div>

              <ul className="list-disc space-y-1 pl-4 text-xs text-slate-600">
                {keywordAnalysis.suggestions.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleRunAiTailor}
                disabled={aiLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Wand2 className="h-4 w-4" aria-hidden="true" />
                {aiLoading
                  ? "Tailoring with Gemini Thinking..."
                  : "Tailor CV & Write Cover Letter"}
              </button>

              <button
                type="button"
                onClick={handleDownloadPack}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export .md Pack
              </button>
            </div>

            {aiError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                {aiError}
              </div>
            )}

            {aiResult && (
              <div className="space-y-4 border-t border-slate-200 pt-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Tailored Summary
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-800">
                    {aiResult.tailoredSummary}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Tailored Impact Bullets
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-slate-800">
                    {aiResult.tailoredBullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-slate-500">
                      Tailored Cover Letter
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyCoverLetter}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      {copiedLetter ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedLetter ? "Copied" : "Copy Letter"}
                    </button>
                  </div>
                  <pre className="mt-1.5 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-sans text-sm leading-relaxed text-slate-800">
                    {aiResult.coverLetter}
                  </pre>
                </div>

                <p className="text-xs text-slate-600">
                  <strong className="text-slate-800">
                    Candidate Fit Note:
                  </strong>{" "}
                  {aiResult.fitAssessment}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

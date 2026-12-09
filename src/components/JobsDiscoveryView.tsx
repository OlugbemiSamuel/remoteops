import { useMemo, useState } from "react";
import {
  BellRing,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Wand2,
} from "lucide-react";
import { analyzeJobMatch, filterJobs } from "../lib/atsEngine";
import { classifyApplyCompatibility } from "../lib/mercorEngine";
import { SAFE_GLOBAL_JOB_BOARDS } from "../lib/seedData";
import {
  CVVariant,
  RegionCategory,
  RemoteJob,
  RoleTrack,
  SeniorityLevel,
} from "../types";

interface JobsDiscoveryViewProps {
  jobs: RemoteJob[];
  cvs: CVVariant[];
  loading: boolean;
  error: string | null;
  sourcesOk: string[];
  sourceMode: string;
  trackedUrls: Set<string>;
  onRefresh: () => void;
  onNotifyMatches: () => Promise<string>;
  onQueueJob: (job: RemoteJob, cv: CVVariant, atsScore: number) => void;
  onTailorJob: (job: RemoteJob, cv: CVVariant) => void;
}

const TRACK_TABS: Array<RoleTrack | "All"> = [
  "All",
  "Full-Stack",
  "Frontend",
  "Backend",
  "AI Training",
];
const REGION_OPTIONS: Array<RegionCategory | "All"> = [
  "All",
  "Global Remote",
  "Europe & Visa Relocation",
  "UK / US Remote",
  "Nigeria & Africa",
];

export function JobsDiscoveryView({
  jobs,
  cvs,
  loading,
  error,
  sourcesOk,
  sourceMode,
  trackedUrls,
  onRefresh,
  onNotifyMatches,
  onQueueJob,
  onTailorJob,
}: JobsDiscoveryViewProps) {
  const [search, setSearch] = useState("");
  const [track, setTrack] = useState<RoleTrack | "All">("All");
  const [seniority, setSeniority] = useState<SeniorityLevel | "All">("All");
  const [region, setRegion] = useState<RegionCategory | "All">("All");
  const [lagosOnly, setLagosOnly] = useState(true);
  const [visaOnly, setVisaOnly] = useState(false);
  const [selectedCvId, setSelectedCvId] = useState(cvs[0]?.id ?? "");
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);
  const [alertLoading, setAlertLoading] = useState(false);

  const activeCv = useMemo(
    () => cvs.find((c) => c.id === selectedCvId) ?? cvs[0],
    [cvs, selectedCvId],
  );

  const filtered = useMemo(
    () =>
      filterJobs(jobs, {
        search,
        track,
        seniority,
        lagosOnly,
        region,
        visaOnly,
      }),
    [jobs, search, track, seniority, lagosOnly, region, visaOnly],
  );

  const scoredJobs = useMemo(() => {
    return filtered.map((job) => {
      const matchingCv =
        track === "All"
          ? (cvs.find((c) => c.track === job.track) ?? activeCv)
          : activeCv;
      const cvText = matchingCv
        ? `${matchingCv.headline}\n${matchingCv.summary}\n${matchingCv.experience}\n${matchingCv.projects}`
        : "";
      const match = analyzeJobMatch(
        cvText,
        matchingCv?.skills ?? [],
        `${job.title} ${job.description} ${job.tags.join(" ")}`,
      );
      return { job, matchingCv, score: match.score };
    });
  }, [filtered, cvs, activeCv, track]);

  const handleAlertNow = async () => {
    setAlertLoading(true);
    setAlertFeedback(null);
    try {
      const msg = await onNotifyMatches();
      setAlertFeedback(msg);
    } catch (err: any) {
      setAlertFeedback(err?.message || "Unable to send alert.");
    } finally {
      setAlertLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Free Public Remote & Visa Feeds ·{" "}
            {sourcesOk.length > 0
              ? `Live: ${sourcesOk.join(", ")}`
              : `Mode: ${sourceMode}`}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Global, Nigeria & Relocation Job Discovery
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Aggregated at $0 from Remotive, Arbeitnow (EU/Germany Visa),
            Himalayas, Jobicy, RemoteOK, WeWorkRemotely, and Mercor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleAlertNow}
            disabled={alertLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            <BellRing className="h-4 w-4" aria-hidden="true" />
            {alertLoading ? "Scanning..." : "Push Match Alert"}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {loading ? "Syncing Feeds..." : "Sync Live Feeds"}
          </button>
        </div>
      </div>

      {alertFeedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          {alertFeedback}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Live feed notice: {error}
        </div>
      )}

      {/* Filter & Scoring Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
            {TRACK_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTrack(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  track === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 whitespace-nowrap">
              <input
                type="checkbox"
                checked={lagosOnly}
                onChange={(e) => setLagosOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              Lagos / Worldwide Friendly
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 whitespace-nowrap">
              <input
                type="checkbox"
                checked={visaOnly}
                onChange={(e) => setVisaOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              Visa Sponsorship / Relocation
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="relative flex flex-1 min-w-52 items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search React, Node, SQL, Germany, UK..."
              aria-label="Search remote jobs"
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </label>

          <select
            aria-label="Filter by region"
            value={region}
            onChange={(e) =>
              setRegion(e.target.value as RegionCategory | "All")
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            {REGION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === "All" ? "All Regions (Global / EU / UK / NG)" : opt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by seniority"
            value={seniority}
            onChange={(e) =>
              setSeniority(e.target.value as SeniorityLevel | "All")
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">Junior & Mid-Level</option>
            <option value="Junior">Junior Only</option>
            <option value="Mid-Level">Mid-Level Only</option>
          </select>

          <select
            aria-label="Active CV used for scoring"
            value={selectedCvId}
            onChange={(e) => setSelectedCvId(e.target.value)}
            className="max-w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            {cvs.map((cv) => (
              <option key={cv.id} value={cv.id}>
                Score vs: {cv.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Safe LinkedIn, Nigeria & Relocation Job Boards Directory */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Nigeria Boards, Safe LinkedIn Searches & Visa Relocation Portals
          </h2>
          <span className="text-xs text-slate-500">
            Zero-ban public links · Convert LinkedIn search URLs to RSS via
            rss.app for instant alerts
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {SAFE_GLOBAL_JOB_BOARDS.map((board) => (
            <a
              key={board.name}
              href={board.url}
              target="_blank"
              rel="noreferrer"
              className="group rounded-lg border border-slate-200 p-3.5 transition-colors hover:border-blue-300 hover:bg-slate-50"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                  {board.name}
                </p>
                <ExternalLink
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1 text-xs text-slate-500">{board.region}</p>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                {board.note}
              </p>
            </a>
          ))}
        </div>
      </section>

      {/* Loading Skeleton */}
      {loading && jobs.length === 0 && (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      )}

      {/* Empty Filter State */}
      {!loading && scoredJobs.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">
            No jobs matched your active filters.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try resetting Region, Visa Sponsorship, or switching the role track
            back to All.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setTrack("All");
              setSeniority("All");
              setRegion("All");
              setLagosOnly(false);
              setVisaOnly(false);
            }}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Results List */}
      <div className="space-y-3" data-testid="jobs-list">
        {scoredJobs.map(({ job, matchingCv, score }) => {
          const isQueued =
            trackedUrls.has(job.url) &&
            job.url !== "https://boards.greenhouse.io/";
          const compat = classifyApplyCompatibility(job.url, job.atsType);
          return (
            <article
              key={job.id}
              className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">
                      {job.company}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {job.source} ({compat.mode})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{job.track}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.seniority}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.location}</span>
                    {job.visaSponsorship && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700">
                          Visa Sponsorship
                        </span>
                      </>
                    )}
                    {job.salary && job.salary !== "Not disclosed" && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-emerald-700 tabular-nums">
                          {job.salary}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="mt-1.5 text-base font-semibold text-slate-900">
                    <a
                      href={job.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 hover:text-blue-600"
                    >
                      {job.title}
                      <ExternalLink
                        className="h-3.5 w-3.5 text-slate-400"
                        aria-hidden="true"
                      />
                    </a>
                  </h2>

                  <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                    {job.description}
                  </p>

                  {job.tags.length > 0 && (
                    <p className="mt-2.5 text-xs text-slate-500">
                      Stack: {job.tags.join(" / ")}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-row items-center gap-3 lg:flex-col lg:items-end">
                  <div className="text-left lg:text-right">
                    <p className="text-xs text-slate-500">
                      ATS Match ({matchingCv?.track})
                    </p>
                    <p
                      className={`font-mono text-lg font-semibold tabular-nums ${
                        score >= 75
                          ? "text-emerald-700"
                          : score >= 55
                            ? "text-amber-700"
                            : "text-slate-700"
                      }`}
                    >
                      {score}%
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => matchingCv && onTailorJob(job, matchingCv)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Tailor CV & Letter
                    </button>

                    <button
                      type="button"
                      disabled={isQueued}
                      onClick={() =>
                        matchingCv && onQueueJob(job, matchingCv, score)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap ${
                        isQueued
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-blue-600 text-white hover:bg-blue-700"
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {isQueued ? "Queued" : "Queue Apply"}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

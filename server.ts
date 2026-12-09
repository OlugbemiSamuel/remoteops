import "dotenv/config";
import express from "express";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import nodemailer from "nodemailer";
import {
  analyzeJobMatch,
  classifyRegionCategory,
  detectRoleTrack,
  detectSeniority,
  detectVisaSponsorship,
  isLagosFriendlyLocation,
  parseRecruiterEmail,
  parseWeWorkRemotelyRss,
} from "./src/lib/atsEngine";
import { classifyApplyCompatibility } from "./src/lib/mercorEngine";
import {
  CURATED_REMOTE_FALLBACK_JOBS,
  INITIAL_WORKSPACE_STATE,
} from "./src/lib/seedData";
import type {
  ApplicationStatus,
  NotificationEvent,
  RemoteJob,
  TrackedApplication,
  WorkspaceState,
} from "./src/types";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "workspace.json");

function ensureDbFile(): WorkspaceState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(
      DB_FILE,
      JSON.stringify(INITIAL_WORKSPACE_STATE, null, 2),
      "utf-8",
    );
    return structuredClone(INITIAL_WORKSPACE_STATE);
  }
  try {
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (Array.isArray(parsed.applications)) {
      let changed = false;
      for (const app of parsed.applications) {
        if (
          app.autoApplyReady &&
          !classifyApplyCompatibility(app.applyUrl, app.atsType)
            .autoApplySupported
        ) {
          app.autoApplyReady = false;
          changed = true;
        }
      }
      if (changed) saveDbFile(parsed);
    }
    return parsed;
  } catch {
    fs.writeFileSync(
      DB_FILE,
      JSON.stringify(INITIAL_WORKSPACE_STATE, null, 2),
      "utf-8",
    );
    return structuredClone(INITIAL_WORKSPACE_STATE);
  }
}

function saveDbFile(state: WorkspaceState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), "utf-8");
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function detectAtsFromUrl(url: string): RemoteJob["atsType"] {
  const lower = url.toLowerCase();
  if (lower.includes("greenhouse.io")) return "Greenhouse";
  if (lower.includes("lever.co")) return "Lever";
  if (lower.includes("ashbyhq.com")) return "Ashby";
  if (lower.includes("workday")) return "Workday";
  if (lower.includes("mercor") || lower.includes("alignerr"))
    return "AI Platform";
  return "Direct";
}

interface JobsCache {
  fetchedAt: number;
  jobs: RemoteJob[];
  sourcesOk: string[];
  sourcesFailed: string[];
}

let jobsCache: JobsCache | null = null;
const CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string> = {},
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "RemoteOps-JobAssistant/1.0",
        Accept: "application/json",
        ...headers,
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "RemoteOps-JobAssistant/1.0",
        Accept: "application/rss+xml, application/xml, text/xml",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function isSoftwareEngineeringRole(title: string, category = ""): boolean {
  const lowerTitle = title.toLowerCase();
  if (
    /(patient care|copywriter|inside sales|sales contractor|customer service|customer experience|client executive|success engineer|field applications|field engineer|rf engineering|quantum sensing|content reviewer|service desk|project coordinator|recruiter|account executive|bookkeeping|program manager|engineering manager)/i.test(
      lowerTitle,
    )
  ) {
    return false;
  }
  if (
    /(?:\b(?:senior|staff|principal|lead|director|head of|vp|architect)\b|\bsr\.?(?:\s|$))/i.test(
      title,
    ) &&
    !/\b(junior|entry[\s-]level|associate|early career)\b/i.test(title)
  ) {
    return false;
  }
  return (
    /(software|frontend|front-end|backend|back-end|full[\s-]?stack|developer|engineer|programmer|react|node\.js|typescript|php|laravel|web dev|ai eval|code eval|devops)/i.test(
      `${title} ${category}`.toLowerCase(),
    ) &&
    /(software|frontend|front-end|backend|back-end|full[\s-]?stack|developer|engineer|programmer|react|node|typescript|php|laravel|web|devops|ai|data)/i.test(
      lowerTitle,
    )
  );
}

async function discoverLiveJobs(
  forceRefresh = false,
  linkedinRssUrl = "",
): Promise<JobsCache> {
  if (
    !forceRefresh &&
    jobsCache &&
    Date.now() - jobsCache.fetchedAt < CACHE_TTL_MS
  ) {
    return jobsCache;
  }

  const aggregated: RemoteJob[] = [];
  const sourcesOk: string[] = [];
  const sourcesFailed: string[] = [];

  const tasks: Array<Promise<unknown>> = [
    // 1. Remotive (Global / US / UK / EMEA)
    fetchJsonWithTimeout(
      "https://remotive.com/api/remote-jobs?category=software-dev&limit=40",
    )
      .then((data: any) => {
        const list = Array.isArray(data?.jobs) ? data.jobs : [];
        for (const item of list) {
          const title = String(item.title || "Software Engineer");
          if (!isSoftwareEngineeringRole(title, String(item.category || "")))
            continue;
          const desc = stripHtml(String(item.description || ""));
          const loc = String(item.candidate_required_location || "Worldwide");
          const seniorityRaw = detectSeniority(`${title} ${desc}`);
          const visaSponsorship = detectVisaSponsorship(loc, desc);
          aggregated.push({
            id: `remotive-${item.id}`,
            title,
            company: String(item.company_name || "Unknown"),
            source: "Remotive",
            atsType: detectAtsFromUrl(String(item.url || "")),
            url: String(item.url || "https://remotive.com"),
            location: loc,
            lagosFriendly: isLagosFriendlyLocation(loc, desc),
            visaSponsorship,
            regionCategory: classifyRegionCategory(loc, visaSponsorship),
            track: detectRoleTrack(`${title} ${(item.tags || []).join(" ")}`),
            seniority: seniorityRaw === "Junior" ? "Junior" : "Mid-Level",
            salary: String(item.salary || "Not disclosed"),
            postedAt:
              String(item.publication_date || "").slice(0, 10) || "Recent",
            tags: Array.isArray(item.tags)
              ? item.tags.slice(0, 5).map(String)
              : [],
            description: desc.slice(0, 900),
          });
        }
        sourcesOk.push("Remotive");
      })
      .catch(() => sourcesFailed.push("Remotive")),

    // 2. Arbeitnow (Germany & Europe + explicit visa_sponsorship)
    fetchJsonWithTimeout("https://www.arbeitnow.com/api/job-board-api")
      .then((data: any) => {
        const list = Array.isArray(data?.data) ? data.data.slice(0, 50) : [];
        for (const item of list) {
          const desc = stripHtml(String(item.description || ""));
          const title = String(item.title || "Software Engineer");
          if (!isSoftwareEngineeringRole(title)) continue;
          const loc = item.remote
            ? `Remote (${item.location || "Germany / Europe"})`
            : `${String(item.location || "Germany / Europe")}`;
          const seniorityRaw = detectSeniority(`${title} ${desc}`);
          const visaSponsorship = detectVisaSponsorship(
            loc,
            desc,
            Boolean(item.visa_sponsorship),
          );
          aggregated.push({
            id: `arbeitnow-${item.slug}`,
            title,
            company: String(item.company_name || "Unknown"),
            source: "Arbeitnow",
            atsType: detectAtsFromUrl(String(item.url || "")),
            url: String(item.url || "https://www.arbeitnow.com"),
            location: loc,
            lagosFriendly:
              visaSponsorship ||
              (Boolean(item.remote) && isLagosFriendlyLocation(loc, desc)),
            visaSponsorship,
            regionCategory: classifyRegionCategory(loc, visaSponsorship),
            track: detectRoleTrack(`${title} ${(item.tags || []).join(" ")}`),
            seniority: seniorityRaw === "Junior" ? "Junior" : "Mid-Level",
            salary: visaSponsorship
              ? "Competitive / EU Visa"
              : "Competitive / EMEA",
            postedAt: item.created_at
              ? new Date(item.created_at * 1000).toISOString().slice(0, 10)
              : "Recent",
            tags: Array.isArray(item.tags)
              ? item.tags.slice(0, 5).map(String)
              : [],
            description: desc.slice(0, 900),
          });
        }
        sourcesOk.push("Arbeitnow");
      })
      .catch(() => sourcesFailed.push("Arbeitnow")),

    // 3. Himalayas (Global + salary bands)
    fetchJsonWithTimeout("https://himalayas.app/jobs/api?limit=35")
      .then((data: any) => {
        const list = Array.isArray(data?.jobs) ? data.jobs : [];
        for (const item of list) {
          const title = String(item.title || "Software Engineer");
          if (
            !isSoftwareEngineeringRole(title, (item.categories || []).join(" "))
          )
            continue;
          const desc = stripHtml(
            String(item.description || item.excerpt || ""),
          );
          const locs =
            Array.isArray(item.locationRestrictions) &&
            item.locationRestrictions.length > 0
              ? item.locationRestrictions.join(", ")
              : "Worldwide";
          const seniorityRaw = detectSeniority(`${title} ${desc}`);
          const visaSponsorship = detectVisaSponsorship(locs, desc);
          const salary =
            item.minSalary && item.maxSalary
              ? `${item.currency || "$"}${item.minSalary.toLocaleString()}–${item.maxSalary.toLocaleString()}`
              : "Not disclosed";
          const directAppUrl =
            typeof item.applicationLink === "string" &&
            /^https?:\/\//i.test(item.applicationLink)
              ? item.applicationLink
              : typeof item.guid === "string" && /^https?:\/\//i.test(item.guid)
                ? item.guid
                : "https://himalayas.app/jobs";
          aggregated.push({
            id: `himalayas-${item.guid || item.slug || Math.random().toString(36).slice(2, 8)}`,
            title,
            company: String(item.companyName || "Unknown"),
            source: "Himalayas",
            atsType: detectAtsFromUrl(directAppUrl),
            url: directAppUrl,
            location: locs,
            lagosFriendly: isLagosFriendlyLocation(locs, desc),
            visaSponsorship,
            regionCategory: classifyRegionCategory(locs, visaSponsorship),
            track: detectRoleTrack(
              `${title} ${(item.categories || []).join(" ")}`,
            ),
            seniority: seniorityRaw === "Junior" ? "Junior" : "Mid-Level",
            salary,
            postedAt: item.pubDate
              ? new Date(item.pubDate * 1000).toISOString().slice(0, 10)
              : "Recent",
            tags: Array.isArray(item.categories)
              ? item.categories.slice(0, 5).map(String)
              : [],
            description: desc.slice(0, 900),
          });
        }
        sourcesOk.push("Himalayas");
      })
      .catch(() => sourcesFailed.push("Himalayas")),

    // 4. Jobicy (Global / UK / US / EU)
    fetchJsonWithTimeout(
      "https://jobicy.com/api/v2/remote-jobs?count=25&tag=dev",
    )
      .then((data: any) => {
        const list = Array.isArray(data?.jobs) ? data.jobs : [];
        for (const item of list) {
          const title = String(item.jobTitle || "Software Developer");
          if (!isSoftwareEngineeringRole(title)) continue;
          const desc = stripHtml(
            String(item.jobExcerpt || item.jobDescription || ""),
          );
          const loc = String(item.jobGeo || "Anywhere");
          const seniorityRaw = detectSeniority(
            `${title} ${item.jobLevel || ""} ${desc}`,
          );
          const visaSponsorship = detectVisaSponsorship(loc, desc);
          const salary =
            item.annualSalaryMin && item.annualSalaryMax
              ? `${item.salaryCurrency || "$"}${item.annualSalaryMin}–${item.annualSalaryMax}`
              : "Not disclosed";
          aggregated.push({
            id: `jobicy-${item.id}`,
            title,
            company: String(item.companyName || "Unknown"),
            source: "Jobicy",
            atsType: detectAtsFromUrl(String(item.url || "")),
            url: String(item.url || "https://jobicy.com"),
            location: loc,
            lagosFriendly: isLagosFriendlyLocation(loc, desc),
            visaSponsorship,
            regionCategory: classifyRegionCategory(loc, visaSponsorship),
            track: detectRoleTrack(`${title} ${desc}`),
            seniority: seniorityRaw === "Junior" ? "Junior" : "Mid-Level",
            salary,
            postedAt: String(item.pubDate || "").slice(0, 10) || "Recent",
            tags: Array.isArray(item.jobIndustry)
              ? item.jobIndustry.slice(0, 4).map(String)
              : ["Remote"],
            description: desc.slice(0, 900),
          });
        }
        sourcesOk.push("Jobicy");
      })
      .catch(() => sourcesFailed.push("Jobicy")),

    // 5. RemoteOK
    fetchJsonWithTimeout("https://remoteok.io/api")
      .then((data: any) => {
        const list = Array.isArray(data) ? data.slice(1, 35) : [];
        for (const item of list) {
          const title = String(item.position || "");
          if (
            !title ||
            !isSoftwareEngineeringRole(title, (item.tags || []).join(" "))
          )
            continue;
          const desc = stripHtml(String(item.description || ""));
          const loc = String(item.location || "Worldwide");
          const seniorityRaw = detectSeniority(`${title} ${desc}`);
          const visaSponsorship = detectVisaSponsorship(loc, desc);
          const salary =
            item.salary_min && item.salary_max
              ? `$${Number(item.salary_min).toLocaleString()}–$${Number(item.salary_max).toLocaleString()}`
              : "Not disclosed";
          const remoteOkApplyUrl =
            typeof item.apply_url === "string" &&
            /^https?:\/\//i.test(item.apply_url)
              ? item.apply_url
              : String(item.url || "https://remoteok.com");
          aggregated.push({
            id: `remoteok-${item.id || item.slug}`,
            title,
            company: String(item.company || "Unknown"),
            source: "RemoteOK",
            atsType: detectAtsFromUrl(remoteOkApplyUrl),
            url: remoteOkApplyUrl,
            location: loc,
            lagosFriendly: isLagosFriendlyLocation(loc, desc),
            visaSponsorship,
            regionCategory: classifyRegionCategory(loc, visaSponsorship),
            track: detectRoleTrack(`${title} ${(item.tags || []).join(" ")}`),
            seniority: seniorityRaw === "Junior" ? "Junior" : "Mid-Level",
            salary,
            postedAt: String(item.date || "").slice(0, 10) || "Recent",
            tags: Array.isArray(item.tags)
              ? item.tags.slice(0, 5).map(String)
              : [],
            description: desc.slice(0, 900),
          });
        }
        sourcesOk.push("RemoteOK");
      })
      .catch(() => sourcesFailed.push("RemoteOK")),

    // 6. We Work Remotely RSS (Programming)
    fetchTextWithTimeout(
      "https://weworkremotely.com/categories/remote-programming-jobs.rss",
    )
      .then((xml) => {
        const items = parseWeWorkRemotelyRss(xml);
        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          if (!isSoftwareEngineeringRole(item.title)) continue;
          const seniorityRaw = detectSeniority(
            `${item.title} ${item.description}`,
          );
          const visaSponsorship = detectVisaSponsorship(
            item.location,
            item.description,
          );
          aggregated.push({
            id: `wwr-${idx}-${item.company.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
            title: item.title,
            company: item.company,
            source: "WeWorkRemotely",
            atsType: detectAtsFromUrl(item.url),
            url: item.url,
            location: item.location,
            lagosFriendly: isLagosFriendlyLocation(
              item.location,
              item.description,
            ),
            visaSponsorship,
            regionCategory: classifyRegionCategory(
              item.location,
              visaSponsorship,
            ),
            track: detectRoleTrack(`${item.title} ${item.description}`),
            seniority: seniorityRaw === "Junior" ? "Junior" : "Mid-Level",
            salary: "Not disclosed",
            postedAt: item.postedAt,
            tags: ["Remote Programming"],
            description: item.description,
          });
        }
        sourcesOk.push("WeWorkRemotely");
      })
      .catch(() => sourcesFailed.push("WeWorkRemotely")),
  ];

  if (linkedinRssUrl && /^https?:\/\//i.test(linkedinRssUrl)) {
    tasks.push(
      fetchTextWithTimeout(linkedinRssUrl)
        .then((xml) => {
          const items = parseWeWorkRemotelyRss(xml);
          for (let idx = 0; idx < items.length; idx++) {
            const item = items[idx];
            const seniorityRaw = detectSeniority(
              `${item.title} ${item.description}`,
            );
            const visaSponsorship = detectVisaSponsorship(
              item.location,
              item.description,
            );
            aggregated.push({
              id: `linkedin-rss-${idx}`,
              title: item.title,
              company: item.company,
              source: "Manual",
              atsType: "Direct",
              url: item.url,
              location: item.location || "LinkedIn Search Alert",
              lagosFriendly: true,
              visaSponsorship,
              regionCategory: classifyRegionCategory(
                item.location,
                visaSponsorship,
              ),
              track: detectRoleTrack(`${item.title} ${item.description}`),
              seniority: seniorityRaw === "Junior" ? "Junior" : "Mid-Level",
              salary: "See LinkedIn listing",
              postedAt: item.postedAt,
              tags: ["LinkedIn RSS Alert"],
              description: item.description,
            });
          }
          sourcesOk.push("LinkedIn RSS");
        })
        .catch(() => sourcesFailed.push("LinkedIn RSS")),
    );
  }

  await Promise.allSettled(tasks);

  const finalJobs =
    aggregated.length > 0 ? aggregated : [...CURATED_REMOTE_FALLBACK_JOBS];

  jobsCache = {
    fetchedAt: Date.now(),
    jobs: finalJobs,
    sourcesOk,
    sourcesFailed,
  };
  return jobsCache;
}

const SEEN_ALERTS_FILE = path.join(DATA_DIR, "seen-alerts.json");

function loadSeenAlertUrls(): Set<string> {
  try {
    if (!fs.existsSync(SEEN_ALERTS_FILE)) return new Set();
    const arr = JSON.parse(fs.readFileSync(SEEN_ALERTS_FILE, "utf-8"));
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveSeenAlertUrls(urls: Set<string>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const recent = Array.from(urls).slice(-300);
    fs.writeFileSync(
      SEEN_ALERTS_FILE,
      JSON.stringify(recent, null, 2),
      "utf-8",
    );
  } catch {
    // ignore
  }
}

async function isJobUrlLive(url: string): Promise<boolean> {
  if (!/^https?:\/\//i.test(url)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 RemoteOps-LinkChecker/1.0" },
    });
    if (res.status >= 400) return false;
    const snippet = (await res.text()).slice(0, 3500).toLowerCase();
    if (
      snippet.includes("job not found") ||
      snippet.includes("position has been filled") ||
      snippet.includes("no longer accepting applications") ||
      snippet.includes("this job is no longer available")
    ) {
      return false;
    }
    return true;
  } catch {
    // Allow when remote host blocks bots or times out cleanly
    return true;
  } finally {
    clearTimeout(timer);
  }
}

async function runJobAlertScan(onlyUnseen: boolean): Promise<{
  totalScanned: number;
  matches: RemoteJob[];
  queuedAddedCount: number;
  applications: TrackedApplication[];
  dispatch: {
    delivered: boolean;
    channel: NotificationEvent["channel"];
    message: string;
  };
  notifications: NotificationEvent[];
}> {
  const state = ensureDbFile();
  const cache = await discoverLiveJobs(
    true,
    state.notificationSettings.linkedinRssFeedUrl,
  );
  const seenUrls = loadSeenAlertUrls();

  const candidates = cache.jobs
    .filter(
      (j) =>
        !j.id.startsWith("fallback-") &&
        (j.lagosFriendly || j.visaSponsorship) &&
        (!onlyUnseen || !seenUrls.has(j.url)),
    )
    .sort((a, b) => {
      const score = (job: RemoteJob) => {
        const compat = classifyApplyCompatibility(job.url, job.atsType);
        return (
          (compat.mode === "Direct ATS Form"
            ? 5
            : compat.autoApplySupported
              ? 2
              : 0) +
          (job.seniority === "Junior" ? 3 : 0) +
          (job.visaSponsorship ? 3 : 0) +
          (job.track === "Full-Stack" ||
          job.track === "Frontend" ||
          job.track === "Backend"
            ? 2
            : 0)
        );
      };
      return score(b) - score(a);
    });

  const verifiedMatches: RemoteJob[] = [];
  for (const job of candidates.slice(0, 12)) {
    const live = await isJobUrlLive(job.url);
    if (live) {
      verifiedMatches.push(job);
      if (verifiedMatches.length >= 5) break;
    }
  }

  if (onlyUnseen && verifiedMatches.length === 0) {
    return {
      totalScanned: cache.jobs.length,
      matches: [],
      queuedAddedCount: 0,
      applications: state.applications,
      dispatch: {
        delivered: false,
        channel: "In-App",
        message:
          "No brand-new unseen Junior or Visa roles found in this 30-minute auto-scan.",
      },
      notifications: state.notifications,
    };
  }

  const queuedAdded: TrackedApplication[] = [];
  if (
    state.notificationSettings.autoQueueMatches !== false &&
    verifiedMatches.length > 0
  ) {
    const existingUrls = new Set(state.applications.map((a) => a.applyUrl));
    const currentlyQueued = state.applications.filter(
      (a) => a.status === "Queued",
    ).length;
    const dailyCap = state.profile.dailyAutoApplyLimit || 12;

    for (const job of verifiedMatches) {
      if (existingUrls.has(job.url)) continue;
      if (currentlyQueued + queuedAdded.length >= dailyCap) break;

      const matchingCv =
        state.cvs.find((c) => c.track === job.track) ?? state.cvs[0];
      const cvText = matchingCv
        ? `${matchingCv.headline}\n${matchingCv.summary}\n${matchingCv.experience}\n${matchingCv.projects}`
        : "";
      const match = analyzeJobMatch(
        cvText,
        matchingCv?.skills ?? [],
        `${job.title} ${job.description} ${job.tags.join(" ")}`,
      );

      const defaultLetter = `Dear ${job.company} Hiring Team,\n\nI am excited to apply for the ${job.title} role. As a Generalist Full-Stack Engineer experienced in React, TypeScript, Node.js/Express, PHP/Laravel, and relational databases (PostgreSQL, MySQL, SQLite, Supabase), I have delivered SaaS billing/user-management UIs at GMIND AI, built layered REST APIs in Quick Trends, and hardened production transactional systems with row-level locking and idempotency tests.\n\nBased in Lagos (UTC+1), I collaborate fluently across EMEA/US/UK async teams and ramp up rapidly on new stacks.\n\nBest regards,\n${state.profile.fullName}`;

      const compat = classifyApplyCompatibility(job.url, job.atsType);
      const appEntry: TrackedApplication = {
        id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        jobTitle: job.title,
        company: job.company,
        platform: job.source,
        atsType: job.atsType,
        track: job.track,
        status: "Queued",
        cvVariantId: matchingCv?.id ?? "cv-fullstack",
        cvVariantName: matchingCv?.name ?? "Generalist Full-Stack CV",
        atsScore: match.score,
        applyUrl: job.url,
        salary: job.salary,
        appliedAt: new Date().toISOString().slice(0, 10),
        lastUpdated: new Date().toISOString().slice(0, 10),
        coverLetter: defaultLetter,
        notes: `Auto-queued (${compat.mode}) from ${job.source}. Run 'npm run agent' or click Run Auto-Apply to submit.`,
        autoApplyReady: compat.autoApplySupported,
      };
      state.applications.unshift(appEntry);
      queuedAdded.push(appEntry);
      existingUrls.add(job.url);
    }
  }

  const summaryLines =
    verifiedMatches.length > 0
      ? verifiedMatches.map(
          (j, i) =>
            `${i + 1}. ${j.title} @ ${j.company} (${j.source}${j.visaSponsorship ? " · Visa" : ""})\n${j.url}`,
        )
      : [
          "No active junior or visa-sponsorship listings matched in this cycle.",
        ];

  const queueNote =
    queuedAdded.length > 0
      ? `\n\nAuto-queued ${queuedAdded.length} role(s) into RemoteOps — click "Run Auto-Apply" in your local dashboard (or run 'npm run agent') to fill & submit them.`
      : "";

  const dispatch = await dispatchMultiChannelAlert(
    state,
    `[RemoteOps Job Alert] ${verifiedMatches.length} Live Remote / Relocation Roles`,
    `${summaryLines.join("\n\n")}${queueNote}`,
  );

  for (const m of verifiedMatches) {
    seenUrls.add(m.url);
  }
  saveSeenAlertUrls(seenUrls);

  state.notifications.unshift({
    id: `notif-${Date.now()}`,
    timestamp: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
    channel: dispatch.channel,
    category: "Job Alert",
    title: `Scanned ${cache.jobs.length} live jobs — ${verifiedMatches.length} matches${queuedAdded.length > 0 ? ` (${queuedAdded.length} auto-queued)` : ""}`,
    detail: dispatch.message,
    delivered: true,
  });
  saveDbFile(state);

  return {
    totalScanned: cache.jobs.length,
    matches: verifiedMatches,
    queuedAddedCount: queuedAdded.length,
    applications: state.applications,
    dispatch,
    notifications: state.notifications,
  };
}

async function dispatchMultiChannelAlert(
  state: WorkspaceState,
  subject: string,
  textBody: string,
): Promise<{
  delivered: boolean;
  channel: NotificationEvent["channel"];
  message: string;
}> {
  const deliveredVia: string[] = [];
  const settings = state.notificationSettings;
  let primaryChannel: NotificationEvent["channel"] = "In-App";

  // 1. Telegram Bot API (100% Free Official Instant Mobile Alerts)
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    try {
      const tgRes = await fetch(
        `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: process.env.TELEGRAM_CHAT_ID,
            text: `${subject}\n\n${textBody}`.slice(0, 3900),
            disable_web_page_preview: true,
          }),
        },
      );
      if (tgRes.ok) {
        deliveredVia.push("Telegram");
        primaryChannel = "Telegram";
      }
    } catch {
      // continue to next channel
    }
  }

  // 2. CallMeBot Personal WhatsApp (Optional Free Bridge)
  if (process.env.CALLMEBOT_PHONE && process.env.CALLMEBOT_API_KEY) {
    try {
      const msg = `${subject}\n${textBody}`.slice(0, 800);
      const waUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
        process.env.CALLMEBOT_PHONE,
      )}&text=${encodeURIComponent(msg)}&apikey=${encodeURIComponent(process.env.CALLMEBOT_API_KEY)}`;
      const waRes = await fetch(waUrl);
      if (waRes.ok) {
        deliveredVia.push("WhatsApp (CallMeBot)");
        if (primaryChannel === "In-App")
          primaryChannel = "WhatsApp (CallMeBot)";
      }
    } catch {
      // continue
    }
  }

  // 3. Free SMTP Email (e.g. Gmail App Password)
  if (
    settings.emailAlertsEnabled &&
    process.env.SMTP_PASS &&
    settings.smtpUser &&
    settings.recipientEmail
  ) {
    try {
      const transporter = nodemailer.createTransport({
        host: settings.smtpHost || "smtp.gmail.com",
        port: settings.smtpPort || 587,
        secure: Number(settings.smtpPort) === 465,
        auth: {
          user: settings.smtpUser,
          pass: process.env.SMTP_PASS,
        },
      });
      await transporter.sendMail({
        from: settings.smtpUser,
        to: settings.recipientEmail,
        subject,
        text: textBody,
      });
      deliveredVia.push(`Email (${settings.recipientEmail})`);
      if (primaryChannel === "In-App") primaryChannel = "Email (SMTP)";
    } catch {
      // continue
    }
  }

  // 4. Optional Free Webhook (Make / n8n / Apps Script Web App)
  if (
    settings.resendOrWebhookUrl &&
    /^https?:\/\//i.test(settings.resendOrWebhookUrl)
  ) {
    try {
      const res = await fetch(settings.resendOrWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: settings.recipientEmail,
          subject,
          text: textBody,
          timestamp: new Date().toISOString(),
        }),
      });
      if (res.ok) {
        deliveredVia.push("Webhook");
        if (primaryChannel === "In-App") primaryChannel = "Webhook";
      }
    } catch {
      // ignore
    }
  }

  if (deliveredVia.length > 0) {
    return {
      delivered: true,
      channel: primaryChannel,
      message: `Dispatched via ${deliveredVia.join(" + ")}`,
    };
  }

  return {
    delivered: false,
    channel: "In-App",
    message:
      "Logged in-app. Add free Telegram Bot / CallMeBot WhatsApp / Gmail SMTP in .env or GitHub Actions to push to your phone.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
      telegramConfigured: Boolean(
        process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID,
      ),
      whatsappConfigured: Boolean(
        process.env.CALLMEBOT_PHONE && process.env.CALLMEBOT_API_KEY,
      ),
      smtpConfigured: Boolean(process.env.SMTP_PASS),
    });
  });

  app.get("/api/workspace", (_req, res) => {
    const state = ensureDbFile();
    res.json(state);
  });

  app.put("/api/workspace", (req, res) => {
    const body = req.body as WorkspaceState;
    if (
      !body ||
      !body.profile ||
      !Array.isArray(body.cvs) ||
      !Array.isArray(body.applications)
    ) {
      res.status(400).json({ error: "Invalid workspace payload." });
      return;
    }
    saveDbFile(body);
    res.json({ ok: true, state: body });
  });

  app.get("/api/jobs/discover", async (req, res) => {
    const forceRefresh = req.query.refresh === "1";
    const state = ensureDbFile();
    try {
      const cache = await discoverLiveJobs(
        forceRefresh,
        state.notificationSettings.linkedinRssFeedUrl,
      );
      res.json({
        jobs: cache.jobs,
        sourcesOk: cache.sourcesOk,
        sourcesFailed: cache.sourcesFailed,
        sourceMode: cache.sourcesOk.length > 0 ? "live" : "offline-cache",
        fetchedAt: new Date(cache.fetchedAt).toISOString(),
      });
    } catch (err: any) {
      res
        .status(500)
        .json({ error: err?.message || "Failed to query remote job feeds." });
    }
  });

  // Check & push instant alert for top verified Junior/Mid & Visa-Sponsorship matches (+ auto-queue)
  app.post("/api/jobs/notify-matches", async (_req, res) => {
    try {
      const result = await runJobAlertScan(false);
      res.json({
        ok: true,
        matches: result.matches,
        queuedAddedCount: result.queuedAddedCount,
        applications: result.applications,
        dispatch: result.dispatch,
        notifications: result.notifications,
      });
    } catch (err: any) {
      res
        .status(500)
        .json({ error: err?.message || "Failed checking job alerts." });
    }
  });

  // Live queue consumed by scripts/auto-apply-agent.mjs
  app.get("/api/automation/queue", (_req, res) => {
    const state = ensureDbFile();
    const defaultCv = state.cvs[0];
    const queuedApps = state.applications
      .filter(
        (a) =>
          a.status === "Queued" &&
          a.autoApplyReady !== false &&
          classifyApplyCompatibility(a.applyUrl, a.atsType).autoApplySupported,
      )
      .map((a) => ({
        id: a.id,
        title: a.jobTitle,
        company: a.company,
        atsType: a.atsType,
        applyUrl: a.applyUrl,
        cvVariantName: a.cvVariantName,
        coverLetter: a.coverLetter || "",
      }));

    res.json({
      ok: true,
      dailyAutoApplyLimit: state.profile.dailyAutoApplyLimit || 12,
      autoSubmitCleanForms:
        state.notificationSettings.autoSubmitCleanForms !== false,
      candidate: {
        ...state.profile,
        fallbackCoverLetter: defaultCv?.summary || "",
      },
      queuedApps,
    });
  });

  let activeAgentRun: {
    running: boolean;
    startedAt: string | null;
    lastExitCode: number | null;
    logs: string[];
  } = {
    running: false,
    startedAt: null,
    lastExitCode: null,
    logs: [],
  };

  app.get("/api/automation/status", (_req, res) => {
    res.json(activeAgentRun);
  });

  // One-click run of local Playwright auto-apply batch from UI
  app.post("/api/automation/run-agent", (req, res) => {
    if (activeAgentRun.running) {
      res.json({
        ok: true,
        alreadyRunning: true,
        message: "Laptop Auto-Apply Agent is already running.",
        status: activeAgentRun,
      });
      return;
    }

    const scriptPath = path.resolve(
      process.cwd(),
      "scripts/auto-apply-agent.mjs",
    );
    if (!fs.existsSync(scriptPath)) {
      res.status(404).json({
        error: "scripts/auto-apply-agent.mjs not found in workspace root.",
      });
      return;
    }

    const autoMode = req.body?.auto !== false;
    const args = [scriptPath, autoMode ? "--auto" : "--hitl"];

    activeAgentRun = {
      running: true,
      startedAt: new Date().toISOString(),
      lastExitCode: null,
      logs: [
        `Starting local Playwright agent (${autoMode ? "auto-submit clean forms" : "HITL review"})...`,
      ],
    };

    const child = spawn(process.execPath, args, {
      cwd: process.cwd(),
      env: { ...process.env, REMOTEOPS_URL: `http://localhost:${PORT}` },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const appendLog = (chunk: Buffer) => {
      const lines = chunk
        .toString("utf-8")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      activeAgentRun.logs = [...activeAgentRun.logs, ...lines].slice(-25);
    };

    child.stdout?.on("data", appendLog);
    child.stderr?.on("data", appendLog);
    child.on("close", (code) => {
      activeAgentRun.running = false;
      activeAgentRun.lastExitCode = code;
      activeAgentRun.logs = [
        ...activeAgentRun.logs,
        `Agent finished (exit code ${code ?? 0}).`,
      ].slice(-25);
    });
    child.on("error", (err) => {
      activeAgentRun.running = false;
      activeAgentRun.lastExitCode = 1;
      activeAgentRun.logs = [
        ...activeAgentRun.logs,
        `Failed to start: ${err.message}`,
      ].slice(-25);
    });

    res.json({
      ok: true,
      message:
        "Local Auto-Apply batch launched! Watch the browser window or check logs below.",
      status: activeAgentRun,
    });
  });

  // Concise truthful answer generator for custom form textareas
  app.post("/api/ai/answer-field", async (req, res) => {
    const {
      jobTitle = "Software Engineer",
      company = "Company",
      question = "",
    } = req.body || {};
    const state = ensureDbFile();
    const fallback = `I am a Generalist Full-Stack Engineer (${state.profile.location}) experienced building React, TypeScript, Node.js/Express, and PHP/Laravel web apps—including SaaS billing UIs at GMIND AI, layered APIs in Quick Trends, and transactional SQL locking workflows at Accredit Interactive. I collaborate well asynchronously and learn new stacks rapidly on the job.`;

    const ai = getGeminiClient();
    if (!ai || !question) {
      res.json({ ok: true, answer: fallback });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Write a crisp 2-3 sentence first-person answer from Olugbemi Moses (React, TypeScript, Node/Express, PHP/Laravel, MySQL/SQLite/Supabase; GMIND AI SaaS billing UIs, Quick Trends layered Node architecture, Healthcare ERP, Accredit Interactive transactional SQL locking & idempotency tests; Lagos WAT UTC+1) applying to ${jobTitle} at ${company}. Question: "${question}". Return ONLY the answer text.`,
      });
      res.json({ ok: true, answer: (response.text || fallback).trim() });
    } catch {
      res.json({ ok: true, answer: fallback });
    }
  });

  // Webhook called by local Playwright HITL script
  app.post("/api/applications/webhook", async (req, res) => {
    const { id, status, notes, appliedUrl } = req.body as {
      id?: string;
      status?: ApplicationStatus;
      notes?: string;
      appliedUrl?: string;
    };
    if (!id || !status) {
      res.status(400).json({ error: "Missing application id or status." });
      return;
    }
    const state = ensureDbFile();
    const target = state.applications.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: "Application not found." });
      return;
    }

    target.status = status;
    target.lastUpdated = new Date().toISOString().slice(0, 10);
    if (notes) target.notes = notes;
    if (appliedUrl) target.applyUrl = appliedUrl;

    const notifTitle = `Automation Update: ${target.jobTitle} @ ${target.company} -> ${status}`;
    const dispatch = await dispatchMultiChannelAlert(
      state,
      `[RemoteOps] ${notifTitle}`,
      notes || notifTitle,
    );

    state.notifications.unshift({
      id: `notif-${Date.now()}`,
      timestamp:
        new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
      channel: dispatch.channel,
      category: "Automation",
      title: notifTitle,
      detail: dispatch.message,
      delivered: true,
    });

    saveDbFile(state);
    res.json({ ok: true, application: target, dispatch });
  });

  // Webhook called by Google Apps Script OR manual Inbox Email Parser
  app.post("/api/emails/ingest", async (req, res) => {
    const state = ensureDbFile();
    const incomingSecret = req.headers["x-remoteops-secret"];
    if (
      incomingSecret &&
      state.notificationSettings.appsScriptSecret &&
      incomingSecret !== state.notificationSettings.appsScriptSecret
    ) {
      res.status(401).json({ error: "Invalid Apps Script secret." });
      return;
    }

    const {
      subject = "",
      body = "",
      sender = "",
    } = req.body as {
      subject?: string;
      body?: string;
      sender?: string;
    };
    if (!subject && !body) {
      res
        .status(400)
        .json({ error: "Provide an email subject or body to analyze." });
      return;
    }

    const parsed = parseRecruiterEmail(subject, body, sender);

    let updatedApp: TrackedApplication | undefined;
    const companyLower = parsed.matchedCompany.toLowerCase();
    const platformLower = parsed.matchedPlatform.toLowerCase();

    updatedApp = state.applications.find(
      (app) =>
        (companyLower !== "unknown company" &&
          app.company.toLowerCase().includes(companyLower)) ||
        (platformLower !== "direct email" &&
          app.company.toLowerCase().includes(platformLower)) ||
        (platformLower !== "direct email" &&
          app.platform.toLowerCase() === platformLower),
    );

    if (updatedApp) {
      updatedApp.status = parsed.detectedStatus;
      updatedApp.lastUpdated = new Date().toISOString().slice(0, 10);
      updatedApp.notes = `Email sync (${parsed.confidence}% confidence): ${subject.slice(0, 120)}`;
    } else if (parsed.matchedCompany !== "Unknown Company") {
      updatedApp = {
        id: `app-${Date.now()}`,
        jobTitle: subject.slice(0, 60) || "Inbound Role Update",
        company: parsed.matchedCompany,
        platform: parsed.matchedPlatform,
        atsType: parsed.matchedPlatform,
        track: "Full-Stack",
        status: parsed.detectedStatus,
        cvVariantId: state.cvs[0]?.id ?? "cv-fullstack",
        cvVariantName: state.cvs[0]?.name ?? "Junior Full-Stack CV",
        atsScore: 80,
        applyUrl: "https://mail.google.com",
        salary: "TBD",
        appliedAt: new Date().toISOString().slice(0, 10),
        lastUpdated: new Date().toISOString().slice(0, 10),
        notes: `Auto-created from email: ${subject.slice(0, 120)}`,
        autoApplyReady: false,
      };
      state.applications.unshift(updatedApp);
    }

    const notifTitle = `${parsed.detectedStatus} Detected — ${parsed.matchedCompany} (${parsed.matchedPlatform})`;
    const dispatch = await dispatchMultiChannelAlert(
      state,
      `[RemoteOps] ${notifTitle}`,
      `${parsed.actionRequired}\n\nSubject: ${subject}\nFrom: ${sender}`,
    );

    state.notifications.unshift({
      id: `notif-${Date.now()}`,
      timestamp:
        new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
      channel: dispatch.channel,
      category: "Recruiter Reply",
      title: notifTitle,
      detail: `${parsed.actionRequired} (${dispatch.message})`,
      delivered: true,
    });

    saveDbFile(state);
    res.json({ ok: true, parsed, updatedApp, dispatch, state });
  });

  app.post("/api/notifications/test", async (req, res) => {
    const state = ensureDbFile();
    const {
      subject = "RemoteOps Real-Time Alert Test",
      message = "Your free multi-channel notification pipeline is active.",
    } = req.body as { subject?: string; message?: string };

    const dispatch = await dispatchMultiChannelAlert(
      state,
      `[RemoteOps Test] ${subject}`,
      message,
    );

    state.notifications.unshift({
      id: `notif-${Date.now()}`,
      timestamp:
        new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
      channel: dispatch.channel,
      category: "System",
      title: subject,
      detail: dispatch.message,
      delivered: true,
    });
    saveDbFile(state);
    res.json({ ok: true, dispatch, notifications: state.notifications });
  });

  // Server-side Gemini AI CV Tailoring + Cover Letter (uses free-tier gemini-4-hydrogen with ThinkingLevel.HIGH)
  app.post("/api/ai/tailor", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "GEMINI_API_KEY is not configured in Settings > Secrets (or .env locally). Deterministic ATS keyword scoring still works offline without an API key.",
      });
      return;
    }

    const { cv, profile, jobTitle, company, jobDescription } = req.body;
    if (!cv || !jobDescription) {
      res.status(400).json({ error: "CV and job description are required." });
      return;
    }

    try {
      const prompt = `You are a senior engineering recruiter helping Olugbemi Moses, a Generalist Full-Stack Software Engineer based in Lagos, Nigeria (UTC+1 WAT), apply to remote international, Nigerian, Mercor/Alignerr, and visa-sponsored relocation roles (UK, Germany, Europe).
CANDIDATE REAL PORTFOLIO (DRAW FROM THE MOST RELEVANT DOMAIN—DO NOT PIGEONHOLE INTO JUST EVENTS):
- GMIND AI (Frontend Developer, Aug 2025 – Feb 2026): React, TypeScript, Tailwind CSS, React Context API, REST APIs for SaaS billing workflows, user management, dashboards, lazy loading, Agile code reviews.
- Accredit Interactive (Software Engineering PPA): React + Express.js + SQLite AND PHP/Laravel + MySQL production platforms; transactional booking/payment reconciliation, row-level locking, idempotency, transaction rollback, cron jobs, automated testing, bulk Excel/PDF exports.
- Selected Live Apps: Quick Trends (TypeScript/Node/Express layered backend: routes, controllers, services, repositories, adapters, domain logic), Healthcare ERP (React, TypeScript, Zustand, Supabase Auth & clinical dashboard), AI Chat App (React, Groq API, Vercel).
- Education: Federal University of Technology, Akure (FUTA) — B.Agric.
- Positioning rule: Frame him as an adaptable Generalist Full-Stack Engineer ready to learn any modern stack fast on the job, highlighting software patterns (layered architecture, SaaS billing UIs, database transactions, row-level locking, automated tests) rather than locking into the event industry unless the job specifically relates to events.

ACTIVE CV VARIANT (${cv.name} — ${cv.track}):
Headline: ${cv.headline}
Summary: ${cv.summary}
Skills: ${(cv.skills || []).join(", ")}
Experience:
${cv.experience}
Projects:
${cv.projects}

TARGET JOB:
Title: ${jobTitle || "Software Engineer"}
Company: ${company || "Remote Company"}
Job Description:
${String(jobDescription).slice(0, 5000)}

Produce a tailored generalist CV summary, 4 high-impact ATS bullet points matching the target role domain, a crisp 180-220 word cover letter, top priority keywords to weave in honestly, and a candid fit assessment including what to brush up before starting.`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tailoredHeadline: { type: Type.STRING },
              tailoredSummary: { type: Type.STRING },
              tailoredBullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              coverLetter: { type: Type.STRING },
              priorityKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              fitAssessment: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json({ ok: true, result: parsed });
    } catch (err: any) {
      const status = err?.status || 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: err?.message || "Gemini tailoring request failed.",
      });
    }
  });

  // Server-side Gemini AI Generalist Software Engineer & Mercor/Alignerr Mock Interview Coach
  app.post("/api/ai/interview-coach", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "GEMINI_API_KEY is not configured in Settings > Secrets (or .env locally). Use the built-in Generalist Full-Stack & Backend practice drills below offline.",
      });
      return;
    }

    const { platform, cv, mode, question, candidateAnswer } = req.body;
    try {
      if (mode === "generate-questions") {
        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `You are a supportive yet rigorous technical interview coach preparing Olugbemi Moses—a Generalist Full-Stack Engineer (React, TypeScript, Node/Express, PHP/Laravel, MySQL/SQLite/Supabase; experience at GMIND AI billing SaaS, Quick Trends layered backend, Healthcare ERP, Groq AI Chat, and Accredit Interactive transactional backends)—so he passes ${platform || "Mercor / Remote Full-Stack"} interviews on Attempt #1 and can learn any remaining stack specifics on the job.

Generate 4 realistic, fair Generalist Engineering interview/assessment questions anchored directly to his CV:
${cv?.summary}
Skills: ${(cv?.skills || []).join(", ")}
Experience: ${cv?.experience}
Projects: ${cv?.projects}

Focus on practical API/layered architecture, SQL transactions/row-level locking/idempotency, frontend SaaS state & billing integration, and clear STAR storytelling across his general engineering portfolio (not restricted to events).`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      prompt: { type: Type.STRING },
                      whatScreenerLooksFor: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });
        const parsed = JSON.parse((response.text ?? "{}").trim());
        res.json({ ok: true, questions: parsed.questions || [] });
        return;
      }

      const evalResponse = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Evaluate this Generalist Full-Stack Developer's practice answer for a ${platform || "Mercor / Software Engineering"} interview.
Question: ${question}
Candidate Answer: ${candidateAnswer}

Grade technical clarity, STAR structure, backend transaction/architecture reasoning, and readiness to learn on the job. Return score (0-100), strengths, concrete gaps to tighten before the real interview, and a crisp stronger framing example.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvedFraming: { type: Type.STRING },
            },
          },
        },
      });
      const parsedEval = JSON.parse((evalResponse.text ?? "{}").trim());
      res.json({ ok: true, evaluation: parsedEval });
    } catch (err: any) {
      res
        .status(500)
        .json({ error: err?.message || "Interview coach request failed." });
    }
  });

  // Server-side Mercor CV Guide Prompts (1-6) powered by @google/genai
  app.post("/api/ai/mercor-guide", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "GEMINI_API_KEY is not configured in Settings > Secrets (or .env locally). Use the instant offline Mercor Ready-Check and Clean Markdown CV Builder below.",
      });
      return;
    }

    const {
      promptMode = "prompt1",
      cvText = "",
      roleDescription = "",
      skillToCheck = "",
      extraContext = "",
    } = req.body || {};
    if (!cvText.trim()) {
      res.status(400).json({ error: "CV text is required." });
      return;
    }

    const instructionsByMode: Record<string, string> = {
      prompt1: `Run Prompt 1 (Mercor General Improvement):
1. Identify the candidate's 2-3 strongest areas of expertise and how clearly the CV shows them.
2. Rewrite the summary in 4 simple, clear sentences naming those top areas in the first 2 lines.
3. Group Skills cleanly: Subject Expertise, Backend & Data Tools, Frontend Tools, AI & Testing Workflow.
4. List every vague line and ask exact factual clarifying questions before rewriting them.
5. NEVER invent skills, tools, numbers, or jobs.`,
      prompt2: `Run Prompt 2 (Match CV to Specific Mercor Role/Project):
Compare CV against target role description: "${roleDescription}".
1. List skills/keywords already shown clearly.
2. List skills shown weakly with honest wording upgrades using ONLY real experience.
3. List missing requirements the candidate must NOT claim.
4. Rewrite summary + top 5 bullets to fit honestly without inventing anything.`,
      prompt3: `Run Prompt 3 (Turn Vague Bullets Into Proof):
Given CV text and user's true metrics notes ("${extraContext}"), rewrite bullets in format: Action + What + Tool + Result. Use ONLY real numbers provided—where no number was provided, ask 1 crisp question instead of guessing a number.`,
      prompt4: `Run Prompt 4 (Honest Skill Add Check for "${skillToCheck}"):
Based on CV and target role "${roleDescription}", assess honestly whether "${skillToCheck}" can be listed accurately using humble phrasing ("basic knowledge of", "familiar with", "used in a project"), where it fits, OR what quick mini-project to complete first—plus 1 verification question a Mercor screener would ask.`,
      prompt5: `Run Prompt 5 (Sceptical Reviewer Honesty Check):
Inspect every testable technical claim, tool, or result on the CV. For each claim, write the tough follow-up interview/assessment question a Mercor screener or AI interviewer will ask, and flag any phrasing that sounds exaggerated.`,
      prompt6: `Run Prompt 6 (ATS & Reviewer Formatting Check):
Audit headings (Summary, Skills, Experience, Projects, Education), single-column flow, date consistency (flagging e.g. future/present typos), clarity, and zero-private-data compliance. List exact issues + fixes.`,
    };

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `${instructionsByMode[promptMode] || instructionsByMode.prompt1}

STRICT GOLDEN RULES:
- Never fabricate employers, metrics, certifications, or frameworks.
- Keep output crisp, structured with clear markdown headings and bullet points.

CANDIDATE CV:
${String(cvText).slice(0, 7000)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        },
      });
      res.json({ ok: true, output: (response.text || "").trim() });
    } catch (err: any) {
      res
        .status(500)
        .json({ error: err?.message || "Mercor Guide analysis failed." });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`RemoteOps server listening on http://localhost:${PORT}`);
  });

  // Automatic 30-minute background watcher while local server is open
  const runAutoScanIfEnabled = async () => {
    try {
      const state = ensureDbFile();
      if (!state.notificationSettings.notifyOnNewHighMatchJob) return;
      const hasChannel =
        Boolean(
          process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID,
        ) || Boolean(process.env.SMTP_PASS);
      if (!hasChannel) return;
      const result = await runJobAlertScan(true);
      if (result.matches.length > 0) {
        console.log(
          `[Auto-Watcher] Pushed ${result.matches.length} unseen matching jobs via ${result.dispatch.channel}.`,
        );
      }
    } catch {
      // ignore transient network errors on background poll
    }
  };

  setTimeout(runAutoScanIfEnabled, 45_000);
  setInterval(runAutoScanIfEnabled, 30 * 60 * 1000);
}

startServer();

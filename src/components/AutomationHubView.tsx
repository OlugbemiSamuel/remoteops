import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Check,
  Copy,
  Download,
  GitBranch,
  Laptop,
  Mail,
  Play,
  Save,
} from "lucide-react";
import {
  generateGitHubActionsJobWatcherYaml,
  generateGoogleAppsScript,
  generateJobWatcherNodeScript,
  generatePlaywrightAgentScript,
} from "../lib/scriptGenerators";
import {
  CandidateProfile,
  CVVariant,
  NotificationEvent,
  NotificationSettings,
  TrackedApplication,
} from "../types";

interface AutomationHubViewProps {
  profile: CandidateProfile;
  cvs: CVVariant[];
  applications: TrackedApplication[];
  notificationSettings: NotificationSettings;
  notifications: NotificationEvent[];
  onSaveSettings: (
    profile: CandidateProfile,
    settings: NotificationSettings,
  ) => void;
  onNotificationsUpdated: (notifications: NotificationEvent[]) => void;
  onRefreshWorkspace?: () => void;
}

type ScriptTab =
  | "playwright"
  | "apps-script"
  | "job-watcher"
  | "github-actions";

interface AgentStatus {
  running: boolean;
  startedAt: string | null;
  lastExitCode: number | null;
  logs: string[];
}

export function AutomationHubView({
  profile,
  cvs,
  applications,
  notificationSettings,
  notifications,
  onSaveSettings,
  onNotificationsUpdated,
  onRefreshWorkspace,
}: AutomationHubViewProps) {
  const [formProfile, setFormProfile] = useState<CandidateProfile>(profile);
  const [formSettings, setFormSettings] =
    useState<NotificationSettings>(notificationSettings);
  const [activeScriptTab, setActiveScriptTab] =
    useState<ScriptTab>("playwright");
  const [copied, setCopied] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({
    running: false,
    startedAt: null,
    lastExitCode: null,
    logs: [],
  });
  const [agentMessage, setAgentMessage] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";
  const queuedApps = useMemo(
    () => applications.filter((a) => a.status === "Queued"),
    [applications],
  );

  const playwrightScript = useMemo(
    () => generatePlaywrightAgentScript(formProfile, cvs, queuedApps, origin),
    [formProfile, cvs, queuedApps, origin],
  );

  const appsScriptCode = useMemo(
    () =>
      generateGoogleAppsScript(
        origin,
        formSettings.appsScriptSecret,
        formSettings.recipientEmail,
      ),
    [origin, formSettings.appsScriptSecret, formSettings.recipientEmail],
  );

  const jobWatcherCode = useMemo(
    () => generateJobWatcherNodeScript(formSettings.linkedinRssFeedUrl),
    [formSettings.linkedinRssFeedUrl],
  );

  const githubActionsYaml = useMemo(
    () => generateGitHubActionsJobWatcherYaml(),
    [],
  );

  const currentCode =
    activeScriptTab === "playwright"
      ? playwrightScript
      : activeScriptTab === "apps-script"
        ? appsScriptCode
        : activeScriptTab === "job-watcher"
          ? jobWatcherCode
          : githubActionsYaml;

  const currentFilename =
    activeScriptTab === "playwright"
      ? "auto-apply-agent.mjs"
      : activeScriptTab === "apps-script"
        ? "gmail-tracker-alerts.gs"
        : activeScriptTab === "job-watcher"
          ? "job-watcher.mjs"
          : "job-alerts.yml";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formProfile, formSettings);
    setSaveMessage(
      "Profile, safety limit, LinkedIn RSS URL, and alert settings saved.",
    );
    setTimeout(() => setSaveMessage(null), 2500);
  };

  const handleDownloadScript = () => {
    const blob = new Blob([currentCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = currentFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyScript = async () => {
    await navigator.clipboard.writeText(currentCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleTestNotification = async () => {
    setTesting(true);
    setTestStatus(null);
    try {
      const res = await fetch("/api/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: "RemoteOps Real-Time Alert Test",
          message: `Test notification for ${formSettings.recipientEmail} (Email / Telegram / CallMeBot WhatsApp)`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test dispatch failed");
      setTestStatus(data.dispatch?.message || "Alert logged.");
      if (Array.isArray(data.notifications)) {
        onNotificationsUpdated(data.notifications);
      }
    } catch (err: any) {
      setTestStatus(err.message || "Unable to test notification.");
    } finally {
      setTesting(false);
    }
  };

  useEffect(() => {
    fetch("/api/automation/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AgentStatus | null) => {
        if (data) setAgentStatus(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!agentStatus.running) return;
    const timer = setInterval(() => {
      fetch("/api/automation/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: AgentStatus | null) => {
          if (data) {
            setAgentStatus(data);
            if (!data.running) {
              onRefreshWorkspace?.();
            }
          }
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [agentStatus.running, onRefreshWorkspace]);

  const handleRunAutoApplyNow = async (autoSubmit: boolean) => {
    setAgentMessage(null);
    try {
      const res = await fetch("/api/automation/run-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auto: autoSubmit }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || "Could not start laptop agent.");
      setAgentMessage(data.message);
      if (data.status) setAgentStatus(data.status);
    } catch (err: any) {
      setAgentMessage(err?.message || "Unable to launch local agent.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          Local Playwright HITL Agent · 24/7 GitHub Actions Job Watcher ·
          Telegram / WhatsApp / Gmail Alerts
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Laptop Control, Instant Alerts &amp; GitHub Setup
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-slate-600">
          Drive application forms from your own laptop with Playwright, track
          Gmail responses via free Google Apps Script, and run a 24/7 zero-ban
          job alert daemon on GitHub Actions pushing straight to Telegram,
          WhatsApp, and Email.
        </p>
      </div>

      {/* Candidate Profile & Multi-Channel Alert Routing */}
      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 gap-6 xl:grid-cols-12"
      >
        <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-6 xl:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Laptop className="h-4 w-4 text-blue-600" aria-hidden="true" />
            Candidate Auto-Fill Profile &amp; Safety Cap
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prof-name"
                className="block text-xs font-medium text-slate-700"
              >
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={formProfile.fullName}
                onChange={(e) =>
                  setFormProfile({ ...formProfile, fullName: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="prof-email"
                className="block text-xs font-medium text-slate-700"
              >
                Application Email
              </label>
              <input
                id="prof-email"
                type="email"
                value={formProfile.email}
                onChange={(e) =>
                  setFormProfile({ ...formProfile, email: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="prof-loc"
                className="block text-xs font-medium text-slate-700"
              >
                Location / Timezone
              </label>
              <input
                id="prof-loc"
                type="text"
                value={formProfile.location}
                onChange={(e) =>
                  setFormProfile({ ...formProfile, location: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="prof-cap"
                className="block text-xs font-medium text-slate-700"
              >
                Daily Auto-Apply Cap (Recommended 10–25)
              </label>
              <input
                id="prof-cap"
                type="number"
                min={1}
                max={40}
                value={formProfile.dailyAutoApplyLimit}
                onChange={(e) =>
                  setFormProfile({
                    ...formProfile,
                    dailyAutoApplyLimit: Math.max(
                      1,
                      Math.min(40, Number(e.target.value) || 15),
                    ),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="prof-github"
                className="block text-xs font-medium text-slate-700"
              >
                GitHub URL
              </label>
              <input
                id="prof-github"
                type="url"
                value={formProfile.githubUrl}
                onChange={(e) =>
                  setFormProfile({ ...formProfile, githubUrl: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="prof-linkedin"
                className="block text-xs font-medium text-slate-700"
              >
                LinkedIn URL
              </label>
              <input
                id="prof-linkedin"
                type="url"
                value={formProfile.linkedinUrl}
                onChange={(e) =>
                  setFormProfile({
                    ...formProfile,
                    linkedinUrl: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="prof-auth"
              className="block text-xs font-medium text-slate-700"
            >
              Work Authorization / Visa Relocation Note
            </label>
            <textarea
              id="prof-auth"
              rows={2}
              value={formProfile.workAuthorizationNote}
              onChange={(e) =>
                setFormProfile({
                  ...formProfile,
                  workAuthorizationNote: e.target.value,
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-6 xl:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Mail className="h-4 w-4 text-blue-600" aria-hidden="true" />
            Real-Time Email, Telegram, WhatsApp &amp; LinkedIn RSS Routing ($0)
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="alert-email"
                className="block text-xs font-medium text-slate-700"
              >
                Alert Recipient Email
              </label>
              <input
                id="alert-email"
                type="email"
                value={formSettings.recipientEmail}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    recipientEmail: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="alert-webhook"
                className="block text-xs font-medium text-slate-700"
              >
                Optional Free Webhook URL (n8n / Apps Script)
              </label>
              <input
                id="alert-webhook"
                type="url"
                value={formSettings.resendOrWebhookUrl}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    resendOrWebhookUrl: e.target.value,
                  })
                }
                placeholder="https://script.google.com/macros/s/..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="linkedin-rss-url"
              className="block text-xs font-medium text-slate-700"
            >
              LinkedIn Public Search RSS Feed URL (Optional — Leave Blank If Not
              Using)
            </label>
            <input
              id="linkedin-rss-url"
              type="url"
              value={formSettings.linkedinRssFeedUrl || ""}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  linkedinRssFeedUrl: e.target.value,
                })
              }
              placeholder="Optional: paste https://rss.app/feeds/....xml (the 6 built-in feeds already work without this)"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">
              Optional: copy any public LinkedIn job search link from{" "}
              <strong className="text-slate-700">Live Jobs</strong>, paste it
              into <strong className="text-slate-700">rss.app</strong> (free RSS
              generator—no LinkedIn login or key needed), and paste the XML link
              here.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={formSettings.notifyOnNewHighMatchJob}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    notifyOnNewHighMatchJob: e.target.checked,
                  })
                }
              />
              New Junior / Visa Jobs
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={formSettings.notifyOnInterview}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    notifyOnInterview: e.target.checked,
                  })
                }
              />
              Interview Invites
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={formSettings.notifyOnAssessment}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    notifyOnAssessment: e.target.checked,
                  })
                }
              />
              Mercor / Coding Assessments
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={formSettings.notifyOnApplied}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    notifyOnApplied: e.target.checked,
                  })
                }
              />
              Application Confirmations
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={formSettings.notifyOnRejection}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    notifyOnRejection: e.target.checked,
                  })
                }
              />
              Rejection Updates
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-blue-800">
              <input
                type="checkbox"
                checked={formSettings.autoQueueMatches !== false}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    autoQueueMatches: e.target.checked,
                  })
                }
              />
              Auto-Queue Matching Jobs
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-emerald-800">
              <input
                type="checkbox"
                checked={formSettings.autoSubmitCleanForms !== false}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    autoSubmitCleanForms: e.target.checked,
                  })
                }
              />
              Auto-Submit Clean Forms
            </label>
          </div>

          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Configure{" "}
            <code className="font-mono text-slate-800">TELEGRAM_BOT_TOKEN</code>
            , <code className="font-mono text-slate-800">TELEGRAM_CHAT_ID</code>
            , optional{" "}
            <code className="font-mono text-slate-800">CALLMEBOT_PHONE</code> /{" "}
            <code className="font-mono text-slate-800">CALLMEBOT_API_KEY</code>,
            and <code className="font-mono text-slate-800">SMTP_PASS</code> in
            your local <code className="font-mono text-slate-800">.env</code> or
            GitHub Secrets (never commit secrets).
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleTestNotification}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {testing ? "Sending Test..." : "Send Test Alert"}
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Profile &amp; Alerts
            </button>
          </div>

          {saveMessage && (
            <p className="text-xs font-medium text-emerald-700">
              {saveMessage}
            </p>
          )}
          {testStatus && <p className="text-xs text-slate-700">{testStatus}</p>}
        </div>
      </form>

      {/* Downloadable Zero-Cost Automation Scripts */}
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setActiveScriptTab("playwright")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeScriptTab === "playwright"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Laptop Agent ({queuedApps.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveScriptTab("apps-script")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeScriptTab === "apps-script"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Gmail 24/7 Tracker
            </button>
            <button
              type="button"
              onClick={() => setActiveScriptTab("job-watcher")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeScriptTab === "job-watcher"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              24/7 Cloud Watcher
            </button>
            <button
              type="button"
              onClick={() => setActiveScriptTab("github-actions")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeScriptTab === "github-actions"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              GitHub Actions Cron
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy Code"}
            </button>
            <button
              type="button"
              onClick={handleDownloadScript}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download {currentFilename}
            </button>
          </div>
        </div>

        {activeScriptTab === "playwright" && (
          <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-900">
                  Hands-Free Laptop Auto-Apply ({queuedApps.length} queued
                  ready)
                </p>
                <p>
                  Auto-opens job links, follows Apply buttons to
                  Greenhouse/Lever/Ashby forms, attaches{" "}
                  <code className="font-mono text-slate-900">resume.pdf</code>,
                  answers questions from your CV, and auto-submits clean forms
                  (only pausing on CAPTCHA/logins).
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRunAutoApplyNow(true)}
                disabled={agentStatus.running || queuedApps.length === 0}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {agentStatus.running
                  ? "Agent Running..."
                  : `Run Auto-Apply Now (${queuedApps.length})`}
              </button>
            </div>

            <p className="text-xs text-slate-600 break-words">
              First-time setup in your{" "}
              <code className="font-mono text-slate-800">remoteops</code>{" "}
              terminal:{" "}
              <code className="font-mono text-slate-800 break-all">
                npm install --no-save playwright &amp;&amp; npx playwright
                install chromium
              </code>
              . To leave hands-free watch mode running every 15 mins on your
              laptop, run:{" "}
              <code className="font-mono text-slate-900">
                npm run agent:watch
              </code>
              .
            </p>

            {agentMessage && (
              <p className="text-xs font-medium text-emerald-900">
                {agentMessage}
              </p>
            )}

            {agentStatus.logs.length > 0 && (
              <div className="rounded-md border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-700 space-y-0.5 max-h-32 overflow-auto">
                {agentStatus.logs.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}
          </div>
        )}
        {activeScriptTab === "apps-script" && (
          <p className="text-xs text-slate-600">
            Paste ONLY into{" "}
            <strong className="text-slate-800">script.google.com</strong> (NOT
            inside your laptop folder) and run{" "}
            <code className="font-mono text-slate-800">setupTriggerOnce()</code>
            . Runs free 24/7 on Google Cloud every 15 minutes and emails you
            when Greenhouse, Lever, Ashby, Mercor, or recruiters reply.
          </p>
        )}
        {activeScriptTab === "job-watcher" && (
          <p className="text-xs text-slate-600">
            Save as{" "}
            <code className="font-mono text-slate-800">
              scripts/job-watcher.mjs
            </code>{" "}
            in your GitHub repository. Polls Arbeitnow (Germany/EU Visa),
            Remotive, and your safe public LinkedIn RSS feed, then pushes
            matches to Telegram &amp; WhatsApp.
          </p>
        )}
        {activeScriptTab === "github-actions" && (
          <p className="text-xs text-slate-600">
            Save as{" "}
            <code className="font-mono text-slate-800">
              .github/workflows/job-alerts.yml
            </code>
            . GitHub runs this for free every 30 minutes even while your laptop
            is shut down during NYSC event days.
          </p>
        )}

        <pre className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
          {currentCode}
        </pre>
      </section>

      {/* Step-by-Step Publishing & Laptop Setup Guide */}
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">
            Step-by-Step: Publish to GitHub &amp; Set Up on Your Laptop ($0)
          </h2>
        </div>

        <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs text-slate-700">
          <li className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">
              1. Download ZIP &rarr; New Folder &rarr; VS Code
            </p>
            <p>
              Download the project ZIP from AI Studio (or clone it), unzip into
              a <strong className="text-slate-900">new folder</strong> like{" "}
              <code className="font-mono text-slate-800">remoteops</code>, open
              that folder in <strong className="text-slate-900">VS Code</strong>
              , and run{" "}
              <code className="font-mono text-slate-800">npm install</code>.
            </p>
          </li>
          <li className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">
              2. Create a New Repo &amp; Push to GitHub
            </p>
            <p>
              Create a new empty repository on{" "}
              <strong className="text-slate-900">github.com/new</strong>, copy{" "}
              <code className="font-mono text-slate-800">.env.example</code> to{" "}
              <code className="font-mono text-slate-800">.env</code> (never
              commit <code className="font-mono text-slate-800">.env</code>),
              then run{" "}
              <code className="font-mono text-slate-800 break-all">
                git init &amp;&amp; git add . &amp;&amp; git commit -m
                &quot;Initial RemoteOps&quot; &amp;&amp; git remote add origin
                &lt;YOUR_REPO_URL&gt; &amp;&amp; git push -u origin main
              </code>
              .
            </p>
          </li>
          <li className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">
              3. Free Gemini + Telegram Keys (Keep Private!)
            </p>
            <p>
              Get{" "}
              <code className="font-mono text-slate-800">GEMINI_API_KEY</code>{" "}
              free at{" "}
              <strong className="text-slate-900">
                aistudio.google.com/apikey
              </strong>
              . On Telegram, message{" "}
              <strong className="text-slate-900">@BotFather</strong> (
              <code className="font-mono text-slate-800">/newbot</code>) for{" "}
              <code className="font-mono text-slate-800">
                TELEGRAM_BOT_TOKEN
              </code>
              , send 1 message to your bot, then message{" "}
              <strong className="text-slate-900">@userinfobot</strong> for{" "}
              <code className="font-mono text-slate-800">TELEGRAM_CHAT_ID</code>
              .
            </p>
          </li>
          <li className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">
              4. CallMeBot WhatsApp + Gmail SMTP Pass
            </p>
            <p>
              For WhatsApp, send{" "}
              <code className="font-mono text-slate-800">
                I allow callmebot to send me messages
              </code>{" "}
              to CallMeBot&apos;s WhatsApp bot to get your API key (
              <code className="font-mono text-slate-800">CALLMEBOT_PHONE</code>{" "}
              = e.g.{" "}
              <code className="font-mono text-slate-800">2348141379869</code>).
              For <code className="font-mono text-slate-800">SMTP_PASS</code>,
              enable Google 2-Step Verification and create a 16-char{" "}
              <strong className="text-slate-900">App Password</strong>.
            </p>
          </li>
          <li className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">
              5. Add Secrets to .env &amp; GitHub Actions
            </p>
            <p>
              Never send secrets in chat. Paste your keys only into your local{" "}
              <code className="font-mono text-slate-800">.env</code> file and
              GitHub{" "}
              <strong className="text-slate-900">
                Settings &rarr; Secrets and variables &rarr; Actions
              </strong>{" "}
              so the 30-min watcher emails/messages you 24/7.
            </p>
          </li>
          <li className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">
              6. Safe LinkedIn RSS + Playwright Laptop Agent
            </p>
            <p>
              Paste a logged-out LinkedIn job search URL into{" "}
              <strong className="text-slate-900">rss.app</strong> and save the
              feed URL above. Start the app with{" "}
              <code className="font-mono text-slate-800">npm run dev</code> and
              run{" "}
              <code className="font-mono text-slate-800">
                node auto-apply-agent.mjs
              </code>{" "}
              with <code className="font-mono text-slate-800">resume.pdf</code>.
            </p>
          </li>
        </ol>
      </section>

      {/* Live Notification Audit Log */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Notification Dispatch Log
        </h2>
        <div className="mt-4 divide-y divide-slate-100">
          {notifications.map((n) => (
            <div
              key={n.id}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600">{n.detail}</p>
              </div>
              <div className="text-xs text-slate-500 sm:text-right shrink-0">
                <span>{n.channel}</span> ·{" "}
                <span className="font-mono tabular-nums">{n.timestamp}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

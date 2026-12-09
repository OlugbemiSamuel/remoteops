import { useMemo, useState } from "react";
import {
  Download,
  ExternalLink,
  Mail,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { classifyApplyCompatibility } from "../lib/mercorEngine";
import {
  ApplicationStatus,
  CVVariant,
  EmailParseResult,
  RoleTrack,
  TrackedApplication,
} from "../types";

interface TrackerViewProps {
  applications: TrackedApplication[];
  cvs: CVVariant[];
  onUpdateStatus: (id: string, status: ApplicationStatus) => void;
  onDeleteApplication: (id: string) => void;
  onAddApplication: (app: TrackedApplication) => void;
  onEmailIngested: (result: {
    parsed: EmailParseResult;
    updatedApp?: TrackedApplication;
    dispatch?: { message: string };
  }) => void;
  onRefreshWorkspace?: () => void;
}

const STATUS_OPTIONS: ApplicationStatus[] = [
  "Queued",
  "Applied",
  "Assessment",
  "Interview",
  "Offer",
  "Rejected",
];

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  Queued: "text-slate-700",
  Applied: "text-blue-700",
  Assessment: "text-amber-700",
  Interview: "text-emerald-700 font-semibold",
  Offer: "text-emerald-800 font-semibold",
  Rejected: "text-rose-700",
};

export function TrackerView({
  applications,
  cvs,
  onUpdateStatus,
  onDeleteApplication,
  onAddApplication,
  onEmailIngested,
  onRefreshWorkspace,
}: TrackerViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "All">(
    "All",
  );
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual Add Form State
  const [newTitle, setNewTitle] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newPlatform, setNewPlatform] = useState("Direct");
  const [newTrack, setNewTrack] = useState<RoleTrack>("Full-Stack");
  const [newUrl, setNewUrl] = useState("");
  const [newCvId, setNewCvId] = useState(cvs[0]?.id ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  // Email Ingest / Parser State
  const [emailSubject, setEmailSubject] = useState("");
  const [emailSender, setEmailSender] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [parseLoading, setParseLoading] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);

  // One-click Auto-Apply status
  const [agentNotice, setAgentNotice] = useState<string | null>(null);
  const [runningAgent, setRunningAgent] = useState(false);
  const queuedReadyCount = useMemo(
    () =>
      applications.filter(
        (a) => a.status === "Queued" && a.autoApplyReady !== false,
      ).length,
    [applications],
  );

  const handleRunAgentBatch = async () => {
    setRunningAgent(true);
    setAgentNotice(null);
    try {
      const res = await fetch("/api/automation/run-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auto: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not launch agent");
      setAgentNotice(data.message);
      setTimeout(() => onRefreshWorkspace?.(), 4000);
    } catch (err: any) {
      setAgentNotice(err?.message || "Unable to start Playwright agent.");
    } finally {
      setRunningAgent(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== "All" && app.status !== statusFilter) return false;
      if (!q) return true;
      return `${app.jobTitle} ${app.company} ${app.platform} ${app.track}`
        .toLowerCase()
        .includes(q);
    });
  }, [applications, search, statusFilter]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCompany.trim()) {
      setFormError("Job title and company name are required.");
      return;
    }
    setFormError(null);
    const chosenCv = cvs.find((c) => c.id === newCvId) ?? cvs[0];
    const targetUrl = newUrl.trim() || "https://remotive.com";
    const compat = classifyApplyCompatibility(
      targetUrl,
      newPlatform.trim() || "Direct",
    );
    onAddApplication({
      id: `app-${Date.now()}`,
      jobTitle: newTitle.trim(),
      company: newCompany.trim(),
      platform: newPlatform.trim() || "Direct",
      atsType: newPlatform.trim() || "Direct",
      track: newTrack,
      status: "Queued",
      cvVariantId: chosenCv?.id ?? "cv-fullstack",
      cvVariantName: chosenCv?.name ?? "Default CV",
      atsScore: 80,
      applyUrl: targetUrl,
      salary: "Not disclosed",
      appliedAt: new Date().toISOString().slice(0, 10),
      lastUpdated: new Date().toISOString().slice(0, 10),
      notes: `Added manually (${compat.mode}).`,
      autoApplyReady: compat.autoApplySupported,
    });
    setNewTitle("");
    setNewCompany("");
    setNewUrl("");
    setShowAddForm(false);
  };

  const handleExportCsv = () => {
    const headers = [
      "Job Title",
      "Company",
      "Platform",
      "Track",
      "Status",
      "CV Used",
      "ATS Score",
      "Applied At",
      "URL",
    ];
    const rows = applications.map((a) => [
      a.jobTitle,
      a.company,
      a.platform,
      a.track,
      a.status,
      a.cvVariantName,
      String(a.atsScore),
      a.appliedAt,
      a.applyUrl,
    ]);
    const csv = [headers, ...rows]
      .map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `remoteops-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleParseEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailSubject.trim() && !emailBody.trim()) {
      setParseFeedback("Enter an email subject or body first.");
      return;
    }
    setParseLoading(true);
    setParseFeedback(null);
    try {
      const res = await fetch("/api/emails/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: emailSubject,
          sender: emailSender,
          body: emailBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to parse email.");
      onEmailIngested(data);
      setParseFeedback(
        `Detected "${data.parsed.detectedStatus}" (${data.parsed.confidence}% confidence) for ${data.parsed.matchedCompany} via ${data.parsed.matchedPlatform}. ${data.dispatch?.message ?? ""}`,
      );
      setEmailSubject("");
      setEmailSender("");
      setEmailBody("");
    } catch (err: any) {
      setParseFeedback(err.message || "Email parse failed.");
    } finally {
      setParseLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Automated & Manual Application Ledger · Real-Time Inbox Sync
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Application Tracker & Email Status Sync
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {queuedReadyCount > 0 ? (
            <button
              type="button"
              onClick={handleRunAgentBatch}
              disabled={runningAgent}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {runningAgent
                ? "Launching..."
                : `Run Auto-Apply (${queuedReadyCount} Queued)`}
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              Sync Live Jobs or paste a direct Greenhouse/Lever/Ashby URL to
              auto-apply
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showAddForm ? "Close Form" : "Log Application"}
          </button>
        </div>
      </div>

      {agentNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          {agentNotice}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Add Role to Application Queue
          </h2>
          {formError && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="manual-title"
                className="block text-xs font-medium text-slate-700"
              >
                Job Title
              </label>
              <input
                id="manual-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Junior Frontend Engineer"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="manual-company"
                className="block text-xs font-medium text-slate-700"
              >
                Company
              </label>
              <input
                id="manual-company"
                type="text"
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="e.g. Acme Remote"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="manual-platform"
                className="block text-xs font-medium text-slate-700"
              >
                Platform / ATS
              </label>
              <input
                id="manual-platform"
                type="text"
                value={newPlatform}
                onChange={(e) => setNewPlatform(e.target.value)}
                placeholder="Greenhouse, Lever, Mercor..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="manual-track"
                className="block text-xs font-medium text-slate-700"
              >
                Role Track
              </label>
              <select
                id="manual-track"
                value={newTrack}
                onChange={(e) => setNewTrack(e.target.value as RoleTrack)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="Frontend">Frontend</option>
                <option value="Backend">Backend</option>
                <option value="Full-Stack">Full-Stack</option>
                <option value="AI Training">AI Training</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="manual-cv"
                className="block text-xs font-medium text-slate-700"
              >
                Assigned CV
              </label>
              <select
                id="manual-cv"
                value={newCvId}
                onChange={(e) => setNewCvId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              >
                {cvs.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {cv.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="manual-url"
                className="block text-xs font-medium text-slate-700"
              >
                Application URL
              </label>
              <input
                id="manual-url"
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://boards.greenhouse.io/..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Add to Tracker
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(["All", ...STATUS_OPTIONS] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <label className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter company, role, platform..."
              aria-label="Filter tracked applications"
              className="w-64 rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </label>
        </div>
        <p className="text-xs text-slate-500">
          <strong className="text-slate-700">Queued</strong> = saved to apply
          (auto-filled by Playwright) ·{" "}
          <strong className="text-slate-700">Applied</strong> = submitted ·{" "}
          <strong className="text-slate-700">Assessment</strong> = coding test /
          Mercor round · <strong className="text-slate-700">Interview</strong> =
          recruiter invited you to speak
        </p>
      </div>

      {/* High-Density Applications Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table
            className="w-full text-left text-sm"
            data-testid="tracker-table"
          >
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">Role & Company</th>
                <th className="py-3 px-3">Platform / ATS</th>
                <th className="py-3 px-3">CV Used</th>
                <th className="py-3 px-3 text-right">ATS</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Updated</th>
                <th className="py-3 pl-3 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50">
                  <td className="py-3.5 pl-5 pr-3">
                    <p className="font-medium text-slate-900">{app.jobTitle}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {app.company} · {app.track}
                      {app.salary ? ` · ${app.salary}` : ""}
                    </p>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-600">
                    {app.platform} / {app.atsType}
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-600 max-w-48 truncate">
                    {app.cvVariantName}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs font-medium text-slate-800 tabular-nums">
                    {app.atsScore}%
                  </td>
                  <td className="py-3.5 px-3">
                    <select
                      aria-label={`Status for ${app.jobTitle} at ${app.company}`}
                      value={app.status}
                      onChange={(e) =>
                        onUpdateStatus(
                          app.id,
                          e.target.value as ApplicationStatus,
                        )
                      }
                      className={`rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-blue-600 focus:outline-none ${STATUS_STYLE[app.status]}`}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {app.lastUpdated}
                  </td>
                  <td className="py-3.5 pl-3 pr-5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <a
                        href={app.applyUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${app.company} application`}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteApplication(app.id)}
                        aria-label={`Delete ${app.jobTitle} at ${app.company}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-xs text-slate-500"
                  >
                    No applications match the active filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Smart Recruiter Email Parser */}
      <form
        onSubmit={handleParseEmail}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Mail className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Recruiter Email Status Parser (Live Sync)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Paste any recruiter update here—or let the free Google Apps Script
              send emails directly to this endpoint every 15 minutes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEmailSubject(
                "Interview invitation — Junior Backend Developer at Finch EMEA",
              );
              setEmailSender("recruiting@finchemea.io");
              setEmailBody(
                "Hi Moses, we reviewed your application on Lever and would love to schedule a technical interview via Calendly this week.",
              );
            }}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap self-start sm:self-auto"
          >
            Load Sample Interview Email
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="email-subject"
              className="block text-xs font-medium text-slate-700"
            >
              Email Subject
            </label>
            <input
              id="email-subject"
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="e.g. Next steps for your application at..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="email-sender"
              className="block text-xs font-medium text-slate-700"
            >
              Sender Email
            </label>
            <input
              id="email-sender"
              type="text"
              value={emailSender}
              onChange={(e) => setEmailSender(e.target.value)}
              placeholder="e.g. no-reply@greenhouse.io"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="email-body"
            className="block text-xs font-medium text-slate-700"
          >
            Email Snippet / Body
          </label>
          <textarea
            id="email-body"
            rows={3}
            value={emailBody}
            onChange={(e) => setEmailBody(e.target.value)}
            placeholder="Paste recruiter email body..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {parseFeedback ? (
            <p className="text-xs font-medium text-emerald-700">
              {parseFeedback}
            </p>
          ) : (
            <span className="text-xs text-slate-500">
              Automatically updates matching tracker row and records
              notification log.
            </span>
          )}
          <button
            type="submit"
            disabled={parseLoading}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {parseLoading ? "Parsing..." : "Parse & Sync Status"}
          </button>
        </div>
      </form>
    </div>
  );
}

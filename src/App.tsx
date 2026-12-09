import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Cpu,
  FileText,
  Laptop,
  LayoutDashboard,
  ListChecks,
  Menu,
  X,
} from "lucide-react";
import { AiPlatformsView } from "./components/AiPlatformsView";
import { AutomationHubView } from "./components/AutomationHubView";
import { CvVaultView, TailorDraftTarget } from "./components/CvVaultView";
import { JobsDiscoveryView } from "./components/JobsDiscoveryView";
import { OverviewView } from "./components/OverviewView";
import { TrackerView } from "./components/TrackerView";
import { INITIAL_WORKSPACE_STATE } from "./lib/seedData";
import type {
  ApplicationStatus,
  CandidateProfile,
  CVVariant,
  NotificationEvent,
  NotificationSettings,
  RemoteJob,
  TrackedApplication,
  WorkspaceState,
} from "./types";

type NavTab =
  | "overview"
  | "jobs"
  | "resumes"
  | "tracker"
  | "ai-platforms"
  | "automation";

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "jobs", label: "Live Jobs", icon: Briefcase },
  { id: "resumes", label: "CV Vault & ATS", icon: FileText },
  { id: "tracker", label: "Tracker & Inbox", icon: ListChecks },
  { id: "ai-platforms", label: "Interview & Growth", icon: Cpu },
  { id: "automation", label: "Laptop Control", icon: Laptop },
];

const LOCAL_STORAGE_KEY = "remoteops_workspace_backup_v3";

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) return JSON.parse(cached) as WorkspaceState;
    } catch {
      // ignore invalid storage
    }
    return INITIAL_WORKSPACE_STATE;
  });

  const [jobs, setJobs] = useState<RemoteJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [sourcesOk, setSourcesOk] = useState<string[]>([]);
  const [sourceMode, setSourceMode] = useState<string>("pending");

  const [tailorDraft, setTailorDraft] = useState<TailorDraftTarget | null>(
    null,
  );

  // Hydrate workspace from Express server on mount
  useEffect(() => {
    fetch("/api/workspace")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: WorkspaceState | null) => {
        if (data && data.profile && Array.isArray(data.applications)) {
          setWorkspace(data);
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
        }
      })
      .catch(() => {
        // Fallback already loaded from localStorage / seed
      });
  }, []);

  const persistWorkspace = useCallback((next: WorkspaceState) => {
    setWorkspace(next);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
    fetch("/api/workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {
      // Server sync best-effort; localStorage already updated
    });
  }, []);

  const fetchLiveJobs = useCallback(async (forceRefresh = false) => {
    setJobsLoading(true);
    setJobsError(null);
    try {
      const res = await fetch(
        `/api/jobs/discover${forceRefresh ? "?refresh=1" : ""}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed loading jobs");
      setJobs(data.jobs || []);
      setSourcesOk(data.sourcesOk || []);
      setSourceMode(data.sourceMode || "live");
    } catch (err: any) {
      setJobsError(err.message || "Unable to reach remote job feeds.");
    } finally {
      setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveJobs(false);
  }, [fetchLiveJobs]);

  const trackedUrls = useMemo(
    () => new Set(workspace.applications.map((a) => a.applyUrl)),
    [workspace.applications],
  );

  const handleQueueJob = (job: RemoteJob, cv: CVVariant, atsScore: number) => {
    const newApp: TrackedApplication = {
      id: `app-${Date.now()}`,
      jobTitle: job.title,
      company: job.company,
      platform: job.source,
      atsType: job.atsType,
      track: job.track,
      status: "Queued",
      cvVariantId: cv.id,
      cvVariantName: cv.name,
      atsScore,
      applyUrl: job.url,
      salary: job.salary,
      appliedAt: new Date().toISOString().slice(0, 10),
      lastUpdated: new Date().toISOString().slice(0, 10),
      notes: `Queued from ${job.source}. Location: ${job.location}`,
      autoApplyReady: job.atsType !== "AI Platform",
    };
    persistWorkspace({
      ...workspace,
      applications: [newApp, ...workspace.applications],
    });
  };

  const handleTailorJob = (job: RemoteJob, cv: CVVariant) => {
    setTailorDraft({
      jobTitle: job.title,
      company: job.company,
      jobDescription: `${job.title} at ${job.company} (${job.location})\nStack: ${job.tags.join(", ")}\n\n${job.description}`,
      cvId: cv.id,
    });
    setActiveTab("resumes");
  };

  const handleSaveCv = (updated: CVVariant) => {
    persistWorkspace({
      ...workspace,
      cvs: workspace.cvs.map((c) => (c.id === updated.id ? updated : c)),
    });
  };

  const handleCreateCv = (created: CVVariant) => {
    persistWorkspace({
      ...workspace,
      cvs: [...workspace.cvs, created],
    });
  };

  const handleDeleteCv = (id: string) => {
    if (workspace.cvs.length <= 1) return;
    persistWorkspace({
      ...workspace,
      cvs: workspace.cvs.filter((c) => c.id !== id),
    });
  };

  const handleUpdateApplicationStatus = (
    id: string,
    status: ApplicationStatus,
  ) => {
    persistWorkspace({
      ...workspace,
      applications: workspace.applications.map((app) =>
        app.id === id
          ? {
              ...app,
              status,
              lastUpdated: new Date().toISOString().slice(0, 10),
            }
          : app,
      ),
    });
  };

  const handleDeleteApplication = (id: string) => {
    persistWorkspace({
      ...workspace,
      applications: workspace.applications.filter((app) => app.id !== id),
    });
  };

  const handleAddApplication = (app: TrackedApplication) => {
    persistWorkspace({
      ...workspace,
      applications: [app, ...workspace.applications],
    });
  };

  const handleSaveSettings = (
    profile: CandidateProfile,
    notificationSettings: NotificationSettings,
  ) => {
    persistWorkspace({
      ...workspace,
      profile,
      notificationSettings,
    });
  };

  const handleNotificationsUpdated = (notifications: NotificationEvent[]) => {
    persistWorkspace({
      ...workspace,
      notifications,
    });
  };

  const refreshWorkspaceFromServer = useCallback(() => {
    fetch("/api/workspace")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: WorkspaceState | null) => {
        if (data && data.profile && Array.isArray(data.applications)) {
          setWorkspace(data);
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleNotifyMatches = async (): Promise<string> => {
    const res = await fetch("/api/jobs/notify-matches", { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Unable to scan and dispatch job alerts.");
    }
    if (Array.isArray(data.notifications) || Array.isArray(data.applications)) {
      persistWorkspace({
        ...workspace,
        applications: Array.isArray(data.applications)
          ? data.applications
          : workspace.applications,
        notifications: Array.isArray(data.notifications)
          ? data.notifications
          : workspace.notifications,
      });
    }
    const count = Array.isArray(data.matches) ? data.matches.length : 0;
    const queued =
      typeof data.queuedAddedCount === "number" ? data.queuedAddedCount : 0;
    return `${count} matches found${queued > 0 ? ` (${queued} auto-queued)` : ""} — ${data.dispatch?.message || "logged in-app."}`;
  };

  const currentTabLabel =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? "Overview";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white lg:shrink-0">
        <div className="flex h-14 items-center border-b border-slate-200 px-6">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            RemoteOps
          </span>
        </div>

        <nav
          aria-label="Workspace navigation"
          className="flex-1 space-y-1 px-3 py-4"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-900 truncate">
            {workspace.profile.fullName}
          </p>
          <p className="mt-0.5 truncate">{workspace.profile.location}</p>
          <p className="mt-1 font-mono text-slate-500 tabular-nums">
            {workspace.applications.filter((a) => a.status === "Queued").length}{" "}
            queued · {workspace.cvs.length} CVs
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-lg font-bold text-slate-900">
                RemoteOps
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    activeTab === id
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb left + 1 Primary Action right */}
        <header className="flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">Workspace</span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {currentTabLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("automation")}
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Download Laptop Agent
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {activeTab === "overview" && (
            <OverviewView
              applications={workspace.applications}
              notifications={workspace.notifications}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === "jobs" && (
            <JobsDiscoveryView
              jobs={jobs}
              cvs={workspace.cvs}
              loading={jobsLoading}
              error={jobsError}
              sourcesOk={sourcesOk}
              sourceMode={sourceMode}
              trackedUrls={trackedUrls}
              onRefresh={() => fetchLiveJobs(true)}
              onNotifyMatches={handleNotifyMatches}
              onQueueJob={handleQueueJob}
              onTailorJob={handleTailorJob}
            />
          )}

          {activeTab === "resumes" && (
            <CvVaultView
              profile={workspace.profile}
              cvs={workspace.cvs}
              initialDraft={tailorDraft}
              onSaveCv={handleSaveCv}
              onCreateCv={handleCreateCv}
              onDeleteCv={handleDeleteCv}
            />
          )}

          {activeTab === "tracker" && (
            <TrackerView
              applications={workspace.applications}
              cvs={workspace.cvs}
              onUpdateStatus={handleUpdateApplicationStatus}
              onDeleteApplication={handleDeleteApplication}
              onAddApplication={handleAddApplication}
              onEmailIngested={refreshWorkspaceFromServer}
              onRefreshWorkspace={refreshWorkspaceFromServer}
            />
          )}

          {activeTab === "ai-platforms" && (
            <AiPlatformsView cvs={workspace.cvs} />
          )}

          {activeTab === "automation" && (
            <AutomationHubView
              profile={workspace.profile}
              cvs={workspace.cvs}
              applications={workspace.applications}
              notificationSettings={workspace.notificationSettings}
              notifications={workspace.notifications}
              onSaveSettings={handleSaveSettings}
              onNotificationsUpdated={handleNotificationsUpdated}
              onRefreshWorkspace={refreshWorkspaceFromServer}
            />
          )}
        </main>
      </div>
    </div>
  );
}

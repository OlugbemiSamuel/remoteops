import { ArrowUpRight, CalendarCheck, MailCheck, Send, TrendingUp } from 'lucide-react';
import { computeAnalytics } from '../lib/atsEngine';
import { NotificationEvent, TrackedApplication } from '../types';

interface OverviewViewProps {
  applications: TrackedApplication[];
  notifications: NotificationEvent[];
  onNavigate: (tab: 'jobs' | 'resumes' | 'tracker' | 'ai-platforms' | 'automation') => void;
}

const STATUS_ORDER: Array<{
  status: TrackedApplication['status'];
  barClass: string;
  textClass: string;
}> = [
  { status: 'Queued', barClass: 'bg-slate-400', textClass: 'text-slate-700' },
  { status: 'Applied', barClass: 'bg-blue-600', textClass: 'text-blue-700' },
  { status: 'Assessment', barClass: 'bg-amber-500', textClass: 'text-amber-700' },
  { status: 'Interview', barClass: 'bg-emerald-600', textClass: 'text-emerald-700' },
  { status: 'Offer', barClass: 'bg-emerald-700', textClass: 'text-emerald-800' },
  { status: 'Rejected', barClass: 'bg-rose-500', textClass: 'text-rose-700' },
];

export function OverviewView({ applications, notifications, onNavigate }: OverviewViewProps) {
  const stats = computeAnalytics(applications);
  const submitted = Math.max(1, stats.total - stats.queued);

  return (
    <div className="space-y-8">
      {/* Top Hero Intro & Primary Guidance */}
      <section className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500">
            Lagos, Nigeria (WAT / UTC+1) · Zero-Cost Remote Engineering Pipeline
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Application Performance & Pipeline Overview
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Discover global remote roles, tailor specialized CVs against real ATS keywords, practice proctored Mercor & Alignerr assessments safely, and run your local Playwright HITL companion from your laptop.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap"
          >
            Discover Live Jobs
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('automation')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            Laptop Control Scripts
          </button>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Pipeline KPIs" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Tracked Roles</span>
            <Send className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {stats.total}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {stats.queued} queued for local agent · {stats.total - stats.queued} submitted
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Recruiter Response Rate</span>
            <TrendingUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {stats.responseRatePct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {stats.interviewRatePct}% reaching interview or offer stage
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Assessments & Interviews</span>
            <CalendarCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
            {stats.assessment + stats.interview + stats.offer}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {stats.assessment} assessments · {stats.interview} interviews · {stats.offer} offers
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Mean ATS Keyword Match</span>
            <MailCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-blue-700 tabular-nums">
            {stats.avgAtsScore}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Target &ge; 80% before apply
          </p>
        </div>
      </section>

      {/* Main Analytics Split */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Pipeline Funnel & Track Table */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Application Funnel</h2>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Open full tracker
              </button>
            </div>
            <div className="mt-5 space-y-3.5">
              {STATUS_ORDER.map(({ status, barClass, textClass }) => {
                const count =
                  status === 'Queued'
                    ? stats.queued
                    : status === 'Applied'
                      ? stats.applied
                      : status === 'Assessment'
                        ? stats.assessment
                        : status === 'Interview'
                          ? stats.interview
                          : status === 'Offer'
                            ? stats.offer
                            : stats.rejected;
                const widthPct = stats.total > 0 ? Math.max(count > 0 ? 8 : 0, Math.round((count / stats.total) * 100)) : 0;
                return (
                  <div key={status} className="grid grid-cols-12 items-center gap-3 text-sm">
                    <span className={`col-span-3 font-medium ${textClass}`}>{status}</span>
                    <div className="col-span-7 h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Performance by Role Track</h2>
              <button
                type="button"
                onClick={() => onNavigate('resumes')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Manage multi-CVs
              </button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Track</th>
                    <th className="py-2.5 px-4 text-right">Applications</th>
                    <th className="py-2.5 px-4 text-right">Assessments / Interviews</th>
                    <th className="py-2.5 pl-4 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.byTrack.map((row) => (
                    <tr key={row.track} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-slate-900">{row.track}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums">
                        {row.count}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums">
                        {row.positiveCount}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono text-slate-500 tabular-nums">
                        {Math.round((row.count / Math.max(1, stats.total)) * 100)}%
                      </td>
                    </tr>
                  ))}
                  {stats.byTrack.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs text-slate-500">
                        No applications tracked yet. Queue roles from Live Jobs.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Platform Mix & Real-Time Alerts */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Source & ATS Distribution</h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {submitted} submitted
              </span>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {stats.byPlatform.map((item) => (
                <div key={item.platform} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-slate-700">{item.platform}</span>
                  <span className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                    {item.count} {item.count === 1 ? 'role' : 'roles'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent Inbox & Automation Alerts</h2>
              <button
                type="button"
                onClick={() => onNavigate('automation')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Alert settings
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {notifications.slice(0, 4).map((item) => (
                <div key={item.id} className="border-b border-slate-100 pb-3 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{item.category} · {item.channel}</span>
                    <span className="font-mono tabular-nums">{item.timestamp}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{item.detail}</p>
                </div>
              ))}
              {notifications.length === 0 && (
                <p className="py-4 text-xs text-slate-500">
                  No alerts logged yet. Connect Gmail Apps Script or parse a recruiter email in Tracker.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

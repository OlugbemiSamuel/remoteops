import { CandidateProfile, CVVariant, TrackedApplication } from "../types";

export function generatePlaywrightAgentScript(
  profile: CandidateProfile,
  cvs: CVVariant[],
  queuedApps: TrackedApplication[],
  appBaseUrl: string,
): string {
  const safeQueue = queuedApps
    .slice(0, profile.dailyAutoApplyLimit || 12)
    .map((app) => ({
      id: app.id,
      title: app.jobTitle,
      company: app.company,
      atsType: app.atsType,
      applyUrl: app.applyUrl,
      cvVariantName: app.cvVariantName,
      coverLetter: app.coverLetter ?? "",
    }));

  const defaultCv = cvs[0];
  const baseUrl = appBaseUrl.replace(/\/$/, "");

  return `/**
 * RemoteOps Zero-Cost Local Laptop Auto-Apply Companion (Playwright)
 * Bundled in your repo at scripts/auto-apply-agent.mjs!
 * Pulls live Queued jobs from ${baseUrl}/api/automation/queue, follows job board Apply buttons,
 * auto-fills forms + attaches resume.pdf, and auto-submits clean forms (pausing only on CAPTCHA/login).
 *
 * First-time setup:
 *   npm install --no-save playwright && npx playwright install chromium
 * Hands-free watch mode (runs every 15 mins):
 *   npm run agent:watch
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = ${JSON.stringify(baseUrl)};
const WEBHOOK_URL = \`\${BASE_URL}/api/applications/webhook\`;
const DAILY_LIMIT = ${profile.dailyAutoApplyLimit || 12};

const FALLBACK_CANDIDATE = ${JSON.stringify(
    {
      fullName: profile.fullName,
      email: profile.email,
      phone: profile.phone || "+2348141379869",
      location: profile.location,
      githubUrl: profile.githubUrl,
      portfolioUrl: profile.portfolioUrl,
      linkedinUrl: profile.linkedinUrl,
      workAuthorizationNote: profile.workAuthorizationNote,
      fallbackCoverLetter: defaultCv?.summary ?? "",
    },
    null,
    2,
  )};

const FALLBACK_QUEUE = ${JSON.stringify(safeQueue, null, 2)};

async function humanType(locator, text) {
  if (!text) return;
  try {
    await locator.waitFor({ state: 'visible', timeout: 2500 });
    await locator.click();
    await locator.fill('');
    await locator.type(String(text), { delay: 30 + Math.floor(Math.random() * 40) });
  } catch {}
}

async function run() {
  let candidate = FALLBACK_CANDIDATE;
  let queue = FALLBACK_QUEUE;
  try {
    const live = await (await fetch(\`\${BASE_URL}/api/automation/queue\`)).json();
    if (live?.queuedApps) queue = live.queuedApps;
    if (live?.candidate) candidate = live.candidate;
  } catch {}

  if (queue.length === 0) {
    console.log('No queued applications found.');
    return;
  }

  const resumePath = ['resume.pdf', 'Olugbemi_Moses_CV_Software_Engineer.pdf']
    .map((f) => path.resolve(f))
    .find((p) => fs.existsSync(p));

  const context = await chromium.launchPersistentContext('./browser-profile', {
    headless: false,
    viewport: { width: 1360, height: 860 },
  });

  for (const job of queue.slice(0, DAILY_LIMIT)) {
    const page = await context.newPage();
    try {
      await page.goto(job.applyUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(1800);
      const ghIframe = page.locator('iframe[title*="Application"], iframe#grnhse_iframe');
      const scope = (await ghIframe.count()) > 0 ? ghIframe.first().contentFrame() : page;

      const firstName = candidate.fullName.split(' ')[0] || candidate.fullName;
      const lastName = candidate.fullName.split(' ').slice(1).join(' ') || candidate.fullName;
      await humanType(scope.getByLabel(/full name/i).first(), candidate.fullName);
      await humanType(scope.getByLabel(/first name/i).first(), firstName);
      await humanType(scope.getByLabel(/last name/i).first(), lastName);
      await humanType(scope.getByLabel(/email/i).first(), candidate.email);
      await humanType(scope.getByLabel(/phone|mobile/i).first(), candidate.phone || '+2348141379869');
      await humanType(scope.getByLabel(/location|city/i).first(), candidate.location);
      await humanType(scope.getByLabel(/linkedin/i).first(), candidate.linkedinUrl);
      await humanType(scope.getByLabel(/github/i).first(), candidate.githubUrl);
      await humanType(scope.getByLabel(/cover letter|additional/i).first(), job.coverLetter || candidate.fallbackCoverLetter);

      if (resumePath) {
        const fileInput = scope.locator('input[type="file"]').first();
        if ((await fileInput.count()) > 0) await fileInput.setInputFiles(resumePath);
      }

      const submitBtn = scope.locator('button[type="submit"]:has-text("Submit"), button:has-text("Submit Application")').first();
      if ((await submitBtn.count()) > 0 && (await submitBtn.isVisible().catch(() => false))) {
        await submitBtn.click();
        await page.waitForTimeout(3000);
        await fetch(WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: job.id, status: 'Applied', notes: 'Auto-submitted via Playwright agent.' }),
        });
      }
    } catch (err) {
      console.error('Error:', job.company, err.message);
    } finally {
      await page.close();
    }
  }
  await context.close();
}

run();
`;
}

export function generateGoogleAppsScript(
  appBaseUrl: string,
  secret: string,
  recipientEmail: string,
): string {
  const endpoint = `${appBaseUrl.replace(/\/$/, "")}/api/emails/ingest`;

  return `/**
 * RemoteOps Zero-Cost Gmail Inbox Tracker & Real-Time Email Alerter
 * Paste ONLY into https://script.google.com (New Project -> Code.gs) — NOT inside your laptop folder.
 * Runs on Google's free cloud servers every 15 minutes even while your laptop is turned off.
 *
 * Setup:
 *  1. Go to https://script.google.com -> New Project -> Paste this entire script.
 *  2. Click Run -> select setupTriggerOnce() -> Authorize Gmail access.
 */

const WEBHOOK_ENDPOINT = ${JSON.stringify(endpoint)};
const WEBHOOK_SECRET = ${JSON.stringify(secret || "remoteops-local-secret")};
const ALERT_RECIPIENT = ${JSON.stringify(recipientEmail)};

const SEARCH_QUERY =
  'newer_than:2d (greenhouse OR lever OR ashby OR workday OR mercor OR alignerr OR "thank you for applying" OR "interview" OR "assessment") -label:RemoteOps-Processed';

function setupTriggerOnce() {
  ScriptApp.newTrigger('syncRecruiterUpdates')
    .timeBased()
    .everyMinutes(15)
    .create();
}

function classifyLocally(subject, body, sender) {
  const text = (subject + ' ' + body + ' ' + sender).toLowerCase();
  let status = 'Update';
  if (/offer|compensation|welcome aboard/.test(text)) status = 'Offer';
  else if (/interview|calendly|schedule a call|book a time|hiring manager/.test(text)) status = 'Interview';
  else if (/assessment|coding challenge|hackerrank|codility|take-home|mercor/.test(text)) status = 'Assessment';
  else if (/unfortunately|not moving forward|other candidates/.test(text)) status = 'Rejected';

  return {
    detectedStatus: status,
    matchedCompany: sender.replace(/<.*>/, '').trim() || 'Recruiter',
    matchedPlatform: /greenhouse|lever|ashby|mercor|alignerr/i.exec(text)?.[0] || 'Email',
    actionRequired: status === 'Interview' || status === 'Assessment' ? 'Reply / Complete within 24h' : 'Review email',
  };
}

function syncRecruiterUpdates() {
  let label = GmailApp.getUserLabelByName('RemoteOps-Processed');
  if (!label) {
    label = GmailApp.createLabel('RemoteOps-Processed');
  }

  const isPublicWebhook = !/localhost|127\\.0\\.0\\.1/i.test(WEBHOOK_ENDPOINT);
  const threads = GmailApp.search(SEARCH_QUERY, 0, 15);

  for (const thread of threads) {
    const messages = thread.getMessages();
    const latest = messages[messages.length - 1];
    const subject = latest.getSubject() || '';
    const sender = latest.getFrom() || '';
    const body = (latest.getPlainBody() || '').slice(0, 2500);

    let parsed = classifyLocally(subject, body, sender);

    if (isPublicWebhook) {
      try {
        const response = UrlFetchApp.fetch(WEBHOOK_ENDPOINT, {
          method: 'post',
          contentType: 'application/json',
          headers: { 'x-remoteops-secret': WEBHOOK_SECRET },
          payload: JSON.stringify({ subject, sender, body }),
          muteHttpExceptions: true,
        });
        const remote = JSON.parse(response.getContentText() || '{}');
        if (remote && remote.parsed) parsed = remote.parsed;
      } catch (err) {
        Logger.log('Webhook skipped, using local classification: ' + err);
      }
    }

    const status = parsed.detectedStatus || 'Update';
    if (status === 'Interview' || status === 'Assessment' || status === 'Offer') {
      MailApp.sendEmail({
        to: ALERT_RECIPIENT,
        subject: '[RemoteOps Alert: ' + status + '] ' + subject,
        body:
          'Detected Status: ' + status + '\\n' +
          'From: ' + parsed.matchedCompany + ' (' + parsed.matchedPlatform + ')\\n' +
          'Action: ' + parsed.actionRequired + '\\n\\n' +
          'Snippet:\\n' + body.slice(0, 600),
      });
    }

    thread.addLabel(label);
  }
}
`;
}

export function generateJobWatcherNodeScript(linkedinRssFeedUrl = ""): string {
  return `/**
 * RemoteOps 24/7 Free Job Watcher (Telegram + WhatsApp CallMeBot + LinkedIn RSS)
 * Run via GitHub Actions cron (.github/workflows/job-alerts.yml) or locally.
 */

const LINKEDIN_RSS_URL = (process.env.LINKEDIN_RSS_URL || ${JSON.stringify(linkedinRssFeedUrl)}).trim();
const TELEGRAM_BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const TELEGRAM_CHAT_ID = (process.env.TELEGRAM_CHAT_ID || '').trim();
const CALLMEBOT_PHONE = (process.env.CALLMEBOT_PHONE || '').trim();
const CALLMEBOT_API_KEY = (process.env.CALLMEBOT_API_KEY || '').trim();

const TARGET_KEYWORDS = /(junior|entry|associate|full[\\s-]?stack|frontend|backend|react|node|typescript|php|laravel|mysql|postgres|sql|software engineer|developer)/i;
const EXCLUDE_SENIOR = /\\b(senior|sr\\.|staff|principal|director|head of|vp|8\\+ years|10\\+ years)\\b/i;

async function sendTelegram(text) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.warn('Telegram skipped: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID secret is missing.');
    return false;
  }
  const res = await fetch(\`https://api.telegram.org/bot\${TELEGRAM_BOT_TOKEN}/sendMessage\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: TELEGRAM_CHAT_ID,
      text,
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) {
    console.error('Telegram API error:', res.status, await res.text());
    return false;
  }
  console.log('Telegram notification sent (200 OK).');
  return true;
}

async function sendWhatsApp(text) {
  if (!CALLMEBOT_PHONE || !CALLMEBOT_API_KEY) return false;
  const url = \`https://api.callmebot.com/whatsapp.php?phone=\${encodeURIComponent(CALLMEBOT_PHONE)}&text=\${encodeURIComponent(text)}&apikey=\${encodeURIComponent(CALLMEBOT_API_KEY)}\`;
  const res = await fetch(url);
  return res.ok;
}

async function main() {
  const matches = [];

  try {
    const res = await fetch('https://www.arbeitnow.com/api/job-board-api');
    const json = await res.json();
    for (const j of (json.data || []).slice(0, 40)) {
      if (TARGET_KEYWORDS.test(j.title) && !EXCLUDE_SENIOR.test(j.title) && (j.remote || j.visa_sponsorship)) {
        matches.push(\`[Arbeitnow\${j.visa_sponsorship ? ' · VISA' : ''}] \${j.title} @ \${j.company_name}\\n\${j.url}\`);
      }
    }
  } catch {}

  try {
    const res = await fetch('https://remotive.com/api/remote-jobs?category=software-dev&limit=35');
    const json = await res.json();
    for (const j of json.jobs || []) {
      if (TARGET_KEYWORDS.test(j.title) && !EXCLUDE_SENIOR.test(j.title)) {
        matches.push(\`[Remotive] \${j.title} @ \${j.company_name} (\${j.candidate_required_location})\\n\${j.url}\`);
      }
    }
  } catch {}

  try {
    const res = await fetch('https://himalayas.app/jobs/api?limit=30');
    const json = await res.json();
    for (const j of json.jobs || []) {
      const link = j.guid && String(j.guid).startsWith('http') ? j.guid : j.applicationLink;
      if (link && TARGET_KEYWORDS.test(j.title) && !EXCLUDE_SENIOR.test(j.title)) {
        matches.push(\`[Himalayas] \${j.title} @ \${j.companyName}\\n\${link}\`);
      }
    }
  } catch {}

  if (LINKEDIN_RSS_URL) {
    try {
      const xml = await (await fetch(LINKEDIN_RSS_URL)).text();
      const items = xml.match(/<item>([\\s\\S]*?)<\\/item>/gi) || [];
      for (const item of items.slice(0, 10)) {
        const title = (item.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1] || '').replace(/<!\\[CDATA\\[|\\]\\]>/g, '').trim();
        const link = (item.match(/<link[^>]*>([\\s\\S]*?)<\\/link>/i)?.[1] || '').replace(/<!\\[CDATA\\[|\\]\\]>/g, '').trim();
        if (title && link && TARGET_KEYWORDS.test(title) && !EXCLUDE_SENIOR.test(title)) {
          matches.push(\`[LinkedIn Alert] \${title}\\n\${link}\`);
        }
      }
    } catch {}
  }

  console.log('Total matched live roles:', matches.length);
  if (matches.length === 0) return;

  const digest = \`RemoteOps Job Alert (\${matches.length} live matches):\\n\\n\${matches.slice(0, 5).join('\\n\\n')}\`;
  await Promise.allSettled([sendTelegram(digest), sendWhatsApp(digest.slice(0, 900))]);
}

main();
`;
}

export function generateGitHubActionsJobWatcherYaml(): string {
  return `name: RemoteOps 24/7 Free Job Watcher

on:
  schedule:
    - cron: '*/30 * * * *' # Runs every 30 minutes for free on GitHub public repos
  workflow_dispatch:

jobs:
  watch-jobs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - name: Scan Free Remote & Relocation Feeds + Notify Telegram/WhatsApp
        env:
          TELEGRAM_BOT_TOKEN: \${{ secrets.TELEGRAM_BOT_TOKEN }}
          TELEGRAM_CHAT_ID: \${{ secrets.TELEGRAM_CHAT_ID }}
          CALLMEBOT_PHONE: \${{ secrets.CALLMEBOT_PHONE }}
          CALLMEBOT_API_KEY: \${{ secrets.CALLMEBOT_API_KEY }}
          LINKEDIN_RSS_URL: \${{ secrets.LINKEDIN_RSS_URL }}
        run: node scripts/job-watcher.mjs
`;
}

import { CandidateProfile, CVVariant, TrackedApplication } from '../types';

export function generatePlaywrightAgentScript(
  profile: CandidateProfile,
  cvs: CVVariant[],
  queuedApps: TrackedApplication[],
  appBaseUrl: string
): string {
  const safeQueue = queuedApps.slice(0, profile.dailyAutoApplyLimit || 12).map((app) => ({
    id: app.id,
    title: app.jobTitle,
    company: app.company,
    atsType: app.atsType,
    applyUrl: app.applyUrl,
    cvVariantName: app.cvVariantName,
    coverLetter: app.coverLetter ?? '',
  }));

  const defaultCv = cvs[0];

  return `/**
 * RemoteOps Zero-Cost Local Laptop Auto-Apply Companion (Playwright)
 * Runs on YOUR laptop using your residential IP & persistent browser session.
 * Features:
 *  - Greenhouse (iframe-aware), Lever, and Ashby form auto-fill
 *  - Human-like typing delays (35-85ms per keystroke)
 *  - Hard daily submission cap (${profile.dailyAutoApplyLimit} apps/day)
 *  - Human-in-the-Loop (HITL) pause before Submit for CAPTCHAs / Cloudflare / custom questions
 *  - Reports every application back to your RemoteOps Tracker webhook
 *
 * Setup (100% Free):
 *   npm init -y && npm install playwright
 *   npx playwright install chromium
 *   node auto-apply-agent.mjs
 */

import { chromium } from 'playwright';
import readline from 'node:readline/promises';
import path from 'node:path';

const WEBHOOK_URL = ${JSON.stringify(`${appBaseUrl.replace(/\/$/, '')}/api/applications/webhook`)};
const DAILY_LIMIT = ${profile.dailyAutoApplyLimit || 12};

const CANDIDATE = ${JSON.stringify(
    {
      fullName: profile.fullName,
      firstName: profile.fullName.split(' ')[0] || profile.fullName,
      lastName: profile.fullName.split(' ').slice(1).join(' ') || profile.fullName,
      email: profile.email,
      location: profile.location,
      githubUrl: profile.githubUrl,
      portfolioUrl: profile.portfolioUrl,
      linkedinUrl: profile.linkedinUrl,
      workAuthorizationNote: profile.workAuthorizationNote,
      resumePath: './resume.pdf', // Export your tailored PDF CV next to this script
      fallbackSummary: defaultCv?.summary ?? '',
    },
    null,
    2
  )};

const QUEUE = ${JSON.stringify(safeQueue, null, 2)};

async function humanType(locator, text) {
  if (!text) return;
  try {
    await locator.waitFor({ state: 'visible', timeout: 3000 });
    await locator.click();
    await locator.fill('');
    await locator.type(text, { delay: 35 + Math.floor(Math.random() * 50) });
  } catch {
    // Field may not exist on this specific form layout
  }
}

async function reportStatus(appId, status, notes) {
  try {
    await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: appId, status, notes }),
    });
  } catch (err) {
    console.warn('Webhook sync skipped:', err.message);
  }
}

async function fillCommonFields(scope, coverLetter) {
  await humanType(scope.getByLabel(/full name/i).first(), CANDIDATE.fullName);
  await humanType(scope.getByLabel(/first name/i).first(), CANDIDATE.firstName);
  await humanType(scope.getByLabel(/last name/i).first(), CANDIDATE.lastName);
  await humanType(scope.getByLabel(/email/i).first(), CANDIDATE.email);
  await humanType(scope.getByLabel(/location|city/i).first(), CANDIDATE.location);
  await humanType(scope.getByLabel(/linkedin/i).first(), CANDIDATE.linkedinUrl);
  await humanType(scope.getByLabel(/github/i).first(), CANDIDATE.githubUrl);
  await humanType(scope.getByLabel(/portfolio|website/i).first(), CANDIDATE.portfolioUrl);

  if (coverLetter) {
    await humanType(scope.getByLabel(/cover letter|additional information/i).first(), coverLetter);
  }

  try {
    const fileInput = scope.locator('input[type="file"]').first();
    if ((await fileInput.count()) > 0) {
      await fileInput.setInputFiles(path.resolve(CANDIDATE.resumePath));
    }
  } catch {
    console.log('No standard file input detected or resume.pdf missing—upload manually before submitting.');
  }
}

async function run() {
  if (QUEUE.length === 0) {
    console.log('No queued applications found. Queue jobs in RemoteOps first.');
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const context = await chromium.launchPersistentContext('./browser-profile', {
    headless: false,
    viewport: { width: 1360, height: 860 },
  });

  let processed = 0;
  for (const job of QUEUE.slice(0, DAILY_LIMIT)) {
    processed += 1;
    console.log(\`\\n[\${processed}/\${Math.min(QUEUE.length, DAILY_LIMIT)}] Opening \${job.title} @ \${job.company} (\${job.atsType})\`);
    const page = await context.newPage();

    try {
      await page.goto(job.applyUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(2000);

      const ghIframe = page.locator('iframe[title*="Application"], iframe#grnhse_iframe');
      const scope = (await ghIframe.count()) > 0 ? ghIframe.first().contentFrame() : page;

      await fillCommonFields(scope, job.coverLetter);

      console.log('Form pre-filled. Inspect custom screening questions / solve any CAPTCHA in the browser.');
      const answer = await rl.question('Press [Enter] after you submit in browser (or type "skip"): ');
      if (answer.trim().toLowerCase() === 'skip') {
        await reportStatus(job.id, 'Queued', 'Skipped during local HITL review.');
      } else {
        await reportStatus(job.id, 'Applied', \`Submitted via local Playwright HITL agent using \${job.cvVariantName}\`);
      }
    } catch (err) {
      console.error('Error processing', job.company, err.message);
    } finally {
      await page.close();
    }
  }

  rl.close();
  await context.close();
  console.log('Daily batch complete.');
}

run();
`;
}

export function generateGoogleAppsScript(
  appBaseUrl: string,
  secret: string,
  recipientEmail: string
): string {
  const endpoint = `${appBaseUrl.replace(/\/$/, '')}/api/emails/ingest`;

  return `/**
 * RemoteOps Zero-Cost Gmail Inbox Tracker & Real-Time Email Alerter
 * Runs inside script.google.com on Google's free tier (100 emails/day, free time trigger).
 * Also catches LinkedIn Job Alert emails automatically when forwarded/arriving in Gmail!
 *
 * Setup:
 *  1. Go to https://script.google.com -> New Project -> Paste this code.
 *  2. Run setupTriggerOnce() to check your inbox every 15 minutes automatically.
 */

const WEBHOOK_ENDPOINT = ${JSON.stringify(endpoint)};
const WEBHOOK_SECRET = ${JSON.stringify(secret || 'remoteops-local-secret')};
const ALERT_RECIPIENT = ${JSON.stringify(recipientEmail)};

const SEARCH_QUERY =
  'newer_than:2d (greenhouse OR lever OR ashby OR workday OR mercor OR alignerr OR "thank you for applying" OR "interview" OR "assessment") -label:RemoteOps-Processed';

function setupTriggerOnce() {
  ScriptApp.newTrigger('syncRecruiterUpdates')
    .timeBased()
    .everyMinutes(15)
    .create();
}

function syncRecruiterUpdates() {
  let label = GmailApp.getUserLabelByName('RemoteOps-Processed');
  if (!label) {
    label = GmailApp.createLabel('RemoteOps-Processed');
  }

  const threads = GmailApp.search(SEARCH_QUERY, 0, 15);
  for (const thread of threads) {
    const messages = thread.getMessages();
    const latest = messages[messages.length - 1];
    const subject = latest.getSubject() || '';
    const sender = latest.getFrom() || '';
    const body = (latest.getPlainBody() || '').slice(0, 2500);

    try {
      const response = UrlFetchApp.fetch(WEBHOOK_ENDPOINT, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-remoteops-secret': WEBHOOK_SECRET },
        payload: JSON.stringify({ subject, sender, body }),
        muteHttpExceptions: true,
      });

      const parsed = JSON.parse(response.getContentText() || '{}');
      const status = parsed.detectedStatus || 'Update';

      if (status === 'Interview' || status === 'Assessment' || status === 'Offer') {
        MailApp.sendEmail({
          to: ALERT_RECIPIENT,
          subject: '[RemoteOps Alert: ' + status + '] ' + subject,
          body:
            'Detected Status: ' + status + '\\n' +
            'Company/Platform: ' + (parsed.matchedCompany || 'Unknown') + ' (' + (parsed.matchedPlatform || 'Email') + ')\\n' +
            'Recommended Action: ' + (parsed.actionRequired || 'Check your inbox') + '\\n\\n' +
            'Snippet:\\n' + body.slice(0, 600),
        });
      }

      thread.addLabel(label);
    } catch (err) {
      Logger.log('Failed syncing thread: ' + err);
    }
  }
}
`;
}

export function generateJobWatcherNodeScript(linkedinRssFeedUrl = ''): string {
  return `/**
 * RemoteOps 24/7 Free Job Watcher (Telegram + WhatsApp CallMeBot + LinkedIn RSS)
 * Run via GitHub Actions cron (free!) or locally on your laptop.
 *
 * Env vars (set in GitHub Repo Secrets or local .env):
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
 *   CALLMEBOT_PHONE, CALLMEBOT_API_KEY (optional WhatsApp)
 *   LINKEDIN_RSS_URL (optional public RSS.app feed URL from a LinkedIn search - zero ban risk)
 */

const LINKEDIN_RSS_URL = process.env.LINKEDIN_RSS_URL || ${JSON.stringify(linkedinRssFeedUrl)};
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const CALLMEBOT_PHONE = process.env.CALLMEBOT_PHONE || '';
const CALLMEBOT_API_KEY = process.env.CALLMEBOT_API_KEY || '';

const TARGET_KEYWORDS = /(junior|entry|associate|full[\\s-]?stack|frontend|backend|react|node|typescript|postgres|sql)/i;
const EXCLUDE_SENIOR = /(staff|principal|director|head of|8\\+ years|10\\+ years)/i;

async function sendTelegram(text) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
  await fetch(\`https://api.telegram.org/bot\${TELEGRAM_BOT_TOKEN}/sendMessage\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: TELEGRAM_CHAT_ID,
      text,
      disable_web_page_preview: true,
    }),
  });
}

async function sendWhatsApp(text) {
  if (!CALLMEBOT_PHONE || !CALLMEBOT_API_KEY) return;
  const url = \`https://api.callmebot.com/whatsapp.php?phone=\${encodeURIComponent(CALLMEBOT_PHONE)}&text=\${encodeURIComponent(text)}&apikey=\${encodeURIComponent(CALLMEBOT_API_KEY)}\`;
  await fetch(url);
}

async function main() {
  const matches = [];

  // 1. Arbeitnow (Germany / Europe + Visa Sponsorship)
  try {
    const res = await fetch('https://www.arbeitnow.com/api/job-board-api');
    const json = await res.json();
    for (const j of (json.data || []).slice(0, 30)) {
      if (TARGET_KEYWORDS.test(j.title) && !EXCLUDE_SENIOR.test(j.title) && (j.remote || j.visa_sponsorship)) {
        matches.push(\`[Arbeitnow\${j.visa_sponsorship ? ' · VISA' : ''}] \${j.title} @ \${j.company_name}\\n\${j.url}\`);
      }
    }
  } catch {}

  // 2. Remotive
  try {
    const res = await fetch('https://remotive.com/api/remote-jobs?category=software-dev&limit=25');
    const json = await res.json();
    for (const j of json.jobs || []) {
      if (TARGET_KEYWORDS.test(j.title) && !EXCLUDE_SENIOR.test(j.title)) {
        matches.push(\`[Remotive] \${j.title} @ \${j.company_name} (\${j.candidate_required_location})\\n\${j.url}\`);
      }
    }
  } catch {}

  // 3. Optional Safe Public LinkedIn RSS Feed (generated via RSS.app on a public search URL)
  if (LINKEDIN_RSS_URL) {
    try {
      const xml = await (await fetch(LINKEDIN_RSS_URL)).text();
      const items = xml.match(/<item>([\\s\\S]*?)<\\/item>/gi) || [];
      for (const item of items.slice(0, 10)) {
        const title = (item.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1] || '').replace(/<!\\[CDATA\\[|\\]\\]>/g, '').trim();
        const link = (item.match(/<link[^>]*>([\\s\\S]*?)<\\/link>/i)?.[1] || '').replace(/<!\\[CDATA\\[|\\]\\]>/g, '').trim();
        if (title && link && TARGET_KEYWORDS.test(title)) {
          matches.push(\`[LinkedIn Alert] \${title}\\n\${link}\`);
        }
      }
    } catch {}
  }

  if (matches.length === 0) {
    console.log('No new junior/mid matches in this window.');
    return;
  }

  const digest = \`RemoteOps Job Alert (\${matches.length} top matches):\\n\\n\${matches.slice(0, 6).join('\\n\\n')}\`;
  await Promise.allSettled([sendTelegram(digest), sendWhatsApp(digest.slice(0, 900))]);
  console.log('Dispatched alert for', matches.length, 'matches.');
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

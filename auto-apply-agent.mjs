/**
 * RemoteOps Zero-Cost Local Laptop Auto-Apply Companion (Playwright)
 * Runs on YOUR laptop using your residential IP & persistent browser session.
 * Features:
 *  - Greenhouse (iframe-aware), Lever, and Ashby form auto-fill
 *  - Human-like typing delays (35-85ms per keystroke)
 *  - Hard daily submission cap (12 apps/day)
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

const WEBHOOK_URL = "http://localhost:3000/api/applications/webhook";
const DAILY_LIMIT = 12;

const CANDIDATE = {
  "fullName": "Olugbemi Moses",
  "firstName": "Olugbemi",
  "lastName": "Moses",
  "email": "olugbemimoses13@gmail.com",
  "location": "Yaba, Lagos, Nigeria (WAT / UTC+1)",
  "githubUrl": "https://github.com/moses-dev",
  "portfolioUrl": "https://moses-dev.vercel.app",
  "linkedinUrl": "https://linkedin.com/in/olugbemi-moses",
  "workAuthorizationNote": "Based in Lagos, Nigeria (UTC+1). Available immediately for global remote contractor/EOR roles (Deel, Remote.com, Wise) and open to UK, Germany (Chancenkarte/Blue Card), or EU visa-sponsored relocation.",
  "resumePath": "./resume.pdf",
  "fallbackSummary": "Full-Stack Software Engineer experienced building and maintaining production web applications, SaaS dashboards, billing workflows, and transactional backend APIs across React, TypeScript, Node.js/Express, PHP/Laravel, MySQL, SQLite, and Supabase. Proven ability to architect layered backends (routes, controllers, services, repositories, adapters), implement database transactions with row-level locking and idempotency, and adapt quickly across diverse product domains."
};

const QUEUE = [
  {
    "id": "app-1796774563089",
    "title": "AI Creative Engineer (Social Media)",
    "company": "Elvoro",
    "atsType": "Direct",
    "applyUrl": "https://weworkremotely.com/remote-jobs/elvoro-ai-creative-engineer-social-media?utm_source=rss&utm_medium=feed&utm_campaign=remote-back-end-programming-jobs",
    "cvVariantName": "Frontend Engineer (React / TypeScript / Zustand)",
    "coverLetter": ""
  },
  {
    "id": "app-1796774560665",
    "title": "Full-Stack Developer",
    "company": "Fluence International, Inc.",
    "atsType": "Direct",
    "applyUrl": "https://remotive.com/remote-jobs/software-development/full-stack-developer-2091165",
    "cvVariantName": "Generalist Full-Stack Engineer (React / TS / Node / Laravel)",
    "coverLetter": ""
  },
  {
    "id": "app-4",
    "title": "Junior Backend Developer (Visa Relocation — Germany)",
    "company": "Finch Berlin GmbH",
    "atsType": "Lever",
    "applyUrl": "https://jobs.lever.co/",
    "cvVariantName": "Backend & API Engineer (Node.js / Laravel / SQL)",
    "coverLetter": ""
  },
  {
    "id": "app-5",
    "title": "Junior Frontend Engineer (Remote)",
    "company": "Relay Labs",
    "atsType": "Ashby",
    "applyUrl": "https://jobs.ashbyhq.com/",
    "cvVariantName": "Frontend Engineer (React / TypeScript / Zustand)",
    "coverLetter": ""
  }
];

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
    console.log(`\n[${processed}/${Math.min(QUEUE.length, DAILY_LIMIT)}] Opening ${job.title} @ ${job.company} (${job.atsType})`);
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
        await reportStatus(job.id, 'Applied', `Submitted via local Playwright HITL agent using ${job.cvVariantName}`);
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

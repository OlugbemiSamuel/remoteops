/**
 * RemoteOps Hands-Free Local Laptop Auto-Apply Daemon (Playwright)
 *
 * Modes:
 *   npm run agent         -> Processes all currently Queued jobs automatically (auto-submits clean forms, skips/pings CAPTCHAs)
 *   npm run agent:watch   -> Runs continuously on your laptop, checking every 15 minutes for new Queued jobs
 *   node scripts/auto-apply-agent.mjs --hitl -> Pauses before Submit on every job for manual review
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const BASE_URL = (process.env.REMOTEOPS_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);
const AUTO_MODE =
  process.argv.includes("--auto") || !process.argv.includes("--hitl");
const WATCH_MODE = process.argv.includes("--watch");
const WATCH_INTERVAL_MS = 15 * 60 * 1000;

function findResumePath() {
  const candidates = [
    path.resolve("resume.pdf"),
    path.resolve("Olugbemi_Moses_CV_Software_Engineer.pdf"),
    path.resolve(
      "public/assets/aistudio/Olugbemi_Moses_CV_Software_Engineer_c249dae1.pdf",
    ),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function fetchLiveQueue() {
  const res = await fetch(`${BASE_URL}/api/automation/queue`);
  if (!res.ok) {
    throw new Error(
      `RemoteOps server returned HTTP ${res.status}. Make sure 'npm run dev' is running.`,
    );
  }
  return await res.json();
}

async function reportStatus(appId, status, notes, appliedUrl) {
  try {
    await fetch(`${BASE_URL}/api/applications/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: appId, status, notes, appliedUrl }),
    });
  } catch (err) {
    console.warn("Tracker sync warning:", err.message);
  }
}

async function askAiFieldAnswer(job, questionText) {
  try {
    const res = await fetch(`${BASE_URL}/api/ai/answer-field`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobTitle: job.title,
        company: job.company,
        question: questionText,
      }),
    });
    if (!res.ok) return "";
    const data = await res.json();
    return data.answer || "";
  } catch {
    return "";
  }
}

async function humanType(locator, text) {
  if (!text) return false;
  try {
    await locator.waitFor({ state: "visible", timeout: 2000 });
    await locator.click();
    await locator.fill("");
    await locator.type(String(text), {
      delay: 25 + Math.floor(Math.random() * 35),
    });
    return true;
  } catch {
    return false;
  }
}

async function followBoardApplyButton(context, page) {
  const url = page.url();
  let urlPath = "/";
  try {
    urlPath = new URL(url).pathname || "/";
  } catch {
    urlPath = "/";
  }
  if (
    urlPath === "/" ||
    /^https?:\/\/(www\.)?(arbeitnow\.com\/visa-sponsorship-jobs|himalayas\.app\/jobs\/software-engineer|remotive\.com\/remote-jobs\/software-dev)\/?$/i.test(
      url,
    )
  ) {
    return {
      page,
      mailto: null,
      skipReason:
        "Homepage or directory search page, not an individual job form",
    };
  }

  const isBoardListing =
    /(remotive\.com|arbeitnow\.com|himalayas\.app|remoteok\.com|weworkremotely\.com|jobicy\.com)/i.test(
      url,
    );
  if (!isBoardListing) {
    return { page, mailto: null, skipReason: null };
  }

  // Check if page itself offers a mailto apply address
  const mailtoHref = await page
    .locator('a[href^="mailto:"]')
    .first()
    .getAttribute("href")
    .catch(() => null);

  const applyLinkSelectors = [
    'a:has-text("Apply for this position")',
    'a:has-text("Apply for this job")',
    'a:has-text("Apply on company")',
    'a:has-text("Apply externally")',
    'a:has-text("Apply Now")',
    'a:has-text("Apply")',
    'button:has-text("Apply for this")',
    'button:has-text("Apply Now")',
  ];

  for (const sel of applyLinkSelectors) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) > 0 && (await loc.isVisible().catch(() => false))) {
      const href = await loc.getAttribute("href").catch(() => null);
      if (href && href.startsWith("mailto:")) {
        return {
          page,
          mailto: href.replace(/^mailto:/i, "").split("?")[0],
          skipReason: null,
        };
      }
      if (href && /^https?:\/\//i.test(href)) {
        if (/(linkedin\.com|accounts\.google)/i.test(href)) {
          return {
            page,
            mailto: null,
            skipReason: "Redirects to LinkedIn / OAuth login portal",
          };
        }
        try {
          await page.goto(href, {
            waitUntil: "domcontentloaded",
            timeout: 35000,
          });
          await page.waitForTimeout(1800);
          return { page, mailto: null, skipReason: null };
        } catch {
          // fall through to click
        }
      }

      const [popup] = await Promise.all([
        context.waitForEvent("page", { timeout: 6000 }).catch(() => null),
        loc.click().catch(() => null),
      ]);
      if (popup) {
        await popup.waitForLoadState("domcontentloaded").catch(() => {});
        await popup.waitForTimeout(1800);
        return { page: popup, mailto: null, skipReason: null };
      }
      await page.waitForTimeout(1800);
      return { page, mailto: null, skipReason: null };
    }
  }

  if (mailtoHref) {
    return {
      page,
      mailto: mailtoHref.replace(/^mailto:/i, "").split("?")[0],
      skipReason: null,
    };
  }
  return { page, mailto: null, skipReason: null };
}

async function hasBlocker(page, scope) {
  const bodyText = (
    (await page
      .locator("body")
      .innerText()
      .catch(() => "")) || ""
  ).toLowerCase();
  if (
    /sign in to apply|log in to apply|create an account to apply|sign up to apply|verify you are human|checking your browser/i.test(
      bodyText,
    )
  ) {
    return "Login or Cloudflare human verification required";
  }
  const captchaIframe = scope.locator(
    'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, .cf-turnstile',
  );
  if ((await captchaIframe.count()) > 0) {
    return "CAPTCHA detected";
  }
  return null;
}

async function fillApplicationForm(scope, candidate, job, resumePath) {
  const firstName = candidate.fullName.split(" ")[0] || candidate.fullName;
  const lastName =
    candidate.fullName.split(" ").slice(1).join(" ") || candidate.fullName;
  const phone = candidate.phone || "+2348141379869";
  let filledCount = 0;

  if (
    await humanType(
      scope.getByLabel(/full name|^name$/i).first(),
      candidate.fullName,
    )
  )
    filledCount++;
  if (await humanType(scope.getByLabel(/first name/i).first(), firstName))
    filledCount++;
  if (await humanType(scope.getByLabel(/last name/i).first(), lastName))
    filledCount++;
  if (await humanType(scope.getByLabel(/email/i).first(), candidate.email))
    filledCount++;
  if (
    await humanType(scope.getByLabel(/phone|mobile|whatsapp/i).first(), phone)
  )
    filledCount++;
  if (
    await humanType(
      scope.getByLabel(/location|city|country|address/i).first(),
      candidate.location,
    )
  )
    filledCount++;
  if (
    await humanType(
      scope.getByLabel(/linkedin/i).first(),
      candidate.linkedinUrl,
    )
  )
    filledCount++;
  if (await humanType(scope.getByLabel(/github/i).first(), candidate.githubUrl))
    filledCount++;
  if (
    await humanType(
      scope.getByLabel(/portfolio|website|personal url/i).first(),
      candidate.portfolioUrl,
    )
  )
    filledCount++;

  // Handle numeric experience fields cleanly
  const expInput = scope
    .getByLabel(/years.*experience|experience.*years/i)
    .first();
  if (await humanType(expInput, String(candidate.yearsExperience || 1)))
    filledCount++;

  // Try country / location dropdowns
  const selects = scope.locator("select:visible");
  const selCount = Math.min(await selects.count(), 8);
  for (let i = 0; i < selCount; i++) {
    const sel = selects.nth(i);
    const labelText = await sel
      .evaluate((el) => {
        const id = el.getAttribute("id");
        const lbl = id
          ? document.querySelector(`label[for="${id}"]`)?.textContent
          : "";
        return `${lbl || ""} ${el.name || ""} ${el.id || ""}`.toLowerCase();
      })
      .catch(() => "");

    if (/country|location|reside/i.test(labelText)) {
      const options = await sel
        .locator("option")
        .allTextContents()
        .catch(() => []);
      const nigeriaOpt = options.find((o) => /nigeria/i.test(o));
      if (nigeriaOpt) {
        await sel.selectOption({ label: nigeriaOpt }).catch(() => {});
        filledCount++;
      }
    }
  }

  // Check privacy / GDPR / consent checkboxes when explicitly required
  const reqCheckboxes = scope.locator(
    'input[type="checkbox"][required]:visible',
  );
  const cbCount = await reqCheckboxes.count();
  for (let i = 0; i < cbCount; i++) {
    const cb = reqCheckboxes.nth(i);
    const checked = await cb.isChecked().catch(() => false);
    if (!checked) {
      await cb.check().catch(() => {});
    }
  }

  const letter = job.coverLetter || candidate.fallbackCoverLetter;
  if (letter) {
    if (
      await humanType(
        scope
          .getByLabel(/cover letter|additional information|message to hiring/i)
          .first(),
        letter,
      )
    ) {
      filledCount++;
    }
  }

  // Answer common work authorization / sponsorship / why us textareas cleanly
  const textareas = scope.locator("textarea");
  const taCount = Math.min(await textareas.count(), 4);
  for (let i = 0; i < taCount; i++) {
    const ta = textareas.nth(i);
    const val = await ta.inputValue().catch(() => "");
    if (val.trim()) continue;
    const labelText = await ta
      .evaluate((el) => {
        const id = el.getAttribute("id");
        const lbl = id
          ? document.querySelector(`label[for="${id}"]`)?.textContent
          : "";
        return (
          lbl ||
          el.getAttribute("placeholder") ||
          el.getAttribute("aria-label") ||
          ""
        ).trim();
      })
      .catch(() => "");
    if (!labelText) continue;
    if (/cover letter|additional/i.test(labelText)) {
      if (await humanType(ta, letter)) filledCount++;
    } else if (
      /why|experience|project|tell us|describe|motivation|visa|authorization/i.test(
        labelText,
      )
    ) {
      const aiAnswer = await askAiFieldAnswer(job, labelText);
      if (aiAnswer && (await humanType(ta, aiAnswer))) filledCount++;
    }
  }

  if (resumePath) {
    try {
      const fileInput = scope.locator('input[type="file"]').first();
      if ((await fileInput.count()) > 0) {
        await fileInput.setInputFiles(resumePath);
        filledCount++;
      }
    } catch {
      console.log("Could not auto-attach PDF on this field layout.");
    }
  }

  return filledCount;
}

async function tryAutoSubmit(scope, page, filledCount) {
  if (filledCount === 0) {
    return {
      submitted: false,
      reason: "No standard ATS application inputs detected on landing page",
    };
  }

  const submitCandidates = [
    scope.locator('button[type="submit"]:has-text("Submit")').first(),
    scope.locator('button:has-text("Submit Application")').first(),
    scope.locator('button:has-text("Send Application")').first(),
    scope.locator('input[type="submit"][value*="Submit" i]').first(),
    scope.locator('input[type="submit"][value*="Apply" i]').first(),
  ];

  let submitBtn = null;
  for (const btn of submitCandidates) {
    if ((await btn.count()) > 0 && (await btn.isVisible().catch(() => false))) {
      submitBtn = btn;
      break;
    }
  }
  if (!submitBtn) {
    return {
      submitted: false,
      reason: `Filled ${filledCount} field(s), but no clear Submit button found`,
    };
  }

  // Ensure no empty required inputs remain unfilled
  const missingRequired = await scope
    .locator(
      "input[required]:visible, select[required]:visible, textarea[required]:visible",
    )
    .evaluateAll((els) =>
      els
        .filter((el) => {
          if (el.type === "file") return !(el.files && el.files.length > 0);
          if (el.type === "checkbox" || el.type === "radio") return !el.checked;
          return !String(el.value || "").trim();
        })
        .map((el) => el.name || el.id || el.placeholder || "required field"),
    )
    .catch(() => []);

  if (missingRequired.length > 0) {
    return {
      submitted: false,
      reason: `Filled ${filledCount} field(s); missing mandatory fields: ${missingRequired.slice(0, 3).join(", ")}`,
    };
  }

  await submitBtn.click();
  await page.waitForTimeout(3500);

  const afterText = (
    (await page
      .locator("body")
      .innerText()
      .catch(() => "")) || ""
  ).toLowerCase();
  if (
    /thank you|application received|successfully submitted|we have received your application/i.test(
      afterText,
    )
  ) {
    return { submitted: true, reason: "Confirmed submission message detected" };
  }
  return {
    submitted: true,
    reason: `Filled ${filledCount} field(s) & clicked Submit (verify email receipt)`,
  };
}

async function processBatchOnce() {
  let playwright;
  try {
    playwright = await import("playwright");
  } catch {
    console.error(
      "\nPlaywright is not installed yet. Run:\n  npm install --no-save playwright\n  npx playwright install chromium\n",
    );
    process.exitCode = 1;
    return;
  }

  const queueData = await fetchLiveQueue();
  const queued = (queueData.queuedApps || []).slice(
    0,
    queueData.dailyAutoApplyLimit || 12,
  );
  if (queued.length === 0) {
    console.log(
      `[${new Date().toLocaleTimeString()}] No actionable ATS forms Queued right now. Click Sync Live Feeds to discover direct job forms.`,
    );
    return;
  }

  const resumePath = findResumePath();
  if (!resumePath) {
    console.warn(
      "Warning: resume.pdf not found in folder. Forms will still fill text fields.",
    );
  } else {
    console.log("Using PDF resume:", resumePath);
  }

  const rl = AUTO_MODE
    ? null
    : readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });

  const context = await playwright.chromium.launchPersistentContext(
    "./browser-profile",
    {
      headless: false,
      viewport: { width: 1360, height: 860 },
    },
  );

  let idx = 0;
  for (const job of queued) {
    idx += 1;
    console.log(
      `\n[${idx}/${queued.length}] Opening ${job.title} @ ${job.company}`,
    );
    let page = await context.newPage();

    try {
      await page.goto(job.applyUrl, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      await page.waitForTimeout(1800);

      const resolved = await followBoardApplyButton(context, page);
      page = resolved.page;
      const finalUrl = page.url();

      if (resolved.skipReason) {
        console.log(
          `Skipped (${resolved.skipReason}) for ${job.company}: ${finalUrl}`,
        );
        await reportStatus(
          job.id,
          "Queued",
          `Needs manual review (${resolved.skipReason}) — ${finalUrl}`,
          finalUrl,
        );
        continue;
      }

      if (resolved.mailto) {
        console.log(`Direct Email Role: ${resolved.mailto} for ${job.company}`);
        await reportStatus(
          job.id,
          "Queued",
          `Company applies via email (${resolved.mailto}). Send your tailored CV & cover letter to ${resolved.mailto}.`,
          finalUrl,
        );
        continue;
      }

      const ghIframe = page.locator(
        'iframe[title*="Application"], iframe#grnhse_iframe',
      );
      const scope =
        (await ghIframe.count()) > 0 ? ghIframe.first().contentFrame() : page;

      const blocker = await hasBlocker(page, scope);
      if (blocker) {
        console.log(`Paused (${blocker}) for ${job.company}: ${finalUrl}`);
        await reportStatus(
          job.id,
          "Queued",
          `Needs 30s manual finish (${blocker}) — open ${finalUrl}`,
          finalUrl,
        );
        if (rl) {
          const ans = await rl.question(
            'Complete manually in browser & press [Enter] (or type "skip"): ',
          );
          if (ans.trim().toLowerCase() !== "skip") {
            await reportStatus(
              job.id,
              "Applied",
              `Submitted manually during HITL review.`,
              finalUrl,
            );
          }
        }
        continue;
      }

      const filledCount = await fillApplicationForm(
        scope,
        queueData.candidate,
        job,
        resumePath,
      );

      if (AUTO_MODE && queueData.autoSubmitCleanForms !== false) {
        const submitResult = await tryAutoSubmit(scope, page, filledCount);
        if (submitResult.submitted) {
          console.log(
            `AUTO-APPLIED: ${job.title} @ ${job.company} (${submitResult.reason})`,
          );
          await reportStatus(
            job.id,
            "Applied",
            `Auto-submitted by RemoteOps laptop agent (${submitResult.reason}).`,
            finalUrl,
          );
        } else {
          console.log(
            `Skipped auto-submit (${submitResult.reason}) for ${job.company}`,
          );
          await reportStatus(
            job.id,
            "Queued",
            `Needs quick check (${submitResult.reason}): ${finalUrl}`,
            finalUrl,
          );
        }
      } else if (rl) {
        const ans = await rl.question(
          'Inspect & submit in browser, then press [Enter] (or type "skip"): ',
        );
        if (ans.trim().toLowerCase() !== "skip") {
          await reportStatus(
            job.id,
            "Applied",
            `Submitted via Playwright HITL review.`,
            finalUrl,
          );
        }
      }
    } catch (err) {
      console.error(`Error on ${job.company}:`, err.message);
    } finally {
      await page.close().catch(() => {});
    }
  }

  if (rl) rl.close();
  await context.close().catch(() => {});
  console.log("\nAuto-apply batch finished.");
}

async function main() {
  await processBatchOnce();
  if (WATCH_MODE) {
    console.log(
      "Watch mode active: scanning every 15 minutes for newly queued jobs...",
    );
    setInterval(() => {
      processBatchOnce().catch((err) =>
        console.error("Watch cycle error:", err.message),
      );
    }, WATCH_INTERVAL_MS);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

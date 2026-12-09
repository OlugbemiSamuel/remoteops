/**
 * RemoteOps 24/7 Free Job Watcher (Telegram + Optional WhatsApp + LinkedIn RSS)
 * Runs via GitHub Actions cron (.github/workflows/job-alerts.yml) or locally (`node scripts/job-watcher.mjs`).
 */

const LINKEDIN_RSS_URL = (process.env.LINKEDIN_RSS_URL || "").trim();
const TELEGRAM_BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const TELEGRAM_CHAT_ID = (process.env.TELEGRAM_CHAT_ID || "").trim();
const CALLMEBOT_PHONE = (process.env.CALLMEBOT_PHONE || "").trim();
const CALLMEBOT_API_KEY = (process.env.CALLMEBOT_API_KEY || "").trim();

const TARGET_KEYWORDS =
  /(junior|entry|associate|full[\s-]?stack|frontend|backend|react|node|typescript|php|laravel|mysql|postgres|sql|software engineer|developer)/i;
const EXCLUDE_SENIOR =
  /\b(senior|sr\.|staff|principal|director|head of|vp|8\+ years|10\+ years)\b/i;

async function sendTelegram(text) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.warn(
      "Telegram skipped: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID secret is missing in GitHub Actions / .env.",
    );
    return false;
  }
  const res = await fetch(
    `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text,
        disable_web_page_preview: true,
      }),
    },
  );
  if (!res.ok) {
    console.error("Telegram API error:", res.status, await res.text());
    return false;
  }
  console.log("Telegram notification sent (200 OK).");
  return true;
}

async function sendWhatsApp(text) {
  if (!CALLMEBOT_PHONE || !CALLMEBOT_API_KEY) return false;
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
    CALLMEBOT_PHONE,
  )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(CALLMEBOT_API_KEY)}`;
  const res = await fetch(url);
  if (res.ok) console.log("WhatsApp notification sent.");
  return res.ok;
}

async function main() {
  const matches = [];

  // 1. Arbeitnow (Germany / Europe + Visa Sponsorship)
  try {
    const res = await fetch("https://www.arbeitnow.com/api/job-board-api");
    const json = await res.json();
    for (const j of (json.data || []).slice(0, 40)) {
      if (
        TARGET_KEYWORDS.test(j.title) &&
        !EXCLUDE_SENIOR.test(j.title) &&
        (j.remote || j.visa_sponsorship)
      ) {
        matches.push(
          `[Arbeitnow${j.visa_sponsorship ? " · VISA" : ""}] ${j.title} @ ${j.company_name}\n${j.url}`,
        );
      }
    }
  } catch (err) {
    console.warn("Arbeitnow fetch skipped:", err.message);
  }

  // 2. Remotive
  try {
    const res = await fetch(
      "https://remotive.com/api/remote-jobs?category=software-dev&limit=35",
    );
    const json = await res.json();
    for (const j of json.jobs || []) {
      if (TARGET_KEYWORDS.test(j.title) && !EXCLUDE_SENIOR.test(j.title)) {
        matches.push(
          `[Remotive] ${j.title} @ ${j.company_name} (${j.candidate_required_location})\n${j.url}`,
        );
      }
    }
  } catch (err) {
    console.warn("Remotive fetch skipped:", err.message);
  }

  // 3. Himalayas
  try {
    const res = await fetch("https://himalayas.app/jobs/api?limit=30");
    const json = await res.json();
    for (const j of json.jobs || []) {
      const link =
        j.guid && String(j.guid).startsWith("http")
          ? j.guid
          : j.applicationLink;
      if (
        link &&
        TARGET_KEYWORDS.test(j.title) &&
        !EXCLUDE_SENIOR.test(j.title)
      ) {
        matches.push(`[Himalayas] ${j.title} @ ${j.companyName}\n${link}`);
      }
    }
  } catch (err) {
    console.warn("Himalayas fetch skipped:", err.message);
  }

  // 4. Optional Safe Public LinkedIn RSS Feed (generated via RSS.app on a public search URL)
  if (LINKEDIN_RSS_URL) {
    try {
      const xml = await (await fetch(LINKEDIN_RSS_URL)).text();
      const items = xml.match(/<item>([\s\S]*?)<\/item>/gi) || [];
      for (const item of items.slice(0, 10)) {
        const title = (
          item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ""
        )
          .replace(/<!\[CDATA\[|\]\]>/g, "")
          .trim();
        const link = (item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || "")
          .replace(/<!\[CDATA\[|\]\]>/g, "")
          .trim();
        if (
          title &&
          link &&
          TARGET_KEYWORDS.test(title) &&
          !EXCLUDE_SENIOR.test(title)
        ) {
          matches.push(`[LinkedIn Alert] ${title}\n${link}`);
        }
      }
    } catch (err) {
      console.warn("LinkedIn RSS fetch skipped:", err.message);
    }
  }

  console.log(`Total matched live roles: ${matches.length}`);
  if (matches.length === 0) {
    console.log("No new junior/mid matches in this window.");
    return;
  }

  const digest = `RemoteOps Job Alert (${matches.length} live matches):\n\n${matches
    .slice(0, 5)
    .join("\n\n")}`;
  await Promise.allSettled([
    sendTelegram(digest),
    sendWhatsApp(digest.slice(0, 900)),
  ]);
}

main();

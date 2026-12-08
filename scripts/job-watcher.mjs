/**
 * RemoteOps 24/7 Free Job Watcher (Telegram + WhatsApp CallMeBot + LinkedIn RSS)
 * Run via GitHub Actions cron (free!) or locally on your laptop.
 *
 * Env vars (set in GitHub Repo Secrets or local .env):
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
 *   CALLMEBOT_PHONE, CALLMEBOT_API_KEY (optional WhatsApp)
 *   LINKEDIN_RSS_URL (optional public RSS.app feed URL from a LinkedIn search - zero ban risk)
 */

const LINKEDIN_RSS_URL = process.env.LINKEDIN_RSS_URL || "";
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || "";
const CALLMEBOT_PHONE = process.env.CALLMEBOT_PHONE || "";
const CALLMEBOT_API_KEY = process.env.CALLMEBOT_API_KEY || "";

const TARGET_KEYWORDS =
  /(junior|entry|associate|full[\s-]?stack|frontend|backend|react|node|typescript|postgres|sql)/i;
const EXCLUDE_SENIOR =
  /(staff|principal|director|head of|8\+ years|10\+ years)/i;

async function sendTelegram(text) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
  await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: TELEGRAM_CHAT_ID,
      text,
      disable_web_page_preview: true,
    }),
  });
}

async function sendWhatsApp(text) {
  if (!CALLMEBOT_PHONE || !CALLMEBOT_API_KEY) return;
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(CALLMEBOT_PHONE)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(CALLMEBOT_API_KEY)}`;
  await fetch(url);
}

async function main() {
  const matches = [];

  // 1. Arbeitnow (Germany / Europe + Visa Sponsorship)
  try {
    const res = await fetch("https://www.arbeitnow.com/api/job-board-api");
    const json = await res.json();
    for (const j of (json.data || []).slice(0, 30)) {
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
  } catch {}

  // 2. Remotive
  try {
    const res = await fetch(
      "https://remotive.com/api/remote-jobs?category=software-dev&limit=25",
    );
    const json = await res.json();
    for (const j of json.jobs || []) {
      if (TARGET_KEYWORDS.test(j.title) && !EXCLUDE_SENIOR.test(j.title)) {
        matches.push(
          `[Remotive] ${j.title} @ ${j.company_name} (${j.candidate_required_location})\n${j.url}`,
        );
      }
    }
  } catch {}

  // 3. Optional Safe Public LinkedIn RSS Feed (generated via RSS.app on a public search URL)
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
        if (title && link && TARGET_KEYWORDS.test(title)) {
          matches.push(`[LinkedIn Alert] ${title}\n${link}`);
        }
      }
    } catch {}
  }

  if (matches.length === 0) {
    console.log("No new junior/mid matches in this window.");
    return;
  }

  const digest = `RemoteOps Job Alert (${matches.length} top matches):\n\n${matches.slice(0, 6).join("\n\n")}`;
  await Promise.allSettled([
    sendTelegram(digest),
    sendWhatsApp(digest.slice(0, 900)),
  ]);
  console.log("Dispatched alert for", matches.length, "matches.");
}

main();

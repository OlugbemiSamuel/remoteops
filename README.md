# RemoteOps — Zero-Cost Job Discovery, ATS Optimizer & Laptop Control

Built for **Olugbemi Moses** (`olugbemimoses13@gmail.com`) — targeting Generalist Full-Stack, Frontend, Backend, Mercor/Alignerr, Nigerian remote/hybrid, and UK/Germany/Europe visa-sponsorship roles.

> **Security Rule:** NEVER paste or send your `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `CALLMEBOT_API_KEY`, or Gmail `SMTP_PASS` into chat or commit `.env` to GitHub. Keep secrets strictly inside your local `.env` file and your GitHub Repository Secrets.

## 1. Put This Project Into VS Code on Your Laptop ($0)

1. In Google AI Studio, click **Download / Export project** (ZIP) — or push directly if connected to GitHub.
2. Create a **new empty folder** on your laptop (for example `C:\Users\<You>\Projects\remoteops`) and extract the ZIP into that folder.
3. Open **VS Code** → **File → Open Folder...** → select your `remoteops` folder.
4. Open the VS Code terminal (`Ctrl + \``) and run:

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## 2. Create a New GitHub Repo & Push Your Code

1. Go to [github.com/new](https://github.com/new), name it `remoteops` (Public gives unlimited free GitHub Actions minutes; `.gitignore` already ignores `.env` and `data/`), and click **Create repository**.
2. Back in your VS Code terminal inside `remoteops`:

```bash
git init
git add .
git commit -m "Initial RemoteOps workspace"
git branch -M main
git remote add origin https://github.com/<your-username>/remoteops.git
git push -u origin main
```

## 3. Where to Get Each Free Key / Token (Do Not Share Them!)

### A. `GEMINI_API_KEY` (Free AI CV Tailoring & Mock Interview Grading)
1. Sign in at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Click **Create API key** → choose a project → copy the key into `.env` (`GEMINI_API_KEY="..."`).
3. RemoteOps uses `gemini-4-hydrogen` on the server. All ATS keyword scoring, job discovery, tracker, and script generation also work offline without an API key.

### B. `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` (Recommended Instant Phone Alerts)
1. Open Telegram and search for **`@BotFather`** (verified blue check).
2. Send `/newbot`, pick a display name (e.g., `Moses Job Alerts`) and a username ending in `bot` (e.g., `moses_remoteops_bot`). Copy the **HTTP API token** → `TELEGRAM_BOT_TOKEN`.
3. Open your new bot link (`t.me/<your_bot_username>`) and tap **Start** (send any message like `hi`).
4. Search Telegram for **`@userinfobot`**, send `/start`, and copy the numeric **Id** → `TELEGRAM_CHAT_ID`.

### C. `CALLMEBOT_PHONE` & `CALLMEBOT_API_KEY` (Optional WhatsApp Alerts)
1. Add CallMeBot's official WhatsApp number (check [callmebot.com/blog/free-api-whatsapp-messages/](https://www.callmebot.com/blog/free-api-whatsapp-messages/) for the active number, e.g. `+34 644 71 98 38`) to your contacts.
2. Send `I allow callmebot to send me messages` to that contact on WhatsApp.
3. CallMeBot replies with your API key → put that in `CALLMEBOT_API_KEY` and your phone in international digits without `+` (e.g., `2348141379869`) in `CALLMEBOT_PHONE`.

### D. `SMTP_PASS` (Free Gmail SMTP Sending)
1. Go to [myaccount.google.com/security](https://myaccount.google.com/security) and ensure **2-Step Verification** is turned ON.
2. Search **"App Passwords"** in your Google Account search bar, create one named `RemoteOps`, and copy the 16-character code (remove spaces) into `.env` as `SMTP_PASS`.
3. Also install `gmail-tracker-alerts.gs` (downloadable inside **Laptop Control**) at [script.google.com](https://script.google.com) to scan recruiter replies in Gmail every 15 minutes.

## 4. Safe LinkedIn Monitoring & 24/7 GitHub Actions Alerts

- **Never** scrape LinkedIn while logged in. Copy a logged-out public search URL, convert it to RSS on `rss.app`, and save that feed URL into **Laptop Control** (`linkedinRssFeedUrl`) + GitHub Secrets (`LINKEDIN_RSS_URL`).
- Copy `scripts/job-watcher.mjs` and `.github/workflows/job-alerts.yml` (from **Laptop Control**) into your repo, add your keys under GitHub **Settings → Secrets and variables → Actions**, and GitHub will check feeds every 30 minutes even when your laptop is off.

## 5. Run Playwright Laptop Auto-Apply Companion

```bash
mkdir laptop-agent && cd laptop-agent
npm init -y && npm install playwright
npx playwright install chromium
# Place auto-apply-agent.mjs (downloaded from Laptop Control) and resume.pdf here
node auto-apply-agent.mjs
```

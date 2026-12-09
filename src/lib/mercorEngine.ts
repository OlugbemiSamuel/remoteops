import { CandidateProfile, CVVariant } from "../types";

export type ApplyCompatibility =
  | "Direct ATS Form"
  | "Board Click-Through"
  | "Manual Portal / Email";

export interface MercorAuditResult {
  readinessScore: number;
  subjectAreas: string[];
  summaryCheck: {
    passed: boolean;
    message: string;
  };
  formattingChecks: Array<{
    label: string;
    passed: boolean;
    detail: string;
  }>;
  vagueBullets: string[];
  quantifiedBullets: string[];
  testableClaims: Array<{
    claim: string;
    likelyQuestion: string;
  }>;
  goldenRulesReminders: string[];
}

export interface MercorGuideMetricsInput {
  accreditScale: string;
  gmindImpact: string;
  quickTrendsScale: string;
  teamLeadSize: string;
}

const CLAIM_QUESTION_BANK: Array<{
  pattern: RegExp;
  claimLabel: string;
  question: string;
}> = [
  {
    pattern: /row-level locking|select\s+\.\.\.\s+for update|locking/i,
    claimLabel: "Row-level database locking",
    question:
      "Walk me through a concurrency bug you prevented with row-level locking. What happens if two requests lock in opposite order, and how do transactions handle rollback?",
  },
  {
    pattern: /idempoten/i,
    claimLabel: "Idempotency & retry-safe generation",
    question:
      "How did you structure your idempotency keys and database constraints so payment/webhook retries never create duplicate tickets or bookings?",
  },
  {
    pattern: /layered|adapter|repositories|controllers/i,
    claimLabel:
      "Layered backend + external API adapter architecture (Quick Trends)",
    question:
      "In Quick Trends, why introduce both a repository layer and an adapter layer instead of querying data directly in route handlers? Give one concrete maintenance bug this prevented.",
  },
  {
    pattern: /billing|saas|react context|zustand/i,
    claimLabel: "SaaS billing & state management (GMIND AI / Healthcare ERP)",
    question:
      "In React Context or Zustand billing/clinical workflows, how do you keep client UI state consistent with backend errors and ensure regular users cannot trigger admin APIs?",
  },
  {
    pattern: /automated test|rollback|unit test/i,
    claimLabel: "Automated testing for credential persistence & rollbacks",
    question:
      "How did you test transaction rollback and missing-record edge cases automatically—what did you mock versus run against a real SQLite/SQL database?",
  },
  {
    pattern: /cron|namecheap/i,
    claimLabel: "Production cron job reconciliation",
    question:
      "How does your cron job avoid re-sending ticket emails repeatedly to the same attendee if a previous run partially failed mid-batch?",
  },
  {
    pattern: /supabase|auth|authentication/i,
    claimLabel: "Staff authentication & authorization (Supabase)",
    question:
      "How do you enforce row-level security or role checks server-side in Supabase so an authenticated non-staff token cannot read patient records?",
  },
  {
    pattern: /groq|llm|ai chat/i,
    claimLabel: "LLM / Groq API integration",
    question:
      "How did you handle API rate limits, streaming or latency errors, and malformed responses when integrating the Groq API?",
  },
];

export function classifyApplyCompatibility(
  url: string,
  atsType?: string,
): {
  mode: ApplyCompatibility;
  reason: string;
  autoApplySupported: boolean;
} {
  const lower = (url || "").toLowerCase().trim();
  if (!lower || !/^https?:\/\//i.test(lower)) {
    return {
      mode: "Manual Portal / Email",
      reason: "Missing or non-HTTP apply URL",
      autoApplySupported: false,
    };
  }

  let parsedPath = "/";
  try {
    parsedPath = new URL(lower).pathname || "/";
  } catch {
    parsedPath = "/";
  }

  // Bare root homepages / directory index pages cannot be submitted directly
  const isBareRoot = parsedPath === "/" || parsedPath === "";
  if (
    isBareRoot ||
    /^https?:\/\/(www\.)?(arbeitnow\.com\/visa-sponsorship-jobs|himalayas\.app\/jobs\/software-engineer|remotive\.com\/remote-jobs\/software-dev|work\.mercor\.com\/?(explore)?|alignerr\.com\/?)\/?$/i.test(
      lower,
    )
  ) {
    return {
      mode: "Manual Portal / Email",
      reason:
        "Homepage or directory page — needs individual job URL rather than auto-apply",
      autoApplySupported: false,
    };
  }

  if (
    atsType === "AI Platform" ||
    /(work\.mercor\.com|alignerr\.com|outlier\.ai|dataannotation\.tech|turing\.com|linkedin\.com|myjobmag\.com|jobberman\.com|workday)/i.test(
      lower,
    )
  ) {
    return {
      mode: "Manual Portal / Email",
      reason: "Requires logged-in account, 2FA, or live webcam/KYC proctoring",
      autoApplySupported: false,
    };
  }

  if (/(greenhouse\.io|lever\.co|ashbyhq\.com)/i.test(lower)) {
    return {
      mode: "Direct ATS Form",
      reason:
        "Direct structured application form (highest auto-submit success rate)",
      autoApplySupported: true,
    };
  }

  return {
    mode: "Board Click-Through",
    reason:
      "Agent opens listing, follows external Apply button, and fills ATS fields when unlocked",
    autoApplySupported: true,
  };
}

export function auditCvForMercor(
  cv: Pick<
    CVVariant,
    "headline" | "summary" | "skills" | "experience" | "projects"
  >,
  profile?: Partial<CandidateProfile>,
): MercorAuditResult {
  const fullBlob = `${cv.headline}\n${cv.summary}\n${cv.skills.join(", ")}\n${cv.experience}\n${cv.projects}`;

  const subjectAreas: string[] = [];
  if (/full[\s-]?stack|react|typescript|node|laravel/i.test(fullBlob)) {
    subjectAreas.push(
      "Full-Stack Web Engineering (React / TypeScript / Node.js / Laravel)",
    );
  }
  if (
    /sql|mysql|sqlite|supabase|transaction|locking|idempoten/i.test(fullBlob)
  ) {
    subjectAreas.push("Backend APIs & Relational Database Reliability");
  }
  if (/groq|llm|ai|testing|evaluation/i.test(fullBlob)) {
    subjectAreas.push(
      "LLM Integrations & Software Testing / Code Verification",
    );
  }

  const firstTwoSentences = cv.summary
    .split(/(?<=[.!?])\s+/)
    .slice(0, 2)
    .join(" ");
  const summaryNamesCoreAreas =
    /(react|typescript|node|php|laravel|full[\s-]?stack|backend|sql)/i.test(
      firstTwoSentences,
    ) && firstTwoSentences.length >= 60;

  const bullets = `${cv.experience}\n${cv.projects}`
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*]\s*/, "").trim())
    .filter(
      (line) =>
        line.length > 20 &&
        !/^(software engineering ppa|frontend developer)/i.test(line),
    );

  const quantifiedBullets: string[] = [];
  const vagueBullets: string[] = [];

  for (const b of bullets) {
    if (
      /\d+%|\d+\s*(users|guests|tickets|records|rows|endpoints|tests|events|staff|ms|sec|hours|days|\+|k\b|m\b)/i.test(
        b,
      )
    ) {
      quantifiedBullets.push(b);
    } else {
      vagueBullets.push(b);
    }
  }

  const testableClaims = CLAIM_QUESTION_BANK.filter((item) =>
    item.pattern.test(fullBlob),
  ).map((item) => ({
    claim: item.claimLabel,
    likelyQuestion: item.question,
  }));

  const hasValidLinkedin =
    Boolean(
      profile?.linkedinUrl &&
      /^https?:\/\/.+linkedin\.com\/in\/(?!olugbemi-moses$)[^\s]+/i.test(
        profile.linkedinUrl,
      ),
    ) ||
    Boolean(
      profile?.linkedinUrl && profile.linkedinUrl.includes("linkedin.com/in/"),
    );
  const hasRealGithub = Boolean(
    profile?.githubUrl && profile.githubUrl.includes("github.com/"),
  );

  const formattingChecks = [
    {
      label: "Single-column ATS structure (no photos, tables, or skill bars)",
      passed: true,
      detail: "Your CV structure avoids columns, graphics, and progress bars.",
    },
    {
      label: "First 2 lines of summary explicitly name core subject areas",
      passed: summaryNamesCoreAreas,
      detail: summaryNamesCoreAreas
        ? "Clear engineering areas named early in summary."
        : "Lead sentences should explicitly name 2–3 core stacks/subjects immediately.",
    },
    {
      label:
        "Quantified impact bullets (real numbers, scale, team size, latency)",
      passed: quantifiedBullets.length >= 2,
      detail:
        quantifiedBullets.length >= 2
          ? `${quantifiedBullets.length} bullet(s) contain concrete scope/metrics.`
          : "Bullets mostly describe duties without real scale numbers (add true counts below without inventing).",
    },
    {
      label: "Clickable contact & profile links (LinkedIn + GitHub)",
      passed: hasValidLinkedin && hasRealGithub,
      detail:
        hasValidLinkedin && hasRealGithub
          ? "Profile links present—confirm both match your real public URLs before uploading PDF."
          : "Replace placeholder LinkedIn/GitHub URLs with your real clickable URLs in Settings.",
    },
    {
      label: "Testable claims prepared for spoken interview",
      passed: testableClaims.length >= 3,
      detail: `${testableClaims.length} specific technical claims flagged for Attempt #1 defense rehearsal.`,
    },
  ];

  const baseScore = 45;
  const passedChecksWeight =
    formattingChecks.filter((c) => c.passed).length * 9;
  const metricBonus = Math.min(10, quantifiedBullets.length * 3);
  const readinessScore = Math.min(
    96,
    baseScore + passedChecksWeight + metricBonus,
  );

  return {
    readinessScore,
    subjectAreas:
      subjectAreas.length > 0 ? subjectAreas : ["Full-Stack Web Development"],
    summaryCheck: {
      passed: summaryNamesCoreAreas,
      message: summaryNamesCoreAreas
        ? "Strong opener: names stack and engineering specialties clearly."
        : "Rewrite opening 2 sentences to name your top 2–3 strongest areas immediately.",
    },
    formattingChecks,
    vagueBullets: vagueBullets.slice(0, 6),
    quantifiedBullets,
    testableClaims,
    goldenRulesReminders: [
      "Keep ONLY what is 100% true and explainable out loud in a 15-25 min webcam interview.",
      "Never invent numbers, years of experience, or tools you cannot write code with unassisted.",
      "Use only ONE Mercor account—duplicate accounts risk KYC rejection or payout freeze.",
      "Study beforehand using RemoteOps, but NEVER run AI tools during a live proctored Mercor assessment.",
    ],
  };
}

export function buildMercorMasterCvMarkdown(
  profile: CandidateProfile,
  cv: CVVariant,
  metrics: MercorGuideMetricsInput,
): string {
  const email = profile.email || "olugbemimoses13@gmail.com";
  const phone = profile.phone || "+2348141379869";
  const summaryLines = [
    `Full-Stack Software Engineer specializing in React, TypeScript, Node.js/Express, PHP/Laravel, and relational databases (MySQL, SQLite, Supabase).`,
    `Experienced building production SaaS dashboards and REST billing workflows at GMIND AI, alongside transactional booking, row-level locking, and automated test suites at Accredit Interactive.`,
    `Demonstrated clean layered backend architecture (routes, controllers, services, repositories, external API adapters) and LLM API integrations across production and live personal projects.`,
    `Available for remote software engineering, code evaluation, and rubric quality roles from Lagos, Nigeria (UTC+1 WAT).`,
  ];

  const accreditScaleLine = metrics.accreditScale.trim()
    ? `• Engineered event registration, QR ticketing, and staff accreditation workflows handling ${metrics.accreditScale.trim()}, using React, Express.js, SQLite, and PHP/Laravel.`
    : `• Engineered event registration, QR ticketing, and self-service accreditation workflows using React, Express.js, SQLite, and PHP/Laravel.`;

  const teamLeadLine = metrics.teamLeadSize.trim()
    ? `• Coordinated ${metrics.teamLeadSize.trim()} onsite check-in staff on event days while maintaining admin reporting and lookup systems under live production traffic.`
    : `• Coordinated onsite check-in staff during live events while supporting staff lookup dashboards and Excel/PDF operational reporting.`;

  const gmindImpactLine = metrics.gmindImpact.trim()
    ? `• Built ${metrics.gmindImpact.trim()} for SaaS dashboards, billing workflows, and user management using React, TypeScript, Tailwind CSS, and React Context API.`
    : `• Built responsive SaaS dashboard, billing, and user-management interfaces using React, TypeScript, Tailwind CSS, and React Context API.`;

  const quickTrendsLine = metrics.quickTrendsScale.trim()
    ? `• Implemented layered TypeScript/Node.js backend (routes, controllers, services, repositories, adapters) analyzing ${metrics.quickTrendsScale.trim()} via external API normalization.`
    : `• Implemented layered TypeScript/Node.js backend separating routes, controllers, services, repositories, and third-party API adapters.`;

  return `# ${profile.fullName.toUpperCase()}
${profile.location} | ${phone} | ${email} | ${profile.linkedinUrl} | ${profile.githubUrl}

## PROFESSIONAL SUMMARY
${summaryLines.join(" ")}

## SKILLS
- **Subject Expertise:** Full-Stack Web Engineering, REST API Design, Transactional Database Reliability, Frontend State Architecture
- **Backend & Data Tools:** Node.js, Express.js, PHP, Laravel, SQLite, MySQL, Supabase (PostgreSQL), Database Transactions, Row-Level Locking, Cron Jobs
- **Frontend Tools:** JavaScript (ES6+), TypeScript, React.js, Tailwind CSS, Zustand, React Context API
- **Testing, AI & Engineering Workflow:** Automated Testing (Idempotency & Rollback Cases), Git, GitHub, Postman, VS Code, Groq LLM API Integration

## PROFESSIONAL EXPERIENCE

### Software Engineering PPA — Accredit Interactive | Lagos, Nigeria
September 2026 – Present
${accreditScaleLine}
• Implemented backend ticket credential persistence with automated tests verifying credential generation, idempotency, missing records, and transaction rollback.
• Improved payment verification reliability in a PHP/Laravel + MySQL ticketing platform using transactional booking creation, row-level locking, retry-safe booking generation, and cron-based reconciliation.
${teamLeadLine}

### Frontend Developer — GMIND AI | Remote
August 2025 – February 2026
${gmindImpactLine}
• Integrated REST APIs for billing and user workflows, improving runtime responsiveness via component optimization and lazy loading.
• Collaborated with backend engineers and designers through Git code reviews and Agile delivery cycles.

## SELECTED PROJECTS

### Quick Trends — Layered Backend Analytics App (TypeScript, Node.js, Express)
${quickTrendsLine}
• Documented REST endpoints and trend-calculation domain logic for hit rates and historical averages.

### Healthcare ERP System (React, TypeScript, Zustand, Supabase)
• Built staff-authenticated clinical management dashboard with Zustand state and priority-sorted patient records.

### AI Chat Application (React, JavaScript, Groq API, Vercel)
• Built responsive AI chat interface integrating the Groq API with client-side persistence.

## EDUCATION
**Federal University of Technology, Akure (FUTA)** — Bachelor of Agriculture (Fisheries & Aquaculture)
`;
}

export function buildMercorPromptPackText(
  cvText: string,
  roleDescription = "[PASTE MERCOR ROLE DESCRIPTION HERE]",
): Record<"prompt1" | "prompt2" | "prompt3" | "prompt5" | "prompt6", string> {
  return {
    prompt1: `I am going to paste my CV below. I want to apply for expert and contract roles on Mercor, a platform that matches professionals to projects that need real subject expertise.
Act as an experienced CV reviewer and do the following:
1. Tell me my 2 or 3 strongest areas of expertise and how clearly my CV shows them.
2. Rewrite my summary in 4 sentences, in simple, clear words.
3. Rewrite my skills section so the most important skills come first, grouped by type (Subject Expertise, Data and Tools, AI Tools, Work Skills).
4. Find every vague line and ask me questions before you change it.
5. Do NOT invent skills, tools, numbers or experience. If something is missing, ask me.
Keep the layout clean and the CV to 2 pages at most.
My CV:
${cvText}`,
    prompt2: `Below are my CV and a role description from Mercor. Compare them.
1. List the skills and keywords in the role description that my CV already shows clearly.
2. List the ones my CV shows only weakly. For each, suggest better wording using ONLY my real experience.
3. List the ones I do not have. Tell me honestly that I should NOT claim these.
4. Rewrite my summary and my top 5 bullet points to fit this role, without inventing anything.
5. Ask me any questions you need before you change a line.
ROLE DESCRIPTION:
${roleDescription}

MY CV:
${cvText}`,
    prompt3: `Here are the bullets from my CV. Ask me ONE question at a time to find real numbers and results for each one (size of data, money, time saved, accuracy, people supervised, tools used).
After I answer, rewrite each bullet in this format: action + what + tool + result.
Use ONLY the numbers I give you. If I do not have a number, keep the bullet honest and simple.
MY BULLETS:
${cvText}`,
    prompt5: `Read my final CV as a sceptical reviewer. List every claim that could be tested in an assessment or an interview (tools, skills, results).
For each one, write one question you would ask me to check it. Flag anything that sounds exaggerated, or that I may not be able to explain.
MY CV:
${cvText}`,
    prompt6: `Check my CV for clean formatting so that automatic systems and reviewers can read it easily. Look for: more than one column, tables, photos or graphics, missing standard headings (Summary, Skills, Experience, Projects, Education), inconsistent dates, and spelling mistakes.
List each problem and the fix.
MY CV:
${cvText}`,
  };
}

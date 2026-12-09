import { RemoteJob, WorkspaceState } from "../types";

export const INITIAL_WORKSPACE_STATE: WorkspaceState = {
  profile: {
    fullName: "Olugbemi Moses",
    email: "olugbemimoses13@gmail.com",
    location: "Yaba, Lagos, Nigeria (WAT / UTC+1)",
    timezone: "UTC+1 (Africa/Lagos)",
    githubUrl: "https://github.com/moses-dev",
    portfolioUrl: "https://moses-dev.vercel.app",
    linkedinUrl: "https://linkedin.com/in/olugbemi-moses",
    yearsExperience: 1,
    targetRoles: ["Full-Stack", "Frontend", "Backend", "AI Training"],
    seniority: "Junior",
    workAuthorizationNote:
      "Based in Lagos, Nigeria (UTC+1). Available immediately for global remote contractor/EOR roles (Deel, Remote.com, Wise) and open to UK, Germany (Chancenkarte/Blue Card), or EU visa-sponsored relocation.",
    dailyAutoApplyLimit: 12,
  },
  cvs: [
    {
      id: "cv-fullstack",
      name: "Generalist Full-Stack Engineer (React / TS / Node / Laravel)",
      track: "Full-Stack",
      headline:
        "Full-Stack Software Engineer — React, TypeScript, Node.js, Express, PHP/Laravel & Relational Databases",
      summary:
        "Full-Stack Software Engineer experienced building and maintaining production web applications, SaaS dashboards, billing workflows, and transactional backend APIs across React, TypeScript, Node.js/Express, PHP/Laravel, MySQL, SQLite, and Supabase. Proven ability to architect layered backends (routes, controllers, services, repositories, adapters), implement database transactions with row-level locking and idempotency, and adapt quickly across diverse product domains.",
      skills: [
        "JavaScript",
        "TypeScript",
        "React",
        "Node.js",
        "Express.js",
        "PHP",
        "Laravel",
        "PostgreSQL / SQL",
        "Tailwind CSS",
        "Redux / Zustand",
        "REST APIs",
        "Transactions & Locking",
        "Testing",
        "Git",
      ],
      experience:
        "Software Engineering PPA — Accredit Interactive | Lagos, Nigeria (Present)\n• Built and maintained full-stack web platforms across React, Express.js/SQLite and PHP/Laravel/MySQL.\n• Implemented transactional booking and payment reconciliation tools featuring row-level locking, idempotency, transaction rollback, automated cron jobs, and automated test coverage.\n• Designed REST APIs, bulk CSV/Excel/PDF reporting pipelines, and self-service user portals.\n\nFrontend Developer — GMIND AI (Aug 2025 – Feb 2026)\n• Developed responsive SaaS web interfaces using React, TypeScript, Tailwind CSS, and React Context API.\n• Integrated REST APIs for billing workflows, user management, and operational dashboards; improved performance via lazy loading and component optimization.",
      projects:
        "Quick Trends (Layered Node/Express Analytics App): Separated routes, controllers, services, repositories, and external API adapters for historical team scoring analysis.\nHealthcare ERP System (React, TypeScript, Zustand, Supabase): Staff-authenticated clinical record and patient priority management dashboard.\nAI Chat Application (React, Groq API, Vercel): Responsive LLM chatbot with persistent client history.",
      updatedAt: "2026-12-08",
      targetPlatforms: [
        "Remotive",
        "Arbeitnow",
        "Himalayas",
        "WeWorkRemotely",
        "Jobberman",
      ],
    },
    {
      id: "cv-frontend",
      name: "Frontend Engineer (React / TypeScript / Zustand)",
      track: "Frontend",
      headline:
        "Frontend Software Engineer — React, TypeScript, Tailwind CSS, Zustand & SaaS Dashboard Architecture",
      summary:
        "Frontend Engineer focused on building clean, responsive, API-driven SaaS interfaces and internal dashboards using React, TypeScript, Tailwind CSS, Zustand, and React Context API. Experienced translating product workflows—including billing systems, healthcare clinical ERPs, and AI interfaces—into reusable, lazy-loaded components.",
      skills: [
        "React",
        "TypeScript",
        "JavaScript",
        "Tailwind CSS",
        "Redux / Zustand",
        "HTML5 / CSS3",
        "REST APIs",
        "Auth & Security",
        "Git",
      ],
      experience:
        "Frontend Developer — GMIND AI (Aug 2025 – Feb 2026)\n• Built responsive React + TypeScript interfaces and reusable component libraries for SaaS dashboards, billing workflows, and user management.\n• Implemented React Context state management, lazy loading, and component optimization alongside Git code reviews and Agile sprints.\n\nSoftware Engineering PPA — Accredit Interactive (Present)\n• Shipped self-service lookup flows, administrative dashboards, and bulk data import/export UIs in React and TypeScript.",
      projects:
        "Healthcare ERP System (React, TypeScript, Zustand, Supabase): Role-gated clinical dashboard for managing patient notes, vitals, and priority queues.\nAI Chat Application (React, Groq API, Vercel): Interactive AI chat UI with persistent history.",
      updatedAt: "2026-12-08",
      targetPlatforms: ["Remotive", "Himalayas", "RemoteOK", "MyJobMag"],
    },
    {
      id: "cv-backend",
      name: "Backend & API Engineer (Node.js / Laravel / SQL)",
      track: "Backend",
      headline:
        "Backend Software Engineer — Node.js, Express, PHP/Laravel, MySQL, SQLite & Transactional APIs",
      summary:
        "Backend Engineer experienced building layered REST APIs, transactional database workflows, and scheduled cron jobs across Node.js/Express, PHP/Laravel, MySQL, SQLite, and Supabase. Focused on data integrity—row-level locking, idempotency keys, transaction rollback, external API adapters, and automated backend testing.",
      skills: [
        "Node.js",
        "Express.js",
        "PHP",
        "Laravel",
        "TypeScript",
        "JavaScript",
        "PostgreSQL / SQL",
        "REST APIs",
        "Transactions & Locking",
        "Testing",
        "Auth & Security",
        "Git",
      ],
      experience:
        "Software Engineering PPA — Accredit Interactive | Lagos, Nigeria (Present)\n• Improved payment verification reliability in a production PHP/Laravel + MySQL system via transactional creation, row-level locking, retry-safe generation, and cron jobs reconciling missed email deliveries.\n• Implemented Express.js + SQLite credential persistence with automated tests verifying idempotency, missing-record handling, and transaction rollback.",
      projects:
        "Quick Trends — Layered Backend Architecture (TypeScript, Node.js, Express): Clean separation across routes, controllers, services, repositories, domain logic, and third-party API adapters.",
      updatedAt: "2026-12-08",
      targetPlatforms: ["Arbeitnow", "WeWorkRemotely", "Lever", "Ashby"],
    },
    {
      id: "cv-ai-training",
      name: "Generalist Engineer & AI Evaluator (Mercor / Alignerr)",
      track: "AI Training",
      headline:
        "Full-Stack Software Engineer & Code Evaluator — TypeScript, React, Node.js, PHP/Laravel & SQL",
      summary:
        "Generalist Full-Stack Engineer experienced across frontend SaaS UIs (GMIND AI, Healthcare ERP), layered Node/Express APIs (Quick Trends), LLM integrations (Groq AI Chat App), and transactional PHP/Laravel + SQLite/MySQL backends. Skilled at writing automated tests for edge cases (idempotency, race conditions, rollbacks) and producing clear technical rationales.",
      skills: [
        "TypeScript",
        "JavaScript",
        "React",
        "Node.js",
        "Express.js",
        "PHP",
        "Laravel",
        "PostgreSQL / SQL",
        "REST APIs",
        "Transactions & Locking",
        "Testing",
        "LLM Evaluation",
        "Git",
      ],
      experience:
        "Software Engineering PPA — Accredit Interactive (Present)\n• Built transactional Node/Express and PHP/Laravel APIs with automated tests covering idempotency, row-level locking, and rollback edge cases.\n\nFrontend Developer — GMIND AI (Aug 2025 – Feb 2026)\n• Delivered SaaS billing and user-management interfaces in React + TypeScript with Git code reviews and debugging workflows.",
      projects:
        "Quick Trends (Layered Node/Express + External Adapter): Multi-layer TypeScript backend with documented APIs and statistical trend calculation.\nAI Chat App (React + Groq API) & Healthcare ERP (React + Zustand + Supabase Auth).",
      updatedAt: "2026-12-08",
      targetPlatforms: ["Mercor", "Alignerr"],
    },
  ],
  applications: [
    {
      id: "app-1",
      jobTitle: "Generalist Full-Stack / Code Evaluation Specialist",
      company: "Mercor Talent Pool",
      platform: "Mercor",
      atsType: "AI Platform",
      track: "AI Training",
      status: "Assessment",
      cvVariantId: "cv-ai-training",
      cvVariantName: "Generalist Engineer & AI Evaluator (Mercor / Alignerr)",
      atsScore: 89,
      applyUrl: "https://work.mercor.com/explore",
      salary: "$35–$65 / hr",
      appliedAt: "2026-12-05",
      lastUpdated: "2026-12-08",
      notes:
        "Nigeria eligible. Highlight GMIND AI SaaS, Quick Trends layered architecture, and transactional locking/idempotency tests—not only events.",
      autoApplyReady: false,
    },
    {
      id: "app-2",
      jobTitle: "Software Engineering Specialist (JS/TS Rubrics)",
      company: "Alignerr",
      platform: "Alignerr",
      atsType: "AI Platform",
      track: "AI Training",
      status: "Applied",
      cvVariantId: "cv-ai-training",
      cvVariantName: "Generalist Engineer & AI Evaluator (Mercor / Alignerr)",
      atsScore: 86,
      applyUrl: "https://www.alignerr.com/",
      salary: "$25–$55 / hr",
      appliedAt: "2026-12-06",
      lastUpdated: "2026-12-07",
      notes:
        "Nigeria eligible. Complete KYC with Nigerian ID (no VPN) and practice rubric grading.",
      autoApplyReady: false,
    },
    {
      id: "app-3",
      jobTitle: "Junior Full-Stack Developer (React / Node.js)",
      company: "Remotive EMEA Sample",
      platform: "Remotive",
      atsType: "Greenhouse",
      track: "Full-Stack",
      status: "Interview",
      cvVariantId: "cv-fullstack",
      cvVariantName:
        "Generalist Full-Stack Engineer (React / TS / Node / Laravel)",
      atsScore: 91,
      applyUrl: "https://remotive.com/remote-jobs/software-dev",
      salary: "$36k–$50k / yr",
      appliedAt: "2026-12-02",
      lastUpdated: "2026-12-07",
      notes:
        "Sample tracked entry. Queue real jobs from Live Jobs to auto-apply via Playwright.",
      autoApplyReady: false,
    },
    {
      id: "app-4",
      jobTitle: "Junior Backend Developer (Visa Relocation — Germany)",
      company: "Arbeitnow Visa Sample",
      platform: "Arbeitnow",
      atsType: "Lever",
      track: "Backend",
      status: "Queued",
      cvVariantId: "cv-backend",
      cvVariantName: "Backend & API Engineer (Node.js / Laravel / SQL)",
      atsScore: 84,
      applyUrl: "https://www.arbeitnow.com/visa-sponsorship-jobs",
      salary: "€45k–€56k + Visa",
      appliedAt: "2026-12-08",
      lastUpdated: "2026-12-08",
      notes:
        "Sample queued entry. Queue real live jobs from Live Jobs for Playwright auto-apply.",
      autoApplyReady: true,
    },
    {
      id: "app-5",
      jobTitle: "Junior Frontend Engineer (Remote)",
      company: "Himalayas Sample",
      platform: "Himalayas",
      atsType: "Ashby",
      track: "Frontend",
      status: "Queued",
      cvVariantId: "cv-frontend",
      cvVariantName: "Frontend Engineer (React / TypeScript / Zustand)",
      atsScore: 87,
      applyUrl: "https://himalayas.app/jobs/software-engineer",
      salary: "$38k–$52k / yr",
      appliedAt: "2026-12-08",
      lastUpdated: "2026-12-08",
      notes:
        "Queue real live jobs from the Live Jobs tab so auto-apply-agent.mjs opens direct apply links.",
      autoApplyReady: true,
    },
  ],
  notifications: [
    {
      id: "notif-1",
      timestamp: "2026-12-07 14:22 WAT",
      channel: "Apps Script",
      category: "Recruiter Reply",
      title: "Interview Invite Detected — Kora Remote EMEA",
      detail:
        "Matched Greenhouse email thread and moved status from Applied to Interview.",
      delivered: true,
    },
    {
      id: "notif-2",
      timestamp: "2026-12-08 09:10 WAT",
      channel: "In-App",
      category: "Assessment",
      title: "Mercor Practice First — Use Generalist Framing",
      detail:
        "Lead with GMIND AI billing APIs, Quick Trends layered Node architecture, and SQL locking/idempotency tests.",
      delivered: true,
    },
  ],
  notificationSettings: {
    emailAlertsEnabled: true,
    recipientEmail: "olugbemimoses1@gmail.com",
    smtpHost: "smtp.gmail.com",
    smtpPort: 587,
    smtpUser: "olugbemimoses1@gmail.com",
    resendOrWebhookUrl: "",
    appsScriptSecret: "remoteops-local-secret",
    linkedinRssFeedUrl: "",
    notifyOnInterview: true,
    notifyOnAssessment: true,
    notifyOnApplied: false,
    notifyOnRejection: true,
    notifyOnNewHighMatchJob: true,
  },
};

export const AI_PLATFORM_DIRECTORY = [
  {
    name: "Mercor",
    nigeriaEligible: "Eligible",
    payRange: "$35–$100+ / hr (USD)",
    evaluationFormat:
      "Resume + Portfolio Review + 15–25 min Proctored AI Video/Audio Interview",
    proctoringRisk:
      "Strict: Webcam + gaze/latency tracking; ~3 official retakes max. Never use live AI overlays.",
    recommendedStrategy:
      "Lead with your generalist portfolio (GMIND AI SaaS/billing, Quick Trends layered Node architecture, and SQL row-level locking/idempotency tests) so you pass on attempt #1.",
    applyUrl: "https://work.mercor.com/",
  },
  {
    name: "Alignerr",
    nigeriaEligible: "Eligible",
    payRange: "$25–$85 / hr (USD)",
    evaluationFormat:
      "Google Sign-Up + Resume Parse + KYC ID Verification + Domain Coding/Rubric Quiz",
    proctoringRisk:
      "Strict: Identity verification + accuracy-graded coding/rubric tests.",
    recommendedStrategy:
      "Complete KYC with real Nigerian ID (no VPN), drill edge-case validation & rubric grading in the Interview & Growth tab.",
    applyUrl: "https://www.alignerr.com/",
  },
  {
    name: "Turing / Andela",
    nigeriaEligible: "Eligible",
    payRange: "$30k–$75k / yr (Remote)",
    evaluationFormat:
      "Live Coding Challenges (JS/React/Node) + English Tech Screen",
    proctoringRisk:
      "Standard proctored HackerRank/Codility timers & live technical interviews.",
    recommendedStrategy:
      "Pick one focused track CV (Full-Stack or Frontend) and practice explaining SQL & API endpoints simply without over-reading internals.",
    applyUrl: "https://www.turing.com/",
  },
  {
    name: "Outlier AI (Scale AI)",
    nigeriaEligible: "Restricted",
    payRange: "N/A for Nigeria",
    evaluationFormat: "IP Geolocation + Government ID Verification",
    proctoringRisk:
      "High ban risk: Nigeria is currently excluded from new onboarding; VPN usage freezes payouts.",
    recommendedStrategy:
      "Avoid VPNs and skip Outlier. Invest energy in Mercor, Alignerr, and remote/relocation engineering roles.",
    applyUrl: "https://outlier.ai/",
  },
  {
    name: "DataAnnotation.tech",
    nigeriaEligible: "Restricted",
    payRange: "N/A for Nigeria",
    evaluationFormat: "Phone/Location Verification + Starter Assessment",
    proctoringRisk:
      "Geo-gated outside US/UK/CA/AU/IE/NZ. Nigerian phone numbers/IPs are blocked at onboarding.",
    recommendedStrategy:
      "Skip to avoid wasted effort; focus on Mercor & Alignerr.",
    applyUrl: "https://www.dataannotation.tech/",
  },
];

export const SAFE_GLOBAL_JOB_BOARDS = [
  {
    name: "LinkedIn Safe Junior Full-Stack (Remote + Worldwide, Past 24h)",
    region: "Global / Remote",
    url: "https://www.linkedin.com/jobs/search/?keywords=junior%20full%20stack%20developer&f_WT=2&f_TPR=r86400",
    note: "Open directly or paste into RSS.app to watch public search URLs without risking account bans.",
  },
  {
    name: "LinkedIn UK & Germany Visa Relocation (Junior/Mid Software)",
    region: "Europe & UK Relocation",
    url: "https://www.linkedin.com/jobs/search/?keywords=junior%20software%20engineer%20visa%20sponsorship&location=European%20Union&f_TPR=r604800",
    note: "Targets UK Skilled Worker & Germany EU Blue Card / Chancenkarte friendly roles.",
  },
  {
    name: "MyJobMag — Software & IT Jobs in Lagos / Nigeria",
    region: "Nigeria & Africa",
    url: "https://www.myjobmag.com/jobs-by-field/information-technology",
    note: "Top Nigerian tech board for local Lagos full-stack/backend roles & hybrid openings.",
  },
  {
    name: "Jobberman Nigeria — Remote & Tech Engineering",
    region: "Nigeria & Africa",
    url: "https://www.jobberman.com/jobs/it-telecoms",
    note: "Largest Nigerian job board; filter for Lagos & Remote software roles.",
  },
  {
    name: "Arbeitnow — Germany & Europe Visa Sponsorship",
    region: "Europe & Visa Relocation",
    url: "https://www.arbeitnow.com/visa-sponsorship-jobs",
    note: "Already live-synced in your feed above with explicit Visa Sponsorship tags.",
  },
  {
    name: "Relocate.me — Developer Relocation Packages",
    region: "Europe & UK Relocation",
    url: "https://relocate.me/search",
    note: "Curated engineering jobs offering full flight + visa relocation to Germany, UK, Netherlands.",
  },
];

export const CURATED_REMOTE_FALLBACK_JOBS: RemoteJob[] = [
  {
    id: "fallback-1",
    title: "Explore Junior Full-Stack Remote Jobs (Remotive Live Board)",
    company: "Remotive Software Dev",
    source: "Remotive",
    atsType: "Direct",
    url: "https://remotive.com/remote-jobs/software-dev",
    location: "Worldwide / EMEA (Lagos Compatible)",
    lagosFriendly: true,
    visaSponsorship: false,
    regionCategory: "Global Remote",
    track: "Full-Stack",
    seniority: "Junior",
    salary: "Varies by role",
    postedAt: "2026-12-08",
    tags: ["React", "TypeScript", "Node.js", "PostgreSQL"],
    description:
      "Offline fallback link to Remotive Software Development board. Click Sync Live Feeds when online to load direct individual job URLs.",
  },
  {
    id: "fallback-2",
    title: "Explore Visa-Sponsored EU & Germany Dev Roles (Arbeitnow)",
    company: "Arbeitnow Visa Board",
    source: "Arbeitnow",
    atsType: "Direct",
    url: "https://www.arbeitnow.com/visa-sponsorship-jobs",
    location: "Germany / Europe (Visa Sponsorship + Relocation)",
    lagosFriendly: true,
    visaSponsorship: true,
    regionCategory: "Europe & Visa Relocation",
    track: "Backend",
    seniority: "Junior",
    salary: "Competitive + Visa",
    postedAt: "2026-12-08",
    tags: ["Node.js", "TypeScript", "PHP", "PostgreSQL"],
    description:
      "Offline fallback link to Arbeitnow visa sponsorship jobs across Germany and Europe.",
  },
  {
    id: "fallback-3",
    title: "Explore Remote Engineering Jobs (Himalayas)",
    company: "Himalayas Remote",
    source: "Himalayas",
    atsType: "Direct",
    url: "https://himalayas.app/jobs/software-engineer",
    location: "Worldwide / Nigeria Compatible",
    lagosFriendly: true,
    visaSponsorship: false,
    regionCategory: "Global Remote",
    track: "Frontend",
    seniority: "Junior",
    salary: "Varies by role",
    postedAt: "2026-12-08",
    tags: ["React", "TypeScript", "Tailwind CSS", "REST APIs"],
    description:
      "Offline fallback link to Himalayas software engineering roles.",
  },
  {
    id: "fallback-4",
    title: "Explore Open AI & Engineering Roles (Mercor)",
    company: "Mercor",
    source: "Mercor",
    atsType: "AI Platform",
    url: "https://work.mercor.com/explore",
    location: "Global Remote (Nigeria Eligible)",
    lagosFriendly: true,
    visaSponsorship: false,
    regionCategory: "Global Remote",
    track: "AI Training",
    seniority: "Junior",
    salary: "$35 – $70 / hr",
    postedAt: "2026-12-08",
    tags: ["TypeScript", "JavaScript", "Node.js", "Testing", "LLM Evaluation"],
    description:
      "Browse active Mercor engineering & code evaluation listings directly on Mercor Explore.",
  },
];

import {
  ApplicationStatus,
  EmailParseResult,
  KeywordAnalysisResult,
  RegionCategory,
  RemoteJob,
  RoleTrack,
  SeniorityLevel,
  TrackedApplication,
} from '../types';

const TECH_KEYWORD_DICTIONARY: Array<{ term: string; aliases: string[]; track: RoleTrack | 'General' }> = [
  { term: 'React', aliases: ['react', 'reactjs', 'react.js'], track: 'Frontend' },
  { term: 'TypeScript', aliases: ['typescript', 'ts'], track: 'Frontend' },
  { term: 'JavaScript', aliases: ['javascript', 'es6', 'ecmascript'], track: 'Frontend' },
  { term: 'Next.js', aliases: ['next.js', 'nextjs'], track: 'Frontend' },
  { term: 'Tailwind CSS', aliases: ['tailwind', 'tailwindcss'], track: 'Frontend' },
  { term: 'HTML5 / CSS3', aliases: ['html5', 'css3', 'responsive design', 'accessibility', 'wcag'], track: 'Frontend' },
  { term: 'Redux / Zustand', aliases: ['redux', 'zustand', 'react query', 'tanstack', 'context api'], track: 'Frontend' },
  { term: 'Node.js', aliases: ['node.js', 'nodejs', 'node'], track: 'Backend' },
  { term: 'Express.js', aliases: ['express', 'expressjs'], track: 'Backend' },
  { term: 'PHP', aliases: ['php'], track: 'Backend' },
  { term: 'Laravel', aliases: ['laravel'], track: 'Backend' },
  { term: 'Python', aliases: ['python', 'fastapi', 'django', 'flask'], track: 'Backend' },
  { term: 'PostgreSQL / SQL', aliases: ['postgresql', 'postgres', 'sql', 'mysql', 'sqlite', 'supabase'], track: 'Backend' },
  { term: 'MongoDB', aliases: ['mongodb', 'nosql'], track: 'Backend' },
  { term: 'Redis', aliases: ['redis', 'caching'], track: 'Backend' },
  { term: 'REST APIs', aliases: ['rest api', 'restful', 'rest apis', 'openapi', 'swagger'], track: 'Backend' },
  { term: 'Transactions & Locking', aliases: ['transaction', 'rollback', 'row-level locking', 'idempotency', 'cron job', 'cron jobs'], track: 'Backend' },
  { term: 'GraphQL', aliases: ['graphql', 'apollo'], track: 'Full-Stack' },
  { term: 'Docker', aliases: ['docker', 'containers', 'containerization'], track: 'Backend' },
  { term: 'CI/CD', aliases: ['ci/cd', 'github actions', 'gitlab ci'], track: 'Full-Stack' },
  { term: 'Testing', aliases: ['jest', 'vitest', 'playwright', 'cypress', 'unit testing', 'automated testing', 'e2e'], track: 'Full-Stack' },
  { term: 'Auth & Security', aliases: ['jwt', 'oauth', 'authentication', 'rbac', 'role-based', 'supabase'], track: 'Backend' },
  { term: 'Git', aliases: ['git', 'github', 'version control'], track: 'General' },
  { term: 'AWS / Cloud', aliases: ['aws', 'gcp', 'cloud run', 'vercel', 'cloudflare'], track: 'Full-Stack' },
  { term: 'WebSockets', aliases: ['websocket', 'websockets', 'real-time', 'sse'], track: 'Full-Stack' },
  { term: 'LLM Evaluation', aliases: ['rlhf', 'llm', 'prompt engineering', 'code review', 'evaluation', 'rubric', 'groq'], track: 'AI Training' },
  { term: 'Data Structures & Algorithms', aliases: ['algorithms', 'data structures', 'system design', 'debugging', 'layered architecture'], track: 'General' },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsAlias(textLower: string, alias: string): boolean {
  if (alias.length <= 2) {
    const regex = new RegExp(`\\b${escapeRegex(alias)}\\b`, 'i');
    return regex.test(textLower);
  }
  const regex = new RegExp(`(^|[^a-z0-9])${escapeRegex(alias)}([^a-z0-9]|$)`, 'i');
  return regex.test(textLower);
}

export function detectRoleTrack(text: string): RoleTrack {
  const lower = text.toLowerCase();
  if (/(mercor|alignerr|rlhf|ai trainer|code evaluation|data annotation|model evaluation)/i.test(lower)) {
    return 'AI Training';
  }
  const hasFrontend = /(frontend|front-end|react|next\.js|vue|ui engineer|tailwind)/i.test(lower);
  const hasBackend = /(backend|back-end|node\.js|fastapi|django|postgresql|microservices|api engineer)/i.test(lower);
  if (/(full-stack|fullstack|full stack)/i.test(lower) || (hasFrontend && hasBackend)) {
    return 'Full-Stack';
  }
  if (hasBackend) return 'Backend';
  return 'Frontend';
}

export function detectSeniority(text: string): SeniorityLevel | 'Senior / Unspecified' {
  const lower = text.toLowerCase();
  if (/\b(junior|entry[\s-]level|associate|early career|0-2 years|1-2 years|graduate|intern)\b/i.test(lower)) {
    return 'Junior';
  }
  if (/\b(staff|principal|lead engineer|senior|sr\.|director|vp|7\+ years|8\+ years|10\+ years)\b/i.test(lower)) {
    return 'Senior / Unspecified';
  }
  if (/\b(mid[\s-]level|intermediate|2-4 years|3-5 years|2\+ years|3\+ years|software engineer ii)\b/i.test(lower)) {
    return 'Mid-Level';
  }
  return 'Mid-Level';
}

export function isLagosFriendlyLocation(locationText: string, descriptionText = ''): boolean {
  const locLower = locationText.toLowerCase().trim();
  const combined = `${locationText} ${descriptionText}`.toLowerCase();
  if (/(us only|usa only|u\.s\. only|must reside in the us|eu only|uk only|canada only|work authorization in the united states)/i.test(combined)) {
    return false;
  }
  if (/(worldwide|anywhere|global|emea|africa|nigeria|lagos|utc\+1|\bwat\b|async)/i.test(locLower)) {
    return true;
  }
  if (/(^|[\s,(])(usa|united states|u\.s\.|mexico|singapore|canada|australia|india|philippines|brazil|latam)([\s,)]|$)/i.test(locLower)) {
    return false;
  }
  return /(remote|europe)/i.test(locLower);
}

export function detectVisaSponsorship(
  locationText: string,
  descriptionText = '',
  explicitFlag = false
): boolean {
  if (explicitFlag) return true;
  const combined = `${locationText} ${descriptionText}`.toLowerCase();
  return /(visa sponsorship|relocation package|relocation support|relocate to|blue card|chancenkarte|skilled worker visa|tier 2 sponsorship)/i.test(
    combined
  );
}

export function classifyRegionCategory(
  locationText: string,
  visaSponsorship: boolean
): RegionCategory {
  const loc = locationText.toLowerCase();
  if (/(nigeria|lagos|africa|kenya|ghana|south africa)/i.test(loc)) {
    return 'Nigeria & Africa';
  }
  if (
    visaSponsorship ||
    /(germany|berlin|munich|hamburg|europe|eu\b|netherlands|amsterdam|spain|portugal|ireland|estonia|poland|emea)/i.test(
      loc
    )
  ) {
    return 'Europe & Visa Relocation';
  }
  if (/(united kingdom|\buk\b|london|usa|united states|u\.s\.|north america|canada)/i.test(loc)) {
    return 'UK / US Remote';
  }
  return 'Global Remote';
}

export function parseWeWorkRemotelyRss(xmlText: string): Array<{
  title: string;
  company: string;
  url: string;
  description: string;
  postedAt: string;
  location: string;
}> {
  const items: Array<{
    title: string;
    company: string;
    url: string;
    description: string;
    postedAt: string;
    location: string;
  }> = [];

  const itemMatches = xmlText.match(/<item>([\s\S]*?)<\/item>/gi) ?? [];
  const decode = (raw: string) =>
    raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const extractTag = (block: string, tag: string): string => {
    const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return match ? decode(match[1]) : '';
  };

  for (const block of itemMatches.slice(0, 25)) {
    const rawTitle = extractTag(block, 'title');
    const url = extractTag(block, 'link');
    const description = extractTag(block, 'description');
    const pubDate = extractTag(block, 'pubDate');
    const region = extractTag(block, 'region') || 'Worldwide';

    if (!rawTitle || !url) continue;

    // WeWorkRemotely titles usually follow "Company: Role Title"
    const colonIdx = rawTitle.indexOf(':');
    const company = colonIdx > 0 ? rawTitle.slice(0, colonIdx).trim() : 'Remote Team';
    const title = colonIdx > 0 ? rawTitle.slice(colonIdx + 1).trim() : rawTitle;

    let postedAt = 'Recent';
    if (pubDate) {
      const d = new Date(pubDate);
      if (!Number.isNaN(d.getTime())) {
        postedAt = d.toISOString().slice(0, 10);
      }
    }

    items.push({
      title,
      company,
      url,
      description: description.slice(0, 900),
      postedAt,
      location: region,
    });
  }

  return items;
}

export function analyzeJobMatch(
  cvText: string,
  cvSkills: string[],
  jobDescription: string
): KeywordAnalysisResult {
  const jdLower = jobDescription.toLowerCase();
  const cvCombined = `${cvText}\n${cvSkills.join(', ')}`.toLowerCase();

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const entry of TECH_KEYWORD_DICTIONARY) {
    const inJd = entry.aliases.some((alias) => containsAlias(jdLower, alias));
    if (!inJd) continue;
    const inCv = entry.aliases.some((alias) => containsAlias(cvCombined, alias));
    if (inCv) {
      matchedKeywords.push(entry.term);
    } else {
      missingKeywords.push(entry.term);
    }
  }

  for (const skill of cvSkills) {
    const clean = skill.trim();
    if (!clean) continue;
    if (
      containsAlias(jdLower, clean.toLowerCase()) &&
      !matchedKeywords.some((k) => k.toLowerCase() === clean.toLowerCase())
    ) {
      matchedKeywords.push(clean);
    }
  }

  const totalRelevant = matchedKeywords.length + missingKeywords.length;
  const score =
    totalRelevant === 0
      ? 55
      : Math.min(98, Math.max(18, Math.round((matchedKeywords.length / totalRelevant) * 100)));

  const detectedTrack = detectRoleTrack(jobDescription);
  const detectedSeniority = detectSeniority(jobDescription);

  const suggestions: string[] = [];
  if (missingKeywords.length > 0) {
    suggestions.push(
      `Add evidence of ${missingKeywords.slice(0, 4).join(', ')} into your Skills list and top 2 experience bullets where genuinely applicable.`
    );
  }
  if (detectedSeniority === 'Senior / Unspecified') {
    suggestions.push(
      'This posting mentions senior/lead scope. Emphasize production ownership, testing, CI/CD, and system metrics rather than years of experience.'
    );
  }
  if (/remote|async|distributed|emea|worldwide/i.test(jdLower)) {
    suggestions.push(
      'Highlight async communication, UTC+1 (WAT) overlap with EMEA/US East, and independent shipping in remote teams.'
    );
  }
  if (suggestions.length === 0) {
    suggestions.push('Strong keyword coverage. Quantify impact with concrete latency, bundle-size, or delivery metrics.');
  }

  return {
    score,
    matchedKeywords,
    missingKeywords,
    detectedTrack,
    detectedSeniority,
    suggestions,
  };
}

export function parseRecruiterEmail(
  subject: string,
  body: string,
  sender = ''
): EmailParseResult {
  const fullText = `${subject}\n${body}\n${sender}`.toLowerCase();
  const matchedKeywords: string[] = [];

  let detectedStatus: ApplicationStatus = 'Applied';
  let confidence = 65;
  let actionRequired = 'No immediate action required; record logged.';

  if (/(offer letter|pleased to extend|formal offer|compensation package)/i.test(fullText)) {
    detectedStatus = 'Offer';
    confidence = 94;
    actionRequired = 'Review offer terms, payment rails, and response deadline immediately.';
    matchedKeywords.push('offer');
  } else if (/(schedule.*interview|calendly|book a time|technical interview|hiring manager|next round|chat with|mercor.*interview)/i.test(fullText)) {
    detectedStatus = 'Interview';
    confidence = 91;
    actionRequired = 'Reply or select an interview slot within 24 hours and prepare with your tailored CV.';
    matchedKeywords.push('interview', 'schedule');
  } else if (/(coding challenge|take-home|hackerrank|codility|testgorilla|assessment|mercor.*assessment|alignerr.*assessment)/i.test(fullText)) {
    detectedStatus = 'Assessment';
    confidence = 89;
    actionRequired = 'Open practice simulator first, verify test deadline, and complete assessment in a quiet environment.';
    matchedKeywords.push('assessment');
  } else if (/(unfortunately|not moving forward|other candidates|regret to inform|not selected|position has been filled)/i.test(fullText)) {
    detectedStatus = 'Rejected';
    confidence = 92;
    actionRequired = 'Archive role and analyze missing keywords for future iterations.';
    matchedKeywords.push('rejected');
  } else if (/(thank you for applying|application received|received your application|we have received)/i.test(fullText)) {
    detectedStatus = 'Applied';
    confidence = 86;
    actionRequired = 'Confirmation logged; monitor inbox for next stage.';
    matchedKeywords.push('application received');
  }

  let matchedPlatform = 'Direct Email';
  if (/greenhouse/i.test(fullText)) matchedPlatform = 'Greenhouse';
  else if (/lever\.co|lever/i.test(fullText)) matchedPlatform = 'Lever';
  else if (/ashby/i.test(fullText)) matchedPlatform = 'Ashby';
  else if (/workday/i.test(fullText)) matchedPlatform = 'Workday';
  else if (/mercor/i.test(fullText)) matchedPlatform = 'Mercor';
  else if (/alignerr/i.test(fullText)) matchedPlatform = 'Alignerr';

  let matchedCompany = 'Unknown Company';
  const atMatch = `${subject}\n${body}`.match(/(?:at|from|with|joining)\s+([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,2})/);
  if (atMatch && atMatch[1]) {
    matchedCompany = atMatch[1]
      .replace(/\b(Hi|Hello|Dear|We|Thank|Your)\b.*$/i, '')
      .trim()
      .replace(/[.,!?:;]+$/, '');
  } else if (matchedPlatform === 'Mercor' || matchedPlatform === 'Alignerr') {
    matchedCompany = matchedPlatform;
  } else if (sender.includes('@')) {
    const domain = sender.split('@')[1]?.split('.')[0];
    if (domain && !['gmail', 'yahoo', 'outlook', 'greenhouse', 'lever', 'ashbyhq'].includes(domain.toLowerCase())) {
      matchedCompany = domain.charAt(0).toUpperCase() + domain.slice(1);
    }
  }

  return {
    detectedStatus,
    confidence,
    matchedCompany,
    matchedPlatform,
    actionRequired,
    matchedKeywords,
  };
}

export interface JobFilterCriteria {
  search: string;
  track: RoleTrack | 'All';
  seniority: SeniorityLevel | 'All';
  lagosOnly: boolean;
  region?: RegionCategory | 'All';
  visaOnly?: boolean;
}

export function filterJobs(jobs: RemoteJob[], criteria: JobFilterCriteria): RemoteJob[] {
  const q = criteria.search.trim().toLowerCase();
  return jobs.filter((job) => {
    if (criteria.track !== 'All' && job.track !== criteria.track) return false;
    if (criteria.seniority !== 'All' && job.seniority !== criteria.seniority) return false;
    if (criteria.lagosOnly && !job.lagosFriendly) return false;
    if (criteria.visaOnly && !job.visaSponsorship) return false;
    if (criteria.region && criteria.region !== 'All' && job.regionCategory !== criteria.region) {
      return false;
    }
    if (q) {
      const hay = `${job.title} ${job.company} ${job.tags.join(' ')} ${job.location} ${job.source} ${job.regionCategory}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface PipelineAnalytics {
  total: number;
  queued: number;
  applied: number;
  assessment: number;
  interview: number;
  offer: number;
  rejected: number;
  responseRatePct: number;
  interviewRatePct: number;
  avgAtsScore: number;
  byTrack: Array<{ track: RoleTrack; count: number; positiveCount: number }>;
  byPlatform: Array<{ platform: string; count: number }>;
}

export function computeAnalytics(applications: TrackedApplication[]): PipelineAnalytics {
  const counts: Record<ApplicationStatus, number> = {
    Queued: 0,
    Applied: 0,
    Assessment: 0,
    Interview: 0,
    Offer: 0,
    Rejected: 0,
  };

  let scoreSum = 0;
  const trackMap = new Map<RoleTrack, { count: number; positiveCount: number }>();
  const platformMap = new Map<string, number>();

  for (const app of applications) {
    counts[app.status] = (counts[app.status] ?? 0) + 1;
    scoreSum += app.atsScore;

    const currentTrack = trackMap.get(app.track) ?? { count: 0, positiveCount: 0 };
    currentTrack.count += 1;
    if (app.status === 'Assessment' || app.status === 'Interview' || app.status === 'Offer') {
      currentTrack.positiveCount += 1;
    }
    trackMap.set(app.track, currentTrack);

    platformMap.set(app.platform, (platformMap.get(app.platform) ?? 0) + 1);
  }

  const submitted = applications.length - counts.Queued;
  const positiveResponses = counts.Assessment + counts.Interview + counts.Offer;
  const anyResponses = positiveResponses + counts.Rejected;

  return {
    total: applications.length,
    queued: counts.Queued,
    applied: counts.Applied,
    assessment: counts.Assessment,
    interview: counts.Interview,
    offer: counts.Offer,
    rejected: counts.Rejected,
    responseRatePct: submitted > 0 ? Math.round((anyResponses / submitted) * 100) : 0,
    interviewRatePct: submitted > 0 ? Math.round(((counts.Interview + counts.Offer) / submitted) * 100) : 0,
    avgAtsScore: applications.length > 0 ? Math.round(scoreSum / applications.length) : 0,
    byTrack: Array.from(trackMap.entries()).map(([track, data]) => ({
      track,
      count: data.count,
      positiveCount: data.positiveCount,
    })),
    byPlatform: Array.from(platformMap.entries())
      .map(([platform, count]) => ({ platform, count }))
      .sort((a, b) => b.count - a.count),
  };
}

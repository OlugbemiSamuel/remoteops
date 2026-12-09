export type RoleTrack = "Frontend" | "Backend" | "Full-Stack" | "AI Training";

export type SeniorityLevel = "Junior" | "Mid-Level";

export type RegionCategory =
  | "Global Remote"
  | "Europe & Visa Relocation"
  | "UK / US Remote"
  | "Nigeria & Africa";

export type ApplicationStatus =
  | "Queued"
  | "Applied"
  | "Assessment"
  | "Interview"
  | "Offer"
  | "Rejected";

export interface CandidateProfile {
  fullName: string;
  email: string;
  phone?: string;
  location: string;
  timezone: string;
  githubUrl: string;
  portfolioUrl: string;
  linkedinUrl: string;
  yearsExperience: number;
  targetRoles: RoleTrack[];
  seniority: SeniorityLevel;
  workAuthorizationNote: string;
  dailyAutoApplyLimit: number;
}

export interface CVVariant {
  id: string;
  name: string;
  track: RoleTrack;
  headline: string;
  summary: string;
  skills: string[];
  experience: string;
  projects: string;
  updatedAt: string;
  targetPlatforms: string[];
}

export interface RemoteJob {
  id: string;
  title: string;
  company: string;
  source:
    | "Remotive"
    | "Arbeitnow"
    | "Himalayas"
    | "RemoteOK"
    | "Jobicy"
    | "WeWorkRemotely"
    | "Mercor"
    | "Alignerr"
    | "Manual";
  atsType:
    | "Greenhouse"
    | "Lever"
    | "Ashby"
    | "Workday"
    | "Direct"
    | "AI Platform";
  url: string;
  location: string;
  lagosFriendly: boolean;
  visaSponsorship: boolean;
  regionCategory: RegionCategory;
  track: RoleTrack;
  seniority: SeniorityLevel;
  salary: string;
  postedAt: string;
  tags: string[];
  description: string;
}

export interface TrackedApplication {
  id: string;
  jobTitle: string;
  company: string;
  platform: string;
  atsType: string;
  track: RoleTrack;
  status: ApplicationStatus;
  cvVariantId: string;
  cvVariantName: string;
  atsScore: number;
  applyUrl: string;
  salary: string;
  appliedAt: string;
  lastUpdated: string;
  coverLetter?: string;
  notes: string;
  autoApplyReady: boolean;
}

export interface NotificationEvent {
  id: string;
  timestamp: string;
  channel:
    | "In-App"
    | "Email (SMTP)"
    | "Telegram"
    | "WhatsApp (CallMeBot)"
    | "Webhook"
    | "Apps Script";
  category:
    | "Status Change"
    | "Recruiter Reply"
    | "Assessment"
    | "Automation"
    | "Job Alert"
    | "System";
  title: string;
  detail: string;
  delivered: boolean;
}

export interface NotificationSettings {
  emailAlertsEnabled: boolean;
  recipientEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  resendOrWebhookUrl: string;
  appsScriptSecret: string;
  linkedinRssFeedUrl: string;
  notifyOnInterview: boolean;
  notifyOnAssessment: boolean;
  notifyOnApplied: boolean;
  notifyOnRejection: boolean;
  notifyOnNewHighMatchJob: boolean;
  autoQueueMatches?: boolean;
  autoSubmitCleanForms?: boolean;
}

export interface WorkspaceState {
  profile: CandidateProfile;
  cvs: CVVariant[];
  applications: TrackedApplication[];
  notifications: NotificationEvent[];
  notificationSettings: NotificationSettings;
}

export interface KeywordAnalysisResult {
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  detectedTrack: RoleTrack;
  detectedSeniority: SeniorityLevel | "Senior / Unspecified";
  suggestions: string[];
}

export interface EmailParseResult {
  detectedStatus: ApplicationStatus;
  confidence: number;
  matchedCompany: string;
  matchedPlatform: string;
  actionRequired: string;
  matchedKeywords: string[];
}

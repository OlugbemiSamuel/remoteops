import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import { AI_PLATFORM_DIRECTORY } from "../lib/seedData";
import { CVVariant } from "../types";

interface AiPlatformsViewProps {
  cvs: CVVariant[];
}

interface PracticePrompt {
  prompt: string;
  whatScreenerLooksFor: string;
}

interface AnswerEvaluation {
  score: number;
  strengths: string[];
  gaps: string[];
  improvedFraming: string;
}

type DrillTrack =
  | "Generalist-FullStack"
  | "Mercor"
  | "Mercor-Claim-Defense"
  | "Alignerr";

const OFFLINE_DRILL_PROMPTS: Record<DrillTrack, PracticePrompt[]> = {
  "Generalist-FullStack": [
    {
      prompt:
        "In your Quick Trends Node/Express app, why did you separate routes, controllers, services, repositories, and third-party API adapters—and how does that make learning a new codebase on the job easier?",
      whatScreenerLooksFor:
        "Clean separation of concerns: HTTP parsing stays in controllers, business rules in services, SQL in repositories, and external API changes are isolated in adapters.",
    },
    {
      prompt:
        "In your PHP/Laravel + MySQL ticketing & payment platform, how do database transactions, row-level locking, and idempotency keys prevent double-bookings or duplicate charges when users retry?",
      whatScreenerLooksFor:
        "Wrapping writes in DB::transaction, locking the target row (SELECT ... FOR UPDATE), checking unique/idempotency keys before inserting, and rolling back cleanly on failure.",
    },
    {
      prompt:
        "At GMIND AI and in your Healthcare ERP, how do you secure admin/billing or clinical views so a regular logged-in user cannot call privileged API endpoints?",
      whatScreenerLooksFor:
        "Server-side auth + role checks (Supabase/JWT middleware) on every endpoint—never relying only on hiding buttons in React Zustand/Context state.",
    },
    {
      prompt:
        "A remote company uses PostgreSQL + Next.js or Python instead of MySQL/SQLite + Laravel. How do you ramp up in week 1 without getting stuck reading every internal line of framework code?",
      whatScreenerLooksFor:
        "Map existing core patterns (routes -> services -> SQL transactions -> auth guards -> tests) directly to the new syntax using official docs, and ship small PRs first.",
    },
  ],
  Mercor: [
    {
      prompt:
        "Walk me through your Quick Trends layered backend or GMIND AI SaaS integration. What architectural trade-off did you make, and how did you debug edge cases?",
      whatScreenerLooksFor:
        "Concrete system details across your generalist CV (adapter layers, billing APIs, React Context/Zustand state, or SQL transaction tests) in crisp STAR structure.",
    },
    {
      prompt:
        "If an AI model generates an Express or Laravel webhook endpoint that looks clean on the surface but creates duplicate records under concurrent retries, what failure modes do you inspect first?",
      whatScreenerLooksFor:
        "Missing DB transactions, lack of row-level locking or unique idempotency keys, improper rollback handling, and missing HTTP 409/422 status handling.",
    },
  ],
  "Mercor-Claim-Defense": [
    {
      prompt:
        "Your CV lists row-level locking and idempotency in PHP/Laravel + MySQL. Explain exactly how a duplicate payment callback happens and what happens inside your transaction lock step by step.",
      whatScreenerLooksFor:
        "Prompt 5 Honesty Check: Explain DB::transaction + SELECT ... FOR UPDATE (or lockForUpdate()), checking existing processed status inside the lock, unique constraint fallback, and rollback on failure.",
    },
    {
      prompt:
        "Your CV highlights automated tests for ticket credential generation, missing records, and transaction rollback. How would a Mercor engineer verify those rollbacks actually fired in tests?",
      whatScreenerLooksFor:
        "Prompt 5 Honesty Check: Assert database count stayed unchanged after forced mid-transaction error, assert HTTP/domain error returned, and verify idempotent second calls return the existing credential.",
    },
    {
      prompt:
        "Your CV highlights Quick Trends layered backend architecture (routes, controllers, services, repositories, adapters). Give an example of swapping an external API response without touching domain logic.",
      whatScreenerLooksFor:
        "Prompt 5 Honesty Check: Show how the adapter maps raw vendor fields into clean typed internal DTOs so service/domain rules remain testable offline.",
    },
  ],
  Alignerr: [
    {
      prompt:
        "Compare two TypeScript API adapter designs for mapping third-party sports/SaaS responses into internal models: one passing raw vendor JSON directly to React, another normalizing via a mapper layer.",
      whatScreenerLooksFor:
        "Vendor lock-in risk, runtime type safety, null/schema drift isolation in adapters, and clean testability with clear rubric justification.",
    },
    {
      prompt:
        "When reviewing AI-generated React + Zustand/Context dashboard code, what lazy-loading, stale-state, and accessibility bugs commonly slip past basic unit tests?",
      whatScreenerLooksFor:
        "Missing Suspense fallbacks, race conditions on fast filter/billing updates, missing button/input labels, and unguarded error states.",
    },
  ],
};

const FOCUS_MATRIX_80_20 = [
  {
    layer: "Layered Architecture (Your Strength)",
    masterThis:
      "Your Quick Trends pattern (routes -> controllers -> services -> repositories -> adapters) transfers directly to Go, Python/FastAPI, NestJS, or Spring Boot on the job.",
    skipForNow:
      "Memorizing framework-specific magic internals before you have shipped a feature using that pattern.",
  },
  {
    layer: "SQL & Transactions (Your Strength)",
    masterThis:
      "SQLite/MySQL/Supabase core translates straight to PostgreSQL: JOINs, indexes, UNIQUE constraints, atomic transactions, and row-level locking.",
    skipForNow:
      "Implementing a B-tree database engine from scratch or memorizing every Postgres query planner flag.",
  },
  {
    layer: "Auth & Security",
    masterThis:
      "Session cookies/JWTs, Supabase RLS/middleware, password hashing, and enforcing role checks on the server for every sensitive route.",
    skipForNow:
      "Writing custom cryptographic math primitives—always use proven standard libraries.",
  },
  {
    layer: "React, Zustand & Context",
    masterThis:
      "Loading/error/empty states, lazy loading, controlled forms, and clean TypeScript API contracts (what you built at GMIND AI and Healthcare ERP).",
    skipForNow:
      "Reading every internal line of React Fiber reconciliation or node_modules library code before moving on.",
  },
  {
    layer: "Learn-on-the-Job Speed",
    masterThis:
      "Trace one end-to-end request in a new repo (UI click -> API route -> DB write -> test), look up unfamiliar syntax in docs, and ask crisp questions.",
    skipForNow:
      "Feeling unqualified because you do not know every tool on day 1—you already know transactions, adapters, and state management.",
  },
];

const NYSC_ENERGY_SCHEDULE = [
  {
    slot: "Non-Event Weekdays (2x 45-min blocks)",
    focus: "Transferable Backend & Interview Prep",
    action:
      "Translate 1 concept you already know (e.g., MySQL transactions/locking) to PostgreSQL or practice explaining Quick Trends layered architecture clearly.",
  },
  {
    slot: "Non-Event Evenings (20 mins max)",
    focus: "Mock Interview & Pipeline Review",
    action:
      "Practice 1 spoken prompt in the simulator above and review Telegram/Email alerts for Generalist Full-Stack, SaaS, and Visa roles.",
  },
  {
    slot: "Heavy PPA / Event Days",
    focus: "Zero-Guilt Rest + Protect Energy",
    action:
      "Skip heavy coding when exhausted. Let GitHub Actions + Gmail Apps Script monitor jobs for you automatically while you rest.",
  },
];

export function AiPlatformsView({ cvs }: AiPlatformsViewProps) {
  const [viewMode, setViewMode] = useState<
    "mock-interviews" | "growth-roadmap"
  >("mock-interviews");
  const [platform, setPlatform] = useState<DrillTrack>("Generalist-FullStack");
  const [selectedCvId, setSelectedCvId] = useState(
    cvs.find((c) => c.track === "Full-Stack")?.id ?? cvs[0]?.id ?? "",
  );
  const [prompts, setPrompts] = useState<PracticePrompt[]>(
    OFFLINE_DRILL_PROMPTS["Generalist-FullStack"],
  );
  const [activePromptIdx, setActivePromptIdx] = useState(0);
  const [candidateAnswer, setCandidateAnswer] = useState("");
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [loadingEval, setLoadingEval] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<AnswerEvaluation | null>(null);

  // Voice-to-Text & Fluency Coach state
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micLocale, setMicLocale] = useState<"en-NG" | "en-US" | "en-GB">(
    "en-NG",
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const speechRecognitionSupported =
    typeof window !== "undefined" &&
    Boolean(
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition,
    );

  useEffect(() => {
    if (!isListening) return;
    const timer = setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [isListening]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup errors
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const fluencyStats = useMemo(() => {
    const combined = `${candidateAnswer} ${interimTranscript}`.trim();
    const words = combined ? combined.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const wpm =
      elapsedSec >= 5 ? Math.round((wordCount / elapsedSec) * 60) : null;
    const fillerMatches =
      combined.match(/\b(um+|uh+|like|you know|basically|actually)\b/gi) || [];
    return {
      wordCount,
      wpm,
      fillerCount: fillerMatches.length,
    };
  }, [candidateAnswer, interimTranscript, elapsedSec]);

  const stopVoiceInput = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setIsListening(false);
    setInterimTranscript("");
  };

  const handleToggleVoiceInput = () => {
    setVoiceNotice(null);
    if (isListening) {
      stopVoiceInput();
      return;
    }

    const SpeechRec =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition ||
          (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      setVoiceNotice(
        "Voice-to-text requires Google Chrome or Microsoft Edge (desktop or Android) with microphone permission allowed.",
      );
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = micLocale;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event: any) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalChunk += `${text.trim()} `;
          } else {
            interimChunk += text;
          }
        }
        if (finalChunk) {
          setCandidateAnswer(
            (prev) => `${prev ? `${prev.trim()} ` : ""}${finalChunk.trim()}`,
          );
        }
        setInterimTranscript(interimChunk);
      };

      recognition.onerror = (event: any) => {
        if (
          event.error === "not-allowed" ||
          event.error === "service-not-allowed"
        ) {
          setVoiceNotice(
            "Microphone blocked. Click the lock/camera icon in your browser address bar, allow Microphone, and try again.",
          );
        } else if (event.error !== "aborted") {
          setVoiceNotice(
            `Mic stopped (${event.error}). Click Start Speaking to continue.`,
          );
        }
        stopVoiceInput();
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript("");
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch (err: any) {
      setVoiceNotice(err?.message || "Unable to start microphone.");
      stopVoiceInput();
    }
  };

  const handleSpeakQuestion = () => {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      !currentPrompt?.prompt
    ) {
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(currentPrompt.prompt);
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const selectedCv = cvs.find((c) => c.id === selectedCvId) ?? cvs[0];
  const currentPrompt = prompts[activePromptIdx] ?? prompts[0];

  const handleGenerateAiQuestions = async () => {
    setLoadingQuestions(true);
    setCoachError(null);
    setEvaluation(null);
    try {
      const res = await fetch("/api/ai/interview-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform:
            platform === "Generalist-FullStack"
              ? "Generalist Full-Stack Engineer (Learn-on-the-Job Ready)"
              : platform,
          cv: selectedCv,
          mode: "generate-questions",
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || "Could not generate AI prompts.");
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setPrompts(data.questions);
        setActivePromptIdx(0);
      }
    } catch (err: any) {
      setCoachError(err.message || "AI question generation unavailable.");
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleLoadStaticDrills = () => {
    setCoachError(null);
    setEvaluation(null);
    setPrompts(
      OFFLINE_DRILL_PROMPTS[platform] ??
        OFFLINE_DRILL_PROMPTS["Generalist-FullStack"],
    );
    setActivePromptIdx(0);
  };

  const handleEvaluateAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateAnswer.trim()) {
      setCoachError("Write your practice response first.");
      return;
    }
    setLoadingEval(true);
    setCoachError(null);
    try {
      const res = await fetch("/api/ai/interview-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform:
            platform === "Generalist-FullStack"
              ? "Generalist Full-Stack Engineer (Learn-on-the-Job Ready)"
              : platform,
          cv: selectedCv,
          mode: "evaluate-answer",
          question: currentPrompt?.prompt,
          candidateAnswer,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not grade response.");
      setEvaluation(data.evaluation);
    } catch (err: any) {
      setCoachError(err.message || "AI grading unavailable.");
    } finally {
      setLoadingEval(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Attempt #1 Mock Rehearsal · 80/20 Engineering Focus · Nigeria AI
            Platform Audit
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Interview Prep &amp; Growth Coach
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-slate-600">
            Rehearse Generalist Full-Stack, layered Node/Laravel architecture,
            and proctoring-safe Mercor/Alignerr answers before real
            interviews—plus an 80/20 learn-on-the-job plan built around tiring
            NYSC weeks.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start shrink-0">
          <button
            type="button"
            onClick={() => setViewMode("mock-interviews")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === "mock-interviews"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Mock Interviews &amp; AI Platforms
          </button>
          <button
            type="button"
            onClick={() => setViewMode("growth-roadmap")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === "growth-roadmap"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            80/20 Growth &amp; NYSC Plan
          </button>
        </div>
      </div>

      {viewMode === "mock-interviews" ? (
        <>
          {/* Interactive Practice Simulator */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Attempt #1 Practice Interview &amp; Rubric Simulator
                </h2>
                <p className="text-xs text-slate-500">
                  Practice with your full portfolio (GMIND AI SaaS, Quick Trends
                  layered Node API, Healthcare ERP, and SQL transactions)—not
                  locked into events—plus Mercor/Alignerr prep.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Target Interview Track"
                  value={platform}
                  onChange={(e) => {
                    const val = e.target.value as DrillTrack;
                    setPlatform(val);
                    setPrompts(OFFLINE_DRILL_PROMPTS[val]);
                    setActivePromptIdx(0);
                    setEvaluation(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value="Generalist-FullStack">
                    Generalist Full-Stack (Learn-on-Job Ready)
                  </option>
                  <option value="Mercor">Mercor AI Interview</option>
                  <option value="Mercor-Claim-Defense">
                    Mercor Claim Defense (Prompt 5 Drill)
                  </option>
                  <option value="Alignerr">Alignerr Coding Rubric</option>
                </select>

                <select
                  aria-label="CV for mock interview"
                  value={selectedCvId}
                  onChange={(e) => setSelectedCvId(e.target.value)}
                  className="max-w-52 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                >
                  {cvs.map((cv) => (
                    <option key={cv.id} value={cv.id}>
                      CV: {cv.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleGenerateAiQuestions}
                  disabled={loadingQuestions}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  {loadingQuestions ? "Generating..." : "AI CV Questions"}
                </button>

                <button
                  type="button"
                  onClick={handleLoadStaticDrills}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Offline Practice Set
                </button>
              </div>
            </div>

            {coachError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                {coachError}
              </div>
            )}

            {/* Question Selector Tabs */}
            <div className="flex flex-wrap gap-2">
              {prompts.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setActivePromptIdx(idx);
                    setEvaluation(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    idx === activePromptIdx
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Prompt {idx + 1}
                </button>
              ))}
            </div>

            {currentPrompt && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <p className="text-sm font-medium text-slate-900">
                    {currentPrompt.prompt}
                  </p>
                  <button
                    type="button"
                    onClick={handleSpeakQuestion}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 self-start"
                  >
                    <Volume2
                      className="h-3.5 w-3.5 text-blue-600"
                      aria-hidden="true"
                    />
                    Read Aloud
                  </button>
                </div>
                <p className="text-xs text-slate-600">
                  <strong className="text-slate-800">
                    What interviewers look for:
                  </strong>{" "}
                  {currentPrompt.whatScreenerLooksFor}
                </p>
              </div>
            )}

            <form onSubmit={handleEvaluateAnswer} className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label
                  htmlFor="practice-answer"
                  className="block text-xs font-medium text-slate-700"
                >
                  Your Rehearsed Spoken / Written Answer
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Speech recognition accent"
                    value={micLocale}
                    onChange={(e) =>
                      setMicLocale(
                        e.target.value as "en-NG" | "en-US" | "en-GB",
                      )
                    }
                    disabled={isListening}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
                  >
                    <option value="en-NG">Mic: Nigeria (en-NG)</option>
                    <option value="en-US">Mic: US (en-US)</option>
                    <option value="en-GB">Mic: UK (en-GB)</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleToggleVoiceInput}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isListening
                        ? "bg-rose-600 text-white hover:bg-rose-700"
                        : "border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Stop Mic ({formatTimer(elapsedSec)})
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        Speak Answer (Voice-to-Text)
                      </>
                    )}
                  </button>

                  {(candidateAnswer || elapsedSec > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        stopVoiceInput();
                        setCandidateAnswer("");
                        setElapsedSec(0);
                        setEvaluation(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {voiceNotice && (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {voiceNotice}
                </p>
              )}

              {!speechRecognitionSupported && (
                <p className="text-xs text-slate-500">
                  Tip: Open RemoteOps in Chrome or Microsoft Edge for live free
                  microphone voice-to-text transcription.
                </p>
              )}

              <textarea
                id="practice-answer"
                rows={4}
                value={
                  interimTranscript
                    ? `${candidateAnswer ? `${candidateAnswer.trim()} ` : ""}${interimTranscript}`
                    : candidateAnswer
                }
                onChange={(e) => setCandidateAnswer(e.target.value)}
                placeholder="Click 'Speak Answer' and talk out loud like a real Mercor / recruiter screen, or type your response..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
                  <span>{fluencyStats.wordCount} words</span>
                  <span>·</span>
                  <span>Time: {formatTimer(elapsedSec)}</span>
                  {fluencyStats.wpm !== null && (
                    <>
                      <span>·</span>
                      <span
                        className={
                          fluencyStats.wpm >= 110 && fluencyStats.wpm <= 160
                            ? "text-emerald-700 font-semibold"
                            : "text-amber-700"
                        }
                      >
                        Pace: {fluencyStats.wpm} WPM (target 115–155)
                      </span>
                    </>
                  )}
                  <span>·</span>
                  <span>Fillers: {fluencyStats.fillerCount}</span>
                </div>

                <button
                  type="submit"
                  disabled={loadingEval || isListening}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 self-end sm:self-auto"
                >
                  {loadingEval
                    ? "Scoring with Gemini..."
                    : "Evaluate Practice Answer"}
                </button>
              </div>
            </form>

            {evaluation && (
              <div className="space-y-3 border-t border-slate-200 pt-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    Rubric Evaluation
                  </span>
                  <span className="font-mono text-lg font-semibold text-blue-700 tabular-nums">
                    {evaluation.score}/100
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-emerald-700">
                      Strengths
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
                      {evaluation.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-amber-700">
                      Gaps to Tighten
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
                      {evaluation.gaps.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Stronger Framing Example
                  </p>
                  <p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-800">
                    {evaluation.improvedFraming}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Mercor Tonight Launchpad: Two-Account Safety + Cohort Eligibility */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Mercor Tonight Action Plan &amp; Account Rules
                </h2>
                <p className="text-xs text-slate-500">
                  Use your uploaded Mercor CV Guide + clean single-account setup
                  before taking any assessment tonight
                </p>
              </div>
              <a
                href="https://work.mercor.com/explore"
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 self-start"
              >
                Open Mercor Explore
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-amber-900">
                  1. Fix Your Two Mercor Accounts First
                </p>
                <p className="text-xs leading-relaxed text-amber-900/90">
                  Mercor strictly allows{" "}
                  <strong>one verified account per person</strong> (KYC + face
                  check). Audit your older account email vs your new one
                  tonight, pick ONE single active account, and close or leave
                  the duplicate unverified so neither gets banned.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-slate-900">
                  2. Windows Eligibility (Odin vs Dawn &amp; SWE)
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  <strong>Project Odin</strong> required a MacBook (skip on
                  Windows). Focus on{" "}
                  <strong>
                    browser/IDE Software Engineering, Full-Stack Debugging, SQL,
                    and Rubric Evaluation
                  </strong>{" "}
                  listings on Mercor Explore (including Project Dawn cohorts
                  when Windows/web eligible) matching your React/TS/Node/PHP
                  stack.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-slate-900">
                  3. Tonight&apos;s 60-Minute Checklist
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  (a) Open <strong>CV Vault → Mercor CV Guide Studio</strong>,
                  add true metrics &amp; export clean single-column PDF. (b)
                  Update Mercor profile fields to match CV. (c) Rehearse 3
                  questions above on <strong>Mercor Claim Defense</strong> via
                  mic. (d) Take real interview with NO AI tools open.
                </p>
              </div>
            </div>
          </section>

          {/* Eligibility & Edge-Case Directory */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Nigeria Eligibility &amp; AI Assessment Format Matrix
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Mercor, Alignerr, and Turing require live webcam + KYC
                verification—never automate live proctored interviews.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {AI_PLATFORM_DIRECTORY.map((item) => {
                const eligible = item.nigeriaEligible === "Eligible";
                return (
                  <div
                    key={item.name}
                    className="p-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"
                  >
                    <div className="space-y-1.5 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-base font-semibold text-slate-900">
                          {item.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            eligible ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {eligible ? (
                            <ShieldCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <AlertTriangle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          {item.nigeriaEligible} in Nigeria
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {item.payRange}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        <strong className="text-slate-800">Format:</strong>{" "}
                        {item.evaluationFormat}
                      </p>
                      <p className="text-xs text-slate-600">
                        <strong className="text-slate-800">
                          Proctoring &amp; Policy:
                        </strong>{" "}
                        {item.proctoringRisk}
                      </p>
                      <p className="text-xs text-slate-700">
                        <strong className="text-slate-800">
                          Winning Playbook:
                        </strong>{" "}
                        {item.recommendedStrategy}
                      </p>
                    </div>

                    <a
                      href={item.applyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 self-start"
                    >
                      Open {item.name}
                      <ExternalLink
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <div className="space-y-6">
          {/* Core Philosophy Banner */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 text-slate-900">
              <BookOpen className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold">
                Why &ldquo;Understanding Every Line&rdquo; Slows You Down—and
                What to Learn Instead
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-slate-600">
              Your instinct to truly understand software instead of blindly
              copy-pasting is a strength—you just need to aim it at the{" "}
              <strong className="text-slate-900">
                boundaries and data flow
              </strong>{" "}
              (inputs, API routes, SQL constraints, error states) rather than
              memorizing library internals. In interviews, nobody quizzes you on
              how Express parses headers line-by-line; they test whether you can
              trace a bug, protect an admin route, and prevent duplicate writes
              in SQL.
            </p>
          </section>

          {/* 80/20 Table */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                80/20 Junior-to-Mid Engineering Focus Matrix
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Master the left column so you pass backend &amp; full-stack
                interviews cleanly; consciously skip the right column for now.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-6 pr-4">Core Layer</th>
                    <th className="py-3 px-4">
                      Master This (Interviewers Actually Test It)
                    </th>
                    <th className="py-3 pl-4 pr-6">
                      Skip For Now (Low ROI Rabbit Holes)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {FOCUS_MATRIX_80_20.map((row) => (
                    <tr
                      key={row.layer}
                      className="align-top hover:bg-slate-50/70"
                    >
                      <td className="py-3.5 pl-6 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                        {row.layer}
                      </td>
                      <td className="py-3.5 px-4 text-xs leading-relaxed text-slate-700">
                        <span className="inline-flex items-start gap-1.5">
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{row.masterThis}</span>
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 pr-6 text-xs leading-relaxed text-slate-500">
                        {row.skipForNow}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* NYSC Event-Week Energy Schedule */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock
                className="h-4 w-4 text-blue-600"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-slate-900">
                Weekly Rhythm Around Accredit Interactive Event Days
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {NYSC_ENERGY_SCHEDULE.map((item) => (
                <div
                  key={item.slot}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5"
                >
                  <p className="text-xs font-medium text-blue-700">
                    {item.slot}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {item.focus}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {item.action}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

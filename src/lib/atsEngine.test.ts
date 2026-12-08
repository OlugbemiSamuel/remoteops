import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeJobMatch,
  classifyRegionCategory,
  computeAnalytics,
  detectRoleTrack,
  detectVisaSponsorship,
  filterJobs,
  isLagosFriendlyLocation,
  parseRecruiterEmail,
  parseWeWorkRemotelyRss,
} from './atsEngine';
import {
  generateGitHubActionsJobWatcherYaml,
  generateGoogleAppsScript,
  generateJobWatcherNodeScript,
  generatePlaywrightAgentScript,
} from './scriptGenerators';
import { INITIAL_WORKSPACE_STATE } from './seedData';

test('analyzeJobMatch computes matched and missing keywords accurately', () => {
  const cvText =
    'Built React, TypeScript, Zustand, Supabase, and PHP/Laravel apps with REST APIs, row-level locking, and transaction rollback.';
  const skills = ['React', 'TypeScript', 'PHP', 'Laravel', 'Redux / Zustand'];
  const jd =
    'We need a Full-Stack Engineer skilled in React, TypeScript, Laravel, PostgreSQL, idempotency, Next.js, and Docker.';

  const result = analyzeJobMatch(cvText, skills, jd);
  assert.ok(result.matchedKeywords.includes('React'));
  assert.ok(result.matchedKeywords.includes('TypeScript'));
  assert.ok(result.matchedKeywords.includes('Laravel'));
  assert.ok(result.matchedKeywords.includes('Transactions & Locking'));
  assert.ok(result.missingKeywords.includes('Next.js'));
  assert.ok(result.missingKeywords.includes('Docker'));
  assert.ok(result.score > 40 && result.score <= 98);
  assert.equal(result.detectedTrack, 'Full-Stack');
});

test('detectRoleTrack distinguishes Frontend, Backend, Full-Stack, and AI Training', () => {
  assert.equal(detectRoleTrack('React TypeScript Tailwind UI Engineer'), 'Frontend');
  assert.equal(detectRoleTrack('Node.js Express PostgreSQL API Engineer'), 'Backend');
  assert.equal(detectRoleTrack('Full-Stack Engineer React and Node.js'), 'Full-Stack');
  assert.equal(detectRoleTrack('Mercor AI Trainer RLHF Code Evaluation'), 'AI Training');
});

test('isLagosFriendlyLocation excludes US-only roles and allows Worldwide/EMEA', () => {
  assert.equal(isLagosFriendlyLocation('Worldwide / EMEA'), true);
  assert.equal(isLagosFriendlyLocation('Remote (US Only)'), false);
  assert.equal(isLagosFriendlyLocation('USA'), false);
  assert.equal(isLagosFriendlyLocation('United States'), false);
  assert.equal(isLagosFriendlyLocation('Remote', 'Must reside in the US for payroll.'), false);
});

test('detectVisaSponsorship and classifyRegionCategory categorize relocation and Nigerian roles', () => {
  assert.equal(detectVisaSponsorship('Berlin, Germany', 'Full visa sponsorship and relocation package', false), true);
  assert.equal(detectVisaSponsorship('Remote', 'Standard remote contractor', true), true);
  assert.equal(classifyRegionCategory('Berlin, Germany', true), 'Europe & Visa Relocation');
  assert.equal(classifyRegionCategory('Lagos, Nigeria', false), 'Nigeria & Africa');
  assert.equal(classifyRegionCategory('Worldwide', false), 'Global Remote');
});

test('parseWeWorkRemotelyRss extracts company, title, url, region and strips escaped HTML', () => {
  const sampleXml = `
    <rss><channel>
      <item>
        <title><![CDATA[Acme Labs: Junior Full-Stack Developer]]></title>
        <link>https://weworkremotely.com/remote-jobs/acme-junior</link>
        <region>Anywhere in the World</region>
        <pubDate>Tue, 08 Dec 2026 10:00:00 +0000</pubDate>
        <description>&lt;img src="https://example.com/logo.png" /&gt;&lt;p&gt;Build React &amp;amp; Node.js APIs.&lt;/p&gt;</description>
      </item>
    </channel></rss>
  `;
  const parsed = parseWeWorkRemotelyRss(sampleXml);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].company, 'Acme Labs');
  assert.equal(parsed[0].title, 'Junior Full-Stack Developer');
  assert.equal(parsed[0].location, 'Anywhere in the World');
  assert.equal(parsed[0].description.includes('<img'), false);
  assert.equal(parsed[0].description.includes('<p>'), false);
  assert.ok(parsed[0].description.includes('Build React & Node.js APIs.'));

  const nonJunior = analyzeJobMatch('React', ['React'], 'Senior Software Engineer working on international systems');
  assert.equal(nonJunior.detectedSeniority, 'Senior / Unspecified');
});

test('parseRecruiterEmail classifies interview, assessment, rejection, and confirmation emails', () => {
  const interview = parseRecruiterEmail(
    'Interview invitation for Frontend Engineer at Acme',
    'Hi Moses, please book a time on Calendly for your technical interview.',
    'recruiting@acme.io'
  );
  assert.equal(interview.detectedStatus, 'Interview');
  assert.equal(interview.matchedCompany, 'Acme');
  assert.ok(interview.confidence >= 85);

  const multiline = parseRecruiterEmail(
    'Interview invitation — Junior Backend Developer at Finch EMEA',
    'Hi Moses, we reviewed your application on Lever.',
    'recruiting@finchemea.io'
  );
  assert.equal(multiline.matchedCompany, 'Finch EMEA');

  const assessment = parseRecruiterEmail(
    'Your Mercor coding assessment',
    'Please complete the online assessment within 48 hours.',
    'noreply@mercor.com'
  );
  assert.equal(assessment.detectedStatus, 'Assessment');
  assert.equal(assessment.matchedPlatform, 'Mercor');

  const rejection = parseRecruiterEmail(
    'Update on your application',
    'Unfortunately we are not moving forward with your application at this time.',
    'jobs@greenhouse.io'
  );
  assert.equal(rejection.detectedStatus, 'Rejected');
  assert.equal(rejection.matchedPlatform, 'Greenhouse');
});

test('filterJobs filters by track, lagosFriendly, visaOnly, region, and search query', () => {
  const jobs = [
    {
      id: '1',
      title: 'Frontend React Engineer',
      company: 'Alpha',
      source: 'Remotive' as const,
      atsType: 'Greenhouse' as const,
      url: 'https://example.com',
      location: 'Worldwide',
      lagosFriendly: true,
      visaSponsorship: false,
      regionCategory: 'Global Remote' as const,
      track: 'Frontend' as const,
      seniority: 'Junior' as const,
      salary: '$50k',
      postedAt: '2026-12-08',
      tags: ['React'],
      description: 'React role',
    },
    {
      id: '2',
      title: 'Backend Node Engineer',
      company: 'Beta Berlin',
      source: 'Arbeitnow' as const,
      atsType: 'Lever' as const,
      url: 'https://example.com',
      location: 'Berlin, Germany',
      lagosFriendly: true,
      visaSponsorship: true,
      regionCategory: 'Europe & Visa Relocation' as const,
      track: 'Backend' as const,
      seniority: 'Junior' as const,
      salary: '€50k + Visa',
      postedAt: '2026-12-08',
      tags: ['Node.js'],
      description: 'Visa sponsorship in Germany',
    },
  ];

  const visaFiltered = filterJobs(jobs, {
    search: '',
    track: 'All',
    seniority: 'All',
    lagosOnly: true,
    visaOnly: true,
    region: 'Europe & Visa Relocation',
  });
  assert.equal(visaFiltered.length, 1);
  assert.equal(visaFiltered[0].company, 'Beta Berlin');
});

test('computeAnalytics calculates rates and breakdown counts', () => {
  const stats = computeAnalytics(INITIAL_WORKSPACE_STATE.applications);
  assert.equal(stats.total, 5);
  assert.equal(stats.queued, 2);
  assert.equal(stats.interview, 1);
  assert.equal(stats.assessment, 1);
  assert.ok(stats.responseRatePct > 0);
});

test('scriptGenerators produce Playwright, Apps Script, Job Watcher, and GitHub Actions YAML', () => {
  const queued = INITIAL_WORKSPACE_STATE.applications.filter((a) => a.status === 'Queued');
  const pw = generatePlaywrightAgentScript(
    INITIAL_WORKSPACE_STATE.profile,
    INITIAL_WORKSPACE_STATE.cvs,
    queued,
    'https://example.run.app'
  );
  assert.ok(pw.includes('chromium.launchPersistentContext'));
  assert.ok(pw.includes('Olugbemi Moses'));

  const gas = generateGoogleAppsScript('https://example.run.app', 'sec123', 'olugbemimoses1@gmail.com');
  assert.ok(gas.includes('MailApp.sendEmail'));

  const watcher = generateJobWatcherNodeScript('https://rss.app/feeds/sample.xml');
  assert.ok(watcher.includes('api.telegram.org'));
  assert.ok(watcher.includes('api.callmebot.com'));

  const ghYaml = generateGitHubActionsJobWatcherYaml();
  assert.ok(ghYaml.includes('TELEGRAM_BOT_TOKEN'));
  assert.ok(ghYaml.includes('*/30 * * * *'));
});

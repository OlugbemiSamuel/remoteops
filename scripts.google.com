/**
 * RemoteOps Zero-Cost Gmail Inbox Tracker & Real-Time Email Alerter
 * Runs inside script.google.com on Google's free tier (100 emails/day, free time trigger).
 * Also catches LinkedIn Job Alert emails automatically when forwarded/arriving in Gmail!
 *
 * Setup:
 *  1. Go to https://script.google.com -> New Project -> Paste this code.
 *  2. Run setupTriggerOnce() to check your inbox every 15 minutes automatically.
 */

const WEBHOOK_ENDPOINT = "http://localhost:3000/api/emails/ingest";
const WEBHOOK_SECRET = "remoteops-local-secret";
const ALERT_RECIPIENT = "olugbemimoses1@gmail.com";

const SEARCH_QUERY =
  'newer_than:2d (greenhouse OR lever OR ashby OR workday OR mercor OR alignerr OR "thank you for applying" OR "interview" OR "assessment") -label:RemoteOps-Processed';

function setupTriggerOnce() {
  ScriptApp.newTrigger('syncRecruiterUpdates')
    .timeBased()
    .everyMinutes(15)
    .create();
}

function syncRecruiterUpdates() {
  let label = GmailApp.getUserLabelByName('RemoteOps-Processed');
  if (!label) {
    label = GmailApp.createLabel('RemoteOps-Processed');
  }

  const threads = GmailApp.search(SEARCH_QUERY, 0, 15);
  for (const thread of threads) {
    const messages = thread.getMessages();
    const latest = messages[messages.length - 1];
    const subject = latest.getSubject() || '';
    const sender = latest.getFrom() || '';
    const body = (latest.getPlainBody() || '').slice(0, 2500);

    try {
      const response = UrlFetchApp.fetch(WEBHOOK_ENDPOINT, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-remoteops-secret': WEBHOOK_SECRET },
        payload: JSON.stringify({ subject, sender, body }),
        muteHttpExceptions: true,
      });

      const parsed = JSON.parse(response.getContentText() || '{}');
      const status = parsed.detectedStatus || 'Update';

      if (status === 'Interview' || status === 'Assessment' || status === 'Offer') {
        MailApp.sendEmail({
          to: ALERT_RECIPIENT,
          subject: '[RemoteOps Alert: ' + status + '] ' + subject,
          body:
            'Detected Status: ' + status + '\n' +
            'Company/Platform: ' + (parsed.matchedCompany || 'Unknown') + ' (' + (parsed.matchedPlatform || 'Email') + ')\n' +
            'Recommended Action: ' + (parsed.actionRequired || 'Check your inbox') + '\n\n' +
            'Snippet:\n' + body.slice(0, 600),
        });
      }

      thread.addLabel(label);
    } catch (err) {
      Logger.log('Failed syncing thread: ' + err);
    }
  }
}

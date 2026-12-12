# IronBridge CRM: specification

The full slice 1 specification is **CRM-REQ-001** in the company folders:
`08 Products and internal systems/02 CRM platform/01 Requirements/CRM-REQ-001 Slice 1 specification v0.1.md`.
This page records what the code does today.

## Slice 1 (built)

| Area           | What it does                                                                                                                                                                                                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in        | Email link or 6-digit code, then an authenticator app (TOTP). No public sign-up. Attempt limits per email, user and IP.                                                                                                                                                                                                |
| Home           | Overdue tasks, the next 7 days, live engagements, recent contacts, new enquiry count.                                                                                                                                                                                                                                  |
| Diary          | Week view (UK time), meetings, calls, tasks and deadlines, linked to organisations, contacts and engagements. Tasks can be ticked off.                                                                                                                                                                                 |
| Tables         | Click a column heading on Contacts, Organisations or Engagements to sort; click again to reverse. The sort is kept in the address.                                                                                                                                                                                     |
| Screen colours | Light, Dark or Auto (follows the device), switched at the bottom of the sidebar and remembered in this browser. Dark uses the brand's dark palette and the approved dark logo.                                                                                                                                         |
| Contacts       | Search, add, edit, archive. Lawful basis, basis note and "do not contact" for UK GDPR. Notes, diary and activity history on each record.                                                                                                                                                                               |
| Organisations  | Clients, prospects, partners, suppliers. People, engagements, notes, diary, activity.                                                                                                                                                                                                                                  |
| Engagements    | Numbered ENG-YYYY-NNN by the database, matching the `07 Clients` folders. Client, lead contact, people and roles, status, dates, value, folder link.                                                                                                                                                                   |
| Enquiries      | Website form submissions. "Add as contact" creates the contact (and organisation) and keeps the message as a note.                                                                                                                                                                                                     |
| Alerts         | Each website enquiry emails the full message and sends a WhatsApp alert (name and company only). Admins set the email and number in Settings.                                                                                                                                                                          |
| Programme      | Each engagement has a Gantt chart: tasks and milestones, "starts after" links, critical path and float over UK working days (lib/programme.ts). Bank holidays and closures are set in Settings.                                                                                                                        |
| Reports        | Every Monday at 7am (UK time) a progress report for each active engagement: finished last week, due this week, behind plan, milestones in the next four weeks, and a red, amber or green flag. Emailed to the alert address and kept under Reports; "See this week now" works it out on demand (lib/weekly-report.ts). |
| Ask            | A read-only assistant (Claude, Anthropic API). Ask a question in plain English; it searches the CRM as you, so it sees only what you can, links every record it used and changes nothing. Questions and answers are kept (yours, or everyone's for admins). Daily limit per person.                                    |
| Search         | One box finds organisations, people, engagements, diary entries and enquiries.                                                                                                                                                                                                                                         |
| Roles          | admin, member (read and write), viewer (read only). Granted and revoked as append-only rows.                                                                                                                                                                                                                           |

## Next (candidates, in rough order)

1. Google Calendar sync for the diary.
2. Leads and pipeline (enquiry → lead → engagement).
3. Proposals and quotes.
4. Time and expenses; invoices to the accounting system once chosen.
5. IMS registers in the app (risk, incidents, nonconformities, suppliers, audits).
6. Gmail logging on contact timelines.
7. Subject access export and erasure for a contact (including audit redaction).
8. An admin screen for users and roles (today: SQL in the runbook).

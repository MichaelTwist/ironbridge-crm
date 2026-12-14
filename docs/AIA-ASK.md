# REC-AIA-2026-01 2026-12-13 CRM Ask assistant (conversation and proposed changes)

Version 0.2 (14 Dec 2026): adds section 10, meeting minutes drafted from transcripts.

AI impact assessment, made with TPL-03 (full path) under PRO-03, for the company's own AI-enabled
system. It covers Ask as a whole: the read-only assistant built on 10 Dec 2026, and the change of
13 Dec 2026 that makes it a conversation able to propose diary changes and draft emails.

| Field        | Value                                                     |
| ------------ | --------------------------------------------------------- |
| Status       | Draft for Mike Twist to approve (not approved)            |
| Owner        | Mike Twist, Director (AI governance lead)                 |
| Date         | 13 December 2026                                          |
| Next review  | On approval, then every 12 months, or before any widening |
| Assessed for | Change: conversation and proposals (v0.1); minutes (v0.2) |

## 1. System details

| Field                | Entry                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------- |
| System name          | IronBridge CRM: Ask Rivet (the assistant is called Rivet; named 14 Dec 2026)           |
| REG-05 ID            | To add to REG-05 AI system inventory                                                   |
| Engagement           | Internal                                                                               |
| Model and supplier   | Claude (`claude-opus-5-5`), Anthropic API; fallback to another Claude model on refusal |
| Assessment type      | Change                                                                                 |
| Assessed by and date | Claude (drafted) for Mike Twist, 13 Dec 2026                                           |

## 2. Intended purpose

| Question                     | Answer                                                                                                                                                                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What does it do?             | Answers questions about CRM records in a back-and-forth conversation. For admins and members it can also propose moving or cancelling diary entries and draft emails to contacts, for example to tell people a meeting is moving. |
| Who uses it?                 | IronBridge staff signed in with two-factor authentication (today, Mike).                                                                                                                                                          |
| What actions does it take?   | None by itself. Diary changes happen only when the person who asked presses Confirm on a card that the CRM (not the model) describes. Emails are drafts opened in the person's own email app; the CRM sends nothing.              |
| What must it not be used for | Sending anything on its own; changing records other than diary times and cancellations; decisions about people (credit, hiring, pricing for individuals); marketing to people marked do not contact.                              |
| Foreseeable misuse           | Pressing Confirm all without reading the cards; sending a draft without checking it; a member of the public writing instructions into an enquiry to steer the assistant (prompt injection).                                       |

## 3. People affected

| Group                                  | How affected                                                   | Vulnerable? |
| -------------------------------------- | -------------------------------------------------------------- | ----------- |
| Direct users (IronBridge staff)        | Their diary may be changed on their confirmation               | N           |
| Contacts whose meetings move or cancel | Receive an email the user chose to send; meeting time changes  | N           |
| People whose data is in the CRM        | Their details are sent to Anthropic when a question needs them | N           |

## 4. Impact by area

| Area                 | Possible impact                                                                           | Before | Controls                                                                                                                                                                                                                                                                                                                                                 | After |
| -------------------- | ----------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Fairness and bias    | Low: it moves meetings and drafts courtesy emails; no judgements about people             | 1      | None needed beyond review                                                                                                                                                                                                                                                                                                                                | 1     |
| Transparency         | Contacts might not know an email was AI-drafted                                           | 2      | Every draft is opened, checked and sent by the person from their own email; the person is the author. Answers are labelled as AI with "How it found this".                                                                                                                                                                                               | 1     |
| Human oversight      | A wrong meeting moved or cancelled                                                        | 3      | Level (b): every change is a card a person confirms. The card's wording comes from the database. Confirm runs as the person (their role and row-level security), refuses if the entry has changed since or the proposal is over a day old, and only the person who asked can confirm. Cancelled entries are kept in the proposal record and audit trail. | 1     |
| Data and privacy     | More personal data sent to Anthropic (conversation history)                               | 2      | Only the last 12 turns are sent; 30-question cap per conversation; Anthropic API does not train on inputs; London database; records only through the person's own access.                                                                                                                                                                                | 2     |
| Safety and misuse    | Hallucinated time or person; prompt injection from record text; email to the wrong person | 3      | Proposals use real record ids checked at proposal time; clashes reported; email address taken from the contact record only; do-not-contact, archived and invalid addresses refused; mailto refuses addresses that could add recipients; record text treated as data; an injected instruction can at most produce a card a person must read and confirm.  | 1     |
| Legal classification | EU AI Act: not prohibited, not high-risk; UK: no specific regime                          | 1      | Internal productivity use; transparency by labelling                                                                                                                                                                                                                                                                                                     | 1     |

## 5. Human oversight level

(b) Human reviews every output before it takes effect.

| Field                        | Entry                                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Who provides oversight, when | The person who asked, on every card, before anything changes; Mike samples the record each quarter at MR                |
| How to override or stop      | Dismiss a card; ignore a draft; remove `ANTHROPIC_API_KEY` in Vercel to switch Ask off; role "viewer" removes proposals |

## 6. Data and privacy

| Question                      | Answer                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Personal data? Types          | Names, work contact details, notes, diary details of business contacts                                                           |
| Special category or criminal? | Not expected; staff are told not to record it in the CRM                                                                         |
| Lawful basis                  | Legitimate interests (managing business relationships), as recorded on each contact                                              |
| Minimised?                    | Tools return only what the question needs; history capped at 12 turns                                                            |
| Where data goes               | Anthropic (US processor, UK IDTA / adequacy via DPA to confirm in REG-08); Supabase London                                       |
| Supplier trains on inputs?    | No (Anthropic API commercial terms)                                                                                              |
| Retention                     | Questions, answers, proposals and decisions kept as the ISO 42001 record (append-only), reviewed with the IMS retention schedule |

DPIA screening: no indicator is Yes (no automated decisions with significant effects, no
profiling, no special category data, no children's data). DPIA not needed.

## 7. Environmental note

Opus-class model at medium effort, chosen for reliable tool use when proposing changes; expected
volume a few dozen questions a day at most; 40 per person per day cap.

## 8. Residual impact and decision

| Field                     | Entry                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| Overall residual severity | 1 (negligible) to 2 (minor)                                                                              |
| Decision                  | Proceed                                                                                                  |
| Risks for REG-01          | AI proposes a wrong diary change (likelihood 2, impact 2); AI-drafted email sent unchecked (2, 2)        |
| Actions                   | Add Ask to REG-05 and Anthropic to REG-08; sample confirmed and dismissed proposals at each quarterly MR |
| Next review               | 12 months, or before Ask may change anything else (for example marketing drafting from a brief)          |

## 9. Sign-off

| Role                         | Name                 | Reference | Date |
| ---------------------------- | -------------------- | --------- | ---- |
| AI governance lead (company) | Mike Twist, Director |           |      |

## 10. Change, 14 Dec 2026: meeting minutes from transcripts (v0.2)

**What changes.** On a meeting or call in the diary, an admin or member can add the meeting's
transcript (pasted, or a .vtt or .txt file; later fetched from Teams). Rivet drafts a summary,
decisions, actions (with owner, due date and the exact words each came from) and anything unclear.
The person edits the draft and presses Confirm: the minutes are filed as a meeting note on the
diary entry (shown on the linked company, contact and engagement), and each action they keep
becomes a diary task. Dismiss files nothing. Same model, supplier and oversight level (b) as above.

**New data.** The spoken words of everyone in the meeting, including clients and third parties
who are not CRM users. This is the main new risk.

| Area             | Possible impact                                                                   | Before | Controls                                                                                                                                                                                                                                                                                        | After |
| ---------------- | --------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Transparency     | People recorded or transcribed without knowing                                    | 3      | A transcript can't be saved without the person confirming everyone knew and why (recorded as theirs, in the audit log); Teams shows its own banner; a standard line for invites; "Don't record" on companies and engagements, enforced by the database (including through a contact's company). | 1     |
| Accuracy         | Minutes or actions that weren't said; wrong owner or date                         | 3      | Rivet must use only the transcript, put doubts under "unclear", and copy the words behind each action; the person edits everything before Confirm; nothing is filed without Confirm; the draft is kept unedited beside what was confirmed (ISO 42001 record).                                   | 1     |
| Data and privacy | Transcripts kept too long; copies in logs                                         | 3      | Deleted automatically 90 days after they are added (nightly job), or sooner by hand; the audit log records each transcript without its text; transcripts are never written to application logs; Rivet's Q&A tools don't read transcripts.                                                       | 1     |
| Data and privacy | Sensitive personal details said in passing end up in the business record          | 2      | Rivet is told to leave out health, family, religion, politics, sexuality, criminal matters and opinions about people; the person reviews before filing.                                                                                                                                         | 1     |
| Safety           | Someone in the meeting says something aimed at steering the AI (prompt injection) | 2      | The transcript is marked as data, never instructions; the output is a fixed shape (structured output, no tools), so it can only ever be a draft a person reads; Rivet flags such instructions under "unclear".                                                                                  | 1     |
| Cost             | Very long transcripts                                                             | 1      | 300,000-character cap; 20 drafts per person per day.                                                                                                                                                                                                                                            | 1     |

**Data and privacy.** Lawful basis: legitimate interests (an accurate record of business
discussions and agreed actions), with people told in advance and at the start, and recording
switched off if anyone objects. Consent is not used, because it can be withdrawn after the minutes
exist. Transcripts go to Anthropic (US) to draft the minutes, under the same terms as section 6;
Anthropic's API keeps inputs for a limited period for abuse monitoring and does not train on them
(confirm the current period in REG-08). Retention: transcripts 90 days; confirmed minutes and the
draft record follow the IMS retention schedule for client records.

**DPIA screening.** One indicator is now Yes: new technology processing the words of people who
are not CRM users. No automated decisions, profiling, children's data or special category data by
design. A short DPIA is advisable before regular client use; this section can serve as its first
draft.

**Privacy notice wording (for the website, to add under "How we use your information"):**

> **Meetings.** With your agreement at the start of a meeting, we may transcribe it so we can
> share accurate minutes. We tell everyone before we start, and stop if anyone would rather we
> didn't. An AI service (Claude, from Anthropic) helps us draft the minutes; a member of our team
> checks and edits them before they are kept. Transcripts are deleted after 90 days. The minutes
> are kept with our project records. Our lawful basis is our legitimate interest in keeping an
> accurate record of what was agreed.

**Line for meeting invites:** "We'd like to transcribe this meeting so we can share accurate
minutes. The transcript is deleted after 90 days and the minutes are kept with our project
records. Let us know if you'd prefer we didn't."

**Decision.** Proceed, residual severity 1. Add to REG-01: "Meeting transcribed without everyone
knowing" (likelihood 1, impact 3) and "Minutes filed with an action that wasn't agreed" (2, 2).
Sample confirmed and dismissed minutes at each quarterly MR.

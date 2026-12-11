# Assumptions Register

Things we are treating as true without proof from the assessment. Each one has a check, and the date it should be revisited.

| ID | Assumption | Basis | Impact if wrong | How to verify | Status |
|---|---|---|---|---|---|
| ASM-01 | "Events (Protected)" in the PDF means every event endpoint, including `GET`, requires authentication. | PDF p.1 grouping | If reviewers expected public browsing, the login wall could be seen as worse UX. | Documented in DEC-001; explained in README. | Accepted |
| ASM-02 | "Delete an event" may be satisfied by a soft delete, because the PDF also requires booking records to be stored. | PDF p.1 vs p.2 | A reviewer might expect a hard delete. | API returns 204 and the event is gone from every listing; rationale in ADR-004. | Accepted |
| ASM-03 | "Upcoming events" means `startsAt > now()` and includes sold-out events. | PDF p.1–2 (Book button disabled when sold out) | Sold-out events hidden would break the disabled-button requirement. | API and UI tests. | Accepted |
| ASM-04 | A single currency (INR) is acceptable. | PDF names no currency | Little; formatting change only. | n/a | Accepted |
| ASM-05 | Admins can book tickets, but cannot cancel other users' bookings. | PDF p.1 "only the user who made it" | Low. | API tests (403). | Accepted |
| ASM-06 | Event start time is the cut-off for both booking and cancellation; event duration and end time are not modelled. | PDF p.2 speaks only of "starts" | Low. | n/a | Accepted |
| ASM-07 | Reviewers run the app locally with Docker available. | DEC-052 | Without Docker, the reviewer must supply their own Postgres. | README gives a `DATABASE_URL` alternative. | Accepted |
| ASM-08 | Claude Code session transcripts (`.jsonl`) count as "exactly as your tool exports or saves it" (PDF p.3). | Claude Code saves sessions as JSONL | If not accepted, other export formats would be needed. | Copy the files byte-for-byte; check the folder against [SUBMISSION-CHECKLIST.md](../06-delivery/SUBMISSION-CHECKLIST.md). | Accepted |
| ASM-09 | The assessment was received on or before 2026-12-11, so a repository started after documentation approval satisfies the first-commit rule. | DEL-06 | Rejection if the first commit predates receipt. | Confirmed by the owner: received 2026-12-11 (DEC-065). | Confirmed |
| ASM-10 | Category list `CONCERT, CONFERENCE, SPORTS, THEATRE, COMEDY, OTHER` is sufficient. | PDF "e.g." list | Low; adding one needs a migration. | n/a | Accepted |

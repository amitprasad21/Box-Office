# Development Workflow

How the Event Ticket Booking System is built day to day: the TDD loop, how it appears in git, commit and branch rules, how AI tools are used and disclosed, and how the `prompts/` folder is assembled.

This document merges the planned DEVELOPMENT-WORKFLOW, GIT-CONTRIBUTION-GUIDELINES and AI-USAGE-PLAN documents.

| Source | What it governs here |
|---|---|
| REQ-24 | Tests first, visible Red-Green-Refactor in the commit history |
| REQ-25 | Clean code (DEC-046, DEC-047, DEC-048) |
| REQ-26 | Frequent, clear commits that narrate the work |
| REQ-27 | AI co-author trailer on every AI-assisted commit |
| REQ-28, REQ-29 | README "My AI Usage" section; interview preparation |
| DEL-04 | `prompts/` folder, every session, unedited |
| DEL-06 | Fresh repository, first commit dated after the assessment was received |
| DEC-042, DEC-049, DEC-050, DEC-051, DEC-062 | TDD commit pattern, git workflow, trailer text, prompts folder, commit command and supporting files |

Related documents: [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md), [DEPLOYMENT-GUIDE.md](./DEPLOYMENT-GUIDE.md), [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md), [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md), [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md).

---

## 1. Daily loop

Each working session follows the same loop. A "behaviour" is one row of the [test case matrix](../05-quality/TEST-CASE-MATRIX.md), for example "rejects booking more tickets than available".

```mermaid
flowchart TD
    A[Start session: docker compose up -d, git status clean] --> B[Pick next behaviour from IMPLEMENTATION-PLAN / TEST-CASE-MATRIX]
    B --> C[RED: write one failing test]
    C --> D[Run test, confirm it fails for the expected reason]
    D --> E[Commit test: ...]
    E --> F[GREEN: smallest production change that passes]
    F --> G[Run the whole affected suite, all green]
    G --> H[Commit feat: or fix: ...]
    H --> I{Duplication or unclear names?}
    I -- yes --> J[REFACTOR with tests green, then commit refactor: ...]
    I -- no --> K[Append AI-usage journal entry]
    J --> K
    K --> B
    K --> L[End of session: copy transcript to prompts/ - see section 9]
```

Rules of the loop:

1. **Before writing a test**, confirm Postgres is running (`docker compose ps`) and the working tree is clean (`git status`).
2. **Red is real.** Run the new test and read the failure. It must fail on the assertion that describes the behaviour (for example "expected 409, received 201"), not on a typo, a missing import or a database connection error. A test that fails for the wrong reason is fixed before it is committed.
3. **Green is minimal.** Write only the code that makes the failing test pass. Run the full backend suite (`npm test` in `backend/`) before committing, so a green commit never breaks an earlier behaviour.
4. **Refactor only on green.** Refactoring changes structure, not behaviour. Tests are not edited in a refactor commit unless the refactor is of the test code itself (then the message says so).
5. **Lint and type-check before every green and refactor commit**: `npm run lint` and `npm run typecheck` (proposed script names, see [DEPLOYMENT-GUIDE.md](./DEPLOYMENT-GUIDE.md#7-running-tests)).
6. **Journal and transcript.** After each behaviour, add a line to the AI-usage journal (section 7.4). At the end of each Claude Code session, copy its transcript into `prompts/` (section 9).

Frontend work follows the same loop for the logic-heavy components named in DEC-042: Book button states ("Sold out", "Started", enabled), cancel eligibility on My Bookings, and the booking dialog (ticket stepper, live total, success state). Purely presentational markup and styling may be committed as `feat:` or `style:` without a preceding `test:` commit; this is stated honestly in the README.

---

## 2. Red-Green-Refactor as it appears in git

### 2.1 Pattern

| Step | Commit type | State of the suite at that commit |
|---|---|---|
| Red | `test:` | The new test fails; every other test passes |
| Green | `feat:` (new behaviour) or `fix:` (correcting existing behaviour) | All tests pass |
| Refactor | `refactor:` | All tests pass; no behaviour change |

A refactor commit is made only when there is something worth refactoring. Empty or cosmetic refactor commits are not created to make the history look symmetrical; reviewers can tell.

A red commit leaves the suite failing on purpose. This is the visible evidence REQ-24 asks for. No pre-commit hook runs the test suite, so red commits are not blocked.

### 2.2 Worked example: "rejects booking more tickets than available"

Behaviour (BR-02, REQ-11, DEC-019): `POST /api/events/:id/book` with `{ "tickets": n }` where `n` is greater than `seatsAvailable` returns `409 INSUFFICIENT_SEATS`, and `seatsAvailable` is unchanged. The happy-path booking behaviour is assumed to exist already from earlier cycles (see [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md) for the conditional `updateMany` design).

#### Commit 1: Red

Test added to `backend/tests/bookings.test.ts` (helper names are illustrative; the real helpers live in `backend/tests/helpers/`):

```ts
it('rejects booking more tickets than available and leaves seats unchanged', async () => {
  const { token } = await registerUser();
  const event = await createEvent({ capacity: 3 }); // seatsAvailable = 3

  const res = await request(app)
    .post(`/api/events/${event.id}/book`)
    .set('Authorization', `Bearer ${token}`)
    .send({ tickets: 4 });

  expect(res.status).toBe(409);
  expect(res.body.error.code).toBe('INSUFFICIENT_SEATS');

  const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
  expect(after.seatsAvailable).toBe(3);
  expect(await prisma.booking.count()).toBe(0);
});
```

Expected failure before the change: the service treats a zero-row `updateMany` as "not found", so the response is `404 NOT_FOUND` instead of `409 INSUFFICIENT_SEATS`.

Full commit message:

```text
test(bookings): reject booking more tickets than available

Add an API test for BR-02: booking 4 tickets against an event with
3 seats available must return 409 INSUFFICIENT_SEATS, create no
booking and leave seatsAvailable at 3.

The test fails: the service currently reports every zero-row
conditional update as 404 NOT_FOUND.

Claude Code drafted the test from the TEST-CASE-MATRIX row; I checked
the arrange values and the assertion on seatsAvailable.


Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>
```

#### Commit 2: Green

Change in `backend/src/modules/bookings/bookings.service.ts`: when the conditional decrement updates zero rows, re-read the event inside the same transaction and diagnose: missing or soft-deleted → `NOT_FOUND`, `startsAt <= now()` → `EVENT_STARTED`, otherwise → `INSUFFICIENT_SEATS` (canonical diagnosis order from [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md)).

```text
feat(bookings): return 409 INSUFFICIENT_SEATS when seats run short

When the conditional seat decrement updates no rows, read the event
in the same transaction and map the cause: missing or deleted event
to 404 NOT_FOUND, started event to 409 EVENT_STARTED, otherwise
409 INSUFFICIENT_SEATS. Seats are untouched because the decrement
never applied and the transaction rolls back.

Claude Code proposed the diagnosis branch; I reordered the checks to
match the documented check order and ran the full backend suite.


Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>
```

#### Commit 3: Refactor

```text
refactor(bookings): extract booking failure diagnosis

Move the zero-row diagnosis into diagnoseBookingFailure() so the
booking transaction reads as: decrement, diagnose on failure, insert.
No behaviour change; all backend tests pass.

Suggested by Claude Code during review of the green commit; I kept
the function private to the service module.


Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>
```

### 2.3 Making git keep the two empty lines

The PDF (p.3) says: at the end of the commit message add **two empty lines**, then the co-author trailer (DEC-050). The PDF's own example shows a single blank line; this project follows the written instruction (two empty lines), which also satisfies the one-line reading.

By default `git commit` collapses consecutive blank lines into one (cleanup mode `whitespace` for `-m`/`-F`, `strip` in the editor). To keep both empty lines, every commit uses `git commit --cleanup=verbatim -F <file>` (DEC-062):

```bash
# Git Bash: message from a heredoc
git commit --cleanup=verbatim -F - <<'EOF'
test(bookings): reject booking more tickets than available

<body lines>


Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

```powershell
# PowerShell: write the message to a file outside the repo, then commit
git commit --cleanup=verbatim -F $env:TEMP\commit-msg.txt
```

With `verbatim`, lines starting with `#` are kept, so the message must not contain editor comments. Verify every commit right after making it:

```bash
git log -1 --format=%B | cat -A    # expect: body line, "$", "$", "Co-authored-by: ...$"
```

The repository-wide verification commands are in [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md#3-git-history).

**Who runs `git commit` (DEC-062).** Claude Code creates commits at the developer's instruction, using the command above and the trailer exactly `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>` (casing as in the PDF). Claude Code's default attribution (a differently cased `Co-Authored-By` line, sometimes a "Generated with" line, after a single blank line) is not the PDF format and must not appear; the developer checks each commit with the `git log -1` command above. Changing Claude Code settings is the developer's own decision and is not done by any agent automatically.

---

## 3. Commit message rules

### 3.1 Types used

[Conventional Commits](https://www.conventionalcommits.org/) format: `type(scope): summary`.

| Type | Used for | Example |
|---|---|---|
| `test` | Red step: a new failing test, or new tests for existing behaviour | `test(events): reject duplicate event code on update` |
| `feat` | Green step adding behaviour | `feat(auth): issue JWT on register` |
| `fix` | Green step correcting wrong behaviour, or a bug fix with its regression test already committed | `fix(bookings): restore seats when cancelling` |
| `refactor` | Structure change with no behaviour change, tests green | `refactor(events): share upcoming-event filter` |
| `docs` | Documentation, README, test report, screenshots (`docs/screenshots/`) | `docs: add My AI Usage section` |
| `chore` | Tooling, dependencies, `.gitignore`, `prompts/` updates | `chore(prompts): add session transcripts for phase J` |
| `style` | Formatting only (Prettier), or purely visual CSS/Tailwind changes with no logic | `style(events): tighten card spacing` |
| `build` | Build system, package scripts, Vite/TS config, Docker Compose, Prisma migrations | `build(db): add initial Prisma migration` |
| `ci` | CI workflow files (DEC-067) | `ci: run backend tests on push` |

Scopes in use: `auth`, `events`, `bookings`, `admin`, `db`, `ui`, `api`, `e2e`, `prompts`, `deps`.

### 3.2 Message rules

1. Summary line: imperative mood, lower case after the colon, no full stop, 72 characters or fewer.
2. Blank line, then a body that says **why** and what changed, wrapped at about 72 characters. Cite the rule ID when it helps (`BR-02`, `DEC-014`).
3. AI-assisted commits: the body ends with one or two sentences on how AI was used and what was checked by hand (as in the PDF example). Then two empty lines, then exactly:
   `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>`
4. A commit with no AI involvement at all has no trailer. Given this workflow, that is expected to be rare; when in doubt, add the trailer (REQ-27 penalises omission, not inclusion).
5. No secrets, tokens, passwords or personal data in messages.

### 3.3 Granularity

- One behaviour per red/green/refactor group. Do not batch several test cases into one red commit unless they are the same behaviour with different inputs (for example a table-driven validation test for `tickets` = 0, -1, 1.5, "2").
- Infrastructure commits (`build:`, `chore:`) are separate from behaviour commits.
- Every commit should compile (`tsc`); only `test:` commits may leave a failing test.
- Commit at least every time the suite goes from red to green. Several small commits per hour is normal; a single end-of-day commit is not acceptable for REQ-26.

---

## 4. Branch policy

- Single branch `main` (DEC-049). No feature branches, no pull requests, no rebasing or squashing of history: squashing would erase the Red-Green-Refactor evidence.
- Never `git commit --amend` or `git push --force` after a commit has been pushed. Before pushing, amending is allowed only to fix the message format of the latest commit.
- Push to the public GitHub remote (DEC-054) at least at the end of each session.

---

## 5. When git is initialised and the first commit

| Step | Rule | Source |
|---|---|---|
| 1 | No `git init` until the documentation set is approved by the project owner | DEC-049 |
| 2 | Check the machine clock and date before the first commit; the first commit date must be after the date the assessment was received (received 2026-12-11, DEC-065) | DEL-06, OQ-01 |
| 3 | Never set `GIT_AUTHOR_DATE` / `GIT_COMMITTER_DATE` or use `--date` | DEL-06 |
| 4 | `git init -b main`, set `user.name` and `user.email` for this repository | DEC-049 |
| 5 | Add `.gitignore` (section 6) before the first `git add` | DEC-032 |
| 6 | First commit = the approved `docs/` folder (plus `.gitignore`), type `docs:` with the AI trailer | DEC-049 |
| 7 | Second commit = `chore(prompts):` with the discovery and documentation session transcripts (section 9) | DEC-051 |
| 8 | Then the scaffold (`build:`), then the first red test | DEC-042 |

This is a new repository created for this kata. No code, history or configuration is copied from any earlier Incubyte kata or other repository (DEL-06).

---

## 6. What must never be committed

| Never commit | Why | How it is prevented |
|---|---|---|
| `backend/.env`, `frontend/.env`, any `.env.*` except `.env.example` | Secrets: `JWT_SECRET`, `ADMIN_PASSWORD`, DB credentials | `.gitignore` |
| `node_modules/` | Generated, large | `.gitignore` |
| `coverage/`, `playwright-report/`, `test-results/` | Generated output; only the generated `docs/TEST-REPORT.md` is committed (DEC-044) | `.gitignore` |
| `dist/`, `build/` | Build output | `.gitignore` |
| `*.bundle` | The submission bundle is uploaded, not committed | `.gitignore` |
| Real credentials anywhere (code, tests, seed, docs, commit messages, `prompts/`) | DEC-031, DEC-032 | Review before each commit; redaction in `prompts/` (section 9) |

Proposed root `.gitignore`:

```gitignore
node_modules/
dist/
build/
coverage/
playwright-report/
test-results/
reports/
.env
.env.*
!.env.example
*.bundle
*.log
.DS_Store
```

Before each commit: `git status` and `git diff --staged --stat`, and read the staged diff. The repository-wide secret check is in [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md#5-no-secrets-committed).

---

## 7. AI usage plan

### 7.1 Tools

| Tool | Used? | How | Reason |
|---|---|---|---|
| Claude Code with Claude Opus 5.5 | Yes | Main assistant: discovery, documentation, test drafting, implementation, debugging, review | Single primary tool keeps the transcripts in one format for `prompts/` |
| Claude Code subagents | Yes | Parallel documentation drafting, codebase searches, independent reviews of a diff | Their transcripts are saved by Claude Code and go into `prompts/` with the parent session (DEC-051) |
| Impeccable skill | Yes | UI direction, critique and audit of screens against DEC-033 "Box Office Editorial"; accessibility and responsive checks (REQ-23) | Installed; matches REQ-23 |
| transitions.dev skills (transitions-dev, transitions-polish) | Yes | CSS-only motion: dialog open/close, toasts, skeleton reveal, error shake, booking success check; motion tokens; `prefers-reduced-motion` | DEC-037 |
| Playwright CLI skill | Yes | Writing and running the three E2E flows (DEC-045); taking README screenshots | Installed; the CLI binary is installed as a project dev dependency when E2E work starts (dependency install approval: OQ-03) |
| design-extract | No | n/a | No reference websites were provided (DEC-035) |
| GSAP skills | No | n/a | DEC-037: CSS transitions only, no animation dependency |
| React Bits | No | n/a | DEC-037: no copy-in animated components; also its licence (MIT + Commons Clause) is a needless question for a kata |
| ECC (`tdd-workflow`, `security-review`) | No | n/a | Not installed; the TDD workflow and security baseline are already specified in this documentation set (DEC-042, DEC-032), so installing it adds nothing |
| Ponytail | Principle only | "Simplest implementation that fully satisfies the requirements, never cutting data integrity, concurrency safety, security, accessibility or meaningful tests" | Installed in a different Claude profile, not active here; not installed for this project |

No other AI tool (Copilot, ChatGPT, Gemini, IDE assistants) is used. If one is used later, it is added to this table, to the README, and its history to `prompts/` (DEL-04: if a tool cannot export history, paste a complete copy into a file in `prompts/` and name the tool).

### 7.2 Use by phase

| Phase | AI does | Developer does |
|---|---|---|
| Discovery and documentation (this session) | Reads the PDF, proposes options with trade-offs, drafts documents (subagents in parallel) | Chooses every decision (DECISION-LOG), reviews and approves each document |
| Scaffold | Generates config (TS, ESLint, Prettier, Vite, Tailwind, Prisma schema from DATABASE-DESIGN) | Checks versions, removes anything not in the documented stack |
| Backend TDD | Drafts one failing test from a TEST-CASE-MATRIX row; proposes minimal green code; suggests refactors | Confirms the test fails for the right reason, reviews every line, runs the suite, writes the commit |
| Concurrency and security | Drafts the parallel booking test (20 requests vs 5 seats), reviews middleware against AUTHENTICATION-AND-SECURITY | Reads the transaction code line by line; verifies the CHECK constraints in the migration SQL |
| Frontend | Builds components to DEC-033..DEC-041; Impeccable critique/audit; transitions.dev motion | Checks keyboard use, focus, reduced motion, mobile layout by hand |
| E2E and report | Playwright CLI for the three flows; generates TEST-REPORT.md from real runs | Confirms the report numbers match the terminal output |
| Delivery | Drafts README sections | Writes the "My AI Usage" reflection in their own words; copies transcripts |

### 7.3 Human review responsibilities

- Every AI-generated change is read and understood before it is committed. If a line cannot be explained, it is not committed.
- The developer runs tests personally; an AI claim that "tests pass" is never accepted without the output.
- The developer checks AI output against the canonical names (endpoints, error codes, fields) in [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) and rejects invented ones.
- Dependencies suggested by AI are checked on the npm registry (maintained, expected name, no typosquat) before install.
- Security-relevant code (auth middleware, password hashing, JWT, CORS, rate limit, booking transaction, cancellation transaction) gets a second review pass, optionally by a fresh Claude Code subagent given only the diff, not the author's reasoning.
- AI never commits secrets: `.env` values are typed by the developer, not pasted into the chat.

### 7.4 Running AI-usage journal

The README "My AI Usage" section (REQ-28, PDF p.3) must cover three things: **which tools**, **how they were used**, and **a reflection on how AI affected the workflow**. Writing it from memory at the end produces a vague section, so a journal is kept during the work.

File: `docs/06-delivery/AI-USAGE-JOURNAL.md` (DEC-062), committed with the rest of the docs. One row per behaviour or task:

| Date | Commit(s) | Tool | What I asked | What I kept / changed / rejected | Time saved or lost | Lesson |
|---|---|---|---|---|---|---|
| 2026-12-11 | n/a (discovery) | Claude Code (Opus 5.5) | Extract all requirements from the PDF and propose decisions | Accepted the requirement register; chose each decision myself | ... | ... |

Write a row in under a minute, right after the green or refactor commit. Note especially: AI mistakes caught (wrong status code, invented field, a test that passed for the wrong reason), and places where AI changed the design.

At the end, the README section is written from the journal:

1. **Tools used**: the "Yes" rows of the table in 7.1, with versions where known.
2. **How I used them**: concrete examples per phase, citing commits (for example "Claude Code drafted the 20-parallel-bookings test; I changed it to assert the bookings row count").
3. **Reflection**: what sped up, what slowed down, where AI was wrong, what review habits caught it, what would be done differently.

The section also points to `prompts/` and explains the trailer convention.

### 7.5 Interview preparation (REQ-29)

Be ready to explain, without notes:

- Why the booking decrement is a conditional `updateMany` inside a transaction and how the 20-vs-5 concurrency test proves it ([INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md)).
- Why the JWT carries only `sub` and the user is loaded per request (DEC-029); why `localStorage` was accepted (DEC-009).
- Soft delete with booking cancellation (DEC-014) and the frozen `totalPriceCents` (DEC-015).
- Two or three concrete cases where AI output was wrong or over-engineered and how it was caught (from the journal).
- One red commit, its green commit and its refactor commit, walked through in `git log -p`.
- Why some skills were not used (DEC-035, DEC-037) and what "Ponytail as a principle" meant in practice.
- How `prompts/` was produced, what was redacted and why nothing else was touched.

---

## 8. Daily AI hygiene

- Start each Claude Code session in the repository root so all transcripts land in the same project folder (section 9).
- Give each session a clear purpose (for example "Phase: bookings service, cancellation behaviours"); this makes the `prompts/` index readable.
- Do not paste real secrets into prompts. Use the placeholder values from `.env.example`.
- Do not delete or compact sessions before they have been copied to `prompts/`.

---

## 9. `prompts/` folder procedure (DEL-04, DEC-051)

### 9.1 What the PDF requires

Every AI session used on this assessment, exactly as the tool saves it, in `prompts/` at the repository root. No summarising, editing or converting (this may lead to immediate rejection). Only credentials, personal information and local file paths may be redacted.

### 9.2 Where Claude Code stores transcripts

Claude Code saves each session as a JSON Lines file in its configuration directory:

```text
<claude-config-dir>/projects/<encoded-project-folder>/<session-id>.jsonl
<claude-config-dir>/projects/<encoded-project-folder>/<session-id>/subagents/<agent-id>.jsonl
<claude-config-dir>/projects/<encoded-project-folder>/<session-id>/...   (other per-session files, e.g. saved large tool outputs)
```

- `<claude-config-dir>` is `~/.claude` by default. A separate profile (for example one selected with the `CLAUDE_CONFIG_DIR` environment variable) uses its own directory, typically named `~/.claude-<something>`. Check every profile used for this project.
- `<encoded-project-folder>` is the absolute path of the folder the session was started in, with path separators and other non-alphanumeric characters replaced by `-`. Sessions started from a different folder (for example a git worktree) are stored under a different encoded folder; check those too.
- Subagent transcripts are separate files under the parent session's folder, not inside the parent `.jsonl`. They must be copied as well (DEC-051).

To list candidate files (Git Bash):

```bash
ls -la ~/.claude*/projects/                       # find the encoded folder(s) for this project
ls -la ~/.claude*/projects/<encoded-folder>/      # one .jsonl per session, one folder per session
find ~/.claude*/projects/<encoded-folder>/ -type f | sort
```

### 9.3 Layout and naming

Original file names (`<session-id>.jsonl`, `<agent-id>.jsonl`) are kept so that each file can be matched to its source. Folders add order and meaning:

```text
prompts/
├── README.md                                   # index: one row per session (see 9.6)
└── claude-code/
    ├── 01_2026-12-11_discovery-and-docs/
    │   ├── <session-id>.jsonl
    │   └── <session-id>/
    │       └── subagents/
    │           ├── <agent-id>.jsonl
    │           └── ...
    ├── 02_<yyyy-mm-dd>_<short-purpose>/
    │   └── ...
    └── ...
```

The discovery and documentation session that produced this document set is session 01 and must be included, with all of its subagent transcripts.

### 9.4 Copy procedure

1. **When**: at the end of each session (so nothing is lost if local history is cleared), and once more at the very end for the final state of any session that continued.
2. **Copy byte-for-byte** with a plain file copy, preserving the folder structure:
   ```bash
   SRC=~/.claude/projects/<encoded-folder>
   DEST=prompts/claude-code/02_<yyyy-mm-dd>_<short-purpose>
   mkdir -p "$DEST"
   cp -p "$SRC/<session-id>.jsonl" "$DEST/"
   [ -d "$SRC/<session-id>" ] && cp -rp "$SRC/<session-id>" "$DEST/"
   ```
   Do not open and re-save the files in an editor, pretty-print, convert to Markdown, re-encode, strip lines, or remove "noisy" entries.
3. **Redact** (only if needed) using exact literal string replacement on the copies, never on the originals and never by hand-editing (9.5).
4. **Verify** (9.7).
5. Commit as `chore(prompts): add session NN transcripts (<purpose>)` with the AI trailer if the session was AI-assisted.

### 9.5 Allowed redactions

| May redact | Replacement token | Notes |
|---|---|---|
| Credentials: passwords, `JWT_SECRET`, API keys, tokens, DB passwords | `[REDACTED-CREDENTIAL]` | Includes JWTs printed in test output or curl examples |
| Personal information: real name in paths, email addresses, usernames, machine name | `[REDACTED-PERSONAL]` | The project owner decides what counts as personal |
| Local file paths | `[REDACTED-PATH]` | e.g. the user's home directory prefix; keep the project-relative part so the transcript still makes sense |

Nothing else may change: no rewording, no removal of mistakes, dead ends, or tool output.

How to redact safely:

- Inside `.jsonl` files, Windows paths appear with escaped backslashes (`C:\\Users\\...`) and sometimes with forward slashes or in encoded form (`C--Users-...`). Search for every form.
- Replace exact literal strings only (for example with a small Node script using `split(old).join(new)` over the file contents, or `sed` with a fixed string). Replacement tokens contain no quotes or backslashes, so each line stays valid JSON.
- Keep a list of the **categories** redacted (not the values) for the `prompts/README.md` index.

Search for things that must be redacted before committing:

```bash
grep -rnoE 'JWT_SECRET=[^"\\ ]+|ADMIN_PASSWORD=[^"\\ ]+|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}' prompts/ | head
grep -rnoiE '[A-Z]:\\\\Users\\\\[^\\"]+|/home/[^/"]+|/Users/[^/"]+' prompts/ | sort -u | head
```

### 9.6 Index file `prompts/README.md`

An added file, not an edit of any transcript. It states the tool, the format, and the redaction policy, and lists each session:

| # | Folder | Tool and model | Date | Purpose | Subagent files | Redaction categories applied |
|---|---|---|---|---|---|---|
| 01 | `claude-code/01_2026-12-11_discovery-and-docs/` | Claude Code, Claude Opus 5.5 | 2026-12-11 | Discovery phases A–L and documentation set | n | paths, personal |

It also states: "Files are copied byte-for-byte from Claude Code's local session storage. The only changes are literal replacements of the categories listed, with the tokens `[REDACTED-CREDENTIAL]`, `[REDACTED-PERSONAL]` and `[REDACTED-PATH]`."

### 9.7 Verification

For each copied session:

1. **Completeness**: the number of `.jsonl` files under the source session (main + subagents) equals the number in `prompts/`:
   ```bash
   find "$SRC/<session-id>.jsonl" "$SRC/<session-id>" -name '*.jsonl' 2>/dev/null | wc -l
   find "$DEST" -name '*.jsonl' | wc -l
   ```
2. **Unedited (no redaction applied)**: hashes match the source:
   ```bash
   sha256sum "$SRC/<session-id>.jsonl" "$DEST/<session-id>.jsonl"
   ```
3. **Unedited (redaction applied)**: apply the same literal replacements to a temporary copy of the source (outside the repository); its hash must equal the committed file's hash. Line counts must be equal (`wc -l`).
4. **Valid JSON Lines**: every line parses:
   ```bash
   node -e "const fs=require('fs');for(const f of process.argv.slice(1)){fs.readFileSync(f,'utf8').split('\n').filter(Boolean).forEach((l,i)=>{try{JSON.parse(l)}catch{console.log(f,i+1)}})}" $(find prompts -name '*.jsonl')
   ```
   No output means every line is valid.
5. **Every session present**: compare the list of session files in the Claude Code project folder(s) with the `prompts/README.md` index. Every session that touched this assessment is listed.

### 9.8 The last session

The session that makes the final commit keeps writing to its transcript after the copy. Procedure: finish all AI-assisted work, close that Claude Code session, then copy its transcript and commit `prompts/` from a plain terminal without AI assistance (no trailer needed on that commit, because no AI was used for it). Run the checks in [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md#4-prompts-folder) after that commit.

---

## Open points

1. **Two empty lines vs the PDF example.** Resolved by DEC-050 and DEC-062 (two empty lines, `--cleanup=verbatim -F <file>`).
2. **AI-usage journal location.** Resolved by DEC-062 (`docs/06-delivery/AI-USAGE-JOURNAL.md`).
3. **Claude Code commit attribution.** Resolved by DEC-062 (Claude Code commits at the developer's instruction with the exact PDF trailer).
4. **Lint/typecheck script names** (`lint`, `typecheck`) are proposed; final names are fixed when the scaffold is created.
5. **Frontend non-logic UI commits** are allowed without a preceding red commit (DEC-042 scopes frontend TDD to logic-heavy components). The README must say so explicitly.

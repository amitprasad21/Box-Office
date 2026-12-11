# AI chat history

Every AI session used on this assessment, saved exactly as the tool stored it (Claude Code `.jsonl` transcripts, including subagent transcripts). Nothing here is summarised, edited or converted. The only permitted redactions are credentials, personal information and local file paths (see `docs/06-delivery/DEVELOPMENT-WORKFLOW.md` §9).

| File | Tool | Session | Notes |
|---|---|---|---|
| [`0fce70bc-87fb-4f69-b013-601a8cc07b97.jsonl`](0fce70bc-87fb-4f69-b013-601a8cc07b97.jsonl) | Claude Code (Claude Opus 5.5) | Main session, 2026-12-11: discovery, documentation, implementation lead, merges | One session with automatic context compaction; the file keeps the full history |
| [`0fce70bc-87fb-4f69-b013-601a8cc07b97/subagents/`](0fce70bc-87fb-4f69-b013-601a8cc07b97/subagents/) | Claude Code subagents | 36 subagent transcripts (`.jsonl`) with their `.meta.json` | Documentation writers, implementation tracks, reviewers |

## How these were exported

`node scripts/export-prompts.mjs <claude-code-project-folder>` copies the transcripts here. It changes nothing except these redactions: the owner's e-mail addresses (`[REDACTED]` / `[REDACTED_EMAIL]`), the local home-folder path (`[HOME]`), and values of local secret variables such as `JWT_SECRET` (`[REDACTED]`). JSON lines are re-serialised after redaction, so the content is identical but whitespace inside each line may differ from the original file.

The export was made while the main session was still open, so its last few messages may be missing; re-run the script after the session ends to include them.

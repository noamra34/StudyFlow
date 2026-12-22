# Sprint 2 Backend integration — development

## Responsibilities

- `summary-pdf.ts` validates PDF bytes, extracts text and computes SHA-256 fingerprints.
- `summary-processing.ts` registers a new private local upload, then processes it
  using an injected question generator. It does not require an AI SDK at import time.
- `learning.repository.ts` uses the Sprint 2 tables provided by the database branch.
  The unique content hash and transactional row lock prevent a second generation
  claim when identical text is already processing or completed.
- `questions.ts` exposes the guest-readable question list and answer endpoints
  defined in the shared API draft. Public results require ready, sharing-approved,
  rights-confirmed material and a completed content record with validated questions.

## Local testing (no shared DB or external AI)

Install the PGlite development dependency using the root pnpm workspace:

```cmd
pnpm --filter studyflow-backend add -D --save-exact @electric-sql/pglite@0.6.4
pnpm --filter studyflow-backend typecheck
```

The integration test uses a new in-memory PostgreSQL-compatible PGlite instance,
synthetic PDFs and an injected fake generator. It loads the real Sprint 1 and
Sprint 2 migration files supplied by the DB teammate. If those have not been
merged into the working tree, extract the DB branch archive into a temporary
folder and set `STUDYFLOW_MIGRATIONS_DIR` to its `database/migrations` directory.
Do not execute these migrations on the team's actual database for this test.

```cmd
node --test backend/tests/summary-pdf.test.ts backend/tests/summary-processing.test.ts
```

## Integration after AI branch merge

The injected generator has the same signature as Max's
`generateQuestionsFromSummary(sourceText, count)`. After approval of provider
privacy and API credentials, a trusted internal caller can pass that function
to `processSummary(repository, summaryId, file, generateQuestionsFromSummary)`.
Do not pass private student data to an external provider until the privacy and
authorization decisions have been approved. Tests do not call any provider.

## Proposed deduplication / budget policy (team review required)

- One new private submission per upload; no file-level submission reuse until
  ownership exists. Identical normalized extracted text shares the same content
  record and completed question generation.
- Exact question fingerprint includes normalized stem, sorted options and
  correct option text. A question with different options or correct answer has
  a different identity. Existing questions retain their original option order.
  The previous validated topic/explanation must also match before linking a
  reused question; otherwise the candidate is skipped. No semantic matching.
- Structural validation and exact source evidence are checked; this does not
  guarantee factual correctness. Human review policy is not implemented.
- AI input chunks are no more than 6000 characters. At most five chunks are
  sampled across a long document and at most three questions are requested per
  chunk. Coverage may be incomplete. The team should approve the budget and
  chunking policy before production.

## Deployment blockers

- Upload and processing-status HTTP routes remain unmounted. The current
  schema has no uploader identity or ownership/RLS access rules. Do not expose
  them until authorization, explicit rights and database permissions are agreed.
- The worker is an internal callable operation, not a durable background-job
  queue. Generation claim/reuse is implemented, but restart recovery, retry
  scheduling, job timeouts, upload parser resource isolation and cleanup
  policies remain outstanding. A crashed process may leave work processing.
- File bytes from different submissions are still stored separately. The shared
  `study_content` row and question records are deduplicated; actual file-level
  deduplication/reuse remains pending authorization and storage design.
- Separate-connection concurrency, restricted DB role/RLS, real provider calls,
  Hebrew PDFs from varied sources and frontend integration still require tests.
- No DB migration, AI SDK changes or other teammate source code are included
  in this backend patch.

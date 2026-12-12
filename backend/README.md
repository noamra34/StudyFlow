# StudyFlow Backend — Sprint 1

StudyFlow helps students find learning materials by selecting a degree, study year and course. This backend exposes a read-only REST API for guest users and a controlled, server-side CLI for importing PDF summaries. Sample exams, AI-generated exams, authentication and a full admin interface are outside the current backend sprint scope.

## Technology stack

- Node.js 24 (use the version specified in the repository's `.nvmrc`)
- TypeScript, Express 5 and CORS
- PostgreSQL via `pg`
- Local filesystem storage for uploaded PDFs
- Shared TypeScript API contracts in `../shared/api-types.ts`

## Project structure

```text
backend/
├── scripts/
│   └── upload-summary.ts
├── src/
│   ├── db/pool.ts
│   ├── repositories/
│   │   ├── catalog.repository.ts
│   │   └── materials.repository.ts
│   ├── routes/
│   │   ├── health.ts
│   │   ├── degrees.ts
│   │   ├── years.ts
│   │   ├── courses.ts
│   │   └── materials.ts
│   ├── utils/validation.ts
│   └── server.ts
├── uploads/              # Local only; created as needed
├── .env.example
├── package.json
├── package-lock.json
└── tsconfig.json
```

`server.ts` configures CORS, JSON parsing, routing and centralized error handling. Routes validate requests and call repositories; repositories execute parameterized SQL using the PostgreSQL connection pool. The upload CLI validates a local file and records its metadata in the database. The shared API contract and database migration remain in their respective team directories.

## Local setup (Windows CMD)

From the repository root:

```cmd
cd backend
npm ci
if not exist .env copy .env.example .env
```

Edit the local `.env` file. Example values (replace placeholders with your own credentials):

```dotenv
PORT=3000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/studyflow_dev
UPLOAD_DIR=./uploads
FRONTEND_URL=http://localhost:5173
```

| Variable | Description |
| --- | --- |
| `PORT` | API listening port; defaults to 3000. |
| `DATABASE_URL` | PostgreSQL connection string. Use URL-encoded credentials if they contain reserved URL characters. |
| `UPLOAD_DIR` | Local PDF storage directory, resolved from the working directory if relative. |
| `FRONTEND_URL` | Allowed frontend origin; defaults to `http://localhost:5173`. |

Do not commit `.env`, database passwords, uploaded PDFs, `node_modules/` or generated `dist/` files. Keep `.env.example` free of real credentials. Run the backend and upload CLI from `backend/` to keep relative storage paths consistent.

### PostgreSQL setup

1. Start a local PostgreSQL instance and create a fresh database named `studyflow_dev` (or use a team-provided development database).
2. For a fresh local database only, run `database/migrations/StudyFlow_Sprint1_Schema.sql` from the repository root using pgAdmin or an appropriately authorized migration connection. Do not run the initial migration repeatedly or against an already initialized shared database.
3. Load the team's seed data when available. For a minimal independent smoke test, run the SQL below in pgAdmin against your local database only.

```sql
INSERT INTO degree (name)
VALUES ('Computer Science Demo')
ON CONFLICT (name) DO NOTHING;

INSERT INTO study_year (degree_id, year_number)
SELECT id, 1 FROM degree WHERE name = 'Computer Science Demo'
ON CONFLICT (degree_id, year_number) DO NOTHING;

INSERT INTO course (name, course_code)
VALUES ('Introduction to Automata (Demo)', 'BACKEND-SMOKE-CS101')
ON CONFLICT (course_code) DO NOTHING;

INSERT INTO course_assignment (study_year_id, course_id)
SELECT sy.id, c.id
FROM study_year sy
JOIN degree d ON d.id = sy.degree_id
CROSS JOIN course c
WHERE d.name = 'Computer Science Demo'
  AND sy.year_number = 1
  AND c.course_code = 'BACKEND-SMOKE-CS101'
ON CONFLICT (study_year_id, course_id) DO NOTHING;

SELECT d.id AS degree_id, sy.id AS year_id, c.id AS course_id
FROM degree d
JOIN study_year sy ON sy.degree_id = d.id
JOIN course_assignment ca ON ca.study_year_id = sy.id
JOIN course c ON c.id = ca.course_id
WHERE c.course_code = 'BACKEND-SMOKE-CS101';
```

These are test records, not an official academic catalog. Use the returned IDs in API and CLI examples. The migration enables row-level security (RLS). A local `postgres` account can be used for isolated development, but the shared environment must use a separately provisioned server-only role with the required permissions and RLS policies. Never expose its connection string to the frontend. The read API requires SELECT access; the controlled upload CLI additionally requires authorized INSERT access and any necessary identity-sequence privileges. Coordinate shared database permissions with the database owner.

## Run and build

From `backend/`:

```cmd
npm run dev
```

For the compiled server (stop the development server first):

```cmd
npm run build
npm start
```

The default API base URL is `http://localhost:3000`. A successful health check returns `{"status":"ok"}` after a database connectivity check. A database connectivity failure returns HTTP 503 from the health endpoint.

## REST API reference

All six endpoints are GET requests. IDs are positive PostgreSQL integer identifiers, not display names or year numbers.

| Endpoint | Successful response |
| --- | --- |
| `/api/health` | `200` — health object |
| `/api/degrees` | `200` — degree array |
| `/api/degrees/:id/years` | `200` — years belonging to the specified degree |
| `/api/years/:id/courses` | `200` — courses assigned to the specified study-year record |
| `/api/courses/:id/summaries` | `200` — approved summaries for the specified course |
| `/api/materials/:id/file` | `200` — local PDF, or `302` — approved, validated Hugging Face URL |

Example JSON response shapes (IDs and names are illustrative):

```json
{"status":"ok"}
```

```json
[{"id":1,"name":"Computer Science"}]
```

```json
[{"id":11,"degreeId":1,"yearNumber":1}]
```

```json
[{"id":101,"name":"Automata","courseCode":"DEMO-CS301"}]
```

```json
[{"id":501,"courseId":101,"title":"Demo summary","openUrl":"/api/materials/501/file"}]
```

An existing parent record with no matching children returns `200` and `[]`. `courseCode` may be `null`. `openUrl` is relative to the backend origin; the frontend must resolve it against the configured API base URL or use its correctly configured API proxy, rather than assuming the Vite origin serves the file.

### Error responses

Errors follow the shared contract:

```json
{"error":{"code":"INVALID_ID","message":"Invalid degree ID"}}
```

| HTTP status | Meaning |
| --- | --- |
| 400 | Invalid identifier |
| 404 | Missing parent, unknown route, unavailable or unapproved material, or missing/invalid file path |
| 503 | Database unavailable in the health check, or no configured pool for a data route |
| 500 | Unexpected server/database error; internal details are not sent to the client |

## Controlled PDF import

There is no public upload endpoint in Sprint 1. Use the CLI only from an authorized development/server environment.

```cmd
npm run upload:summary -- 5 "C:/path/to/your-own-summary.pdf" "Automata summary" --approve
```

Replace `5` with the actual course ID. Use an original or otherwise authorized PDF. The CLI checks the course, nonblank title, file existence, `.pdf` extension, nonempty file size (maximum 10 MiB, 10,485,760 bytes) and the `%PDF-` header. It saves the file under a UUID-based name and inserts its metadata using parameterized SQL. If the database insert fails, it attempts to delete the saved file. It returns the new material ID on success and a nonzero exit code on failure.

Omit `--approve` to import a summary without making it visible to guests:

```cmd
npm run upload:summary -- 5 "C:/path/to/your-own-summary.pdf" "Unapproved test summary"
```

The flag is a manual declaration of sharing approval, not an automated rights verification system. Only use it when you have permission to share the material. Approved PDFs can be opened via the `openUrl` returned by the summaries API. Local database records and files do not automatically sync with teammates through Git; each environment must import its own authorized test file or use a coordinated storage setup.

## Security and data handling

- Parameterized SQL for dynamic query inputs; numeric ID validation.
- CORS configured for the designated frontend origin. CORS is not authentication.
- Only approved summaries are listed and accessible through the material-file route.
- Local filenames are validated; real paths are checked to restrict access to the configured upload directory. No general static upload directory or public upload API is exposed.
- External redirects require HTTPS and the exact `huggingface.co` hostname, without URL credentials or a non-default port. Invalid URLs are rejected. Redirect validation does not verify external file content, rights or availability.
- Basic file type and size checks are not comprehensive PDF parsing, malware scanning or a complete security audit.
- Use restricted database credentials and protect secrets; shared database RLS and role configuration must be verified before integration.

## Testing

The implementation was manually exercised against a local PostgreSQL database during Sprint 1. The reported passing checks include health, catalog selection, approved summary listing, PDF viewing, upload and rejected upload inputs, invalid/nonexistent IDs, unapproved material access, fake/oversized/empty files, missing files, invalid storage paths, filesystem write failure, external redirect validation and the compiled server. These are local manual checks, not an automated test suite or a production security certification.

Example commands (Windows CMD, with the API running):

```cmd
curl.exe -i http://localhost:3000/api/health
curl.exe -i http://localhost:3000/api/degrees
curl.exe -i http://localhost:3000/api/degrees/abc/years
curl.exe -i http://localhost:3000/api/degrees/99999/years
curl.exe -i -H "Origin: http://localhost:5173" http://localhost:3000/api/health
```

Use actual record IDs for positive year, course, summary and PDF checks. Expected responses for the invalid and nonexistent degree examples are 400 and 404 respectively (assuming ID 99999 does not exist). Check the CORS response header against the configured frontend origin.

To type-check the CLI separately:

```cmd
npx tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --allowImportingTsExtensions --esModuleInterop --strict --skipLibCheck scripts/upload-summary.ts
```

## Team integration checklist

- Frontend: use the shared API types and actual record IDs, configure API base URL/origin, and resolve `openUrl` against the backend.
- Database: confirm the migration, seed catalog, role privileges and RLS policies on the shared development database.
- Hugging Face: provide a real authorized HTTPS material URL supported by the backend redirect policy. Synthetic redirect tests alone do not establish external material availability.
- Storage: agree on where authorized PDF files will reside in the shared environment; never rely on a teammate's local `uploads/` directory.
- Before merging: confirm database-insert failure cleanup if not already verified, run the integrated frontend-to-PDF flow, and review the backend pull request into `main`.

Authentication, public uploads, full admin management, AI exam generation and production deployment remain out of scope for this sprint.

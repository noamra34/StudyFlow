# Sprint 2 Database

## Migration
Apply StudyFlow_Sprint2_Content_Questions.sql after Sprint 1.

## Data model
- study_material: submission metadata, file hash, rights confirmation,
  processing status, failure code and linked content.
- study_content: extracted text, unique content hash and generation status.
- question: unique question hash, topic, difficulty, four distinct options,
  zero-based correct option index, explanation and validation flag.
- content_question: reusable associations between content and questions.

## Backend integration
- Compute SHA-256 hashes consistently before insert.
- Reuse existing content and questions using their unique hashes.
- File-level reuse must be limited to authorized submissions.
- Use processing_status for the API status.
- Use generation_status for internal question generation tracking.
- Return only validated questions associated with ready, approved sources.
- Return distinct question IDs and exclude correct answers from question lists.

## Security
RLS is enabled. User ownership, authentication and trusted backend
database permissions require team agreement before deployment.
No user scores or practice history are persisted in Sprint 2.

## Verification
Run database/tests/StudyFlow_Sprint2_Content_Questions_Test.sql
against an isolated database after both migrations.

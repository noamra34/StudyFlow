BEGIN;

DO $test$
DECLARE
    test_course integer;
    content_a integer;
    content_b integer;
    question_a integer;
    question_b integer;
    visible_count integer;
BEGIN

    INSERT INTO course (name, course_code)
    VALUES ('Sprint 2 Test', 'SPRINT2-TEST')
    RETURNING id INTO test_course;

    INSERT INTO study_content
        (content_hash, extracted_text, generation_status)
    VALUES (repeat('a',64), 'Content A', 'completed')
    RETURNING id INTO content_a;

    INSERT INTO study_content
        (content_hash, extracted_text)
    VALUES (repeat('a',64), 'Content A')
    ON CONFLICT (content_hash) DO NOTHING;

    IF FOUND THEN
        RAISE EXCEPTION 'FAIL: Duplicate content';
    END IF;

    RAISE NOTICE 'PASS: Content deduplication';

    INSERT INTO study_content
        (content_hash, extracted_text, generation_status)
    VALUES (repeat('b',64), 'Content B', 'completed')
    RETURNING id INTO content_b;

    INSERT INTO question (
        question_hash, topic, question_text,
        difficulty, options, correct_option_index,
        explanation, is_validated
    ) VALUES (
        repeat('c',64), 'Math', 'What is 2+2?',
        'easy', ARRAY['4','5','6','7'], 0,
        '2+2 equals 4', true
    )
    RETURNING id INTO question_a;

    INSERT INTO question (
        question_hash, topic, question_text,
        difficulty, options, correct_option_index,
        explanation
    ) VALUES (
        repeat('c',64), 'Math', 'What is 2+2?',
        'easy', ARRAY['4','5','6','7'], 0,
        '2+2 equals 4'
    )
    ON CONFLICT (question_hash) DO NOTHING;

    IF FOUND THEN
        RAISE EXCEPTION 'FAIL: Duplicate question';
    END IF;

    RAISE NOTICE 'PASS: Question deduplication';

    INSERT INTO question (
        question_hash, topic, question_text,
        difficulty, options, correct_option_index,
        explanation, is_validated
    ) VALUES (
        repeat('d',64), 'Math', 'What is 3+3?',
        'easy', ARRAY['4','5','6','7'], 2,
        '3+3 equals 6', true
    )
    RETURNING id INTO question_b;

    INSERT INTO content_question VALUES
        (content_a, question_a),
        (content_b, question_a),
        (content_b, question_b);

    RAISE NOTICE 'PASS: Question reuse across content';

    INSERT INTO study_material (
        course_id, title, material_type, source_type,
        storage_path, content_id, file_hash,
        rights_confirmed, processing_status, share_approved
    ) VALUES
        (test_course, 'Public summary', 'summary',
         'admin_upload', 'test-a.pdf', content_a,
         repeat('e',64), true, 'ready', true),

        (test_course, 'Private copy', 'summary',
         'admin_upload', 'test-b.pdf', content_a,
         repeat('e',64), true, 'ready', false),

        (test_course, 'Private summary', 'summary',
         'admin_upload', 'test-c.pdf', content_b,
         repeat('f',64), true, 'ready', false);

    SELECT count(DISTINCT q.id)
    INTO visible_count
    FROM study_material m
    JOIN study_content c ON c.id = m.content_id
    JOIN content_question cq ON cq.content_id = c.id
    JOIN question q ON q.id = cq.question_id
    WHERE m.course_id = test_course
      AND m.share_approved = true
      AND m.processing_status = 'ready'
      AND c.generation_status = 'completed'
      AND q.is_validated = true;

    IF visible_count <> 1 THEN
        RAISE EXCEPTION 'FAIL: Public question filtering';
    END IF;

    RAISE NOTICE 'PASS: Public question filtering';

    BEGIN
        UPDATE question
        SET options = ARRAY['1','2','3']
        WHERE id = question_a;

        RAISE EXCEPTION 'FAIL: Invalid options accepted';

    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'PASS: Four options required';
    END;

    BEGIN
        UPDATE question
        SET correct_option_index = 4
        WHERE id = question_a;

        RAISE EXCEPTION 'FAIL: Invalid answer index';

    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'PASS: Answer index validation';
    END;

    IF (
        SELECT count(*)
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename IN (
              'study_content', 'question', 'content_question'
          )
          AND rowsecurity = true
    ) <> 3 THEN
        RAISE EXCEPTION 'FAIL: RLS configuration';
    END IF;

    RAISE NOTICE 'PASS: RLS enabled';

END;
$test$;

ROLLBACK;

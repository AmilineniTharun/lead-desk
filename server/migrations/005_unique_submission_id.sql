-- Preserve historical leads while retaining the earliest
-- lead as the canonical record for each submission ID.
UPDATE leads
SET submission_id = NULL
WHERE submission_id IS NOT NULL
  AND id NOT IN (
    SELECT MIN(id)
    FROM leads
    WHERE submission_id IS NOT NULL
    GROUP BY submission_id
  );

-- Prevent future duplicate submissions.
CREATE UNIQUE INDEX idx_leads_submission_id
ON leads(submission_id)
WHERE submission_id IS NOT NULL;
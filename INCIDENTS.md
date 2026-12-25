# Incident Report

## Incident 1: Incorrect daily digest timezone boundaries

### Investigation
I inspected `server/lib/digest.js` and the database schema. Lead creation timestamps are stored in UTC, but the daily digest must cover the previous calendar day in IST.

### Root Cause
The start of the digest window did not specify a timezone, causing JavaScript to interpret midnight using the server's local timezone. In a UTC environment, this excluded the first 5 hours and 30 minutes of the previous IST day.

### Fix
Added the explicit `+05:30` timezone offset to the start of the digest window, making both boundaries independent of the server timezone.

### Regression Testing
- Added a test to verify the IST day boundaries in a UTC environment.
- Confirmed that the boundary test failed before the fix and passed afterward.
- Added an API test covering midnight, late-night and next-day leads.
- All six tests passed after the fix.

### Investigation Limitation
The timezone defect was reproduced, but the exact reported late-night omission was not independently reproduced.


## Incident 2: Leads today counter resets unexpectedly

### Investigation
I inspected the lead creation and stats endpoints in `server/app.js`. The application maintained the daily lead count using an in-memory variable instead of querying the database.

### Root Cause
The `leadsToday` variable was initialized to zero whenever the application started. Different server instances could maintain different counts. The counter also reset only when a new enquiry was submitted after the date changed.

### Fix
Removed the in-memory counter and its increment logic. Updated the `/api/stats` endpoint to calculate the current IST day boundaries and count matching leads directly from the database using SQL `COUNT(*)`.

### Regression Testing
- Added a test verifying that existing leads from the current IST day are counted correctly.
- Confirmed that the test failed before the fix with an actual count of 0 instead of 2.
- Confirmed that the test passed after the fix.
- Added a midnight rollover test to verify that the count resets without requiring a new enquiry.
- All eight tests passed.

### Investigation Limitation
Existing database records and midnight rollover were tested. A full server restart and multiple-instance deployment were not independently tested.

## Incident 3: Slow leads list with hundreds of records

### Investigation
I inspected the `/api/leads` endpoint in `server/app.js`. The endpoint retrieved all accessible leads and then executed additional database queries for each lead to retrieve its owner name and notes count.

### Root Cause
The endpoint suffered from the N+1 query problem. For N leads with assigned owners, the endpoint performed 2N + 1 queries to retrieve lead information, plus one query to identify the current user. This caused unnecessary database operations as the number of leads increased.

### Fix
Replaced the repeated per-lead queries with a single SQL query using LEFT JOIN, GROUP BY and COALESCE. The updated query retrieves lead details, owner names and notes counts while preserving existing filtering, sorting and response structure.

### Regression Testing
- Added a performance regression test with 20 leads.
- Confirmed that the test failed before the fix with 42 SQL statement preparations instead of 2.
- Confirmed that the test passed after the fix with only 2 preparations, a reduction of approximately 95.2%.
- Added a test verifying owner names, notes counts and unassigned leads.
- All ten tests passed after the fix.

### Investigation Limitation
The reduction in SQL statement preparations was verified locally. Actual production response times were not measured.

## Incident 4: Manager can access leads from another team

### Investigation
I inspected `server/lib/access.js` and the lead-related endpoints in `server/app.js`. I found that managers were granted the same lead visibility as administrators. Individual lead details and note creation endpoints also lacked lead-level authorization checks.

### Root Cause
The `leadScope()` function returned an unrestricted SQL condition for both administrators and managers. Additionally, the lead details and note creation endpoints retrieved leads by ID without checking the user's role, team or ownership permissions.

### Fix
- Separated administrator and manager permissions in `leadScope()`.
- Restricted managers to leads belonging to their own team.
- Preserved existing member permissions.
- Applied the same authorization scope to lead details and note creation endpoints.
- Returned HTTP 404 for inaccessible leads to avoid revealing their existence.

### Regression Testing
- Confirmed that all three unauthorized access tests failed before the fix and passed afterward.
- Verified that sales managers cannot list, view or add notes to accounts leads.
- Verified that managers can view and add notes to their own team's leads.
- Verified that administrators can list leads from both teams.
- Verified that members can list only their own and unassigned leads within their team.
- All sixteen tests passed after the fix.

### Investigation Limitation
The fix addresses lead-level authorization. The existing demo authentication mechanism remains unchanged. A comprehensive security audit was outside the scope of this fix.

## Incident 5: Notes appear empty after database migration

### Investigation
I inspected the notes table migrations, migration runner, lead details endpoint and seed script. I found that migration 003 introduced a new `content` column but used an incorrect condition when copying existing note text. The seed script also inserted notes without populating the new column.

### Root Cause
Migration `003_notes_content.sql` used `WHERE content IS NOT NULL` instead of `WHERE content IS NULL`. Newly added content values were NULL, so existing notes were not backfilled.

The lead details endpoint reads note text from the `content` column, which caused affected notes to appear empty even though their original text remained in the `body` column.

Additionally, the seed script populated only the `body` column.

### Fix
- Added `004_backfill_notes_content.sql` to restore missing content from the existing body column.
- Preserved previously applied migration files.
- Restricted the backfill to NULL content values to avoid overwriting valid data.
- Updated the seed script to populate both body and content columns.

### Regression Testing
- Simulated an existing database with legacy notes and previously applied migrations.
- Confirmed that the migration regression test failed before the fix because content was NULL.
- Confirmed that the new migration restored the original note text.
- Reproduced the seed issue with 399 affected notes before the seed fix and zero affected notes afterward.
- Verified that existing valid content remained unchanged.
- Verified that applied migrations were not executed again.
- All nineteen tests passed after the fixes.

### Investigation Limitation
The migration and seed fixes were verified using temporary test databases. No production database was accessed or modified.

## Incident 6: Duplicate leads and thank-you emails

### Reported issue
Repeated submissions from the enquiry form create duplicate lead records and multiple thank-you emails.

### Investigation
- Inspected the enquiry form, lead creation endpoint, database schema, and mailer implementation.
- Found that the frontend reused the same submission ID until a successful response but allowed repeated clicks.
- Found that the backend sent the thank-you email before inserting the lead and did not enforce submission ID uniqueness.
- Reproduced the issue using two concurrent requests with the same submission ID. The regression test initially produced two leads and two emails.

### Root cause
The lead creation endpoint was not idempotent. Concurrent requests could independently send emails and insert leads because there was no database-level uniqueness constraint or duplicate submission handling.

### Fix
- Added migration `005_unique_submission_id.sql` to enforce uniqueness for non-null submission IDs.
- Preserved historical duplicate lead records by retaining the submission ID on the lowest-ID record and clearing it on subsequent duplicate records.
- Changed the backend to insert the lead before sending the thank-you email.
- Used `ON CONFLICT DO NOTHING` to handle duplicate submissions atomically.
- Returned the existing lead ID with HTTP 200 for duplicate submissions without sending another email.
- Added frontend submission protection using `useRef`, `useState`, and a disabled Send button.
- Preserved the submission ID on failed requests so that retries reuse the same identifier.

### Regression tests
- Concurrent duplicate submissions create only one lead and one email.
- Sequential retries return the existing lead without sending another email.
- Different submission IDs allow identical enquiry content.
- The corrective migration preserves historical lead records and prevents future duplicate submission IDs.

### Verification
- Before the fix: two leads and two emails were generated for the same submission ID.
- After the fix: one lead and one email were generated.
- All 23 automated tests passed.
- The frontend production build completed successfully.

### Limitations
The migration preserves historical lead records but clears submission ID metadata from non-canonical duplicates. This policy should be reviewed before production deployment.

If email delivery fails after the lead has been inserted, automatic email recovery is not guaranteed. Exactly-once delivery across external provider failures would require additional mechanisms such as a transactional outbox and provider-level idempotency.

Frontend compilation was verified, but browser-level double-click behaviour and production email delivery were not independently tested.
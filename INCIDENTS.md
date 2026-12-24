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
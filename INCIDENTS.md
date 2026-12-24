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
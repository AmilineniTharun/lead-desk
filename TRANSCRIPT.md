# AI Assistance Transcript — Lead Desk

**Candidate:** Amilineni Tharun  
**Assignment:** Software Developer Intern, Marketing Mojito  
**AI tool:** OpenAI ChatGPT  
**Repository:** https://github.com/AmilineniTharun/lead-desk

Technical exchanges, implementation guidance, debugging steps, and terminal excerpts from the assignment conversation, organized chronologically by incident.

## 1. Assignment requirements and initial plan

**Tharun:** I received the Marketing Mojito Software Developer Intern assignment and the attached brief.

**ChatGPT:** The assignment is about debugging an existing React, Node.js/Express and SQLite application called Lead Desk, rather than building a new application. There are six reported problems:

1. Late-night leads are missing from the next morning's summary.
2. The Leads today counter sometimes returns zero in production.
3. The leads list is slow with hundreds of records.
4. Sales managers can see Accounts team leads.
5. Lead notes appear empty after the latest database migration.
6. Repeated enquiries create duplicate leads and thank-you messages.

For each incident, identify the cause, make a small fix, write a test that fails before the fix and passes afterward, and explain the investigation in `INCIDENTS.md`. Keep the Git history, commit at least every 30 minutes, and include AI conversations in `TRANSCRIPT.md`. The recommended work duration is approximately five hours and the submission window is 48 hours. AI tools are allowed.

The initial hypotheses are timezone boundaries, in-memory state, N+1 queries, role-based authorization, a faulty migration, and missing idempotency. These are hypotheses until the source code and tests confirm them.

## 2. Environment and repository setup

**ChatGPT:** Check the required tools in PowerShell:

```powershell
node -v
npm -v
git --version
```

**Tharun (terminal excerpt):**

```text
node : The term 'node' is not recognized as the name of a cmdlet, function, script file, or operable program.
npm : The term 'npm' is not recognized as the name of a cmdlet, function, script file, or operable program.
git version 2.56.1.windows.2
```

**ChatGPT:** Git is installed. Node.js and npm are not yet detected. Install Node.js from its official download page; the project requirements will determine compatibility. Restart VS Code so the terminal receives the updated PATH.

**Tharun:** I installed Node.js but the same error is showing.

**ChatGPT:** Check the default installation location and, if necessary, add it to the current terminal's PATH:

```powershell
Test-Path "C:\Program Files\nodejs\node.exe"
$env:Path += ";C:\Program Files\nodejs"
node -v
npm.cmd -v
```

**Tharun (terminal excerpts):**

```text
Get-Process : A positional parameter cannot be found that accepts argument 'git'.
npm : File C:\Program Files\nodejs\npm.ps1 cannot be loaded because running scripts is disabled on this system.
```

```powershell
PS C:\Users\user> $env:Path += ";C:\Program Files\nodejs"
PS C:\Users\user> node -v
v26.15.1
PS C:\Users\user> npm.cmd -v
11.21.3
```

**ChatGPT:** The Get-Process error happened because the PowerShell prompt was copied into the command. The npm.ps1 error comes from PowerShell's execution policy. Use `npm.cmd` instead of changing system security settings. Node and npm are now available.

Fork https://github.com/devmojito/lead-desk to your own GitHub account, then clone your fork. Forking copies the repository to your GitHub account; cloning downloads that repository to your computer.

**Tharun (terminal excerpt):**

```powershell
PS C:\Users\user> cd "$HOME\Desktop"
cd : Cannot find path 'C:\Users\user\Desktop' because it does not exist.
```

**ChatGPT:** Create a separate Projects directory instead.

```powershell
mkdir "$HOME\Projects"
cd "$HOME\Projects"
git clone https://github.com/AmilineniTharun/lead-desk.git
cd lead-desk
code .
```

**Tharun (terminal excerpt):**

```text
Cloning into 'lead-desk'...
Receiving objects: 100% (37/37), 33.82 KiB | 317.00 KiB/s, done.
PS C:\Users\user\Projects\lead-desk> code .
```

**ChatGPT:** Read README.md and package.json before changing the code. The project has a backend in server/, a React frontend in web/, tests in test/, and database files in data/.

```powershell
Get-Content README.md
Get-Content package.json
```

**Tharun (README and package.json, relevant text):**

- Node.js 22.13 or later is required because the app uses the built-in node:sqlite module.
- No accounts, API keys, or paid services are needed.
- Commands: npm install, npm run seed, npm run server, npm run web, npm test, npm run build, npm run migrate.
- Asha Rao is an admin; Ravi Menon and Meera Shah are managers of Sales and Accounts; Kabir Singh and Neha Iyer are members of Sales and Accounts.
- The demo sends the selected user's ID in the x-user-id header.
- Emails are written to the outbox table locally.
- Previously applied migrations must not be changed.
- In production, several API instances run concurrently on AWS Lambda. Each hosted SQLite query costs about a 10 ms network round trip. A scheduler calls POST /api/internal/digest at 9:00 AM IST. Mobile users sometimes tap Send more than once. Migrations 001–003 are already applied.
- Dependencies: express ^5.1.0, react and react-dom ^19.1.0; development dependencies: @vitejs/plugin-react ^5.0.0 and vite ^7.0.0.

**ChatGPT:** The installed Node version satisfies the declared minimum requirement. Verify actual compatibility with installation and tests. The README gives important clues for all six incidents. First establish the baseline.

```powershell
npm.cmd install
npm.cmd run seed
npm.cmd test
```

**Tharun (terminal excerpts):**

```text
added 128 packages, and audited 129 packages in 26s
found 0 vulnerabilities
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
Seeded 5 users and 400 leads.

✔ health check responds (54.5259ms)
✔ enquiry form creates a lead and sends a thank-you email (44.7376ms)
✔ enquiry form rejects a missing email (15.4954ms)
✔ admin can list leads (37.6141ms)
ℹ tests 4
ℹ pass 4
ℹ fail 0
```

**ChatGPT:** The original four tests pass but do not cover the reported defects. The esbuild warning has not blocked setup. Start the API and frontend in separate terminals.

```powershell
npm.cmd run server
```

```powershell
npm.cmd run web
```

**Tharun (terminal excerpt):**

```text
Lead Desk API on http://localhost:4000
VITE v7.3.8  ready in 1086 ms
➜  Local:   http://localhost:5173/
```

**Tharun:** [Shared a screenshot of the running Lead Desk application.]

**ChatGPT:** The app contains a Dashboard, Leads page, Enquiry form and Signed in as dropdown. A lead is a customer's enquiry. The dashboard counter showing 0 does not by itself prove the defect. Open a third terminal for investigation.

## 3. Incident 1 — Daily digest timezone boundaries

### Investigation

**ChatGPT:** Inspect the digest, routes and tests.

```powershell
Get-Content server/lib/digest.js
Get-Content server/app.js
Get-ChildItem test
```

**Tharun:** The digest implementation contains:

```javascript
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const SALES_HEAD = 'sales-head@leaddesk.example';

// The daily summary covers "yesterday" in India (IST).
export function digestWindow(now = new Date()) {
  const ymd = new Date(now.getTime() - 24 * 60 * 60 * 1000 + IST_OFFSET_MS).toISOString().slice(0, 10);
  // The server runs in the Mumbai region, so local midnight is IST midnight.
  const start = new Date(`${ymd}T00:00:00`);
  const end = new Date(`${ymd}T23:59:59.999+05:30`);
  return { ymd, start, end };
}

export async function runDigest(db, mailer, now = new Date()) {
  const { ymd, start, end } = digestWindow(now);
  const leads = db
    .prepare('SELECT id, name, email, team, created_at FROM leads WHERE created_at >= ? AND created_at <= ? ORDER BY created_at')
    .all(start.toISOString(), end.toISOString());

  const lines = leads.map((l) => `- ${l.name} (${l.email}), ${l.team}`);
  const body = leads.length ? `${leads.length} new leads on ${ymd}:\n${lines.join('\n')}` : `No new leads on ${ymd}.`;
  await mailer.send({ to: SALES_HEAD, subject: `Lead summary for ${ymd}`, body });
  return { date: ymd, count: leads.length, leads };
}
```

The app.js file defines the public lead creation route, the dashboard stats route, leads list, lead detail and note routes, and the internal digest route. The digest route calls runDigest using the injected clock. The test folder contains helpers.js and leads.test.js.

**ChatGPT:** The start timestamp has no timezone, while the end timestamp explicitly specifies +05:30. This means the start is interpreted in the system timezone. If the process runs in UTC, the first 5 hours 30 minutes of the previous IST calendar day are excluded. The reported symptom concerns late-night leads, so we should be careful not to claim we have reproduced that exact symptom until testing the stored timestamps and query.

**Tharun:** Explain these two lines:

```javascript
const start = new Date(`${ymd}T00:00:00`);
const end = new Date(`${ymd}T23:59:59.999+05:30`);
```

**ChatGPT:** ymd means year, month, day. For instance, if today is December 24, yesterday is 2026-12-23. The first line makes a Date for midnight at the start of that date. T separates date and time. The second line makes a Date for the last millisecond of that day in IST. The +05:30 suffix explicitly identifies Indian Standard Time, which is five and a half hours ahead of UTC. The first line lacks that suffix, so it uses the local timezone.

**Tharun:** What is digest.js? What does a daily summary mean?

**ChatGPT:** The server folder holds backend code. lib is an ordinary folder for helper functions. A digest is a summary report. Imagine a car dealer whose website receives enquiries about prices, EMI and test drives. Each enquiry is a lead. Rather than checking hundreds of leads individually, the sales head receives one daily email with the previous day's enquiries. digestWindow calculates the period; runDigest retrieves leads, prepares the report and passes it to the mailer. The reported issue is that some leads are omitted.

**ChatGPT:** Inspect the test helpers, existing tests, connection and migrations, and seed data.

```powershell
Get-Content test/helpers.js
Get-Content test/leads.test.js
Get-Content server/db.js
Get-ChildItem server/migrations
Get-Content server/migrations/*.sql
Get-Content server/seed.js
git status
```

**Tharun:** The test helper migrates a fresh in-memory database and starts the Express server on a random port. It supports an injected clock and gives the test access to db, request and close. The database schema uses this UTC timestamp format:

```sql
created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
```

The seed script also uses toISOString(). The current migrations are 001_init.sql, 002_notes.sql and 003_notes_content.sql. Git reports a clean working tree.

**ChatGPT:** Storing timestamps in UTC is correct. The digest must reliably convert the previous IST calendar day to UTC boundaries. We can force the test environment timezone to UTC and use a fixed clock.

### Failing regression test

**ChatGPT:** Create test/digest.test.js:

```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digestWindow } from '../server/lib/digest.js';

test('digest uses IST day boundaries', () => {
  const now = new Date('2026-12-24T09:00:00+05:30');
  const { ymd, start, end } = digestWindow(now);

  assert.equal(ymd, '2026-12-23');
  assert.equal(start.toISOString(), '2026-12-22T18:30:00.000Z');
  assert.equal(end.toISOString(), '2026-12-23T18:29:59.999Z');
});
```

A fixed date gives reproducible results regardless of the day the test runs.

```powershell
$env:TZ = "UTC"
node --test test/digest.test.js
```

**Tharun (terminal excerpt):**

```text
✖ digest uses IST day boundaries (1.5225ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
actual: '2026-12-23T00:00:00.000Z'
expected: '2026-12-22T18:30:00.000Z'
operator: 'strictEqual'
```

### Implementation and verification

**ChatGPT:** The test has demonstrated the timezone defect. Change the start boundary to explicitly use IST and update its comment:

```javascript
// Use explicit IST boundaries regardless of the server timezone.
const start = new Date(`${ymd}T00:00:00+05:30`);
```

Do not change the timestamp storage format. Run the same test, then all tests.

**Tharun:** What does explicit IST boundaries mean?

**ChatGPT:** Explicit means stated directly. Boundaries are the start and end limits. A meeting at 9 AM is ambiguous without the timezone; a meeting at 9 AM IST is clear. The code must use Indian calendar-day start and end times regardless of the server timezone.

**Tharun (terminal excerpt):**

```text
✔ digest uses IST day boundaries (0.7023ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0

npm.cmd test
ℹ tests 5
ℹ pass 5
ℹ fail 0
```

**ChatGPT:** Add a UTC setting to the test file so it does not depend on manual terminal configuration, and check actual database records through the API.

```javascript
import { startTestServer } from './helpers.js';
process.env.TZ = 'UTC';

test('digest includes all leads from the previous IST day', async () => {
  const t = await startTestServer({
    clock: () => new Date('2026-12-24T09:00:00+05:30'),
  });
  try {
    const insert = t.db.prepare(
      'INSERT INTO leads (name, email, message, created_at) VALUES (?, ?, ?, ?)'
    );
    insert.run('Early Lead', 'early@test.example', 'Hi',
      '2026-12-22T18:30:00.000Z');
    insert.run('Late Lead', 'late@test.example', 'Hi',
      '2026-12-23T18:00:00.000Z');
    insert.run('Today Lead', 'today@test.example', 'Hi',
      '2026-12-23T18:30:00.000Z');
    const res = await t.request('/api/internal/digest', { method: 'POST' });
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 2);
    assert.deepEqual(res.body.leads.map(lead => lead.name), ['Early Lead', 'Late Lead']);
  } finally {
    await t.close();
  }
});
```

This includes midnight and 11:30 PM IST from yesterday, excludes midnight today, and closes the test server even if an assertion fails.

**Tharun (terminal excerpt):**

```text
✔ digest uses IST day boundaries (0.7221ms)
✔ digest includes all leads from the previous IST day (67.5407ms)
✔ health check responds (48.315ms)
✔ enquiry form creates a lead and sends a thank-you email (34.5125ms)
✔ enquiry form rejects a missing email (10.5204ms)
✔ admin can list leads (27.7072ms)
ℹ tests 6
ℹ pass 6
ℹ fail 0
```

**ChatGPT:** The regression test failed before the change and passed afterward; the API test covers both boundaries. The precise production late-night omission was not independently reproduced, so document that limitation instead of overstating the evidence.

### Accidental terminal paste and Git recovery

**Tharun:** I mistakenly pasted the terminal output back into the terminal.

**ChatGPT:** Cancel the incomplete PowerShell command with Ctrl+C. Check Git status and rerun tests rather than assuming your files are unchanged.

**Tharun (terminal excerpt):**

```text
modified:   server/lib/digest.js

Untracked files:
        a lead and sends a thank-you email (34.5125ms)
        "ersuserProjectslead-desk\357\200\276 npm.cmd test"
        npm.cmd
        ponds (48.315ms)
        test/digest.test.js
```

**ChatGPT:** Four unwanted untracked files were created. Preview removal while protecting the intended new test:

```powershell
git clean -n -e test/digest.test.js
```

**Tharun (terminal excerpt):**

```text
Would remove a lead and sends a thank-you email (34.5125ms)
Would remove "ersuserProjectslead-desk\357\200\276 npm.cmd test"
Would remove npm.cmd
Would remove ponds (48.315ms)
```

**ChatGPT:** Only the unwanted files appear. Remove them with the same exclusion and verify the status.

```powershell
git clean -f -e test/digest.test.js
git status
```

**Tharun:** The status now shows only server/lib/digest.js and test/digest.test.js. I have not yet created INCIDENTS.md because the new file was going to be created under the test directory.

**ChatGPT:** Create the report in the root directory using:

```powershell
New-Item -ItemType File INCIDENTS.md
code INCIDENTS.md
```

Record the investigation, reproduced timezone defect, fix, six passing tests, and limitation concerning the exact reported late-night symptom. Save the file.

**Tharun:** Completed. I ran git push origin main.

```text
Everything up-to-date
```

**ChatGPT:** A push uploads commits, not unstaged changes. Check git status and git log -3 --oneline.

**Tharun (terminal excerpt):**

```text
5f0bd3d (HEAD -> main, origin/main, origin/HEAD) Lead Desk 1.4.0
```

The digest change, test and INCIDENTS.md were still unstaged/untracked.

**ChatGPT:** Run add, commit, and push in that order:

```powershell
git add server/lib/digest.js test/digest.test.js INCIDENTS.md
git commit -m "Fix daily digest IST timezone boundaries and add regression tests"
git push origin main
```

**Tharun (terminal excerpt):**

```text
[main d760e06] Fix daily digest IST timezone boundaries and add regression tests
 3 files changed, 72 insertions(+), 1 deletion(-)
 create mode 100644 INCIDENTS.md
 create mode 100644 test/digest.test.js
To https://github.com/AmilineniTharun/lead-desk.git
   5f0bd3d..d760e06  main -> main
```

## 4. Incident 2 — The Leads today counter

**ChatGPT:** The original app.js stores the counter in the application's RAM:

```javascript
let leadsToday = 0;
let counterDay = clock().toDateString();
```

After a lead is inserted, it checks if the date changed and increments the variable. GET /api/stats returns that variable. Every server restart initializes it to 0, and multiple Lambda instances can maintain different counts. It also only resets after a new enquiry on a new day. Database records persist independently of the variable.

**ChatGPT:** Test that existing database leads for today's IST calendar day are correctly counted.

```javascript
// test/stats.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

test('stats counts existing leads from the current IST day', async () => {
  const t = await startTestServer({
    clock: () => new Date('2026-12-24T10:00:00+05:30'),
  });
  try {
    const insert = t.db.prepare(
      'INSERT INTO leads (name, email, message, created_at) VALUES (?, ?, ?, ?)'
    );
    insert.run('Lead One', 'one@test.example', 'Hi', '2026-12-23T18:30:00.000Z');
    insert.run('Lead Two', 'two@test.example', 'Hi', '2026-12-24T03:00:00.000Z');
    insert.run('Yesterday Lead', 'old@test.example', 'Hi', '2026-12-23T18:29:59.999Z');
    const res = await t.request('/api/stats');
    assert.equal(res.status, 200);
    assert.equal(res.body.leadsToday, 2);
  } finally {
    await t.close();
  }
});
```

**Tharun (terminal excerpt):**

```text
PS C:\Users\user\Projects\lead-desk> node --test test/stats.test.js
✖ stats counts existing leads from the current IST day (41.6388ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
0 !== 2
actual: 0,
expected: 2
```

**ChatGPT:** Remove the in-memory leadsToday and counterDay variables and their reset/increment logic. Keep the lead database insertion and successful response intact. Add IST_OFFSET_MS after the TEAMS declaration and replace the stats route:

```javascript
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

app.get('/api/stats', (req, res) => {
  const ymd = new Date(clock().getTime() + IST_OFFSET_MS)
    .toISOString().slice(0, 10);

  const start = new Date(`${ymd}T00:00:00+05:30`);
  const end = new Date(`${ymd}T23:59:59.999+05:30`);

  const { count } = db.prepare(
    'SELECT COUNT(*) AS count FROM leads WHERE created_at >= ? AND created_at <= ?'
  ).get(start.toISOString(), end.toISOString());

  res.json({ leadsToday: count });
});
```

The SQL COUNT(*) uses persistent data and the current IST day boundaries.

**Tharun:** Can the existing INSERT and res.status(201).json(...) code stay as it is?

**ChatGPT:** Yes. It creates the customer enquiry and returns its ID. Only the temporary in-memory counter logic is removed during this incident.

**Tharun (terminal excerpt):**

```text
✔ stats counts existing leads from the current IST day (38.9473ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0

npm.cmd test
ℹ tests 7
ℹ pass 7
ℹ fail 0
```

**ChatGPT:** Test the midnight rollover without a new enquiry using an injected clock:

```javascript
test('stats resets at IST midnight without a new enquiry', async () => {
  let now = new Date('2026-12-24T23:59:00+05:30');
  const t = await startTestServer({ clock: () => now });
  try {
    t.db.prepare(
      'INSERT INTO leads (name, email, message, created_at) VALUES (?, ?, ?, ?)'
    ).run('Test Lead', 'test@example.com', 'Hi', '2026-12-24T18:00:00.000Z');

    const before = await t.request('/api/stats');
    assert.equal(before.body.leadsToday, 1);

    now = new Date('2026-12-25T00:00:00+05:30');
    const after = await t.request('/api/stats');
    assert.equal(after.body.leadsToday, 0);
  } finally {
    await t.close();
  }
});
```

Clock injection avoids waiting until midnight in real time.

**Tharun (terminal excerpt):**

```text
✔ stats counts existing leads from the current IST day (51.3509ms)
✔ stats resets at IST midnight without a new enquiry (12.9481ms)
ℹ tests 8
ℹ pass 8
ℹ fail 0
```

**ChatGPT:** Document the in-memory counter root cause, persistent SQL count fix and the two passing tests in INCIDENTS.md. A real restart and multi-instance production deployment were not independently tested.

```powershell
git add server/app.js test/stats.test.js INCIDENTS.md
git commit -m "Fix daily lead counter using persistent database count"
git push origin main
```

**Tharun (terminal excerpt):**

```text
[main 865629d] Fix daily lead counter using persistent database count
 3 files changed, 93 insertions(+), 13 deletions(-)
 create mode 100644 test/stats.test.js
To https://github.com/AmilineniTharun/lead-desk.git
   d760e06..865629d  main -> main
```

## 5. Incident 3 — Slow leads list

### Investigation and failing test

**ChatGPT:** Open the GET /api/leads endpoint in server/app.js. It retrieves leads and then runs additional database operations for each lead:

```javascript
const scope = leadScope(req.user);
const leads = db
  .prepare(`SELECT * FROM leads WHERE ${scope.where} ORDER BY created_at DESC`)
  .all(...scope.params);

const rows = leads.map((lead) => {
  const owner = lead.owner_id ? db.prepare('SELECT name FROM users WHERE id = ?').get(lead.owner_id) : null;
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM notes WHERE lead_id = ?').get(lead.id);
  return { ...lead, owner_name: owner?.name ?? null, notes_count: count };
});
res.json(rows);
```

This is an N+1 query problem. With N fully assigned leads, there is one list query, N owner queries and N notes count queries, plus the current-user query. For 20 assigned leads that is 42 database statement preparations. Each remote query in production has approximately 10 ms of network overhead according to the README. The total time estimate is not a measured production response time.

A single SELECT joining lead details, owner name and grouped notes count should reduce the number of queries while preserving the original result format and access scope.

**ChatGPT:** Use query-count instrumentation rather than relying on machine-dependent timings. Create test/performance.test.js:

```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('leads list avoids N+1 database queries', async () => {
  const t = await startTestServer();
  try {
    addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
    const insert = t.db.prepare(
      'INSERT INTO leads (name, email, message, owner_id) VALUES (?, ?, ?, ?)'
    );

    for (let i = 0; i < 20; i++) {
      insert.run(`Lead ${i}`, `lead${i}@test.example`, 'Hi', 1);
    }

    let queryCount = 0;
    const originalPrepare = t.db.prepare.bind(t.db);
    t.db.prepare = (...args) => {
      queryCount++;
      return originalPrepare(...args);
    };

    const res = await t.request('/api/leads', { userId: 1 });
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 20);
    assert.equal(queryCount, 2);
  } finally {
    await t.close();
  }
});
```

**Tharun:** I did not understand the difference between counting SQL preparations and actual execution.

**ChatGPT:** db.prepare creates a SQL statement. Calling stmt.all() or stmt.get() executes it. If you prepare once but execute three times, there is one preparation and three executions. In the original endpoint, each preparation has one execution, so counting preparations indirectly demonstrates the repeated-query issue. The wrapper increments queryCount and then calls the original method. This measures operation count, not actual duration.

**Tharun (terminal excerpt):**

```text
PS C:\Users\user\Projects\lead-desk> node --test test/performance.test.js
✖ leads list avoids N+1 database queries (38.4874ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
42 !== 2
actual: 42,
expected: 2
```

### Implement and preserve the response shape

**ChatGPT:** Inspect leadScope before adding JOINs so that column names remain unambiguous and existing filtering is preserved.

**Tharun:** server/lib/access.js currently contains:

```javascript
// Who can see which leads.
//   admin   - every lead
//   manager - every lead in their team
//   member  - leads in their team that are assigned to them or unassigned
export function leadScope(user) {
  if (user.role === 'admin' || user.role === 'manager') return { where: '1 = 1', params: [] };
  return {
    where: 'leads.team = ? AND (leads.owner_id = ? OR leads.owner_id IS NULL)',
    params: [user.team, user.id],
  };
}
```

**ChatGPT:** The existing scope uses qualified leads columns, so it can be preserved in a JOIN query. I also noticed manager and administrator access are currently equivalent. We will address that separately in Incident 4.

Use a LEFT JOIN because an unassigned lead must remain visible even without a matching owner. GROUP BY lead_id aggregates notes into one row per lead; COALESCE converts a missing notes count into zero.

Replace only the GET /api/leads list endpoint:

```javascript
app.get('/api/leads', requireUser, (req, res) => {
  const scope = leadScope(req.user);
  const rows = db.prepare(`
    SELECT leads.*,
           users.name AS owner_name,
           COALESCE(note_counts.notes_count, 0) AS notes_count
    FROM leads
    LEFT JOIN users ON users.id = leads.owner_id
    LEFT JOIN (
      SELECT lead_id, COUNT(*) AS notes_count
      FROM notes
      GROUP BY lead_id
    ) AS note_counts ON note_counts.lead_id = leads.id
    WHERE ${scope.where}
    ORDER BY leads.created_at DESC
  `).all(...scope.params);

  res.json(rows);
});
```

**Tharun:** There are two app.get endpoints: /api/leads and /api/leads/:id. Which one should I replace?

**ChatGPT:** Only the first endpoint, GET /api/leads. It returns the entire accessible list. GET /api/leads/:id returns a single record and is unrelated to this performance fix. Leave the detail, note creation and digest endpoints unchanged.

**Tharun (terminal excerpt):**

```text
PS C:\Users\user\Projects\lead-desk> npm.cmd test
✔ leads list avoids N+1 database queries (68.8463ms)
ℹ tests 9
ℹ pass 9
ℹ fail 0
```

**ChatGPT:** The test confirms that the statement preparation count dropped from 42 to 2 (about 95.2%). Add a compatibility test for owners and note counts:

```javascript
test('leads list preserves owner names and notes counts', async () => {
  const t = await startTestServer();
  try {
    addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
    const insert = t.db.prepare(
      'INSERT INTO leads (id, name, email, message, owner_id) VALUES (?, ?, ?, ?, ?)'
    );
    insert.run(101, 'Assigned Lead', 'a@test.example', 'Hi', 1);
    insert.run(102, 'Unassigned Lead', 'b@test.example', 'Hi', null);

    const insertNote = t.db.prepare(
      'INSERT INTO notes (lead_id, author_id, body, content) VALUES (?, ?, ?, ?)'
    );
    insertNote.run(101, 1, 'First note', 'First note');
    insertNote.run(101, 1, 'Second note', 'Second note');

    const res = await t.request('/api/leads', { userId: 1 });
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 2);

    const assigned = res.body.find(lead => lead.id === 101);
    const unassigned = res.body.find(lead => lead.id === 102);
    assert.equal(assigned.owner_name, 'User 1');
    assert.equal(assigned.notes_count, 2);
    assert.equal(unassigned.owner_name, null);
    assert.equal(unassigned.notes_count, 0);
  } finally {
    await t.close();
  }
});
```

This checks that a lead with no owner does not disappear, two notes are counted without duplicating the lead, and missing notes return 0.

**Tharun (terminal excerpt):**

```text
✔ leads list avoids N+1 database queries (71.3839ms)
✔ leads list preserves owner names and notes counts (10.9881ms)
ℹ tests 10
ℹ pass 10
ℹ fail 0
```

**ChatGPT:** Update INCIDENTS.md with the repeated per-lead database queries, the 42-to-2 measured preparation count, and preserved response format. Actual production response latency was not independently measured.

```powershell
git add server/app.js test/performance.test.js INCIDENTS.md
git commit -m "Optimize leads list by eliminating N+1 queries"
git push origin main
```

**Tharun (terminal excerpt):**

```text
[main 661e4b7] Optimize leads list by eliminating N+1 queries
 3 files changed, 126 insertions(+), 14 deletions(-)
 create mode 100644 test/performance.test.js
To https://github.com/AmilineniTharun/lead-desk.git
   865629d..661e4b7  main -> main
```

## 6. Incident 4 — Role and team-based access control

### Investigation

**ChatGPT:** Role-Based Access Control (RBAC) determines access based on user role. The rules described in the existing access.js comments are:

| Role | Intended permissions |
|---|---|
| Admin | All leads |
| Manager | All leads in their own team |
| Member | Own or unassigned leads in their own team |

The existing function returns WHERE 1 = 1 for both admin and manager. This condition is always true, so a Sales manager can retrieve Accounts leads.

There is a second issue: the GET /api/leads/:id and POST /api/leads/:id/notes endpoints read leads by ID without applying leadScope. Fixing list filtering alone would still leave lead details and notes vulnerable to unauthorized access.

### Failing regression tests

**ChatGPT:** Create test/access.test.js. Use a fresh database and the same fixture in each test.

```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

async function setup() {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'manager', team: 'sales' });
  const insert = t.db.prepare(
    'INSERT INTO leads (id, name, email, message, team) VALUES (?, ?, ?, ?, ?)'
  );
  insert.run(101, 'Sales Lead', 'sales@test.example', 'Hi', 'sales');
  insert.run(102, 'Accounts Lead', 'accounts@test.example', 'Hi', 'accounts');
  return t;
}

test('sales manager can only list sales leads', async () => {
  const t = await setup();
  try {
    const res = await t.request('/api/leads', { userId: 1 });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map(lead => lead.id), [101]);
  } finally {
    await t.close();
  }
});

test('sales manager cannot view accounts lead details', async () => {
  const t = await setup();
  try {
    const res = await t.request('/api/leads/102', { userId: 1 });
    assert.equal(res.status, 404);
  } finally {
    await t.close();
  }
});

test('sales manager cannot add notes to accounts leads', async () => {
  const t = await setup();
  try {
    const res = await t.request('/api/leads/102/notes', {
      method: 'POST',
      userId: 1,
      body: { text: 'Unauthorized note' },
    });
    assert.equal(res.status, 404);
    const { count } = t.db.prepare(
      'SELECT COUNT(*) AS count FROM notes WHERE lead_id = ?'
    ).get(102);
    assert.equal(count, 0);
  } finally {
    await t.close();
  }
});
```

A 404 response is a deliberate choice so the API does not reveal whether an inaccessible lead exists. The note-count assertion also checks the database was not modified; denying a request after making a change would not be sufficient.

**Tharun (first shared the final failure):**

```text
✖ sales manager cannot add notes to accounts leads (31.7354ms)
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
201 !== 404
```

**ChatGPT:** The note creation issue is reproduced. The actual response was 201 Created instead of 404. To confirm the other two tests, I need the complete test output.

**Tharun (complete failure summary and assertion excerpts):**

```text
✖ sales manager can only list sales leads (43.1503ms)
✖ sales manager cannot view accounts lead details (8.7215ms)
✖ sales manager cannot add notes to accounts leads (31.7354ms)
ℹ tests 3
ℹ pass 0
ℹ fail 3

actual: [ 101, 102 ],
expected: [ 101 ],
operator: 'deepStrictEqual'

actual: 200,
expected: 404,
operator: 'strictEqual'

actual: 201,
expected: 404,
operator: 'strictEqual'
```

**ChatGPT:** All three issues are now reproduced: unauthorized listing, reading and writing. Implement the same permission rule on all related endpoints.

### Implementation

**ChatGPT:** Replace server/lib/access.js with:

```javascript
// Who can see which leads.
//   admin   - every lead
//   manager - every lead in their team
//   member  - leads in their team that are assigned to them or unassigned
export function leadScope(user) {
  if (user.role === 'admin') {
    return { where: '1 = 1', params: [] };
  }
  if (user.role === 'manager') {
    return { where: 'leads.team = ?', params: [user.team] };
  }
  return {
    where: 'leads.team = ? AND (leads.owner_id = ? OR leads.owner_id IS NULL)',
    params: [user.team, user.id],
  };
}
```

In GET /api/leads/:id, replace the original lead lookup with:

```javascript
const scope = leadScope(req.user);
const lead = db.prepare(
  `SELECT * FROM leads WHERE leads.id = ? AND (${scope.where})`
).get(Number(req.params.id), ...scope.params);
```

In POST /api/leads/:id/notes, use the same scope before inserting a note:

```javascript
const scope = leadScope(req.user);
const lead = db.prepare(
  `SELECT leads.id FROM leads WHERE leads.id = ? AND (${scope.where})`
).get(Number(req.params.id), ...scope.params);
```

Keep the existing 404 handling and note insertion. Authentication identifies a user; authorization determines which resources the identified user may access. This fix addresses authorization, not replacement of the existing demo authentication system.

**Tharun (terminal excerpt):**

```text
✔ sales manager can only list sales leads (40.4651ms)
✔ sales manager cannot view accounts lead details (9.6776ms)
✔ sales manager cannot add notes to accounts leads (45.2178ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0

npm.cmd test
ℹ tests 13
ℹ pass 13
ℹ fail 0
```

### Positive permission tests

**ChatGPT:** Verify legitimate permissions are not accidentally removed:

```javascript
test('sales manager can view and add notes to sales leads', async () => {
  const t = await setup();
  try {
    const details = await t.request('/api/leads/101', { userId: 1 });
    assert.equal(details.status, 200);
    const note = await t.request('/api/leads/101/notes', {
      method: 'POST',
      userId: 1,
      body: { text: 'Follow up tomorrow' },
    });
    assert.equal(note.status, 201);
    const { count } = t.db.prepare(
      'SELECT COUNT(*) AS count FROM notes WHERE lead_id = ?'
    ).get(101);
    assert.equal(count, 1);
  } finally {
    await t.close();
  }
});

test('admin can access leads from both teams', async () => {
  const t = await setup();
  try {
    addUser(t.db, { id: 2, role: 'admin', team: 'sales' });
    const res = await t.request('/api/leads', { userId: 2 });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map(lead => lead.id).sort((a, b) => a - b), [101, 102]);
  } finally {
    await t.close();
  }
});

test('member can only list own and unassigned team leads', async () => {
  const t = await setup();
  try {
    addUser(t.db, { id: 2, role: 'member', team: 'sales' });
    t.db.prepare('UPDATE leads SET owner_id = ? WHERE id = ?').run(2, 101);
    const insert = t.db.prepare(
      'INSERT INTO leads (id, name, email, message, team, owner_id) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insert.run(103, 'Unassigned', 'u@test.example', 'Hi', 'sales', null);
    insert.run(104, 'Other Owner', 'o@test.example', 'Hi', 'sales', 1);
    const res = await t.request('/api/leads', { userId: 2 });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map(lead => lead.id).sort((a, b) => a - b), [101, 103]);
  } finally {
    await t.close();
  }
});
```

**Tharun:** But you allowed unassigned leads, right? Why does the test deny lead 102, which is unassigned?

**ChatGPT:** The rule allows unassigned leads only in the user's own team. Both conditions in the SQL must hold: leads.team = the user's team AND (owner_id = the user's ID OR owner_id IS NULL). Unassigned means there is no owner, not that there is no team. A Sales member cannot access an unassigned Accounts lead.

| Lead | Team | Owner | Sales member 2 access |
|---|---|---|---|
| 101 | Sales | User 2 | Allowed |
| 102 | Accounts | Unassigned | Denied |
| 103 | Sales | Unassigned | Allowed |
| 104 | Sales | User 1 | Denied |

This preserves the original member policy.

**Tharun (terminal excerpt):**

```text
✔ sales manager can only list sales leads (60.5488ms)
✔ sales manager cannot view accounts lead details (17.5973ms)
✔ sales manager cannot add notes to accounts leads (63.6155ms)
✔ sales manager can view and add notes to sales leads (28.5766ms)
✔ admin can access leads from both teams (14.031ms)
✔ member can only list own and unassigned team leads (14.8854ms)
ℹ tests 16
ℹ pass 16
ℹ fail 0
```

**ChatGPT:** Document the broken manager scope and missing per-lead checks, the shared authorization conditions, the choice of 404, and all six test cases. This is not a comprehensive security audit, and demo authentication remains unchanged.

```powershell
git add server/lib/access.js server/app.js test/access.test.js INCIDENTS.md
git commit -m "Enforce role and team based access control across lead endpoints"
git push origin main
```

**Tharun (terminal excerpt):**

```text
[main e2b9d67] Enforce role and team based access control across lead endpoints
 4 files changed, 210 insertions(+), 5 deletions(-)
 create mode 100644 test/access.test.js
To https://github.com/AmilineniTharun/lead-desk.git
   661e4b7..e2b9d67  main -> main
```

## 7. Incident 5 — Empty notes after database migration

### Investigation

**ChatGPT:** Database migration means changing an existing database structure. Data backfilling means populating a newly introduced column using existing data. Migration 003 added the content column, but its condition is incorrect.

```sql
ALTER TABLE notes ADD COLUMN content TEXT;
UPDATE notes SET content = body WHERE content IS NOT NULL;
```

Immediately after adding the column, existing content values are NULL. WHERE content IS NOT NULL excludes the records that need repair. The details endpoint reads notes.content AS text, rather than the original body column. The text still exists in body; it was not physically deleted.

The runner records each applied migration in schema_migrations. Editing 003 would not rerun it on production databases. Create a new 004 migration instead. Also investigate the seed script because it writes body but not content.

**Tharun:** I observed the files. Here are the relevant parts of server/db.js and server/seed.js.

```javascript
export function migrate(db, dir = MIGRATIONS_DIR) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = new Set(db.prepare('SELECT name FROM schema_migrations').all().map((r) => r.name));
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const ran = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(join(dir, file), 'utf8'));
      db.prepare('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)').run(file, new Date().toISOString());
      db.exec('COMMIT');
      ran.push(file);
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${file} failed: ${err.message}`);
    }
  }
  return ran;
}
```

The seed opens the selected DB_PATH or data/lead-desk.db, calls migrate(db), creates five users and 400 leads, and inserts sample notes using:

```javascript
const insertNote = db.prepare('INSERT INTO notes (lead_id, author_id, body, created_at) VALUES (?, ?, ?, ?)');
// ...
for (let n = 0; n < i % 3; n++) {
  insertNote.run(lastInsertRowid, team === 'sales' ? 2 : 3, `Follow-up ${n + 1}: called, waiting on a reply.`, created);
}
```

**ChatGPT:** The optional migrations directory parameter makes it possible to simulate an existing database at any migration stage. Never delete or overwrite the actual application database for this test.

### Failing migration regression test

**ChatGPT:** Create test/migrations.test.js with a temporary database and migration directory.

```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../server/db.js';

test('migration restores missing content in existing notes', () => {
  const db = openDb(':memory:');
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-'));

  try {
    for (const file of ['001_init.sql', '002_notes.sql']) {
      copyFileSync(join('server', 'migrations', file), join(dir, file));
    }
    migrate(db, dir);

    db.prepare(
      'INSERT INTO users (id, name, email, role, team) VALUES (?, ?, ?, ?, ?)'
    ).run(1, 'Test User', 'user@test.example', 'admin', 'sales');

    db.prepare(
      'INSERT INTO leads (id, name, email, message) VALUES (?, ?, ?, ?)'
    ).run(101, 'Test Lead', 'lead@test.example', 'Hi');

    db.prepare(
      'INSERT INTO notes (id, lead_id, author_id, body) VALUES (?, ?, ?, ?)'
    ).run(1, 101, 1, 'Call tomorrow');

    copyFileSync(
      join('server', 'migrations', '003_notes_content.sql'),
      join(dir, '003_notes_content.sql')
    );
    migrate(db, dir);
    migrate(db);

    const note = db.prepare('SELECT body, content FROM notes WHERE id = ?').get(1);
    assert.equal(note.body, 'Call tomorrow');
    assert.equal(note.content, 'Call tomorrow');
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
```

The test creates an old note before migration 003, applies 003, then invokes the current migration runner. It will fail when no repair migration exists.

**Tharun (terminal excerpt):**

```text
✖ migration restores missing content in existing notes (9.1212ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
+ actual - expected
+ null
- 'Call tomorrow'
actual: null,
expected: 'Call tomorrow'
```

### Repair older records

**ChatGPT:** Add server/migrations/004_backfill_notes_content.sql, without editing the previous migrations:

```sql
-- Restore missing note content without overwriting existing content.
UPDATE notes
SET content = body
WHERE content IS NULL;
```

This repairs missing note text while preserving existing valid content and all lead records.

**Tharun (terminal excerpt):**

```text
✔ migration restores missing content in existing notes (16.1692ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

### Seed data regression and fix

**ChatGPT:** Fresh database seeding applies migrations before inserting notes. Even after migration 004 has run, the old seed script will still create missing content. Test the actual seed command using a temporary DB_PATH.

Add this import and test to test/migrations.test.js:

```javascript
import { execFileSync } from 'node:child_process';

test('seeded notes contain both body and content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-seed-'));
  const dbPath = join(dir, 'seed.db');

  try {
    execFileSync(process.execPath, ['server/seed.js'], {
      env: { ...process.env, DB_PATH: dbPath },
    });
    const db = openDb(dbPath);
    try {
      const { total } = db.prepare('SELECT COUNT(*) AS total FROM notes').get();
      const { count } = db.prepare(
        'SELECT COUNT(*) AS count FROM notes WHERE content IS NULL OR content != body'
      ).get();
      assert.ok(total > 0);
      assert.equal(count, 0);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
```

execFileSync launches the existing seed script using the current Node executable. Environment variable DB_PATH redirects it to the temporary database. The test checks that notes were actually inserted and no seeded note has missing or mismatched content.

**Tharun (terminal excerpt):**

```text
✔ migration restores missing content in existing notes (17.3117ms)
✖ seeded notes contain both body and content (810.7057ms)
ℹ tests 2
ℹ pass 1
ℹ fail 1
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
399 !== 0
actual: 399,
expected: 0
```

**ChatGPT:** The seed problem is now reproduced. Change the prepared statement and supply the note text to both columns:

```javascript
const insertNote = db.prepare(
  'INSERT INTO notes (lead_id, author_id, body, content, created_at) VALUES (?, ?, ?, ?, ?)'
);

// Inside the existing loop:
for (let n = 0; n < i % 3; n++) {
  const text = `Follow-up ${n + 1}: called, waiting on a reply.`;
  insertNote.run(
    lastInsertRowid,
    team === 'sales' ? 2 : 3,
    text,
    text,
    created
  );
}
```

The note text is passed twice because body and content are separate columns. The API note creation already writes both columns.

**Tharun (terminal excerpt):**

```text
✔ migration restores missing content in existing notes (8.462ms)
✔ seeded notes contain both body and content (906.5465ms)
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

### Data preservation test

**ChatGPT:** A corrective migration must not overwrite existing valid content. Add another test:

```javascript
test('backfill preserves existing valid note content', () => {
  const db = openDb(':memory:');
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-preserve-'));

  try {
    for (const file of ['001_init.sql', '002_notes.sql', '003_notes_content.sql']) {
      copyFileSync(join('server', 'migrations', file), join(dir, file));
    }
    migrate(db, dir);
    db.prepare(
      'INSERT INTO users (id, name, email, role, team) VALUES (?, ?, ?, ?, ?)'
    ).run(1, 'Test User', 'user@test.example', 'admin', 'sales');
    db.prepare(
      'INSERT INTO leads (id, name, email, message) VALUES (?, ?, ?, ?)'
    ).run(101, 'Test Lead', 'lead@test.example', 'Hi');
    db.prepare(
      'INSERT INTO notes (id, lead_id, author_id, body, content) VALUES (?, ?, ?, ?, ?)'
    ).run(1, 101, 1, 'Old message', 'Updated message');

    migrate(db);
    const note = db.prepare('SELECT body, content FROM notes WHERE id = ?').get(1);
    assert.equal(note.body, 'Old message');
    assert.equal(note.content, 'Updated message');
    assert.deepEqual(migrate(db), []);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
```

The final empty array checks that applied migrations are skipped on subsequent runs.

**Tharun (terminal excerpt):**

```text
✔ migration restores missing content in existing notes (19.1444ms)
✔ seeded notes contain both body and content (912.3688ms)
✔ backfill preserves existing valid note content (8.2254ms)
ℹ tests 19
ℹ pass 19
ℹ fail 0
```

**ChatGPT:** Document the faulty NULL condition, corrective migration, separate seed fix, 399 affected seeded notes before the fix, zero afterward, and valid-content preservation. No production database has been accessed or changed.

```powershell
git add server/migrations/004_backfill_notes_content.sql server/seed.js test/migrations.test.js INCIDENTS.md
git commit -m "Restore missing note content with corrective migration and seed fix"
git push origin main
```

**Tharun (terminal excerpt):**

```text
[main 9c7e5cc] Restore missing note content with corrective migration and seed fix
 4 files changed, 183 insertions(+), 3 deletions(-)
 create mode 100644 server/migrations/004_backfill_notes_content.sql
 create mode 100644 test/migrations.test.js
To https://github.com/AmilineniTharun/lead-desk.git
   e2b9d67..9c7e5cc  main -> main
```

## 8. Incident 6 — Duplicate lead submissions and thank-you emails

### Investigation: idempotency and concurrency

**ChatGPT:** If a customer presses Send twice because the internet is slow, two overlapping HTTP requests may arrive for a single intended enquiry. Idempotency means processing the effect of the same request only once. Concurrency means multiple requests overlap. A race condition means the execution order around shared data causes an incorrect result.

The original public lead creation route sends a thank-you email before inserting the lead:

```javascript
await mailer.send({
  to: email,
  subject: 'Thanks for your enquiry',
  body: `Hi ${name.trim()}, thanks for getting in touch. Our ${leadTeam} team will reply shortly.`,
});

const result = db
  .prepare('INSERT INTO leads (name, email, phone, message, team, submission_id) VALUES (?, ?, ?, ?, ?, ?)')
  .run(name.trim(), email.trim(), phone ?? null, message.trim(), leadTeam, submission_id ?? null);
```

The schema has a submission_id column but no uniqueness constraint. We should inspect the mailer and frontend before designing the fix.

**Tharun:** Does it check whether the same data content was submitted? I observed that it creates the same submission ID.

**ChatGPT:** Identical content and identical submission ID are different concepts. One intentional form submission should use the same ID for retries. A new intentional enquiry can have the same name, email and message but a different ID. Do not deduplicate solely by content. Usually the frontend generates a UUID independently of the form content.

**ChatGPT:** Send server/lib/mailer.js and the frontend code containing submission_id.

**Tharun:**

```javascript
// In production this calls the email provider. Locally it writes to the outbox table,
// with a short delay to behave like a network call.
export function createMailer(db, { delayMs = 25 } = {}) {
  return {
    async send({ to, subject, body }) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      db.prepare('INSERT INTO outbox (to_addr, subject, body) VALUES (?, ?, ?)').run(to, subject, body);
    },
  };
}
```

**ChatGPT:** The await pauses one request while Node can process another. Each may send an email before either inserts its lead. A simple duplicate SELECT before the await is insufficient because both requests may see no existing lead. A database-level uniqueness constraint is needed.

**Tharun:** Here is the enquiry form:

```jsx
import { useState } from 'react';
import { api } from './api.js';

const empty = { name: '', email: '', phone: '', message: '', team: 'sales' };

export default function EnquiryForm() {
  const [form, setForm] = useState(empty);
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const [status, setStatus] = useState('');

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setStatus('Sending...');
    try {
      await api('/leads', { method: 'POST', body: { ...form, submission_id: submissionId } });
      setStatus('Thanks! We will be in touch.');
      setForm(empty);
      setSubmissionId(crypto.randomUUID());
    } catch (err) {
      setStatus(err.message);
    }
  }

  return (
    <section>
      <h1>Contact us</h1>
      <p className="muted">This is the form embedded on client websites.</p>
      <form className="enquiry" onSubmit={submit}>
        <input placeholder="Name" value={form.name} onChange={update('name')} />
        <input placeholder="Email" value={form.email} onChange={update('email')} />
        <input placeholder="Phone (optional)" value={form.phone} onChange={update('phone')} />
        <select value={form.team} onChange={update('team')}>
          <option value="sales">New project</option>
          <option value="accounts">Billing question</option>
        </select>
        <textarea placeholder="How can we help?" value={form.message} onChange={update('message')} />
        <button type="submit">Send</button>
      </form>
      {status && <p>{status}</p>}
    </section>
  );
}
```

**ChatGPT:** The form already retains the same submissionId until a successful response. It then clears the form and generates a new UUID. The Send button remains enabled while the request is pending. Backend handling must be safe even if multiple requests arrive with the same ID.

### Failing concurrent submission test

**ChatGPT:** Create test/idempotency.test.js:

```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

test('concurrent duplicate submissions create only one lead and email', async () => {
  const t = await startTestServer();
  try {
    const enquiry = {
      name: 'Test Customer',
      email: 'customer@test.example',
      message: 'Need a quotation',
      team: 'sales',
      submission_id: 'submission-123',
    };

    const [first, second] = await Promise.all([
      t.request('/api/leads', { method: 'POST', body: enquiry }),
      t.request('/api/leads', { method: 'POST', body: enquiry }),
    ]);

    const leads = t.db.prepare(
      'SELECT id FROM leads WHERE submission_id = ?'
    ).all(enquiry.submission_id);

    const { count } = t.db.prepare(
      'SELECT COUNT(*) AS count FROM outbox WHERE to_addr = ? AND subject = ?'
    ).get(enquiry.email, 'Thanks for your enquiry');

    assert.deepEqual(
      { leads: leads.length, emails: count },
      { leads: 1, emails: 1 }
    );
    assert.equal(first.status, 201);
    assert.ok([200, 201].includes(second.status));
    assert.equal(first.body.id, second.body.id);
  } finally {
    await t.close();
  }
});
```

Promise.all starts both requests without waiting for the first to finish. The database must contain one lead and one email, and both responses should refer to the same lead ID.

**Tharun (terminal excerpt):**

```text
PS C:\Users\user\Projects\lead-desk> node --test test/idempotency.test.js
✖ concurrent duplicate submissions create only one lead and email (67.6165ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1

AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected

  {
+   emails: 2,
+   leads: 2
-   emails: 1,
-   leads: 1
  }

actual: { leads: 2, emails: 2 },
expected: { leads: 1, emails: 1 }
```

### Migration and backend implementation

**ChatGPT:** Reserve the new submission in the database before sending an email. A unique index ensures only one request wins even across multiple application instances. Check for existing duplicate IDs first, without changing the actual database.

```powershell
node -e "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync('data/lead-desk.db',{readOnly:true}); console.table(db.prepare('SELECT submission_id, COUNT(*) AS count FROM leads WHERE submission_id IS NOT NULL GROUP BY submission_id HAVING COUNT(*) > 1').all()); db.close();"
```

WHERE excludes NULL IDs, GROUP BY groups matching IDs, and HAVING returns only groups whose count is greater than one.

**Tharun (terminal excerpt):**

```text
┌─────────┐
│ (index) │
├─────────┤
└─────────┘
```

**ChatGPT:** No duplicate non-null IDs were found in the local database. That does not establish the production state. To preserve historical lead records rather than deleting them, retain the submission ID on the lowest-ID record and clear it on subsequent historical duplicates before adding the partial unique index. This metadata change is a design decision requiring production review.

Create server/migrations/005_unique_submission_id.sql:

```sql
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
```

The index enforces unique non-null submission IDs while preserving the existing optional-submission-ID behavior. Existing lead records and their notes are not deleted.

Replace the public POST /api/leads endpoint only:

```javascript
app.post('/api/leads', async (req, res) => {
  const { name, email, phone, message, team, submission_id } = req.body ?? {};
  if (!name?.trim() || !email?.includes('@') || !message?.trim()) {
    return res.status(400).json({
      error: 'Name, a valid email and a message are required',
    });
  }

  const leadTeam = TEAMS.includes(team) ? team : 'sales';
  const result = db.prepare(`
    INSERT INTO leads
      (name, email, phone, message, team, submission_id)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(submission_id)
    WHERE submission_id IS NOT NULL
    DO NOTHING
  `).run(
    name.trim(),
    email.trim(),
    phone ?? null,
    message.trim(),
    leadTeam,
    submission_id ?? null
  );

  if (result.changes === 0) {
    const existing = db.prepare(
      'SELECT id FROM leads WHERE submission_id = ?'
    ).get(submission_id);
    return res.status(200).json({ id: existing.id });
  }

  await mailer.send({
    to: email,
    subject: 'Thanks for your enquiry',
    body: `Hi ${name.trim()}, thanks for getting in touch. Our ${leadTeam} team will reply shortly.`,
  });

  res.status(201).json({ id: Number(result.lastInsertRowid) });
});
```

ON CONFLICT DO NOTHING atomically avoids inserting a duplicate. result.changes is 1 for a new record and 0 when the conflicting insertion was skipped. A duplicate returns the existing ID and never reaches the email code. The new insertion occurs before the await.

This does not guarantee exactly-once external email delivery if the service fails after inserting the lead. An external provider failure or a process crash would require additional recovery mechanisms. Test the concurrent case first.

### Implementation mistake and correction

**Tharun (terminal excerpt):**

```text
✖ concurrent duplicate submissions create only one lead and email (85.7982ms)
Error: UNIQUE constraint failed: leads.submission_id
    at file:///C:/Users/user/Projects/lead-desk/server/app.js:48:8 {
  code: 'ERR_SQLITE_ERROR',
  errcode: 2067,
  errstr: 'constraint failed'
}
ℹ tests 1
ℹ pass 0
ℹ fail 1

actual: { leads: 1, emails: 2 },
expected: { leads: 1, emails: 1 }
```

**ChatGPT:** The database constraint now prevents duplicate lead rows, but two emails are still being sent. The output suggests that the old route may still be active or that the new ON CONFLICT code was not saved in the intended endpoint. Show the current app.js.

```powershell
Get-Content server/app.js
```

**Tharun:** [Pasted the full current server/app.js.] The file had both the original POST /api/leads, which sent emails before insertion, and another POST /api/leads using the new ON CONFLICT implementation later in the file. The original POST /api/leads/:id/notes route was absent.

**ChatGPT:** The exact issue is an accidental endpoint replacement. Express handles matching routes in registration order. The first, old route handles the request and returns a response, so the second route cannot handle the same request. The corrected route was placed where the previously secured notes route belonged.

Remove the original public enquiry route, move the corrected public enquiry route to its place, and restore the notes route with the authorization scope:

```javascript
app.post('/api/leads/:id/notes', requireUser, (req, res) => {
  const text = req.body?.text?.trim();
  if (!text) {
    return res.status(400).json({ error: 'Note text is required' });
  }
  const scope = leadScope(req.user);
  const lead = db.prepare(
    `SELECT leads.id FROM leads WHERE leads.id = ? AND (${scope.where})`
  ).get(Number(req.params.id), ...scope.params);
  if (!lead) {
    return res.status(404).json({ error: 'Lead not found' });
  }
  const result = db.prepare(
    'INSERT INTO notes (lead_id, author_id, body, content) VALUES (?, ?, ?, ?)'
  ).run(lead.id, req.user.id, text, text);
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});
```

Expected route structure: GET /api/health, GET /api/users, POST /api/leads, GET /api/stats, GET /api/leads, GET /api/leads/:id, POST /api/leads/:id/notes, POST /api/internal/digest. There should be exactly one public POST /api/leads route.

Run the idempotency test and the full suite so previous access control fixes are also checked.

**Tharun (terminal excerpt):**

```text
✔ concurrent duplicate submissions create only one lead and email (56.9744ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0

npm.cmd test
ℹ tests 20
ℹ pass 20
ℹ fail 0
```

### Retry and identical-content tests

**ChatGPT:** Verify sequential retries and intentional new submissions with identical contents. Add these tests to test/idempotency.test.js:

```javascript
test('sequential retries return the existing lead', async () => {
  const t = await startTestServer();
  try {
    const enquiry = {
      name: 'Test Customer',
      email: 'customer@test.example',
      message: 'Need a quotation',
      submission_id: 'retry-123',
    };
    const first = await t.request('/api/leads', { method: 'POST', body: enquiry });
    const second = await t.request('/api/leads', { method: 'POST', body: enquiry });
    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(first.body.id, second.body.id);

    const leads = t.db.prepare('SELECT COUNT(*) AS count FROM leads').get();
    const emails = t.db.prepare('SELECT COUNT(*) AS count FROM outbox').get();
    assert.equal(leads.count, 1);
    assert.equal(emails.count, 1);
  } finally {
    await t.close();
  }
});

test('different submission IDs allow identical enquiry content', async () => {
  const t = await startTestServer();
  try {
    const enquiry = {
      name: 'Test Customer',
      email: 'customer@test.example',
      message: 'Need a quotation',
    };
    const first = await t.request('/api/leads', {
      method: 'POST',
      body: { ...enquiry, submission_id: 'submission-001' },
    });
    const second = await t.request('/api/leads', {
      method: 'POST',
      body: { ...enquiry, submission_id: 'submission-002' },
    });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.notEqual(first.body.id, second.body.id);

    const leads = t.db.prepare('SELECT COUNT(*) AS count FROM leads').get();
    const emails = t.db.prepare('SELECT COUNT(*) AS count FROM outbox').get();
    assert.equal(leads.count, 2);
    assert.equal(emails.count, 2);
  } finally {
    await t.close();
  }
});
```

This confirms that idempotency applies to the same submission, not to the same text.

**Tharun (terminal excerpt):**

```text
✔ concurrent duplicate submissions create only one lead and email (57.5449ms)
✔ sequential retries return the existing lead (24.449ms)
✔ different submission IDs allow identical enquiry content (43.4948ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

### Frontend protection

**ChatGPT:** Backend protection remains essential, but disabling the button avoids unnecessary requests and improves the user experience. Update web/src/EnquiryForm.jsx:

```jsx
import { useState, useRef } from 'react';

// Additional component state:
const [isSubmitting, setIsSubmitting] = useState(false);
const submittingRef = useRef(false);
```

useRef immediately guards against repeated calls while the React state controls the disabled button. Replace the submit function:

```jsx
async function submit(e) {
  e.preventDefault();
  if (submittingRef.current) return;

  submittingRef.current = true;
  setIsSubmitting(true);
  setStatus('Sending...');

  try {
    await api('/leads', {
      method: 'POST',
      body: { ...form, submission_id: submissionId },
    });
    setStatus('Thanks! We will be in touch.');
    setForm(empty);
    setSubmissionId(crypto.randomUUID());
  } catch (err) {
    setStatus(err.message);
  } finally {
    submittingRef.current = false;
    setIsSubmitting(false);
  }
}
```

Replace the button:

```jsx
<button type="submit" disabled={isSubmitting}>
  {isSubmitting ? 'Sending...' : 'Send'}
</button>
```

The finally block re-enables the form after success or failure. The original submission ID is preserved on a failed request, supporting a retry.

Run all tests and the frontend production build.

**Tharun (terminal excerpts):**

```text
ℹ tests 22
ℹ pass 22
ℹ fail 0
```

```text
PS C:\Users\user\Projects\lead-desk> npm.cmd run build

> lead-desk@1.4.0 build
> vite build

vite v7.3.8 building client environment for production...
✓ 34 modules transformed.

(!) outDir C:\Users\user\Projects\lead-desk\dist is not inside project root and will not be emptied.
Use --emptyOutDir to override.

../dist/index.html                   0.41 kB │ gzip:  0.27 kB
../dist/assets/index-D4rhnZkk.css    1.26 kB │ gzip:  0.57 kB
../dist/assets/index-DLpEf_Vv.js   228.12 kB │ gzip: 71.25 kB
✓ built in 706ms
```

**ChatGPT:** This is a build warning, not a build failure. Vite does not automatically empty an output directory outside the configured project root. The build succeeded. No Vite configuration change is necessary for this fix.

### Historical duplicate migration and concurrency test reliability

**ChatGPT:** Test the migration against historical duplicate lead IDs on a simulated existing database. Add this test to test/migrations.test.js:

```javascript
test('submission migration preserves historical duplicate leads', () => {
  const db = openDb(':memory:');
  const dir = mkdtempSync(join(tmpdir(), 'submission-migration-'));

  try {
    const files = [
      '001_init.sql',
      '002_notes.sql',
      '003_notes_content.sql',
      '004_backfill_notes_content.sql',
    ];
    for (const file of files) {
      copyFileSync(join('server', 'migrations', file), join(dir, file));
    }
    migrate(db, dir);

    const insert = db.prepare(`
      INSERT INTO leads (id, name, email, message, submission_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    insert.run(101, 'Customer', 'customer@test.example',
      'Need quotation', 'duplicate-123');
    insert.run(102, 'Customer', 'customer@test.example',
      'Need quotation', 'duplicate-123');

    migrate(db);

    const leads = db.prepare(`
      SELECT id, submission_id
      FROM leads
      ORDER BY id
    `).all();
    assert.equal(leads.length, 2);
    assert.equal(leads[0].submission_id, 'duplicate-123');
    assert.equal(leads[1].submission_id, null);
    assert.throws(() => {
      insert.run(103, 'Customer', 'customer@test.example',
        'Need quotation', 'duplicate-123');
    }, /UNIQUE constraint failed/);
    assert.deepEqual(migrate(db), []);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
```

This verifies both historical lead rows survive, only the canonical record retains its submission ID, new duplicates are rejected, and migrations are skipped upon re-execution. Clearing the second historical ID changes metadata and must be documented.

There is also a reliability issue in the first concurrency test. The first promise listed may not actually win the insertion race. Replace the two individual status assertions:

```javascript
assert.equal(first.status, 201);
assert.ok([200, 201].includes(second.status));
```

with an order-independent assertion:

```javascript
assert.deepEqual(
  [first.status, second.status].sort((a, b) => a - b),
  [200, 201]
);
```

Keep the lead-count, email-count and identical-response-ID assertions unchanged.

**Tharun (terminal output):**

```text
PS C:\Users\user\Projects\lead-desk> node --test test/migrations.test.js
✔ migration restores missing content in existing notes (21.7171ms)
✔ seeded notes contain both body and content (812.8262ms)
✔ backfill preserves existing valid note content (7.3207ms)
✔ submission migration preserves historical duplicate leads (9.5195ms)
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 919.1401
PS C:\Users\user\Projects\lead-desk> npm.cmd test

> lead-desk@1.4.0 test
> node --test test/

✔ sales manager can only list sales leads (68.9015ms)
✔ sales manager cannot view accounts lead details (18.6136ms)
✔ sales manager cannot add notes to accounts leads (84.2581ms)
✔ sales manager can view and add notes to sales leads (79.3826ms)
✔ admin can access leads from both teams (21.454ms)
✔ member can only list own and unassigned team leads (17.3071ms)
✔ digest uses IST day boundaries (1.1547ms)
✔ digest includes all leads from the previous IST day (107.408ms)
✔ concurrent duplicate submissions create only one lead and email (182.2466ms)
✔ sequential retries return the existing lead (56.5121ms)
✔ different submission IDs allow identical enquiry content (45.5701ms)
✔ health check responds (78.0185ms)
✔ enquiry form creates a lead and sends a thank-you email (130.0934ms)
✔ enquiry form rejects a missing email (15.5726ms)
✔ admin can list leads (34.2541ms)
✔ migration restores missing content in existing notes (13.6543ms)
✔ seeded notes contain both body and content (1051.21ms)
✔ backfill preserves existing valid note content (8.0148ms)
✔ submission migration preserves historical duplicate leads (9.6841ms)
✔ leads list avoids N+1 database queries (73.0431ms)
✔ leads list preserves owner names and notes counts (122.1753ms)
✔ stats counts existing leads from the current IST day (132.4253ms)
✔ stats resets at IST midnight without a new enquiry (64.0678ms)
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1247.7714
PS C:\Users\user\Projects\lead-desk>
```

### Documentation and final coding commit

**ChatGPT:** All six incidents now have passing regression tests. Update INCIDENTS.md with the following verified facts:

- Two overlapping requests originally created two leads and two thank-you emails.
- The frontend reused a submission ID while pending but allowed repeated clicks.
- The backend lacked database uniqueness and sent email before inserting the lead.
- Migration 005 adds unique non-null submission IDs after clearing duplicate metadata on non-canonical historical records.
- Atomic conflict handling returns the existing lead ID without sending another email.
- The frontend stops repeated clicks and reuses the ID on retries.
- The regression tests cover concurrent requests, sequential retries, intentionally separate submissions with identical content, and historical duplicates.
- All 23 automated tests passed and the production frontend build succeeded.

Known limitations: a crash or provider failure after database insertion can still prevent a thank-you email from being delivered. Exactly-once delivery across external failures would need mechanisms such as a transactional outbox and provider-level idempotency. Historical duplicate metadata policy requires production review. Browser-level double-click behavior and production email delivery were not independently tested.

Review the changes and commit.

```powershell
git status --short
git --no-pager diff --stat
git --no-pager diff --check
git add INCIDENTS.md server/app.js server/migrations/005_unique_submission_id.sql test/idempotency.test.js test/migrations.test.js web/src/EnquiryForm.jsx
git commit -m "Prevent duplicate lead submissions and thank-you emails"
git push origin HEAD
```

**Tharun (terminal output):**

```text
PS C:\Users\user\Projects\lead-desk> git status --short
 M INCIDENTS.md
 M server/app.js
 M test/migrations.test.js
 M web/src/EnquiryForm.jsx
?? server/migrations/005_unique_submission_id.sql
?? test/idempotency.test.js
PS C:\Users\user\Projects\lead-desk> git --no-pager diff --stat
 INCIDENTS.md            | 44 +++++++++++++++++++++++++++++++++++++-
 server/app.js           | 40 +++++++++++++++++++++++++++-------
 test/migrations.test.js | 57 +++++++++++++++++++++++++++++++++++++++++++++++++
 web/src/EnquiryForm.jsx | 24 ++++++++++++++++++---
 4 files changed, 153 insertions(+), 12 deletions(-)
PS C:\Users\user\Projects\lead-desk> git --no-pager diff --check
PS C:\Users\user\Projects\lead-desk> git add INCIDENTS.md server/app.js server/migrations/005_unique_submission_id.sql test/idempotency.test.js test/migrations.test.js web/src/EnquiryForm.jsx
PS C:\Users\user\Projects\lead-desk> git commit -m "Prevent duplicate lead submissions and thank-you emails"
[main 73a3f20] Prevent duplicate lead submissions and thank-you emails
 6 files changed, 303 insertions(+), 12 deletions(-)
 create mode 100644 server/migrations/005_unique_submission_id.sql
 create mode 100644 test/idempotency.test.js
PS C:\Users\user\Projects\lead-desk> git push origin HEAD
Enumerating objects: 23, done.
Counting objects: 100% (23/23), done.
Delta compression using up to 8 threads
Compressing objects: 100% (13/13), done.
Writing objects: 100% (13/13), 4.10 KiB | 1.37 MiB/s, done.
Total 13 (delta 9), reused 0 (delta 0), pack-reused 0 (from 0)
remote: Resolving deltas: 100% (9/9), completed with 6 local objects.
To https://github.com/AmilineniTharun/lead-desk.git
   9c7e5cc..73a3f20  HEAD -> main
PS C:\Users\user\Projects\lead-desk>
```

## 9. Completion check and AI disclosure

**ChatGPT:** The six implementation commits have each been pushed successfully.

| Incident | Commit | Test evidence |
|---|---|---|
| Daily digest timezone | d760e06 | Expected boundary failed before fix, then passed; API boundary coverage |
| Daily lead counter | 865629d | 0 instead of 2 before fix; midnight rollover |
| Slow leads list | 661e4b7 | 42 against expected 2 before fix; preserved owner names and note counts |
| Team access control | e2b9d67 | Three unauthorized operations reproduced and blocked; legitimate permissions verified |
| Empty lead notes | 9c7e5cc | NULL note content and 399 bad seed notes reproduced; backfill and seed tests passed |
| Duplicate submissions | 73a3f20 | Two leads and two emails before fix; one lead and one email afterward; migration and retry tests |

The final local result is 23 passing automated tests, zero failures, and a successful frontend production build.

The changes and tests were suggested and explained during this AI conversation. Tharun applied the changes, ran commands and tests on his laptop, shared the terminal outputs, corrected implementation mistakes, and committed and pushed his work. AI assistance included explanations, investigation guidance, code and test suggestions, incident documentation drafts and Git commands. These facts do not establish independent production testing or a complete security audit.

**End of assignment-related transcript.**

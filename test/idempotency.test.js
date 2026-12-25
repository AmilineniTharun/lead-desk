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
      t.request('/api/leads', {
        method: 'POST',
        body: enquiry,
      }),
      t.request('/api/leads', {
        method: 'POST',
        body: enquiry,
      }),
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

    assert.deepEqual(
        [first.status, second.status].sort((a, b) => a - b),
        [200, 201]
    );
    assert.equal(first.body.id, second.body.id);
  } finally {
    await t.close();
  }
});

test('sequential retries return the existing lead', async () => {
  const t = await startTestServer();

  try {
    const enquiry = {
      name: 'Test Customer',
      email: 'customer@test.example',
      message: 'Need a quotation',
      submission_id: 'retry-123',
    };

    const first = await t.request('/api/leads', {
      method: 'POST',
      body: enquiry,
    });

    const second = await t.request('/api/leads', {
      method: 'POST',
      body: enquiry,
    });

    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(first.body.id, second.body.id);

    const leads = t.db.prepare(
      'SELECT COUNT(*) AS count FROM leads'
    ).get();

    const emails = t.db.prepare(
      'SELECT COUNT(*) AS count FROM outbox'
    ).get();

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
      body: {
        ...enquiry,
        submission_id: 'submission-001',
      },
    });

    const second = await t.request('/api/leads', {
      method: 'POST',
      body: {
        ...enquiry,
        submission_id: 'submission-002',
      },
    });

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.notEqual(first.body.id, second.body.id);

    const leads = t.db.prepare(
      'SELECT COUNT(*) AS count FROM leads'
    ).get();

    const emails = t.db.prepare(
      'SELECT COUNT(*) AS count FROM outbox'
    ).get();

    assert.equal(leads.count, 2);
    assert.equal(emails.count, 2);
  } finally {
    await t.close();
  }
});
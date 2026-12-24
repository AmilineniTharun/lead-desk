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

    insert.run('Lead One', 'one@test.example', 'Hi',
      '2026-12-23T18:30:00.000Z');

    insert.run('Lead Two', 'two@test.example', 'Hi',
      '2026-12-24T03:00:00.000Z');

    insert.run('Yesterday Lead', 'old@test.example', 'Hi',
      '2026-12-23T18:29:59.999Z');

    const res = await t.request('/api/stats');

    assert.equal(res.status, 200);
    assert.equal(res.body.leadsToday, 2);
  } finally {
    await t.close();
  }
});

test('stats resets at IST midnight without a new enquiry', async () => {
  let now = new Date('2026-12-24T23:59:00+05:30');

  const t = await startTestServer({
    clock: () => now,
  });

  try {
    t.db.prepare(
      'INSERT INTO leads (name, email, message, created_at) VALUES (?, ?, ?, ?)'
    ).run('Test Lead', 'test@example.com', 'Hi',
      '2026-12-24T18:00:00.000Z');

    const before = await t.request('/api/stats');
    assert.equal(before.body.leadsToday, 1);

    now = new Date('2026-12-25T00:00:00+05:30');

    const after = await t.request('/api/stats');
    assert.equal(after.body.leadsToday, 0);
  } finally {
    await t.close();
  }
});
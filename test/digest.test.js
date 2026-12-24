import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digestWindow } from '../server/lib/digest.js';
import { startTestServer } from './helpers.js';
process.env.TZ = 'UTC';

test('digest uses IST day boundaries', () => {
  const now = new Date('2026-12-24T09:00:00+05:30');

  const { ymd, start, end } = digestWindow(now);

  assert.equal(ymd, '2026-12-23');
  assert.equal(start.toISOString(), '2026-12-22T18:30:00.000Z');
  assert.equal(end.toISOString(), '2026-12-23T18:29:59.999Z');
});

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

    const res = await t.request('/api/internal/digest', {
      method: 'POST',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.count, 2);
    assert.deepEqual(
      res.body.leads.map(lead => lead.name),
      ['Early Lead', 'Late Lead']
    );
  } finally {
    await t.close();
  }
});
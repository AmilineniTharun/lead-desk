import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

async function setup() {
  const t = await startTestServer();

  addUser(t.db, {
    id: 1,
    role: 'manager',
    team: 'sales',
  });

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
    const res = await t.request('/api/leads', {
      userId: 1,
    });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map(lead => lead.id), [101]);
  } finally {
    await t.close();
  }
});

test('sales manager cannot view accounts lead details', async () => {
  const t = await setup();

  try {
    const res = await t.request('/api/leads/102', {
      userId: 1,
    });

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

test('sales manager can view and add notes to sales leads', async () => {
  const t = await setup();

  try {
    const details = await t.request('/api/leads/101', {
      userId: 1,
    });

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
    addUser(t.db, {
      id: 2,
      role: 'admin',
      team: 'sales',
    });

    const res = await t.request('/api/leads', {
      userId: 2,
    });

    assert.equal(res.status, 200);

    assert.deepEqual(
      res.body.map(lead => lead.id).sort((a, b) => a - b),
      [101, 102]
    );
  } finally {
    await t.close();
  }
});

test('member can only list own and unassigned team leads', async () => {
  const t = await setup();

  try {
    addUser(t.db, {
      id: 2,
      role: 'member',
      team: 'sales',
    });

    t.db.prepare(
      'UPDATE leads SET owner_id = ? WHERE id = ?'
    ).run(2, 101);

    const insert = t.db.prepare(
      'INSERT INTO leads (id, name, email, message, team, owner_id) VALUES (?, ?, ?, ?, ?, ?)'
    );

    insert.run(103, 'Unassigned', 'u@test.example', 'Hi', 'sales', null);
    insert.run(104, 'Other Owner', 'o@test.example', 'Hi', 'sales', 1);

    const res = await t.request('/api/leads', {
      userId: 2,
    });

    assert.equal(res.status, 200);

    assert.deepEqual(
      res.body.map(lead => lead.id).sort((a, b) => a - b),
      [101, 103]
    );
  } finally {
    await t.close();
  }
});
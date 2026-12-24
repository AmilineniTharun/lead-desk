import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('leads list avoids N+1 database queries', async () => {
  const t = await startTestServer();

  try {
    addUser(t.db, {
      id: 1,
      role: 'admin',
      team: 'sales',
    });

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

    const res = await t.request('/api/leads', {
      userId: 1,
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.length, 20);
    assert.equal(queryCount, 2);
  } finally {
    await t.close();
  }
});

test('leads list preserves owner names and notes counts', async () => {
  const t = await startTestServer();

  try {
    addUser(t.db, {
      id: 1,
      role: 'admin',
      team: 'sales',
    });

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

    const res = await t.request('/api/leads', {
      userId: 1,
    });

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
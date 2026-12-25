import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../server/db.js';
import { execFileSync } from 'node:child_process';

test('migration restores missing content in existing notes', () => {
  const db = openDb(':memory:');
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-'));

  try {
    // Apply only the original database migrations.
    for (const file of ['001_init.sql', '002_notes.sql']) {
      copyFileSync(
        join('server', 'migrations', file),
        join(dir, file)
      );
    }

    migrate(db, dir);

    // Create existing user and lead.
    db.prepare(
      'INSERT INTO users (id, name, email, role, team) VALUES (?, ?, ?, ?, ?)'
    ).run(1, 'Test User', 'user@test.example', 'admin', 'sales');

    db.prepare(
      'INSERT INTO leads (id, name, email, message) VALUES (?, ?, ?, ?)'
    ).run(101, 'Test Lead', 'lead@test.example', 'Hi');

    // Create a note using the old database structure.
    db.prepare(
      'INSERT INTO notes (id, lead_id, author_id, body) VALUES (?, ?, ?, ?)'
    ).run(1, 101, 1, 'Call tomorrow');

    // Simulate a database that already applied migration 003.
    copyFileSync(
      join('server', 'migrations', '003_notes_content.sql'),
      join(dir, '003_notes_content.sql')
    );

    migrate(db, dir);

    // Run any remaining migrations.
    migrate(db);

    const note = db.prepare(
      'SELECT body, content FROM notes WHERE id = ?'
    ).get(1);

    assert.equal(note.body, 'Call tomorrow');
    assert.equal(note.content, 'Call tomorrow');
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('seeded notes contain both body and content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-seed-'));
  const dbPath = join(dir, 'seed.db');

  try {
    execFileSync(process.execPath, ['server/seed.js'], {
      env: { ...process.env, DB_PATH: dbPath },
    });

    const db = openDb(dbPath);

    try {
      const { total } = db.prepare(
        'SELECT COUNT(*) AS total FROM notes'
      ).get();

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

test('backfill preserves existing valid note content', () => {
  const db = openDb(':memory:');
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-preserve-'));

  try {
    for (const file of [
      '001_init.sql',
      '002_notes.sql',
      '003_notes_content.sql',
    ]) {
      copyFileSync(
        join('server', 'migrations', file),
        join(dir, file)
      );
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

    const note = db.prepare(
      'SELECT body, content FROM notes WHERE id = ?'
    ).get(1);

    assert.equal(note.body, 'Old message');
    assert.equal(note.content, 'Updated message');

    // Applied migrations should not run again.
    assert.deepEqual(migrate(db), []);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
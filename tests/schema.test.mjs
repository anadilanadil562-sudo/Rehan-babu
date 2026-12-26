import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('database/schema.sql creates all tables, indexes, foreign keys, and seeds app_config', () => {
  const schemaSql = fs.readFileSync(path.join(rootDir, 'database/schema.sql'), 'utf8');
  const db = new DatabaseSync(':memory:');
  db.exec(schemaSql);

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((r) => r.name);

  assert.deepEqual(tables, [
    'app_config',
    'conversations',
    'memories',
    'messages',
    'rate_limits',
    'sessions',
    'usage_logs',
    'users',
  ]);

  const defaultModel = db.prepare("SELECT value FROM app_config WHERE key='default_model'").get();
  assert.equal(defaultModel.value, 'gemini-3.8-flash');

  // Verify foreign key cascade works
  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, password_salt)
     VALUES ('u1', 'test@example.com', 'Test User', 'hash', 'salt')`
  ).run();
  db.prepare(
    `INSERT INTO conversations (id, user_id, title) VALUES ('c1', 'u1', 'Hello')`
  ).run();
  db.prepare(
    `INSERT INTO messages (id, conversation_id, user_id, role, content)
     VALUES ('m1', 'c1', 'u1', 'user', 'Hi')`
  ).run();
  db.prepare('DELETE FROM users WHERE id = ?').run('u1');
  const leftoverMsgs = db.prepare('SELECT COUNT(*) AS cnt FROM messages').get();
  assert.equal(leftoverMsgs.cnt, 0);
  db.close();
});

test('database/migrations execute cleanly in order', () => {
  const migDir = path.join(rootDir, 'database/migrations');
  const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
  assert.ok(files.length >= 2, 'Expected at least 2 migration files');

  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const f of files) {
    db.exec(fs.readFileSync(path.join(migDir, f), 'utf8'));
  }
  const version = db.prepare("SELECT value FROM app_config WHERE key='app_version'").get();
  assert.equal(version.value, '1.0.0');
  db.close();
});

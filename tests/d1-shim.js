// Imitação mínima do D1 sobre node:sqlite, só para os testes.
import { DatabaseSync } from 'node:sqlite';

class Stmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { const s = new Stmt(this.db, this.sql); s.args = args; return s; }
  _exec() {
    const st = this.db.prepare(this.sql);
    return /^\s*(SELECT|PRAGMA)/i.test(this.sql) ? st.all(...this.args) : (st.run(...this.args), []);
  }
  async first() { return this._exec()[0] ?? null; }
  async all() { return { results: this._exec() }; }
  async run() { this._exec(); return { success: true }; }
}

export function createD1() {
  const db = new DatabaseSync(':memory:');
  return {
    prepare: (sql) => new Stmt(db, sql),
    async batch(stmts) {
      db.exec('BEGIN');
      try { const out = stmts.map(s => ({ results: s._exec() })); db.exec('COMMIT'); return out; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}

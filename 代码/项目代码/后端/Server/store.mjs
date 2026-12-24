import { DatabaseSync, backup } from 'node:sqlite'
import { readFileSync, readdirSync, openSync, closeSync } from 'node:fs'
import { join, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

const directory = fileURLToPath(new URL('../../../../部署/Cloudflare/', import.meta.url))

// Only the subset of D1 used by the application is exposed to the domain layer.
class Statement {
  constructor(db, text, values = []) {
    this.db = db
    this.text = text
    this.values = values
  }
  bind(...values) { return new Statement(this.db, this.text, values) }
  first() { return this.db.prepare(this.text).get(...this.values) || null }
  all() { return {results:this.db.prepare(this.text).all(...this.values)} }
  run() { return this.db.prepare(this.text).run(...this.values) }
}

function atomic(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const output = fn()
    db.exec('COMMIT')
    return output
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function openStore(path = ':memory:') {
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
    atomic(db, () => {
      db.exec('CREATE TABLE IF NOT EXISTS jev_migrations (name TEXT PRIMARY KEY)')
      const folder = join(directory,'Migrations')
      for (const name of readdirSync(folder).filter(f => /^\d+_.+\.sql$/.test(f)).sort()) {
        if (db.prepare('SELECT 1 FROM jev_migrations WHERE name=?').get(name)) continue
        db.exec(readFileSync(join(folder,name),'utf8'))
        db.prepare('INSERT INTO jev_migrations VALUES (?)').run(name)
      }
    })
  } catch (error) {
    db.close()
    throw error
  }
  return {
    prepare: query => new Statement(db, query),
    batch: statements => atomic(db, () => statements.map(statement => statement.all())),
    backup: async target => {
      if (!isAbsolute(target)) throw new Error('Absolute path required')
      closeSync(openSync(target, 'wx', 0o600))
      return backup(db,target)
    },
    reset: () => atomic(db, () => db.exec(readFileSync(join(directory,'reset.sql'),'utf8'))),
    close: () => db.close()
  }
}

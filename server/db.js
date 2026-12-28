import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const STATUSES = ['Scheduled', 'In progress', 'Pending', 'Completed', 'Cancelled'];
export const PRIORITIES = ['Urgent', 'Normal', 'Low'];
export const SERVICES = ['HVAC', 'Plumbing', 'Electrical', 'General maintenance', 'Inspection'];
export const TECHNICIANS = ['Alex Morgan', 'Jordan Lee', 'Taylor Reed', 'Sam Rivera', 'Unassigned'];

export const dateOffset = (days = 0) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export function openDatabase(filename = process.env.DATABASE_PATH || 'data/serviceflow.sqlite') {
  if (filename !== ':memory:') {
    filename = resolve(filename);
    mkdirSync(dirname(filename), { recursive: true });
  }
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      contact TEXT NOT NULL,
      email TEXT NOT NULL,
      location TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      service TEXT NOT NULL CHECK(service IN ('HVAC','Plumbing','Electrical','General maintenance','Inspection')),
      status TEXT NOT NULL CHECK(status IN ('Scheduled','In progress','Pending','Completed','Cancelled')),
      priority TEXT NOT NULL CHECK(priority IN ('Urgent','Normal','Low')),
      technician TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
      notes TEXT NOT NULL DEFAULT '',
      completed_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_client ON orders(client_id);
    CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(scheduled_date);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  if (!db.prepare("SELECT value FROM settings WHERE key = 'seeded'").get()) seed(db);
  return db;
}

function seed(db) {
  const clients = [
    ['Harbor House', 'Mia Chen', 'mia@example.com', '18 Harbor Avenue'],
    ['Northstar Offices', 'Noah Brooks', 'noah@example.com', '240 Market Street'],
    ['Elm & Oak Café', 'Avery Patel', 'avery@example.com', '6 Elm Lane'],
    ['Riverside Apartments', 'Charlie Kim', 'charlie@example.com', '82 River Road'],
    ['Juniper Studio', 'Riley Park', 'riley@example.com', '19 Juniper Court'],
    ['Westfield Dental', 'Casey Ellis', 'casey@example.com', '51 Westfield Way'],
    ['Pinecrest Community', 'Morgan Hall', 'morgan@example.com', '7 Pinecrest Drive']
  ];
  db.exec('BEGIN');
  try {
    const addClient = db.prepare('INSERT INTO clients (name,contact,email,location) VALUES (?,?,?,?)');
    for (const c of clients) addClient.run(...c);
    const rows = [
      ['Air conditioning repair', 1,'HVAC','In progress','Urgent','Alex Morgan',0,420,'Unit is not cooling. Inspect condenser and airflow.',null],
      ['Kitchen sink leak', 3,'Plumbing','Pending','Urgent','Jordan Lee',0,185,'Waiting for confirmation from the café manager.',null],
      ['Replace panel breaker', 2,'Electrical','Scheduled','Normal','Taylor Reed',1,290,'Verify breaker rating before replacement.',null],
      ['Quarterly safety inspection', 4,'Inspection','Scheduled','Normal','Sam Rivera',1,360,'Check common areas and emergency exits.',null],
      ['Door closer adjustment', 5,'General maintenance','Completed','Low','Jordan Lee',-1,95,'Door now closes smoothly.',-1],
      ['Filter replacement', 6,'HVAC','Completed','Normal','Alex Morgan',-2,150,'Replaced two filters and cleaned vents.',-2],
      ['Water heater service', 7,'Plumbing','In progress','Normal','Jordan Lee',-1,330,'Check pressure relief valve.',null],
      ['Exterior lighting upgrade', 1,'Electrical','Scheduled','Normal','Taylor Reed',3,580,'Confirm mounting height with client.',null],
      ['Lobby paint touch-up', 2,'General maintenance','Completed','Low','Sam Rivera',-4,220,'Completed and signed off.',-4],
      ['Emergency drain clearing', 4,'Plumbing','Completed','Urgent','Jordan Lee',-5,275,'Cleared blocked drain.',-5],
      ['Thermostat calibration', 5,'HVAC','Completed','Normal','Alex Morgan',-3,140,'Calibrated and verified temperature.',-3],
      ['Preventative maintenance', 7,'General maintenance','Completed','Normal','Sam Rivera',0,480,'Checklist complete.',0]
    ];
    const add = db.prepare('INSERT INTO orders (title,client_id,service,status,priority,technician,scheduled_date,amount_cents,notes,completed_date) VALUES (?,?,?,?,?,?,?,?,?,?)');
    for (const [title,client,service,status,priority,tech,days,amount,notes,completed] of rows) {
      add.run(title,client,service,status,priority,tech,dateOffset(days),amount*100,notes,completed === null ? null : dateOffset(completed));
    }
    db.prepare("INSERT INTO settings (key,value) VALUES ('seeded','1')").run();
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'epi_one.db');
export const db = new DatabaseSync(DB_PATH);

export function initDatabase() {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS sap_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      service_layer_url TEXT NOT NULL,
      company_db TEXT NOT NULL,
      service_user TEXT NOT NULL,
      encrypted_password TEXT NOT NULL,
      warehouse_code TEXT NOT NULL,
      items_group_code TEXT NOT NULL,
      ignore_ssl INTEGER NOT NULL DEFAULT 1,
      simulator_mode INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      sap_employee_id INTEGER NOT NULL,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT NOT NULL,
      unit TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      email TEXT,
      phone TEXT,
      admission_date TEXT
    );

    CREATE TABLE IF NOT EXISTS epi_items (
      id TEXT PRIMARY KEY,
      sap_item_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      ca_number TEXT NOT NULL,
      ca_expiry TEXT NOT NULL,
      lifespan_days INTEGER NOT NULL DEFAULT 180,
      stock_local INTEGER NOT NULL DEFAULT 0,
      stock_sap INTEGER NOT NULL DEFAULT 0,
      min_stock INTEGER NOT NULL DEFAULT 10,
      unit_measure TEXT NOT NULL DEFAULT 'UN',
      reusable INTEGER NOT NULL DEFAULT 0,
      barcode TEXT
    );

    CREATE TABLE IF NOT EXISTS kits (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      description TEXT,
      items_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS movements (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      employee_name TEXT NOT NULL,
      employee_code TEXT NOT NULL,
      employee_role TEXT NOT NULL,
      unit TEXT NOT NULL,
      reason TEXT NOT NULL,
      items_json TEXT NOT NULL,
      signature_data_url TEXT,
      photo_data_url TEXT,
      wo_number TEXT,
      approval_status TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
      approved_by TEXT,
      approved_at TEXT,
      integrate_sap INTEGER NOT NULL DEFAULT 1,
      sap_doc_entry INTEGER,
      sap_doc_num INTEGER,
      sap_status TEXT NOT NULL DEFAULT 'PENDING',
      sap_payload_json TEXT,
      sap_response_json TEXT,
      sap_error TEXT,
      created_at TEXT NOT NULL,
      synced_at TEXT
    );

    CREATE TABLE IF NOT EXISTS employee_possessions (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      epi_item_id TEXT NOT NULL,
      sap_item_code TEXT NOT NULL,
      item_name TEXT NOT NULL,
      ca_number TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      delivered_at TEXT NOT NULL,
      expected_return_at TEXT NOT NULL,
      movement_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id TEXT PRIMARY KEY,
      movement_id TEXT,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL,
      payload_json TEXT,
      response_json TEXT,
      status_code INTEGER,
      success INTEGER NOT NULL DEFAULT 1,
      error_message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'ALMOXARIFE',
      unit TEXT NOT NULL DEFAULT 'BASE-MACAE',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS movement_reasons (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      movement_type TEXT NOT NULL DEFAULT 'EXIT',
      requires_approval INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  // Migração segura para bancos SQLite já existentes
  const cols = db.prepare("PRAGMA table_info(movements)").all().map((c) => c.name);
  if (!cols.includes('photo_data_url')) db.exec('ALTER TABLE movements ADD COLUMN photo_data_url TEXT');
  if (!cols.includes('wo_number')) db.exec('ALTER TABLE movements ADD COLUMN wo_number TEXT');
  if (!cols.includes('approval_status')) db.exec("ALTER TABLE movements ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'NOT_REQUIRED'");
  if (!cols.includes('approved_by')) db.exec('ALTER TABLE movements ADD COLUMN approved_by TEXT');
  if (!cols.includes('approved_at')) db.exec('ALTER TABLE movements ADD COLUMN approved_at TEXT');
}

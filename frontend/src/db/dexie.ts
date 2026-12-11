import Dexie, { type Table } from 'dexie';
import type {
  AppUser,
  Employee,
  EpiItem,
  Kit,
  Movement,
  MovementReason,
  Possession,
  SapConfig,
  SyncLog,
  SyncQueueItem
} from '../types';

export class EpiOneDatabase extends Dexie {
  employees!: Table<Employee, string>;
  epiItems!: Table<EpiItem, string>;
  kits!: Table<Kit, string>;
  movements!: Table<Movement, string>;
  possessions!: Table<Possession, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  syncLogs!: Table<SyncLog, string>;
  sapConfig!: Table<SapConfig, number>;
  users!: Table<AppUser, string>;
  movementReasons!: Table<MovementReason, string>;

  constructor() {
    super('epi_one_offshore_db');
    this.version(1).stores({
      employees: 'id, code, name, role, unit, status',
      epiItems: 'id, sap_item_code, name, ca_number, ca_expiry, barcode',
      kits: 'id, name, role',
      movements: 'id, type, employee_id, sap_status, created_at',
      possessions: 'id, employee_id, epi_item_id, status, expected_return_at',
      syncQueue: 'id, created_at',
      syncLogs: 'id, movement_id, created_at, success',
      sapConfig: 'id'
    });
    this.version(2).stores({
      users: 'id, email, role, active'
    });
    this.version(3).stores({
      users: 'id, name, email, role, active'
    });
    this.version(4).stores({
      movementReasons: 'id, name, movement_type, requires_approval, active'
    });
  }
}

export const localDb = new EpiOneDatabase();

export interface Employee {
  id: string;
  sap_employee_id: number;
  code: string;
  name: string;
  role: string;
  department: string;
  unit: string;
  status: 'ACTIVE' | 'INACTIVE';
  email?: string;
  phone?: string;
  admission_date?: string;
}

export interface EpiItem {
  id: string;
  sap_item_code: string;
  name: string;
  category: string;
  ca_number: string;
  ca_expiry: string;
  lifespan_days: number;
  stock_local: number;
  stock_sap: number;
  min_stock: number;
  unit_measure: string;
  reusable: boolean;
  barcode?: string;
}

export interface KitItemRef {
  epi_item_id: string;
  sap_item_code: string;
  quantity: number;
}

export interface Kit {
  id: string;
  name: string;
  role: string;
  description?: string;
  items: KitItemRef[];
}

export interface MovementItem {
  epi_item_id: string;
  sap_item_code: string;
  name: string;
  ca_number: string;
  quantity: number;
  lifespan_days: number;
  possession_id?: string;
  return_to_stock?: boolean;
}

export type SapStatus = 'PENDING' | 'SYNCED' | 'ERROR' | 'SKIPPED' | 'AWAITING_APPROVAL' | 'CANCELLED';
export type ApprovalStatus = 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface MovementReason {
  id: string;
  name: string;
  movement_type: 'EXIT' | 'ENTRY';
  requires_approval: boolean;
  active: boolean;
  created_at: string;
}

export interface Movement {
  id: string;
  type: 'EXIT' | 'ENTRY';
  employee_id: string;
  employee_name: string;
  employee_code: string;
  employee_role: string;
  unit: string;
  reason: string;
  wo_number?: string;
  items: MovementItem[];
  signature_data_url?: string;
  photo_data_url?: string;
  approval_status?: ApprovalStatus;
  approved_by?: string | null;
  approved_at?: string | null;
  integrate_sap: boolean;
  sap_doc_entry?: number | null;
  sap_doc_num?: number | null;
  sap_status: SapStatus;
  sap_payload?: unknown;
  sap_response?: unknown;
  sap_error?: string | null;
  created_at: string;
  synced_at?: string | null;
}

export interface Possession {
  id: string;
  employee_id: string;
  epi_item_id: string;
  sap_item_code: string;
  item_name: string;
  ca_number: string;
  quantity: number;
  delivered_at: string;
  expected_return_at: string;
  movement_id: string;
  status: 'ACTIVE' | 'RETURNED';
}

export interface SyncQueueItem {
  id: string; // matches movement.id
  movement: Movement;
  created_at: string;
  attempts: number;
  last_error?: string | null;
}

export interface SyncLog {
  id: string;
  movement_id?: string | null;
  endpoint: string;
  method: string;
  payload?: unknown;
  response?: unknown;
  status_code?: number;
  success: boolean;
  error_message?: string | null;
  created_at: string;
}

export interface SapConfig {
  id: number;
  service_layer_url: string;
  company_db: string;
  service_user: string;
  has_password: boolean;
  warehouse_code: string;
  items_group_code: string;
  ignore_ssl: boolean;
  simulator_mode: boolean;
  updated_at: string;
}

export type UserRole = 'ADMIN' | 'TST' | 'ALMOXARIFE';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  unit: string;
  active: boolean;
  created_at: string;
}

export interface AuthSession {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  unit: string;
}

export type PageId =
  | 'dashboard'
  | 'movements'
  | 'employees'
  | 'items'
  | 'kits'
  | 'sync'
  | 'knowledge'
  | 'approvals'
  | 'users'
  | 'settings';

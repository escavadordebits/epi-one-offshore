import { v4 as uuidv4 } from 'uuid';
import { localDb } from '../db/dexie';
import { hashUserPasswordClient } from '../utils/passwordHash';
import type { AppUser, Employee, EpiItem, Kit, Movement, MovementReason, Possession, SapConfig, SyncLog } from '../types';

function addDays(baseDate: Date, days: number): string {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function dateOnly(iso: string): string {
  return iso.slice(0, 10);
}

export async function seedClientDemoIntoIndexedDb(): Promise<void> {
  const now = new Date();

  const employees: Employee[] = [
    {
      id: 'emp-001',
      sap_employee_id: 101,
      code: 'MAT-4012',
      name: 'Carlos Eduardo Mendonça',
      role: 'Homem de Área (Roustabout)',
      department: 'Operações de Convés',
      unit: 'FPSO-01',
      status: 'ACTIVE',
      email: 'carlos.mendonca@offshore-epi.com.br',
      phone: '(22) 99812-4012',
      admission_date: '2022-03-14'
    },
    {
      id: 'emp-002',
      sap_employee_id: 102,
      code: 'MAT-4028',
      name: 'Rafael Henrique Tavares',
      role: 'Torrista (Derrickman)',
      department: 'Perfuração & Sondagem',
      unit: 'PLATAFORMA-P74',
      status: 'ACTIVE',
      email: 'rafael.tavares@offshore-epi.com.br',
      phone: '(22) 99744-4028',
      admission_date: '2021-08-02'
    },
    {
      id: 'emp-003',
      sap_employee_id: 103,
      code: 'MAT-4055',
      name: 'Marcos Vinícius Alencar',
      role: 'Soldador Offshore / Escalador IRATA',
      department: 'Caldeiraria & Acesso por Corda',
      unit: 'PLATAFORMA-P74',
      status: 'ACTIVE',
      email: 'marcos.alencar@offshore-epi.com.br',
      phone: '(22) 99610-4055',
      admission_date: '2020-11-19'
    },
    {
      id: 'emp-004',
      sap_employee_id: 104,
      code: 'MAT-4089',
      name: 'Juliana Costa Ferreira',
      role: 'Técnico de Instrumentação e Elétrica Ex',
      department: 'Manutenção Elétrica & Automação',
      unit: 'FPSO-01',
      status: 'ACTIVE',
      email: 'juliana.ferreira@offshore-epi.com.br',
      phone: '(22) 99877-4089',
      admission_date: '2023-01-10'
    },
    {
      id: 'emp-005',
      sap_employee_id: 105,
      code: 'MAT-4110',
      name: 'Anderson Silva Peixoto',
      role: 'Marinheiro de Convés',
      department: 'Apoio Marítimo & Amarração',
      unit: 'BASE-MACAE',
      status: 'ACTIVE',
      email: 'anderson.peixoto@offshore-epi.com.br',
      phone: '(22) 99901-4110',
      admission_date: '2022-07-25'
    },
    {
      id: 'emp-006',
      sap_employee_id: 106,
      code: 'MAT-4142',
      name: 'Fernanda Oliveira Nunes',
      role: 'Supervisor de Segurança (TST)',
      department: 'SMS - Segurança, Meio Ambiente e Saúde',
      unit: 'BASE-MACAE',
      status: 'ACTIVE',
      email: 'fernanda.nunes@offshore-epi.com.br',
      phone: '(22) 99833-4142',
      admission_date: '2019-05-06'
    }
  ];

  const epiItems: EpiItem[] = [
    {
      id: 'epi-001',
      sap_item_code: 'EPI-OFF-001',
      name: 'Macacão Antichama (RF) Tecido Retardante a Chamas',
      category: 'Vestimenta Térmica / RF',
      ca_number: '38452',
      ca_expiry: dateOnly(addDays(now, 420)),
      lifespan_days: 180,
      stock_local: 48,
      stock_sap: 48,
      min_stock: 15,
      unit_measure: 'UN',
      reusable: true,
      barcode: '7891000001011'
    },
    {
      id: 'epi-002',
      sap_item_code: 'EPI-OFF-002',
      name: 'Capacete de Segurança Classe B com Jugular 4 Pontos para Trabalho em Altura',
      category: 'Proteção da Cabeça',
      ca_number: '31469',
      ca_expiry: dateOnly(addDays(now, 540)),
      lifespan_days: 365,
      stock_local: 35,
      stock_sap: 35,
      min_stock: 12,
      unit_measure: 'UN',
      reusable: true,
      barcode: '7891000001028'
    },
    {
      id: 'epi-003',
      sap_item_code: 'EPI-OFF-003',
      name: 'Bota de Segurança Offshore Impermeável Biqueira Composite e Solado Antiderrapante',
      category: 'Proteção dos Pés',
      ca_number: '42110',
      ca_expiry: dateOnly(addDays(now, 310)),
      lifespan_days: 180,
      stock_local: 26,
      stock_sap: 26,
      min_stock: 10,
      unit_measure: 'PAR',
      reusable: false,
      barcode: '7891000001035'
    },
    {
      id: 'epi-004',
      sap_item_code: 'EPI-OFF-004',
      name: 'Luva de Impacto e Alta Abrasão para Movimentação de Cargas no Convés',
      category: 'Proteção das Mãos',
      ca_number: '39815',
      ca_expiry: dateOnly(addDays(now, 260)),
      lifespan_days: 30,
      stock_local: 8,
      stock_sap: 8,
      min_stock: 20,
      unit_measure: 'PAR',
      reusable: false,
      barcode: '7891000001042'
    },
    {
      id: 'epi-005',
      sap_item_code: 'EPI-OFF-005',
      name: 'Abafador de Ruído Tipo Concha Acoplável ao Capacete 27dB',
      category: 'Proteção Auditiva',
      ca_number: '29145',
      ca_expiry: dateOnly(addDays(now, 380)),
      lifespan_days: 180,
      stock_local: 32,
      stock_sap: 32,
      min_stock: 10,
      unit_measure: 'UN',
      reusable: true,
      barcode: '7891000001059'
    },
    {
      id: 'epi-006',
      sap_item_code: 'EPI-OFF-006',
      name: 'Óculos de Proteção Ampla Visão Antiembaçante com Vedação',
      category: 'Proteção Visual',
      ca_number: '15649',
      ca_expiry: dateOnly(addDays(now, 210)),
      lifespan_days: 90,
      stock_local: 42,
      stock_sap: 42,
      min_stock: 15,
      unit_measure: 'UN',
      reusable: false,
      barcode: '7891000001066'
    },
    {
      id: 'epi-007',
      sap_item_code: 'EPI-OFF-007',
      name: 'Cinturão Paraquedista / Abdominal para Acesso por Corda e Resgate Offshore',
      category: 'Trabalho em Altura / NR-35',
      ca_number: '35780',
      ca_expiry: dateOnly(addDays(now, 18)),
      lifespan_days: 365,
      stock_local: 9,
      stock_sap: 9,
      min_stock: 6,
      unit_measure: 'UN',
      reusable: true,
      barcode: '7891000001073'
    },
    {
      id: 'epi-008',
      sap_item_code: 'EPI-OFF-008',
      name: 'Respirador Semifacial com Filtro para Vapores Orgânicos e Gases Ácidos / H2S',
      category: 'Proteção Respiratória / H2S',
      ca_number: '12011',
      ca_expiry: dateOnly(addDays(now, -45)),
      lifespan_days: 60,
      stock_local: 14,
      stock_sap: 14,
      min_stock: 8,
      unit_measure: 'UN',
      reusable: false,
      barcode: '7891000001080'
    }
  ];

  const kits: Kit[] = [
    {
      id: 'kit-001',
      name: 'Kit Embarque Básico Offshore',
      role: 'Homem de Área (Roustabout)',
      description: 'Conjunto obrigatório NR-06 / NR-37 para embarque e circulação em área industrial offshore.',
      items: [
        { epi_item_id: 'epi-001', sap_item_code: 'EPI-OFF-001', quantity: 1 },
        { epi_item_id: 'epi-002', sap_item_code: 'EPI-OFF-002', quantity: 1 },
        { epi_item_id: 'epi-003', sap_item_code: 'EPI-OFF-003', quantity: 1 },
        { epi_item_id: 'epi-005', sap_item_code: 'EPI-OFF-005', quantity: 1 },
        { epi_item_id: 'epi-006', sap_item_code: 'EPI-OFF-006', quantity: 1 }
      ]
    },
    {
      id: 'kit-002',
      name: 'Kit Movimentação de Carga / Convés',
      role: 'Marinheiro de Convés',
      description: 'Kit completo para operações de içamento, amarração e movimentação de cargas no convés.',
      items: [
        { epi_item_id: 'epi-001', sap_item_code: 'EPI-OFF-001', quantity: 1 },
        { epi_item_id: 'epi-002', sap_item_code: 'EPI-OFF-002', quantity: 1 },
        { epi_item_id: 'epi-003', sap_item_code: 'EPI-OFF-003', quantity: 1 },
        { epi_item_id: 'epi-004', sap_item_code: 'EPI-OFF-004', quantity: 1 },
        { epi_item_id: 'epi-005', sap_item_code: 'EPI-OFF-005', quantity: 1 },
        { epi_item_id: 'epi-006', sap_item_code: 'EPI-OFF-006', quantity: 1 }
      ]
    },
    {
      id: 'kit-003',
      name: 'Kit Trabalho em Altura / Escalada Industrial',
      role: 'Soldador Offshore / Escalador IRATA',
      description: 'Kit especializado NR-35 para acesso por cordas, caldeiraria em altura e resgate offshore.',
      items: [
        { epi_item_id: 'epi-001', sap_item_code: 'EPI-OFF-001', quantity: 1 },
        { epi_item_id: 'epi-002', sap_item_code: 'EPI-OFF-002', quantity: 1 },
        { epi_item_id: 'epi-003', sap_item_code: 'EPI-OFF-003', quantity: 1 },
        { epi_item_id: 'epi-004', sap_item_code: 'EPI-OFF-004', quantity: 1 },
        { epi_item_id: 'epi-006', sap_item_code: 'EPI-OFF-006', quantity: 1 },
        { epi_item_id: 'epi-007', sap_item_code: 'EPI-OFF-007', quantity: 1 }
      ]
    }
  ];

  const mov1Date = addDays(now, -25);
  const mov2Date = addDays(now, -12);
  const mov3Date = addDays(now, -5);

  const seedMovs: Movement[] = [
    {
      id: uuidv4(),
      type: 'EXIT',
      employee_id: employees[0].id,
      employee_name: employees[0].name,
      employee_code: employees[0].code,
      employee_role: employees[0].role,
      unit: employees[0].unit,
      reason: 'Primeira Entrega / Pré-Embarque',
      items: [
        { epi_item_id: 'epi-001', sap_item_code: 'EPI-OFF-001', name: epiItems[0].name, ca_number: '38452', quantity: 1, lifespan_days: 180 },
        { epi_item_id: 'epi-002', sap_item_code: 'EPI-OFF-002', name: epiItems[1].name, ca_number: '31469', quantity: 1, lifespan_days: 365 },
        { epi_item_id: 'epi-004', sap_item_code: 'EPI-OFF-004', name: epiItems[3].name, ca_number: '39815', quantity: 1, lifespan_days: 30 }
      ],
      integrate_sap: true,
      sap_doc_entry: 1038,
      sap_doc_num: 20260038,
      sap_status: 'SYNCED',
      created_at: mov1Date,
      synced_at: mov1Date
    },
    {
      id: uuidv4(),
      type: 'EXIT',
      employee_id: employees[2].id,
      employee_name: employees[2].name,
      employee_code: employees[2].code,
      employee_role: employees[2].role,
      unit: employees[2].unit,
      reason: 'Primeira Entrega / Pré-Embarque',
      items: [
        { epi_item_id: 'epi-003', sap_item_code: 'EPI-OFF-003', name: epiItems[2].name, ca_number: '42110', quantity: 1, lifespan_days: 180 },
        { epi_item_id: 'epi-007', sap_item_code: 'EPI-OFF-007', name: epiItems[6].name, ca_number: '35780', quantity: 1, lifespan_days: 365 }
      ],
      integrate_sap: true,
      sap_doc_entry: 1039,
      sap_doc_num: 20260039,
      sap_status: 'SYNCED',
      created_at: mov2Date,
      synced_at: mov2Date
    },
    {
      id: uuidv4(),
      type: 'EXIT',
      employee_id: employees[3].id,
      employee_name: employees[3].name,
      employee_code: employees[3].code,
      employee_role: employees[3].role,
      unit: employees[3].unit,
      reason: 'Troca por Desgaste',
      items: [
        { epi_item_id: 'epi-001', sap_item_code: 'EPI-OFF-001', name: epiItems[0].name, ca_number: '38452', quantity: 1, lifespan_days: 180 },
        { epi_item_id: 'epi-005', sap_item_code: 'EPI-OFF-005', name: epiItems[4].name, ca_number: '29145', quantity: 1, lifespan_days: 180 },
        { epi_item_id: 'epi-006', sap_item_code: 'EPI-OFF-006', name: epiItems[5].name, ca_number: '15649', quantity: 1, lifespan_days: 90 }
      ],
      integrate_sap: true,
      sap_doc_entry: 1040,
      sap_doc_num: 20260040,
      sap_status: 'SYNCED',
      created_at: mov3Date,
      synced_at: mov3Date
    }
  ];

  const possessions: Possession[] = [];
  const syncLogs: SyncLog[] = [];

  for (const m of seedMovs) {
    const payload = {
      DocDate: dateOnly(m.created_at),
      Comments: `EPI-ONE Offshore | ${m.employee_code} - ${m.employee_name} | ${m.reason}`,
      U_EPI_EmployeeCode: m.employee_code,
      U_EPI_Unit: m.unit,
      DocumentLines: m.items.map((it) => ({
        ItemCode: it.sap_item_code,
        Quantity: it.quantity,
        WarehouseCode: 'ALM-OFF01'
      }))
    };
    const response = {
      DocEntry: m.sap_doc_entry,
      DocNum: m.sap_doc_num,
      DocDate: dateOnly(m.created_at),
      B1Session: 'SIMULATED-B1SESSION-OFFSHORE'
    };
    m.sap_payload = payload;
    m.sap_response = response;

    for (const it of m.items) {
      possessions.push({
        id: uuidv4(),
        employee_id: m.employee_id,
        epi_item_id: it.epi_item_id,
        sap_item_code: it.sap_item_code,
        item_name: it.name,
        ca_number: it.ca_number,
        quantity: it.quantity,
        delivered_at: m.created_at,
        expected_return_at: addDays(new Date(m.created_at), it.lifespan_days),
        movement_id: m.id,
        status: 'ACTIVE'
      });
    }

    syncLogs.push({
      id: uuidv4(),
      movement_id: m.id,
      endpoint: '/b1s/v1/InventoryGenExits',
      method: 'POST',
      payload,
      response,
      status_code: 201,
      success: true,
      created_at: m.created_at
    });
  }

  const defaultConfig: SapConfig = {
    id: 1,
    service_layer_url: 'https://sap-offshore:50000/b1s/v1',
    company_db: 'SBO_OFFSHORE_PROD',
    service_user: 'B1i',
    has_password: true,
    warehouse_code: 'ALM-OFF01',
    items_group_code: '108',
    ignore_ssl: true,
    simulator_mode: true,
    updated_at: now.toISOString()
  };

  const defaultHash = await hashUserPasswordClient('123456');
  const defaultUsers: AppUser[] = [
    {
      id: 'usr-admin',
      name: 'Administrador SST Offshore',
      email: 'admin@offshore-epi.com.br',
      password_hash: defaultHash,
      role: 'ADMIN',
      unit: 'BASE-MACAE',
      active: true,
      created_at: now.toISOString()
    },
    {
      id: 'usr-tst',
      name: 'Fernanda Oliveira (TST)',
      email: 'tst@offshore-epi.com.br',
      password_hash: defaultHash,
      role: 'TST',
      unit: 'FPSO-01',
      active: true,
      created_at: now.toISOString()
    },
    {
      id: 'usr-almox',
      name: 'Operador Almoxarifado (Bordo)',
      email: 'almoxarife@offshore-epi.com.br',
      password_hash: defaultHash,
      role: 'ALMOXARIFE',
      unit: 'FPSO-01',
      active: true,
      created_at: now.toISOString()
    }
  ];

  const defaultReasons: MovementReason[] = [
    { id: 'rsn-exit-1', name: 'Primeira Entrega / Pré-Embarque', movement_type: 'EXIT', requires_approval: false, active: true, created_at: now.toISOString() },
    { id: 'rsn-exit-2', name: 'Troca por Desgaste', movement_type: 'EXIT', requires_approval: true, active: true, created_at: now.toISOString() },
    { id: 'rsn-exit-3', name: 'Dano Acidental', movement_type: 'EXIT', requires_approval: true, active: true, created_at: now.toISOString() },
    { id: 'rsn-exit-4', name: 'Perda/Extravio', movement_type: 'EXIT', requires_approval: true, active: true, created_at: now.toISOString() },
    { id: 'rsn-entry-1', name: 'Desembarque / Devolução', movement_type: 'ENTRY', requires_approval: false, active: true, created_at: now.toISOString() },
    { id: 'rsn-entry-2', name: 'Desligamento', movement_type: 'ENTRY', requires_approval: false, active: true, created_at: now.toISOString() },
    { id: 'rsn-entry-3', name: 'Devolução para Higienização', movement_type: 'ENTRY', requires_approval: false, active: true, created_at: now.toISOString() },
    { id: 'rsn-entry-4', name: 'Devolução por Avaria / Dano', movement_type: 'ENTRY', requires_approval: true, active: true, created_at: now.toISOString() },
    { id: 'rsn-entry-5', name: 'Ajuste de Estoque', movement_type: 'ENTRY', requires_approval: true, active: true, created_at: now.toISOString() }
  ];

  await localDb.transaction(
    'rw',
    [
      localDb.employees,
      localDb.epiItems,
      localDb.kits,
      localDb.movements,
      localDb.possessions,
      localDb.syncLogs,
      localDb.sapConfig,
      localDb.syncQueue,
      localDb.users,
      localDb.movementReasons
    ],
    async () => {
      await localDb.syncQueue.clear();
      await localDb.employees.clear();
      await localDb.employees.bulkPut(employees);
      await localDb.epiItems.clear();
      await localDb.epiItems.bulkPut(epiItems);
      await localDb.kits.clear();
      await localDb.kits.bulkPut(kits);
      await localDb.movements.clear();
      await localDb.movements.bulkPut(seedMovs);
      await localDb.possessions.clear();
      await localDb.possessions.bulkPut(possessions);
      await localDb.syncLogs.clear();
      await localDb.syncLogs.bulkPut(syncLogs);
      await localDb.sapConfig.put(defaultConfig);
      await localDb.users.clear();
      await localDb.users.bulkPut(defaultUsers);
      await localDb.movementReasons.clear();
      await localDb.movementReasons.bulkPut(defaultReasons);
    }
  );
}

export async function simulateSapMovementClient(movement: Movement): Promise<{
  sap_status: 'SYNCED' | 'SKIPPED';
  sap_doc_entry: number | null;
  sap_doc_num: number | null;
  sap_payload?: unknown;
  sap_response?: unknown;
  synced_at: string;
}> {
  const now = new Date().toISOString();
  if (!movement.integrate_sap) {
    return {
      sap_status: 'SKIPPED',
      sap_doc_entry: null,
      sap_doc_num: null,
      synced_at: now
    };
  }

  const allMovs = await localDb.movements.toArray();
  const maxEntry = allMovs.reduce((max, m) => Math.max(max, m.sap_doc_entry || 1040), 1040);
  const nextEntry = maxEntry + 1;
  const nextNum = 20260000 + (nextEntry - 1000);
  const cfg = await localDb.sapConfig.get(1);
  const endpoint = movement.type === 'EXIT' ? '/b1s/v1/InventoryGenExits' : '/b1s/v1/InventoryGenEntries';

  const payload = {
    DocDate: movement.created_at.slice(0, 10),
    Comments: `EPI-ONE | ${movement.employee_code} - ${movement.employee_name} | ${movement.reason}${movement.wo_number ? ` | WO: ${movement.wo_number}` : ''}`,
    U_EPI_MovementUUID: movement.id,
    U_EPI_EmployeeCode: movement.employee_code,
    U_EPI_Unit: movement.unit,
    U_EPI_WO: movement.wo_number || '',
    DocumentLines: movement.items.map((i) => ({
      ItemCode: i.sap_item_code,
      Quantity: i.quantity,
      WarehouseCode: cfg?.warehouse_code || 'ALM-OFF01'
    }))
  };

  const response = {
    DocEntry: nextEntry,
    DocNum: nextNum,
    DocDate: payload.DocDate,
    CompanyDB: cfg?.company_db || 'SBO_OFFSHORE_PROD',
    WarehouseCode: cfg?.warehouse_code || 'ALM-OFF01',
    ServiceUser: cfg?.service_user || 'B1i',
    Simulated: true
  };

  for (const item of movement.items) {
    const epi = await localDb.epiItems.get(item.epi_item_id);
    if (epi) {
      if (movement.type === 'EXIT') {
        await localDb.epiItems.update(epi.id, {
          stock_sap: Math.max(0, epi.stock_sap - item.quantity)
        });
      } else if (movement.type === 'ENTRY' && item.return_to_stock !== false) {
        await localDb.epiItems.update(epi.id, {
          stock_sap: epi.stock_sap + item.quantity
        });
      }
    }
  }

  await localDb.syncLogs.put({
    id: uuidv4(),
    movement_id: movement.id,
    endpoint,
    method: 'POST',
    payload,
    response,
    status_code: 201,
    success: true,
    created_at: now
  });

  return {
    sap_status: 'SYNCED',
    sap_doc_entry: nextEntry,
    sap_doc_num: nextNum,
    sap_payload: payload,
    sap_response: response,
    synced_at: now
  };
}

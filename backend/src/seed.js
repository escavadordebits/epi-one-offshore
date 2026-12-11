import { v4 as uuidv4 } from 'uuid';
import { encryptPassword, hashUserPassword } from './crypto.js';

function addDays(baseDate, days) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function dateOnly(iso) {
  return iso.slice(0, 10);
}

export function ensureSeeded(db) {
  const count = db.prepare('SELECT COUNT(*) as total FROM employees').get().total;
  if (count === 0) {
    seedOffshoreDemo(db);
  }
  ensureDefaultUsers(db);
  ensureDefaultReasons(db);
}

export function ensureDefaultReasons(db) {
  const count = db.prepare('SELECT COUNT(*) as total FROM movement_reasons').get().total;
  if (count > 0) return;

  const now = new Date().toISOString();
  const insertReason = db.prepare(`
    INSERT INTO movement_reasons (id, name, movement_type, requires_approval, active, created_at)
    VALUES (?, ?, ?, ?, 1, ?)
  `);

  const defaults = [
    { id: 'rsn-exit-1', name: 'Primeira Entrega / Pré-Embarque', type: 'EXIT', approval: 0 },
    { id: 'rsn-exit-2', name: 'Troca por Desgaste', type: 'EXIT', approval: 1 },
    { id: 'rsn-exit-3', name: 'Dano Acidental', type: 'EXIT', approval: 1 },
    { id: 'rsn-exit-4', name: 'Perda/Extravio', type: 'EXIT', approval: 1 },
    { id: 'rsn-entry-1', name: 'Desembarque / Devolução', type: 'ENTRY', approval: 0 },
    { id: 'rsn-entry-2', name: 'Desligamento', type: 'ENTRY', approval: 0 },
    { id: 'rsn-entry-3', name: 'Devolução para Higienização', type: 'ENTRY', approval: 0 },
    { id: 'rsn-entry-4', name: 'Devolução por Avaria / Dano', type: 'ENTRY', approval: 1 },
    { id: 'rsn-entry-5', name: 'Ajuste de Estoque', type: 'ENTRY', approval: 1 }
  ];

  for (const r of defaults) {
    insertReason.run(r.id, r.name, r.type, r.approval, now);
  }
}

export function ensureDefaultUsers(db) {
  const userCount = db.prepare('SELECT COUNT(*) as total FROM users').get().total;
  if (userCount > 0) return;

  const now = new Date().toISOString();
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, unit, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);

  insertUser.run(
    'usr-admin',
    'Administrador SST Offshore',
    'admin@offshore-epi.com.br',
    hashUserPassword('123456'),
    'ADMIN',
    'BASE-MACAE',
    now
  );

  insertUser.run(
    'usr-tst',
    'Fernanda Oliveira (TST)',
    'tst@offshore-epi.com.br',
    hashUserPassword('123456'),
    'TST',
    'FPSO-01',
    now
  );

  insertUser.run(
    'usr-almox',
    'Operador Almoxarifado (Bordo)',
    'almoxarife@offshore-epi.com.br',
    hashUserPassword('123456'),
    'ALMOXARIFE',
    'FPSO-01',
    now
  );
}

export function seedOffshoreDemo(db) {
  const now = new Date();

  db.exec(`
    DELETE FROM sync_logs;
    DELETE FROM employee_possessions;
    DELETE FROM movements;
    DELETE FROM kits;
    DELETE FROM epi_items;
    DELETE FROM employees;
  `);

  // Default SAP Config (preserves if already exists, or creates default)
  const existingConfig = db.prepare('SELECT id FROM sap_config WHERE id = 1').get();
  if (!existingConfig) {
    db.prepare(`
      INSERT INTO sap_config (
        id, service_layer_url, company_db, service_user, encrypted_password,
        warehouse_code, items_group_code, ignore_ssl, simulator_mode, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, 1, 1, ?)
    `).run(
      'https://sap-offshore:50000/b1s/v1',
      'SBO_OFFSHORE_PROD',
      'B1i',
      encryptPassword('B1i@Offshore2026'),
      'ALM-OFF01',
      '108',
      now.toISOString()
    );
  }

  // Colaboradores & Cargos Offshore
  const employees = [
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

  const insertEmp = db.prepare(`
    INSERT INTO employees (id, sap_employee_id, code, name, role, department, unit, status, email, phone, admission_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const e of employees) {
    insertEmp.run(e.id, e.sap_employee_id, e.code, e.name, e.role, e.department, e.unit, e.status, e.email, e.phone, e.admission_date);
  }

  // Itens de EPI Offshore
  const epiItems = [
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
      reusable: 1,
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
      reusable: 1,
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
      reusable: 0,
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
      stock_local: 8, // Abaixo do estoque mínimo para demonstrar alerta no Dashboard
      stock_sap: 8,
      min_stock: 20,
      unit_measure: 'PAR',
      reusable: 0,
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
      reusable: 1,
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
      reusable: 0,
      barcode: '7891000001066'
    },
    {
      id: 'epi-007',
      sap_item_code: 'EPI-OFF-007',
      name: 'Cinturão Paraquedista / Abdominal para Acesso por Corda e Resgate Offshore',
      category: 'Trabalho em Altura / NR-35',
      ca_number: '35780',
      ca_expiry: dateOnly(addDays(now, 18)), // Próximo ao vencimento (amarelo)
      lifespan_days: 365,
      stock_local: 9,
      stock_sap: 9,
      min_stock: 6,
      unit_measure: 'UN',
      reusable: 1,
      barcode: '7891000001073'
    },
    {
      id: 'epi-008',
      sap_item_code: 'EPI-OFF-008',
      name: 'Respirador Semifacial com Filtro para Vapores Orgânicos e Gases Ácidos / H2S',
      category: 'Proteção Respiratória / H2S',
      ca_number: '12011',
      ca_expiry: dateOnly(addDays(now, -45)), // CA vencido (vermelho)
      lifespan_days: 60,
      stock_local: 14,
      stock_sap: 14,
      min_stock: 8,
      unit_measure: 'UN',
      reusable: 0,
      barcode: '7891000001080'
    }
  ];

  const insertItem = db.prepare(`
    INSERT INTO epi_items (
      id, sap_item_code, name, category, ca_number, ca_expiry, lifespan_days,
      stock_local, stock_sap, min_stock, unit_measure, reusable, barcode
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of epiItems) {
    insertItem.run(
      item.id, item.sap_item_code, item.name, item.category, item.ca_number,
      item.ca_expiry, item.lifespan_days, item.stock_local, item.stock_sap,
      item.min_stock, item.unit_measure, item.reusable, item.barcode
    );
  }

  // Kits Pré-configurados por Cargo
  const kits = [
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

  const insertKit = db.prepare(`
    INSERT INTO kits (id, name, role, description, items_json) VALUES (?, ?, ?, ?, ?)
  `);
  for (const k of kits) {
    insertKit.run(k.id, k.name, k.role, k.description, JSON.stringify(k.items));
  }

  // Movimentações iniciais e posses ativas para o Dashboard já iniciar rico em dados
  const mov1Id = uuidv4();
  const mov1Date = addDays(now, -25);
  const mov1Items = [
    { epi_item_id: 'epi-001', sap_item_code: 'EPI-OFF-001', name: 'Macacão Antichama (RF) Tecido Retardante a Chamas', ca_number: '38452', quantity: 1, lifespan_days: 180 },
    { epi_item_id: 'epi-002', sap_item_code: 'EPI-OFF-002', name: 'Capacete de Segurança Classe B com Jugular 4 Pontos para Trabalho em Altura', ca_number: '31469', quantity: 1, lifespan_days: 365 },
    { epi_item_id: 'epi-004', sap_item_code: 'EPI-OFF-004', name: 'Luva de Impacto e Alta Abrasão para Movimentação de Cargas no Convés', ca_number: '39815', quantity: 1, lifespan_days: 30 }
  ];

  const mov2Id = uuidv4();
  const mov2Date = addDays(now, -12);
  const mov2Items = [
    { epi_item_id: 'epi-003', sap_item_code: 'EPI-OFF-003', name: 'Bota de Segurança Offshore Impermeável Biqueira Composite e Solado Antiderrapante', ca_number: '42110', quantity: 1, lifespan_days: 180 },
    { epi_item_id: 'epi-007', sap_item_code: 'EPI-OFF-007', name: 'Cinturão Paraquedista / Abdominal para Acesso por Corda e Resgate Offshore', ca_number: '35780', quantity: 1, lifespan_days: 365 }
  ];

  const mov3Id = uuidv4();
  const mov3Date = addDays(now, -5);
  const mov3Items = [
    { epi_item_id: 'epi-001', sap_item_code: 'EPI-OFF-001', name: 'Macacão Antichama (RF) Tecido Retardante a Chamas', ca_number: '38452', quantity: 1, lifespan_days: 180 },
    { epi_item_id: 'epi-005', sap_item_code: 'EPI-OFF-005', name: 'Abafador de Ruído Tipo Concha Acoplável ao Capacete 27dB', ca_number: '29145', quantity: 1, lifespan_days: 180 },
    { epi_item_id: 'epi-006', sap_item_code: 'EPI-OFF-006', name: 'Óculos de Proteção Ampla Visão Antiembaçante com Vedação', ca_number: '15649', quantity: 1, lifespan_days: 90 }
  ];

  const insertMov = db.prepare(`
    INSERT INTO movements (
      id, type, employee_id, employee_name, employee_code, employee_role, unit, reason,
      items_json, signature_data_url, integrate_sap, sap_doc_entry, sap_doc_num, sap_status,
      sap_payload_json, sap_response_json, created_at, synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedMovements = [
    {
      id: mov1Id,
      emp: employees[0],
      reason: 'Primeira Entrega / Pré-Embarque',
      items: mov1Items,
      date: mov1Date,
      docEntry: 1038,
      docNum: 20260038
    },
    {
      id: mov2Id,
      emp: employees[2],
      reason: 'Primeira Entrega / Pré-Embarque',
      items: mov2Items,
      date: mov2Date,
      docEntry: 1039,
      docNum: 20260039
    },
    {
      id: mov3Id,
      emp: employees[3],
      reason: 'Troca por Desgaste',
      items: mov3Items,
      date: mov3Date,
      docEntry: 1040,
      docNum: 20260040
    }
  ];

  const insertPossession = db.prepare(`
    INSERT INTO employee_possessions (
      id, employee_id, epi_item_id, sap_item_code, item_name, ca_number,
      quantity, delivered_at, expected_return_at, movement_id, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
  `);

  const insertLog = db.prepare(`
    INSERT INTO sync_logs (
      id, movement_id, endpoint, method, payload_json, response_json, status_code, success, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 201, 1, ?)
  `);

  for (const m of seedMovements) {
    const payload = {
      DocDate: dateOnly(m.date),
      Comments: `EPI-ONE Offshore | ${m.emp.code} - ${m.emp.name} | ${m.reason}`,
      U_EPI_EmployeeCode: m.emp.code,
      U_EPI_Unit: m.emp.unit,
      DocumentLines: m.items.map((it) => ({
        ItemCode: it.sap_item_code,
        Quantity: it.quantity,
        WarehouseCode: 'ALM-OFF01'
      }))
    };
    const response = {
      DocEntry: m.docEntry,
      DocNum: m.docNum,
      DocDate: dateOnly(m.date),
      B1Session: 'SIMULATED-B1SESSION-OFFSHORE'
    };

    insertMov.run(
      m.id, 'EXIT', m.emp.id, m.emp.name, m.emp.code, m.emp.role, m.emp.unit, m.reason,
      JSON.stringify(m.items), '', 1, m.docEntry, m.docNum, 'SYNCED',
      JSON.stringify(payload), JSON.stringify(response), m.date, m.date
    );

    for (const it of m.items) {
      // Para a Luva de Impacto entregue há 25 dias (lifespan 30d), expected_return_at fica em 5 dias (entra na lista de próximos 7 dias!)
      insertPossession.run(
        uuidv4(), m.emp.id, it.epi_item_id, it.sap_item_code, it.name, it.ca_number,
        it.quantity, m.date, addDays(m.date, it.lifespan_days), m.id
      );
    }

    insertLog.run(
      uuidv4(), m.id, '/b1s/v1/InventoryGenExits', 'POST',
      JSON.stringify(payload), JSON.stringify(response), m.date
    );
  }
}

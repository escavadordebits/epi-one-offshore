import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { v4 as uuidv4 } from 'uuid';
import { db, initDatabase } from './db.js';
import { ensureSeeded, seedOffshoreDemo } from './seed.js';
import { encryptPassword, hashUserPassword } from './crypto.js';
import { testSapLogin, postSapInventoryMovement } from './sapService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.resolve(__dirname, '../../frontend/dist');

initDatabase();
ensureSeeded(db);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

function formatSapConfigRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    service_layer_url: row.service_layer_url,
    company_db: row.company_db,
    service_user: row.service_user,
    has_password: Boolean(row.encrypted_password),
    warehouse_code: row.warehouse_code,
    items_group_code: row.items_group_code,
    ignore_ssl: Boolean(row.ignore_ssl),
    simulator_mode: Boolean(row.simulator_mode),
    updated_at: row.updated_at
  };
}

function addDays(baseIso, days) {
  const d = new Date(baseIso);
  d.setDate(d.getDate() + (Number(days) || 180));
  return d.toISOString();
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'EPI-ONE Offshore Backend', timestamp: new Date().toISOString() });
});

app.get('/api/bootstrap', (req, res) => {
  const employees = db.prepare('SELECT * FROM employees ORDER BY name').all();
  const epiItems = db.prepare('SELECT * FROM epi_items ORDER BY sap_item_code').all().map((item) => ({
    ...item,
    reusable: Boolean(item.reusable)
  }));
  const kits = db.prepare('SELECT * FROM kits ORDER BY name').all().map((k) => ({
    ...k,
    items: JSON.parse(k.items_json || '[]')
  }));
  const movements = db.prepare('SELECT * FROM movements ORDER BY created_at DESC').all().map((m) => ({
    ...m,
    items: JSON.parse(m.items_json || '[]'),
    integrate_sap: Boolean(m.integrate_sap),
    sap_payload: m.sap_payload_json ? JSON.parse(m.sap_payload_json) : null,
    sap_response: m.sap_response_json ? JSON.parse(m.sap_response_json) : null
  }));
  const possessions = db.prepare('SELECT * FROM employee_possessions ORDER BY delivered_at DESC').all();
  const syncLogs = db.prepare('SELECT * FROM sync_logs ORDER BY created_at DESC LIMIT 100').all().map((l) => ({
    ...l,
    success: Boolean(l.success),
    payload: l.payload_json ? JSON.parse(l.payload_json) : null,
    response: l.response_json ? JSON.parse(l.response_json) : null
  }));
  const sapConfig = formatSapConfigRow(db.prepare('SELECT * FROM sap_config WHERE id = 1').get());
  const users = db.prepare('SELECT id, name, email, password_hash, role, unit, active, created_at FROM users ORDER BY name').all().map((u) => ({
    ...u,
    active: Boolean(u.active)
  }));
  const movementReasons = db.prepare('SELECT * FROM movement_reasons ORDER BY movement_type, name').all().map((r) => ({
    ...r,
    requires_approval: Boolean(r.requires_approval),
    active: Boolean(r.active)
  }));

  res.json({
    employees,
    epiItems,
    kits,
    movements,
    possessions,
    syncLogs,
    sapConfig,
    users,
    movementReasons
  });
});

app.get('/api/reasons', (req, res) => {
  const rows = db.prepare('SELECT * FROM movement_reasons ORDER BY movement_type, name').all().map((r) => ({
    ...r,
    requires_approval: Boolean(r.requires_approval),
    active: Boolean(r.active)
  }));
  res.json(rows);
});

app.post('/api/reasons', (req, res) => {
  const { id, name, movement_type, requires_approval, active } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ ok: false, message: 'Nome do motivo é obrigatório.' });
  }
  const reasonId = id || `rsn-${uuidv4().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO movement_reasons (id, name, movement_type, requires_approval, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(reasonId, name.trim(), movement_type || 'EXIT', requires_approval ? 1 : 0, active === false ? 0 : 1, now);
  res.status(201).json({
    id: reasonId,
    name: name.trim(),
    movement_type: movement_type || 'EXIT',
    requires_approval: Boolean(requires_approval),
    active: active !== false,
    created_at: now
  });
});

app.put('/api/reasons/:id', (req, res) => {
  const { name, movement_type, requires_approval, active } = req.body || {};
  const current = db.prepare('SELECT * FROM movement_reasons WHERE id = ?').get(req.params.id);
  if (!current) {
    return res.status(404).json({ ok: false, message: 'Motivo não encontrado.' });
  }
  db.prepare(`
    UPDATE movement_reasons SET name = ?, movement_type = ?, requires_approval = ?, active = ? WHERE id = ?
  `).run(
    name ?? current.name,
    movement_type ?? current.movement_type,
    requires_approval === undefined ? current.requires_approval : requires_approval ? 1 : 0,
    active === undefined ? current.active : active ? 1 : 0,
    req.params.id
  );
  const updated = db.prepare('SELECT * FROM movement_reasons WHERE id = ?').get(req.params.id);
  res.json({
    ...updated,
    requires_approval: Boolean(updated.requires_approval),
    active: Boolean(updated.active)
  });
});

app.delete('/api/reasons/:id', (req, res) => {
  db.prepare('DELETE FROM movement_reasons WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get((email || '').trim());
  if (!user || !user.active) {
    return res.status(401).json({ ok: false, message: 'Usuário não encontrado ou inativo.' });
  }
  if (user.password_hash !== hashUserPassword(password || '')) {
    return res.status(401).json({ ok: false, message: 'Senha incorreta.' });
  }
  return res.json({
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      unit: user.unit
    }
  });
});

app.get('/api/users', (req, res) => {
  const users = db.prepare('SELECT id, name, email, password_hash, role, unit, active, created_at FROM users ORDER BY name').all().map((u) => ({
    ...u,
    active: Boolean(u.active)
  }));
  res.json(users);
});

app.post('/api/users', (req, res) => {
  const { id, name, email, password, role, unit, active } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ ok: false, message: 'Nome, e-mail e senha são obrigatórios.' });
  }
  const userId = id || `usr-${uuidv4().slice(0, 8)}`;
  const now = new Date().toISOString();
  const passwordHash = hashUserPassword(password);
  try {
    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, unit, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, name.trim(), email.trim().toLowerCase(), passwordHash, role || 'ALMOXARIFE', unit || 'BASE-MACAE', active === false ? 0 : 1, now);
    res.status(201).json({
      id: userId,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password_hash: passwordHash,
      role: role || 'ALMOXARIFE',
      unit: unit || 'BASE-MACAE',
      active: active !== false,
      created_at: now
    });
  } catch (err) {
    res.status(400).json({ ok: false, message: 'E-mail já cadastrado ou dados inválidos.' });
  }
});

app.put('/api/users/:id', (req, res) => {
  const { name, email, password, role, unit, active } = req.body || {};
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!current) {
    return res.status(404).json({ ok: false, message: 'Usuário não encontrado.' });
  }
  const passwordHash = password && password.trim() ? hashUserPassword(password) : current.password_hash;
  db.prepare(`
    UPDATE users SET name = ?, email = ?, password_hash = ?, role = ?, unit = ?, active = ? WHERE id = ?
  `).run(
    name ?? current.name,
    (email ?? current.email).trim().toLowerCase(),
    passwordHash,
    role ?? current.role,
    unit ?? current.unit,
    active === undefined ? current.active : active ? 1 : 0,
    req.params.id
  );
  const updated = db.prepare('SELECT id, name, email, password_hash, role, unit, active, created_at FROM users WHERE id = ?').get(req.params.id);
  res.json({ ...updated, active: Boolean(updated.active) });
});

app.delete('/api/users/:id', (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/seed/offshore', (req, res) => {
  seedOffshoreDemo(db);
  res.json({ ok: true, message: 'Massa de dados Offshore carregada com sucesso!' });
});

app.get('/api/sap/config', (req, res) => {
  const row = db.prepare('SELECT * FROM sap_config WHERE id = 1').get();
  res.json(formatSapConfigRow(row));
});

app.put('/api/sap/config', (req, res) => {
  const {
    service_layer_url,
    company_db,
    service_user,
    password,
    warehouse_code,
    items_group_code,
    ignore_ssl,
    simulator_mode
  } = req.body;

  const current = db.prepare('SELECT * FROM sap_config WHERE id = 1').get();
  const encryptedPassword =
    password && password.trim() !== ''
      ? encryptPassword(password)
      : current?.encrypted_password || encryptPassword('B1i@Offshore2026');

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE sap_config SET
      service_layer_url = ?,
      company_db = ?,
      service_user = ?,
      encrypted_password = ?,
      warehouse_code = ?,
      items_group_code = ?,
      ignore_ssl = ?,
      simulator_mode = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    service_layer_url,
    company_db,
    service_user,
    encryptedPassword,
    warehouse_code,
    items_group_code,
    ignore_ssl ? 1 : 0,
    simulator_mode ? 1 : 0,
    now
  );

  const updated = db.prepare('SELECT * FROM sap_config WHERE id = 1').get();
  res.json({ ok: true, config: formatSapConfigRow(updated) });
});

app.post('/api/sap/test-connection', async (req, res) => {
  try {
    const current = db.prepare('SELECT * FROM sap_config WHERE id = 1').get();
    const override = req.body && Object.keys(req.body).length > 0
      ? {
          service_layer_url: req.body.service_layer_url ?? current.service_layer_url,
          company_db: req.body.company_db ?? current.company_db,
          service_user: req.body.service_user ?? current.service_user,
          password: req.body.password || undefined,
          ignore_ssl: req.body.ignore_ssl ?? Boolean(current.ignore_ssl),
          simulator_mode: req.body.simulator_mode ?? Boolean(current.simulator_mode)
        }
      : null;

    const result = await testSapLogin(db, override?.password ? override : null);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message || 'Erro ao testar conexão SAP B1.' });
  }
});

app.get('/api/sap/employees', (req, res) => {
  const employees = db.prepare('SELECT * FROM employees ORDER BY name').all();
  res.json({ endpoint: '/b1s/v1/EmployeesInfo', value: employees });
});

app.get('/api/sap/items', (req, res) => {
  const items = db.prepare('SELECT * FROM epi_items ORDER BY sap_item_code').all().map((i) => ({
    ...i,
    reusable: Boolean(i.reusable)
  }));
  res.json({ endpoint: '/b1s/v1/Items', value: items });
});

app.post('/api/kits', (req, res) => {
  const { id, name, role, description, items } = req.body;
  const kitId = id || `kit-${uuidv4().slice(0, 8)}`;
  db.prepare('INSERT INTO kits (id, name, role, description, items_json) VALUES (?, ?, ?, ?, ?)').run(
    kitId,
    name,
    role,
    description || '',
    JSON.stringify(items || [])
  );
  res.status(201).json({ id: kitId, name, role, description: description || '', items: items || [] });
});

app.put('/api/kits/:id', (req, res) => {
  const { name, role, description, items } = req.body;
  db.prepare('UPDATE kits SET name = ?, role = ?, description = ?, items_json = ? WHERE id = ?').run(
    name,
    role,
    description || '',
    JSON.stringify(items || []),
    req.params.id
  );
  res.json({ id: req.params.id, name, role, description: description || '', items: items || [] });
});

app.delete('/api/kits/:id', (req, res) => {
  db.prepare('DELETE FROM kits WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

function applyMovementStockAndPossessions(mov, items, createdAt) {
  for (const item of items) {
    const qty = Number(item.quantity) || 1;
    if (mov.type === 'EXIT') {
      db.prepare('UPDATE epi_items SET stock_local = MAX(0, stock_local - ?) WHERE id = ?').run(
        qty,
        item.epi_item_id
      );
      db.prepare(`
        INSERT INTO employee_possessions (
          id, employee_id, epi_item_id, sap_item_code, item_name, ca_number,
          quantity, delivered_at, expected_return_at, movement_id, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `).run(
        uuidv4(),
        mov.employee_id,
        item.epi_item_id,
        item.sap_item_code,
        item.name,
        item.ca_number,
        qty,
        createdAt,
        addDays(createdAt, item.lifespan_days || 180),
        mov.id
      );
    } else if (mov.type === 'ENTRY') {
      if (item.return_to_stock !== false) {
        db.prepare('UPDATE epi_items SET stock_local = stock_local + ? WHERE id = ?').run(
          qty,
          item.epi_item_id
        );
      }
      if (item.possession_id) {
        db.prepare("UPDATE employee_possessions SET status = 'RETURNED' WHERE id = ?").run(
          item.possession_id
        );
      }
    }
  }
}

async function processMovementToDbAndSap(mov) {
  const existing = db.prepare('SELECT * FROM movements WHERE id = ?').get(mov.id);
  const items = Array.isArray(mov.items) ? mov.items : [];
  const createdAt = mov.created_at || new Date().toISOString();
  const approvalStatus = mov.approval_status || 'NOT_REQUIRED';

  if (!existing) {
    const initialSapStatus = approvalStatus === 'PENDING_APPROVAL' ? 'AWAITING_APPROVAL' : 'PENDING';
    db.prepare(`
      INSERT INTO movements (
        id, type, employee_id, employee_name, employee_code, employee_role, unit, reason,
        items_json, signature_data_url, photo_data_url, wo_number, approval_status,
        approved_by, approved_at, integrate_sap, sap_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      mov.id,
      mov.type,
      mov.employee_id,
      mov.employee_name,
      mov.employee_code,
      mov.employee_role,
      mov.unit,
      mov.reason,
      JSON.stringify(items),
      mov.signature_data_url || '',
      mov.photo_data_url || '',
      mov.wo_number || '',
      approvalStatus,
      mov.approved_by || null,
      mov.approved_at || null,
      mov.integrate_sap ? 1 : 0,
      initialSapStatus,
      createdAt
    );

    if (approvalStatus !== 'PENDING_APPROVAL') {
      applyMovementStockAndPossessions(mov, items, createdAt);
    }
  }

  if (approvalStatus === 'PENDING_APPROVAL') {
    return {
      id: mov.id,
      approval_status: 'PENDING_APPROVAL',
      sap_status: 'AWAITING_APPROVAL',
      sap_doc_entry: null,
      sap_doc_num: null
    };
  }

  if (!mov.integrate_sap) {
    db.prepare(`
      UPDATE movements SET sap_status = 'SKIPPED', synced_at = ? WHERE id = ?
    `).run(new Date().toISOString(), mov.id);

    return {
      id: mov.id,
      sap_status: 'SKIPPED',
      sap_doc_entry: null,
      sap_doc_num: null
    };
  }

  const sapResult = await postSapInventoryMovement(db, { ...mov, created_at: createdAt }, items);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO sync_logs (
      id, movement_id, endpoint, method, payload_json, response_json, status_code, success, error_message, created_at
    ) VALUES (?, ?, ?, 'POST', ?, ?, ?, ?, ?, ?)
  `).run(
    uuidv4(),
    mov.id,
    sapResult.endpoint,
    JSON.stringify(sapResult.payload),
    sapResult.response ? JSON.stringify(sapResult.response) : null,
    sapResult.statusCode,
    sapResult.ok ? 1 : 0,
    sapResult.error || null,
    now
  );

  if (sapResult.ok) {
    // Atualiza saldo SAP refletido
    for (const item of items) {
      const qty = Number(item.quantity) || 1;
      if (mov.type === 'EXIT') {
        db.prepare('UPDATE epi_items SET stock_sap = MAX(0, stock_sap - ?) WHERE id = ?').run(
          qty,
          item.epi_item_id
        );
      } else if (mov.type === 'ENTRY' && item.return_to_stock !== false) {
        db.prepare('UPDATE epi_items SET stock_sap = stock_sap + ? WHERE id = ?').run(
          qty,
          item.epi_item_id
        );
      }
    }

    db.prepare(`
      UPDATE movements SET
        sap_status = 'SYNCED',
        sap_doc_entry = ?,
        sap_doc_num = ?,
        sap_payload_json = ?,
        sap_response_json = ?,
        sap_error = NULL,
        synced_at = ?
      WHERE id = ?
    `).run(
      sapResult.docEntry,
      sapResult.docNum,
      JSON.stringify(sapResult.payload),
      JSON.stringify(sapResult.response),
      now,
      mov.id
    );

    return {
      id: mov.id,
      sap_status: 'SYNCED',
      sap_doc_entry: sapResult.docEntry,
      sap_doc_num: sapResult.docNum,
      sap_payload: sapResult.payload,
      sap_response: sapResult.response,
      synced_at: now
    };
  }

  db.prepare(`
    UPDATE movements SET
      sap_status = 'ERROR',
      sap_payload_json = ?,
      sap_response_json = ?,
      sap_error = ?
    WHERE id = ?
  `).run(
    JSON.stringify(sapResult.payload),
    sapResult.response ? JSON.stringify(sapResult.response) : null,
    sapResult.error || 'Erro ao integrar com SAP B1',
    mov.id
  );

  return {
    id: mov.id,
    sap_status: 'ERROR',
    sap_error: sapResult.error,
    sap_payload: sapResult.payload,
    sap_response: sapResult.response
  };
}

app.post('/api/movements/sync', async (req, res) => {
  try {
    const mov = req.body;
    const result = await processMovementToDbAndSap(mov);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/movements/:id/approve', async (req, res) => {
  try {
    const row = db.prepare('SELECT * FROM movements WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'Movimentação não encontrada.' });

    const approvedBy = req.body?.approved_by || 'Administrador';
    const now = new Date().toISOString();
    const items = JSON.parse(row.items_json || '[]');
    const mov = {
      ...row,
      items,
      integrate_sap: Boolean(row.integrate_sap),
      approval_status: 'APPROVED'
    };

    db.prepare(`
      UPDATE movements SET approval_status = 'APPROVED', approved_by = ?, approved_at = ?, sap_status = 'PENDING' WHERE id = ?
    `).run(approvedBy, now, row.id);

    applyMovementStockAndPossessions(mov, items, row.created_at);
    const result = await processMovementToDbAndSap(mov);
    res.json({ ok: true, ...result, approved_by: approvedBy, approved_at: now });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/movements/:id/reject', (req, res) => {
  const row = db.prepare('SELECT * FROM movements WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ ok: false, error: 'Movimentação não encontrada.' });
  const approvedBy = req.body?.approved_by || 'Administrador';
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE movements SET approval_status = 'REJECTED', approved_by = ?, approved_at = ?, sap_status = 'CANCELLED' WHERE id = ?
  `).run(approvedBy, now, row.id);
  res.json({ ok: true, id: row.id, approval_status: 'REJECTED', sap_status: 'CANCELLED' });
});

app.post('/api/sync/retry/:id', async (req, res) => {
  try {
    const row = db.prepare('SELECT * FROM movements WHERE id = ?').get(req.params.id);
    if (!row) {
      return res.status(404).json({ ok: false, error: 'Movimentação não encontrada.' });
    }
    const mov = {
      ...row,
      items: JSON.parse(row.items_json || '[]'),
      integrate_sap: Boolean(row.integrate_sap)
    };
    const result = await processMovementToDbAndSap(mov);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Servir Frontend compilado (produção / Railway)
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ ok: false, error: 'Endpoint não encontrado.' });
    }
    return res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[EPI-ONE Backend] Rodando em http://localhost:${PORT}`);
});

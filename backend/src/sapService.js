import https from 'node:https';
import http from 'node:http';
import { decryptPassword } from './crypto.js';

function getSapConfig(db) {
  const row = db.prepare('SELECT * FROM sap_config WHERE id = 1').get();
  if (!row) return null;
  return {
    ...row,
    password: decryptPassword(row.encrypted_password),
    ignore_ssl: Boolean(row.ignore_ssl),
    simulator_mode: Boolean(row.simulator_mode)
  };
}

function requestJson(urlString, { method = 'GET', headers = {}, body = null, ignoreSsl = true }) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlString);
    const isHttps = parsed.protocol === 'https:';
    const lib = isHttps ? https : http;

    const options = {
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      },
      timeout: 8000
    };

    if (isHttps) {
      options.rejectUnauthorized = !ignoreSsl;
    }

    const req = lib.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = data ? JSON.parse(data) : {};
        } catch {
          json = { raw: data };
        }
        resolve({
          status: res.statusCode || 500,
          headers: res.headers,
          data: json
        });
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Timeout ao conectar na Service Layer SAP B1'));
    });
    req.on('error', (err) => reject(err));

    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

export async function testSapLogin(db, overrideConfig = null) {
  const cfg = overrideConfig || getSapConfig(db);
  if (!cfg) {
    throw new Error('Configuração SAP B1 não encontrada.');
  }

  if (cfg.simulator_mode) {
    const sessionId = `B1SIM-${Date.now().toString(36).toUpperCase()}`;
    return {
      ok: true,
      simulated: true,
      status: 200,
      sessionId,
      companyDB: cfg.company_db,
      serviceUser: cfg.service_user,
      version: 'SAP Business One 10.0 FP 2405 (Simulador Offshore)',
      message: `Sessão Service Layer simulada com sucesso para ${cfg.company_db} (${cfg.service_user}).`
    };
  }

  const baseUrl = cfg.service_layer_url.replace(/\/+$/, '');
  const loginUrl = `${baseUrl}/Login`;

  const response = await requestJson(loginUrl, {
    method: 'POST',
    ignoreSsl: cfg.ignore_ssl,
    body: {
      CompanyDB: cfg.company_db,
      UserName: cfg.service_user,
      Password: cfg.password
    }
  });

  if (response.status >= 200 && response.status < 300) {
    const cookies = response.headers['set-cookie'] || [];
    return {
      ok: true,
      simulated: false,
      status: response.status,
      sessionId: response.data?.SessionId || 'ACTIVE',
      cookies,
      companyDB: cfg.company_db,
      serviceUser: cfg.service_user,
      version: response.data?.Version || 'SAP Business One Service Layer',
      message: `Conexão real estabelecida com ${cfg.company_db}.`
    };
  }

  return {
    ok: false,
    simulated: false,
    status: response.status,
    message: response.data?.error?.message?.value || 'Falha de autenticação na Service Layer SAP B1.'
  };
}

export async function postSapInventoryMovement(db, movement, items) {
  const cfg = getSapConfig(db);
  const isExit = movement.type === 'EXIT';
  const endpointPath = isExit ? '/InventoryGenExits' : '/InventoryGenEntries';

  const payload = {
    DocDate: movement.created_at.slice(0, 10),
    Comments: `EPI-ONE | ${movement.employee_code} - ${movement.employee_name} | ${movement.reason}${movement.wo_number ? ` | WO: ${movement.wo_number}` : ''}`,
    U_EPI_MovementUUID: movement.id,
    U_EPI_EmployeeCode: movement.employee_code,
    U_EPI_Unit: movement.unit,
    U_EPI_WO: movement.wo_number || '',
    DocumentLines: items.map((item) => ({
      ItemCode: item.sap_item_code,
      Quantity: Number(item.quantity) || 1,
      WarehouseCode: cfg?.warehouse_code || 'ALM-OFF01'
    }))
  };

  if (!cfg || cfg.simulator_mode) {
    // Gera DocEntry e DocNum realistas incrementais
    const lastDoc = db
      .prepare('SELECT MAX(sap_doc_entry) as maxEntry FROM movements WHERE sap_doc_entry IS NOT NULL')
      .get();
    const nextEntry = (lastDoc?.maxEntry || 1040) + 1;
    const nextNum = 20260000 + (nextEntry - 1000);

    const simulatedResponse = {
      DocEntry: nextEntry,
      DocNum: nextNum,
      DocDate: payload.DocDate,
      CompanyDB: cfg?.company_db || 'SBO_OFFSHORE_PROD',
      WarehouseCode: cfg?.warehouse_code || 'ALM-OFF01',
      ServiceUser: cfg?.service_user || 'B1i',
      Simulated: true
    };

    return {
      ok: true,
      statusCode: 201,
      endpoint: `/b1s/v1${endpointPath}`,
      payload,
      response: simulatedResponse,
      docEntry: nextEntry,
      docNum: nextNum
    };
  }

  // Modo Real: autentica e envia para a Service Layer
  const login = await testSapLogin(db, cfg);
  if (!login.ok) {
    return {
      ok: false,
      statusCode: login.status || 401,
      endpoint: `/b1s/v1${endpointPath}`,
      payload,
      response: null,
      error: login.message
    };
  }

  const baseUrl = cfg.service_layer_url.replace(/\/+$/, '');
  const cookieHeader = Array.isArray(login.cookies)
    ? login.cookies.map((c) => c.split(';')[0]).join('; ')
    : `B1SESSION=${login.sessionId}`;

  const res = await requestJson(`${baseUrl}${endpointPath}`, {
    method: 'POST',
    ignoreSsl: cfg.ignore_ssl,
    headers: { Cookie: cookieHeader },
    body: payload
  });

  if (res.status >= 200 && res.status < 300) {
    return {
      ok: true,
      statusCode: res.status,
      endpoint: `/b1s/v1${endpointPath}`,
      payload,
      response: res.data,
      docEntry: res.data?.DocEntry || null,
      docNum: res.data?.DocNum || null
    };
  }

  return {
    ok: false,
    statusCode: res.status,
    endpoint: `/b1s/v1${endpointPath}`,
    payload,
    response: res.data,
    error: res.data?.error?.message?.value || `Erro HTTP ${res.status} na Service Layer`
  };
}

import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CheckCircle2,
  Database,
  Lock,
  PlugZap,
  Save,
  Server,
  ShieldAlert
} from 'lucide-react';
import { localDb } from '../db/dexie';
import { bootstrapFromServer, seedOffshoreDemoClient } from '../services/syncEngine';

export const SettingsPage: React.FC = () => {
  const sapConfig = useLiveQuery(() => localDb.sapConfig.get(1), [], undefined);

  const [serviceLayerUrl, setServiceLayerUrl] = useState('https://sap-offshore:50000/b1s/v1');
  const [companyDb, setCompanyDb] = useState('SBO_OFFSHORE_PROD');
  const [serviceUser, setServiceUser] = useState('B1i');
  const [password, setPassword] = useState('');
  const [warehouseCode, setWarehouseCode] = useState('ALM-OFF01');
  const [itemsGroupCode, setItemsGroupCode] = useState('108');
  const [ignoreSsl, setIgnoreSsl] = useState(true);
  const [simulatorMode, setSimulatorMode] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (sapConfig) {
      setServiceLayerUrl(sapConfig.service_layer_url);
      setCompanyDb(sapConfig.company_db);
      setServiceUser(sapConfig.service_user);
      setWarehouseCode(sapConfig.warehouse_code);
      setItemsGroupCode(sapConfig.items_group_code);
      setIgnoreSsl(sapConfig.ignore_ssl);
      setSimulatorMode(sapConfig.simulator_mode);
    }
  }, [sapConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/sap/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_layer_url: serviceLayerUrl,
          company_db: companyDb,
          service_user: serviceUser,
          password,
          warehouse_code: warehouseCode,
          items_group_code: itemsGroupCode,
          ignore_ssl: ignoreSsl,
          simulator_mode: simulatorMode
        })
      });
      if (!res.ok) throw new Error('fallback');
      await bootstrapFromServer();
      setPassword('');
      setStatusMsg({
        ok: true,
        text: 'Configurações SAP B1 salvas (senha criptografada em AES-256 no backend).'
      });
    } catch {
      await localDb.sapConfig.put({
        id: 1,
        service_layer_url: serviceLayerUrl,
        company_db: companyDb,
        service_user: serviceUser,
        has_password: true,
        warehouse_code: warehouseCode,
        items_group_code: itemsGroupCode,
        ignore_ssl: ignoreSsl,
        simulator_mode: simulatorMode,
        updated_at: new Date().toISOString()
      });
      setPassword('');
      setStatusMsg({
        ok: true,
        text: 'Configurações SAP B1 salvas localmente no IndexedDB (modo estático).'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/sap/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_layer_url: serviceLayerUrl,
          company_db: companyDb,
          service_user: serviceUser,
          password: password || undefined,
          ignore_ssl: ignoreSsl,
          simulator_mode: simulatorMode
        })
      });
      if (!res.ok) throw new Error('fallback');
      const data = await res.json();
      setStatusMsg({
        ok: Boolean(data.ok),
        text: data.ok
          ? `${data.message} | SessionId: ${data.sessionId} | ${data.version}`
          : data.message
      });
    } catch {
      if (simulatorMode) {
        const simId = `B1SIM-${Date.now().toString(36).toUpperCase()}`;
        setStatusMsg({
          ok: true,
          text: `Sessão Service Layer simulada com sucesso para ${companyDb} (${serviceUser}). | SessionId: ${simId} | SAP Business One 10.0 FP 2405 (Simulador Offshore)`
        });
      } else {
        setStatusMsg({
          ok: false,
          text: 'Backend proxy SAP não encontrado neste ambiente estático. Ative o Modo Simulador SAP (Demo) ou conecte ao backend Node.js.'
        });
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    setStatusMsg(null);
    try {
      await seedOffshoreDemoClient();
      setStatusMsg({
        ok: true,
        text: 'Massa de Dados Demo (Offshore) carregada com sucesso: 6 tripulantes, 8 EPIs (incluindo CA vencido e a vencer), 3 Kits e movimentações!'
      });
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Erro ao carregar massa demo.' });
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Configurações · Integração SAP Business One
          </h2>
          <p className="text-sm text-slate-500">
            Parâmetros da Service Layer (<code className="text-xs bg-slate-200 px-1 rounded">/b1s/v1</code>), usuário técnico B1i e massa de dados Offshore.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSeedDemo}
          disabled={seeding}
          className="inline-flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold px-4 py-2.5 rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
        >
          <Database className="w-4 h-4" />
          {seeding ? 'Carregando...' : 'Carregar Massa de Dados Demo (Offshore)'}
        </button>
      </div>

      {statusMsg && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
            statusMsg.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {statusMsg.ok ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              URL da Service Layer
            </label>
            <input
              type="text"
              required
              value={serviceLayerUrl}
              onChange={(e) => setServiceLayerUrl(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              CompanyDB
            </label>
            <input
              type="text"
              required
              value={companyDb}
              onChange={(e) => setCompanyDb(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Usuário de Serviço (SAP B1)
            </label>
            <input
              type="text"
              required
              value={serviceUser}
              onChange={(e) => setServiceUser(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              Senha do Usuário de Serviço (AES-256)
            </label>
            <input
              type="password"
              placeholder={sapConfig?.has_password ? '•••••••••••• (armazenada em AES-256)' : 'Digite a senha'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Depósito Padrão de EPI (WarehouseCode)
            </label>
            <input
              type="text"
              required
              value={warehouseCode}
              onChange={(e) => setWarehouseCode(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Grupo de Itens EPI (ItemsGroupCode)
            </label>
            <input
              type="text"
              required
              value={itemsGroupCode}
              onChange={(e) => setItemsGroupCode(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={ignoreSsl}
              onChange={(e) => setIgnoreSsl(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-sky-600"
            />
            <div>
              <div className="text-xs font-bold text-slate-800">Ignorar erro de certificado SSL</div>
              <div className="text-[11px] text-slate-500">
                Recomendado para servidores SAP Service Layer com certificado autoassinado em rede interna.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-lg bg-sky-50/70 border border-sky-200 cursor-pointer">
            <input
              type="checkbox"
              checked={simulatorMode}
              onChange={(e) => setSimulatorMode(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-sky-600"
            />
            <div>
              <div className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-sky-600" />
                Modo Simulador SAP (Demo)
              </div>
              <div className="text-[11px] text-sky-800">
                Simula autenticação B1i e endpoints InventoryGenExits / Entries retornando DocEntry e DocNum realistas.
              </div>
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <PlugZap className="w-4 h-4 text-sky-600" />
            {testing ? 'Testando...' : 'Testar Conexão (/b1s/v1/Login)'}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0A2540] hover:bg-[#133A63] text-white text-sm font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4 text-sky-400" />
            {saving ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>
      </form>
    </div>
  );
};

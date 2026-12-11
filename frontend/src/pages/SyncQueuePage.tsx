import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  RefreshCw,
  Server,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { localDb } from '../db/dexie';
import { processSyncQueue, retryMovementSync } from '../services/syncEngine';

interface SyncQueuePageProps {
  isEffectiveOffline: boolean;
}

export const SyncQueuePage: React.FC<SyncQueuePageProps> = ({ isEffectiveOffline }) => {
  const syncQueue = useLiveQuery(() => localDb.syncQueue.orderBy('created_at').toArray(), [], []);
  const movements = useLiveQuery(() => localDb.movements.orderBy('created_at').reverse().toArray(), [], []);
  const syncLogs = useLiveQuery(() => localDb.syncLogs.orderBy('created_at').reverse().toArray(), [], []);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleSyncNow = async () => {
    if (isEffectiveOffline) {
      setFeedback('Sistema em Modo Offline. Desative o Modo Offline na barra superior para sincronizar.');
      return;
    }
    setSyncing(true);
    setFeedback('');
    try {
      const res = await processSyncQueue();
      setFeedback(`Sincronização FIFO concluída: ${res.synced} enviado(s), ${res.errors} erro(s).`);
    } finally {
      setSyncing(false);
    }
  };

  const handleRetry = async (id: string) => {
    setSyncing(true);
    try {
      await retryMovementSync(id);
      setFeedback('Transação reprocessada com sucesso.');
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Erro ao reprocessar.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Fila &amp; Logs de Integração SAP B1
          </h2>
          <p className="text-sm text-slate-500">
            Processamento FIFO offline-first para <code className="text-xs bg-slate-200 px-1 rounded">InventoryGenExits</code> e <code className="text-xs bg-slate-200 px-1 rounded">InventoryGenEntries</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncNow}
          disabled={syncing || isEffectiveOffline}
          className="inline-flex items-center gap-2 bg-[#0A2540] hover:bg-[#133A63] text-white text-sm font-semibold px-4 py-2.5 rounded-lg disabled:opacity-40 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 text-sky-400 ${syncing ? 'animate-spin' : ''}`} />
          Sincronizar Fila Agora ({syncQueue.length})
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-medium text-sky-900">
          {feedback}
        </div>
      )}

      {/* Fila Pendente Local */}
      {syncQueue.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <Clock className="w-4 h-4 text-amber-600" />
            Fila Offline Pendente ({syncQueue.length} aguardando envio FIFO)
          </div>
          <div className="space-y-1.5">
            {syncQueue.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white rounded-lg p-3 border border-amber-200 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-amber-700 mr-2">#{idx + 1}</span>
                  <strong>{q.movement.employee_name}</strong> · {q.movement.type === 'EXIT' ? 'Saída' : 'Entrada'} ({q.movement.items.length} itens)
                  {q.last_error && <span className="text-red-600 ml-2">({q.last_error})</span>}
                </div>
                <span className="text-slate-500">
                  {new Date(q.created_at).toLocaleTimeString('pt-BR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Histórico de Transações e Payloads SAP */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Server className="w-4 h-4 text-sky-600" />
            Transações &amp; Documentos SAP Business One ({movements.length})
          </h3>
        </div>

        <div className="divide-y divide-slate-100">
          {movements.map((m) => {
            const isExpanded = expandedId === m.id;
            const log = syncLogs.find((l) => l.movement_id === m.id);
            const payload = m.sap_payload || log?.payload;
            const response = m.sap_response || log?.response;

            return (
              <div key={m.id} className="p-4 hover:bg-slate-50/70 transition">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div
                    onClick={() => setExpandedId(isExpanded ? null : m.id)}
                    className="flex items-start gap-2.5 cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-400 mt-1" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 mt-1" />
                    )}
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {m.type === 'EXIT' ? 'InventoryGenExits (Saída)' : 'InventoryGenEntries (Entrada)'} ·{' '}
                        {m.employee_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {new Date(m.created_at).toLocaleString('pt-BR')} · {m.unit} · {m.items.length} item(ns) · UUID {m.id.slice(0, 8)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 pl-6 sm:pl-0">
                    {m.sap_status === 'SYNCED' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        DocNum {m.sap_doc_num} (Entry {m.sap_doc_entry})
                      </span>
                    )}
                    {m.sap_status === 'PENDING' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                        <Clock className="w-3.5 h-3.5" />
                        Na Fila Offline
                      </span>
                    )}
                    {m.sap_status === 'SKIPPED' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                        Apenas Local
                      </span>
                    )}
                    {m.sap_status === 'ERROR' && (
                      <>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Erro SAP
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRetry(m.id)}
                          disabled={syncing || isEffectiveOffline}
                          className="text-xs font-semibold px-3 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                        >
                          Reprocessar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pl-6 grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="bg-slate-900 text-slate-100 rounded-lg p-3 text-[11px] font-mono overflow-x-auto">
                      <div className="text-sky-400 font-bold mb-1">Payload Enviado (Service Layer)</div>
                      <pre>{JSON.stringify(payload || { info: 'Aguardando geração de payload' }, null, 2)}</pre>
                    </div>
                    <div className="bg-slate-900 text-slate-100 rounded-lg p-3 text-[11px] font-mono overflow-x-auto">
                      <div className="text-emerald-400 font-bold mb-1">Retorno SAP B1</div>
                      <pre>
                        {JSON.stringify(
                          response || (m.sap_error ? { error: m.sap_error } : { status: m.sap_status }),
                          null,
                          2
                        )}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

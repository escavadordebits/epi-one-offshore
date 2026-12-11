import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { v4 as uuidv4 } from 'uuid';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  ShieldCheck,
  Trash2,
  X,
  XCircle
} from 'lucide-react';
import { localDb } from '../db/dexie';
import {
  approveMovementOfflineFirst,
  rejectMovementOfflineFirst
} from '../services/syncEngine';
import type { AuthSession, MovementReason } from '../types';

interface ApprovalsPageProps {
  session: AuthSession;
  isEffectiveOffline: boolean;
}

export const ApprovalsPage: React.FC<ApprovalsPageProps> = ({
  session,
  isEffectiveOffline
}) => {
  const [tab, setTab] = useState<'APPROVALS' | 'REASONS'>('APPROVALS');

  const rawMovements = useLiveQuery(() => localDb.movements.toArray(), [], []);
  const rawReasons = useLiveQuery(() => localDb.movementReasons.toArray(), [], []);

  const movements = [...rawMovements].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const pendingApprovals = movements.filter((m) => m.approval_status === 'PENDING_APPROVAL');
  const reviewedMovements = movements.filter(
    (m) => m.approval_status === 'APPROVED' || m.approval_status === 'REJECTED'
  );

  const reasons = [...rawReasons].sort((a, b) => a.name.localeCompare(b.name));

  // Form Novo Motivo
  const [reasonName, setReasonName] = useState('');
  const [reasonType, setReasonType] = useState<'EXIT' | 'ENTRY'>('EXIT');
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [feedback, setFeedback] = useState('');

  const handleApprove = async (id: string) => {
    await approveMovementOfflineFirst(id, session.name, isEffectiveOffline);
    setFeedback('Movimentação aprovada e liberada para estoque/SAP B1.');
  };

  const handleReject = async (id: string) => {
    await rejectMovementOfflineFirst(id, session.name);
    setFeedback('Movimentação rejeitada.');
  };

  const handleCreateReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonName.trim()) return;

    const newReason: MovementReason = {
      id: `rsn-${uuidv4().slice(0, 8)}`,
      name: reasonName.trim(),
      movement_type: reasonType,
      requires_approval: requiresApproval,
      active: true,
      created_at: new Date().toISOString()
    };

    await localDb.movementReasons.put(newReason);
    try {
      await fetch('/api/reasons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newReason)
      });
    } catch {
      // Offline
    }

    setReasonName('');
    setRequiresApproval(true);
    setFeedback(`Motivo "${newReason.name}" cadastrado.`);
  };

  const toggleReasonApproval = async (r: MovementReason) => {
    const next = !r.requires_approval;
    await localDb.movementReasons.update(r.id, { requires_approval: next });
    try {
      await fetch(`/api/reasons/${r.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requires_approval: next })
      });
    } catch {
      // Offline
    }
  };

  const toggleReasonActive = async (r: MovementReason) => {
    const next = !r.active;
    await localDb.movementReasons.update(r.id, { active: next });
    try {
      await fetch(`/api/reasons/${r.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: next })
      });
    } catch {
      // Offline
    }
  };

  const deleteReason = async (id: string) => {
    await localDb.movementReasons.delete(id);
    try {
      await fetch(`/api/reasons/${id}`, { method: 'DELETE' });
    } catch {
      // Offline
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-sky-600" />
            Aprovações &amp; Cadastro de Motivos (Admin)
          </h2>
          <p className="text-sm text-slate-500">
            Aprove movimentações críticas (ex: dano, desgaste, extravio) e configure quais motivos exigem aprovação.
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-200/80 p-1">
          <button
            type="button"
            onClick={() => setTab('APPROVALS')}
            className={`px-4 py-2 text-sm font-semibold rounded-md transition cursor-pointer ${
              tab === 'APPROVALS' ? 'bg-white text-[#0A2540] shadow-sm' : 'text-slate-600'
            }`}
          >
            Aprovações ({pendingApprovals.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('REASONS')}
            className={`px-4 py-2 text-sm font-semibold rounded-md transition cursor-pointer ${
              tab === 'REASONS' ? 'bg-white text-[#0A2540] shadow-sm' : 'text-slate-600'
            }`}
          >
            Cadastro de Motivos ({reasons.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {tab === 'APPROVALS' ? (
        <div className="space-y-6">
          {/* Pendentes */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-amber-900 font-bold text-sm">
              <Clock className="w-4 h-4 text-amber-600" />
              Movimentações Aguardando Aprovação ({pendingApprovals.length})
            </div>
            {pendingApprovals.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Nenhuma movimentação pendente de aprovação no momento.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingApprovals.map((m) => (
                  <div key={m.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      {m.photo_data_url && (
                        <img
                          src={m.photo_data_url}
                          alt="Evidência"
                          className="w-16 h-16 object-cover rounded-lg border border-slate-200 shrink-0"
                        />
                      )}
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {m.type === 'EXIT' ? 'Saída / Entrega' : 'Entrada / Devolução'} · {m.employee_name} ({m.employee_code})
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Motivo: <strong>{m.reason}</strong> {m.wo_number ? `· WO: ${m.wo_number}` : ''} · {m.unit}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Itens: {m.items.map((i) => `${i.quantity}x ${i.sap_item_code}`).join(', ')} ·{' '}
                          {new Date(m.created_at).toLocaleString('pt-BR')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApprove(m.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        Aprovar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(m.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        Rejeitar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Histórico */}
          {reviewedMovements.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 text-sm font-bold text-slate-800">
                Histórico de Aprovações ({reviewedMovements.length})
              </div>
              <div className="divide-y divide-slate-100">
                {reviewedMovements.map((m) => (
                  <div key={m.id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{m.employee_name}</span> · {m.reason}
                      {m.wo_number ? ` · WO ${m.wo_number}` : ''}
                      <div className="text-slate-500 mt-0.5">
                        Avaliado por {m.approved_by} em{' '}
                        {m.approved_at ? new Date(m.approved_at).toLocaleString('pt-BR') : '-'}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold ${
                        m.approval_status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {m.approval_status === 'APPROVED' ? 'Aprovado' : 'Rejeitado'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* TAB CADASTRO DE MOTIVOS (VISÍVEL SOMENTE ADMIN) */
        <div className="space-y-6">
          <form onSubmit={handleCreateReason} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-600" />
              Novo Motivo de Movimentação
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Descrição do Motivo
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Substituição por Sinistro"
                  value={reasonName}
                  onChange={(e) => setReasonName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Tipo de Movimentação
                </label>
                <select
                  value={reasonType}
                  onChange={(e) => setReasonType(e.target.value as 'EXIT' | 'ENTRY')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="EXIT">Saída / Retirada</option>
                  <option value="ENTRY">Entrada / Devolução</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiresApproval}
                    onChange={(e) => setRequiresApproval(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                  Passa por aprovação?
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#133A63] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Adicionar
                </button>
              </div>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-5 py-3">Motivo</th>
                  <th className="text-left px-5 py-3">Tipo</th>
                  <th className="text-center px-5 py-3">Passa por Aprovação?</th>
                  <th className="text-center px-5 py-3">Status</th>
                  <th className="text-right px-5 py-3">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reasons.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-semibold text-slate-900">{r.name}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          r.movement_type === 'EXIT'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.movement_type === 'EXIT' ? 'Retirada / Entrega' : 'Devolução / Entrada'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleReasonApproval(r)}
                        className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full cursor-pointer transition ${
                          r.requires_approval
                            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {r.requires_approval ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Sim (Exige Aprovação)
                          </>
                        ) : (
                          'Não (Direto)'
                        )}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleReasonActive(r)}
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full cursor-pointer ${
                          r.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {r.active ? 'Ativo' : 'Inativo'}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteReason(r.id)}
                        className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

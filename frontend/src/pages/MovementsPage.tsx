import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { v4 as uuidv4 } from 'uuid';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Briefcase,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  PackagePlus,
  Plus,
  ShieldAlert,
  Trash2,
  X
} from 'lucide-react';
import { localDb } from '../db/dexie';
import { getCaStatus } from '../utils/caStatus';
import { SignaturePad } from '../components/SignaturePad';
import { recordMovementOfflineFirst } from '../services/syncEngine';
import { generateEpiTermPdf } from '../utils/pdfGenerator';
import type { Movement, MovementItem } from '../types';

interface MovementsPageProps {
  isSimulatedOffline: boolean;
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 640;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const MovementsPage: React.FC<MovementsPageProps> = ({ isSimulatedOffline }) => {
  const [tab, setTab] = useState<'EXIT' | 'ENTRY'>('EXIT');

  const employees = useLiveQuery(() => localDb.employees.orderBy('name').toArray(), [], []);
  const epiItems = useLiveQuery(() => localDb.epiItems.orderBy('sap_item_code').toArray(), [], []);
  const kits = useLiveQuery(() => localDb.kits.orderBy('name').toArray(), [], []);
  const possessions = useLiveQuery(() => localDb.possessions.toArray(), [], []);
  const allReasons = useLiveQuery(() => localDb.movementReasons.toArray(), [], []);

  const exitReasons = useMemo(
    () => allReasons.filter((r) => r.movement_type === 'EXIT' && r.active),
    [allReasons]
  );
  const entryReasons = useMemo(
    () => allReasons.filter((r) => r.movement_type === 'ENTRY' && r.active),
    [allReasons]
  );

  // State Saída (Entrega)
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [exitReasonId, setExitReasonId] = useState('');
  const [exitWoNumber, setExitWoNumber] = useState('');
  const [selectedEpiId, setSelectedEpiId] = useState('');
  const [selectedQty, setSelectedQty] = useState(1);
  const [cartItems, setCartItems] = useState<MovementItem[]>([]);
  const [integrateSap, setIntegrateSap] = useState(true);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [allowExpiredCaOverride, setAllowExpiredCaOverride] = useState(false);

  // State Entrada (Devolução)
  const [entryEmpId, setEntryEmpId] = useState('');
  const [entryReasonId, setEntryReasonId] = useState('');
  const [entryWoNumber, setEntryWoNumber] = useState('');
  const [selectedReturns, setSelectedReturns] = useState<
    Record<string, { selected: boolean; returnToStock: boolean }>
  >({});
  const [entryIntegrateSap, setEntryIntegrateSap] = useState(true);
  const [entryPhotoDataUrl, setEntryPhotoDataUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [completedMovement, setCompletedMovement] = useState<Movement | null>(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (exitReasons.length > 0 && !exitReasons.some((r) => r.id === exitReasonId)) {
      setExitReasonId(exitReasons[0].id);
    }
  }, [exitReasons, exitReasonId]);

  useEffect(() => {
    if (entryReasons.length > 0 && !entryReasons.some((r) => r.id === entryReasonId)) {
      setEntryReasonId(entryReasons[0].id);
    }
  }, [entryReasons, entryReasonId]);

  const selectedExitReason = useMemo(
    () => exitReasons.find((r) => r.id === exitReasonId),
    [exitReasons, exitReasonId]
  );

  const selectedEntryReason = useMemo(
    () => entryReasons.find((r) => r.id === entryReasonId),
    [entryReasons, entryReasonId]
  );

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmpId),
    [employees, selectedEmpId]
  );

  const entryEmployee = useMemo(
    () => employees.find((e) => e.id === entryEmpId),
    [employees, entryEmpId]
  );

  const empActivePossessions = useMemo(
    () => possessions.filter((p) => p.employee_id === selectedEmpId && p.status === 'ACTIVE'),
    [possessions, selectedEmpId]
  );

  const entryEmpPossessions = useMemo(
    () => possessions.filter((p) => p.employee_id === entryEmpId && p.status === 'ACTIVE'),
    [possessions, entryEmpId]
  );

  const expiredCaItems = useMemo(() => {
    return cartItems.filter((ci) => {
      const epi = epiItems.find((e) => e.id === ci.epi_item_id);
      return epi ? getCaStatus(epi.ca_expiry).status === 'EXPIRED' : false;
    });
  }, [cartItems, epiItems]);

  const prematureExchangeItems = useMemo(() => {
    if (!selectedEmployee) return [];
    const now = new Date();
    return cartItems.filter((ci) => {
      const active = empActivePossessions.find((p) => p.epi_item_id === ci.epi_item_id);
      if (!active) return false;
      return new Date(active.expected_return_at) > now;
    });
  }, [cartItems, empActivePossessions, selectedEmployee]);

  const handleLoadRoleKit = () => {
    if (!selectedEmployee) return;
    const matchingKit =
      kits.find((k) => k.role.toLowerCase() === selectedEmployee.role.toLowerCase()) || kits[0];
    if (!matchingKit) return;

    const loaded: MovementItem[] = [];
    for (const ref of matchingKit.items) {
      const epi = epiItems.find((e) => e.id === ref.epi_item_id);
      if (epi) {
        loaded.push({
          epi_item_id: epi.id,
          sap_item_code: epi.sap_item_code,
          name: epi.name,
          ca_number: epi.ca_number,
          quantity: ref.quantity,
          lifespan_days: epi.lifespan_days
        });
      }
    }
    setCartItems(loaded);
    setFormError('');
  };

  const handleAddItem = () => {
    if (!selectedEpiId) return;
    const epi = epiItems.find((e) => e.id === selectedEpiId);
    if (!epi) return;

    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.epi_item_id === epi.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + selectedQty };
        return copy;
      }
      return [
        ...prev,
        {
          epi_item_id: epi.id,
          sap_item_code: epi.sap_item_code,
          name: epi.name,
          ca_number: epi.ca_number,
          quantity: selectedQty,
          lifespan_days: epi.lifespan_days
        }
      ];
    });
    setSelectedEpiId('');
    setSelectedQty(1);
    setFormError('');
  };

  const handlePhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file);
    setter(compressed);
  };

  const handleConfirmExit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!selectedEmployee) {
      setFormError('Selecione um colaborador.');
      return;
    }
    if (cartItems.length === 0) {
      setFormError('Adicione pelo menos um EPI ou carregue o Kit do Cargo.');
      return;
    }
    if (expiredCaItems.length > 0 && !allowExpiredCaOverride) {
      setFormError(
        'Há item com CA vencido! Remova o item ou marque a ciência excepcional de entrega abaixo.'
      );
      return;
    }

    const requiresApproval = selectedExitReason?.requires_approval ?? false;

    setSubmitting(true);
    try {
      const movement: Movement = {
        id: uuidv4(),
        type: 'EXIT',
        employee_id: selectedEmployee.id,
        employee_name: selectedEmployee.name,
        employee_code: selectedEmployee.code,
        employee_role: selectedEmployee.role,
        unit: selectedEmployee.unit,
        reason: selectedExitReason?.name || 'Entrega de EPI',
        wo_number: exitWoNumber.trim(),
        items: cartItems,
        signature_data_url: signatureDataUrl,
        photo_data_url: photoDataUrl,
        approval_status: requiresApproval ? 'PENDING_APPROVAL' : 'NOT_REQUIRED',
        integrate_sap: integrateSap,
        sap_status: requiresApproval
          ? 'AWAITING_APPROVAL'
          : integrateSap
            ? 'PENDING'
            : 'SKIPPED',
        created_at: new Date().toISOString()
      };

      const saved = await recordMovementOfflineFirst(movement, isSimulatedOffline);
      setCompletedMovement(saved);
      setCartItems([]);
      setSignatureDataUrl('');
      setPhotoDataUrl('');
      setExitWoNumber('');
      setAllowExpiredCaOverride(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!entryEmployee) {
      setFormError('Selecione um colaborador.');
      return;
    }

    const itemsToReturn: MovementItem[] = [];
    for (const p of entryEmpPossessions) {
      const state = selectedReturns[p.id];
      if (state?.selected) {
        const epi = epiItems.find((x) => x.id === p.epi_item_id);
        itemsToReturn.push({
          epi_item_id: p.epi_item_id,
          sap_item_code: p.sap_item_code,
          name: p.item_name,
          ca_number: p.ca_number,
          quantity: p.quantity,
          lifespan_days: epi?.lifespan_days || 180,
          possession_id: p.id,
          return_to_stock: state.returnToStock
        });
      }
    }

    if (itemsToReturn.length === 0) {
      setFormError('Selecione ao menos um EPI em posse do colaborador para devolver.');
      return;
    }

    const requiresApproval = selectedEntryReason?.requires_approval ?? false;

    setSubmitting(true);
    try {
      const movement: Movement = {
        id: uuidv4(),
        type: 'ENTRY',
        employee_id: entryEmployee.id,
        employee_name: entryEmployee.name,
        employee_code: entryEmployee.code,
        employee_role: entryEmployee.role,
        unit: entryEmployee.unit,
        reason: selectedEntryReason?.name || 'Devolução de EPI',
        wo_number: entryWoNumber.trim(),
        items: itemsToReturn,
        photo_data_url: entryPhotoDataUrl,
        approval_status: requiresApproval ? 'PENDING_APPROVAL' : 'NOT_REQUIRED',
        integrate_sap: entryIntegrateSap,
        sap_status: requiresApproval
          ? 'AWAITING_APPROVAL'
          : entryIntegrateSap
            ? 'PENDING'
            : 'SKIPPED',
        created_at: new Date().toISOString()
      };

      const saved = await recordMovementOfflineFirst(movement, isSimulatedOffline);
      setCompletedMovement(saved);
      setSelectedReturns({});
      setEntryWoNumber('');
      setEntryPhotoDataUrl('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Movimentação de EPIs (NR-06 / NR-37)
          </h2>
          <p className="text-sm text-slate-500">
            Registre entregas com assinatura digital, foto, WO e devoluções mesmo 100% offline.
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-200/80 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('EXIT');
              setFormError('');
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-md transition cursor-pointer ${
              tab === 'EXIT' ? 'bg-white text-[#0A2540] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowUpFromLine className="w-4 h-4 text-sky-600" />
            Saída / Entrega
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('ENTRY');
              setFormError('');
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-md transition cursor-pointer ${
              tab === 'ENTRY' ? 'bg-white text-[#0A2540] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowDownToLine className="w-4 h-4 text-emerald-600" />
            Entrada / Devolução
          </button>
        </div>
      </div>

      {tab === 'EXIT' ? (
        <form onSubmit={handleConfirmExit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Coluna Esquerda: Seleção e Itens */}
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    1. Selecionar Colaborador / Tripulante
                  </label>
                  <select
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="">-- Selecione o colaborador --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.code} · {emp.name} ({emp.role} — {emp.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!selectedEmployee}
                  onClick={handleLoadRoleKit}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
                >
                  <Briefcase className="w-4 h-4" />
                  Carregar Kit do Cargo
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    2. Adicionar EPI Individual
                  </label>
                  <select
                    value={selectedEpiId}
                    onChange={(e) => setSelectedEpiId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Selecione um EPI --</option>
                    {epiItems.map((item) => {
                      const ca = getCaStatus(item.ca_expiry);
                      return (
                        <option key={item.id} value={item.id}>
                          {item.sap_item_code} · {item.name} (CA {item.ca_number} - {ca.label}) [Saldo: {item.stock_local}]
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="flex items-end gap-2">
                  <div className="w-20">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Qtd
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={selectedQty}
                      onChange={(e) => setSelectedQty(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    disabled={!selectedEpiId}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-[#0A2540] text-white hover:bg-[#133A63] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Incluir
                  </button>
                </div>
              </div>
            </div>

            {/* Alertas Inteligentes NR-06 */}
            {expiredCaItems.length > 0 && (
              <div className="bg-red-50 border border-red-300 rounded-xl p-4 space-y-2">
                <div className="flex items-start gap-2.5 text-red-800">
                  <AlertOctagon className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
                  <div>
                    <h4 className="text-sm font-bold">
                      Bloqueio Preventivo NR-06: Item com CA Vencido!
                    </h4>
                    <p className="text-xs text-red-700 mt-0.5">
                      Os seguintes itens estão com Certificado de Aprovação vencido:{' '}
                      <strong>{expiredCaItems.map((i) => `${i.sap_item_code} (CA ${i.ca_number})`).join(', ')}</strong>.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-red-900 cursor-pointer pl-7">
                  <input
                    type="checkbox"
                    checked={allowExpiredCaOverride}
                    onChange={(e) => setAllowExpiredCaOverride(e.target.checked)}
                    className="rounded border-red-400"
                  />
                  Autorizar entrega excepcional sob responsabilidade do TST (apenas para demonstração)
                </label>
              </div>
            )}

            {prematureExchangeItems.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-2.5 text-amber-900">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <h4 className="text-sm font-bold">Alerta de Troca Prematura (Vida Útil Vigente)</h4>
                  <p className="text-xs text-amber-800 mt-0.5">
                    O colaborador já possui em carga dentro da vida útil:{' '}
                    <strong>{prematureExchangeItems.map((i) => i.sap_item_code).join(', ')}</strong>.
                    Confirme se o motivo é dano acidental ou extravio.
                  </p>
                </div>
              </div>
            )}

            {/* Carrinho de EPIs */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">
                  EPIs Selecionados para Entrega ({cartItems.length})
                </h3>
              </div>
              {cartItems.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  Nenhum EPI adicionado. Selecione um colaborador e clique em &quot;Carregar Kit do Cargo&quot; ou adicione itens acima.
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-2.5">Código / EPI</th>
                      <th className="text-left px-4 py-2.5">CA</th>
                      <th className="text-center px-4 py-2.5">Qtd</th>
                      <th className="text-right px-4 py-2.5">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cartItems.map((ci) => {
                      const epi = epiItems.find((e) => e.id === ci.epi_item_id);
                      const ca = epi ? getCaStatus(epi.ca_expiry) : null;
                      return (
                        <tr key={ci.epi_item_id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{ci.name}</div>
                            <div className="text-xs text-slate-500">{ci.sap_item_code}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-xs font-medium text-slate-700">CA {ci.ca_number}</div>
                            {ca && (
                              <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${ca.badgeClass}`}>
                                {ca.label}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center font-bold">{ci.quantity}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setCartItems((prev) => prev.filter((x) => x.epi_item_id !== ci.epi_item_id))
                              }
                              className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Coluna Direita: Motivo, WO, Toggle SAP, Assinatura, Foto e Confirmação */}
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Motivo da Entrega
                </label>
                <select
                  value={exitReasonId}
                  onChange={(e) => setExitReasonId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {exitReasons.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} {r.requires_approval ? '(Exige Aprovação)' : ''}
                    </option>
                  ))}
                </select>
                {selectedExitReason?.requires_approval && (
                  <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-1.5">
                    <ClipboardCheck className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Este motivo exige <strong>aprovação do Administrador</strong> antes da baixa definitiva e envio ao SAP B1.
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  WO (Ordem de Serviço / Work Order)
                </label>
                <input
                  type="text"
                  placeholder="Ex: WO-2026-0451 (Opcional)"
                  value={exitWoNumber}
                  onChange={(e) => setExitWoNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Integrar movimentação de estoque no SAP Business One
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {integrateSap
                      ? 'Gerará InventoryGenExits via Service Layer (ou fila offline).'
                      : 'Movimentação interna apenas na base local do sistema.'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={integrateSap}
                  onChange={(e) => setIntegrateSap(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-sky-600 cursor-pointer"
                />
              </div>

              <SignaturePad onChange={setSignatureDataUrl} />

              {/* Foto da Entrega / Evidência */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-sky-600" />
                    Foto da Entrega / Evidência (vai no Termo)
                  </span>
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl('')}
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      Remover foto
                    </button>
                  )}
                </div>
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="Foto da entrega"
                    className="w-full h-36 object-cover rounded-lg border border-slate-200"
                  />
                ) : (
                  <label className="flex items-center justify-center gap-2 p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer transition">
                    <Camera className="w-4 h-4 text-sky-600" />
                    Tirar Foto ou Anexar Imagem
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handlePhotoChange(e, setPhotoDataUrl)}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {formError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-lg shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                {submitting ? 'Registrando...' : 'Confirmar Entrega & Gerar Termo'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        /* TAB ENTRADA / DEVOLUÇÃO */
        <form onSubmit={handleConfirmEntry} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Colaborador (Desembarque / Devolução)
              </label>
              <select
                value={entryEmpId}
                onChange={(e) => {
                  setEntryEmpId(e.target.value);
                  setSelectedReturns({});
                }}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Selecione o colaborador --</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.code} · {emp.name} ({emp.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Motivo da Devolução / Entrada
              </label>
              <select
                value={entryReasonId}
                onChange={(e) => setEntryReasonId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {entryReasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} {r.requires_approval ? '(Exige Aprovação)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                WO (Ordem de Serviço)
              </label>
              <input
                type="text"
                placeholder="Ex: WO-2026-0451 (Opcional)"
                value={entryWoNumber}
                onChange={(e) => setEntryWoNumber(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {selectedEntryReason?.requires_approval && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Este motivo de devolução exige <strong>aprovação do Administrador</strong> antes de atualizar estoque e enviar ao SAP B1.
              </span>
            </div>
          )}

          {entryEmpId && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">
                EPIs Atualmente em Posse ({entryEmpPossessions.length})
              </div>
              {entryEmpPossessions.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-400">
                  Este colaborador não possui EPIs ativos em carga.
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/60 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 text-left">Devolver</th>
                      <th className="px-4 py-2 text-left">EPI / CA</th>
                      <th className="px-4 py-2 text-left">Entregue em</th>
                      <th className="px-4 py-2 text-left">Retornar ao Estoque?</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {entryEmpPossessions.map((p) => {
                      const epi = epiItems.find((x) => x.id === p.epi_item_id);
                      const state = selectedReturns[p.id] || {
                        selected: false,
                        returnToStock: epi?.reusable ?? true
                      };
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={state.selected}
                              onChange={(e) =>
                                setSelectedReturns((prev) => ({
                                  ...prev,
                                  [p.id]: { ...state, selected: e.target.checked }
                                }))
                              }
                              className="w-4 h-4 accent-emerald-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{p.item_name}</div>
                            <div className="text-xs text-slate-500">
                              {p.sap_item_code} · CA {p.ca_number} · Qtd: {p.quantity}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {new Date(p.delivered_at).toLocaleDateString('pt-BR')}
                          </td>
                          <td className="px-4 py-3">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={state.returnToStock}
                                onChange={(e) =>
                                  setSelectedReturns((prev) => ({
                                    ...prev,
                                    [p.id]: { ...state, returnToStock: e.target.checked }
                                  }))
                                }
                                className="accent-sky-600"
                              />
                              Reutilizável / Higienizado (Soma no Saldo)
                            </label>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Foto Opcional na Devolução */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {entryPhotoDataUrl ? (
              <div className="flex items-center gap-3">
                <img
                  src={entryPhotoDataUrl}
                  alt="Evidência devolução"
                  className="w-20 h-16 object-cover rounded-lg border border-slate-200"
                />
                <button
                  type="button"
                  onClick={() => setEntryPhotoDataUrl('')}
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Remover foto
                </button>
              </div>
            ) : (
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer">
                <Camera className="w-4 h-4 text-sky-600" />
                Anexar Foto da Devolução / Avaria
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handlePhotoChange(e, setEntryPhotoDataUrl)}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={entryIntegrateSap}
                onChange={(e) => setEntryIntegrateSap(e.target.checked)}
                className="w-4 h-4 accent-sky-600"
              />
              Integrar entrada de devolução no SAP B1 (POST /b1s/v1/InventoryGenEntries)
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="bg-[#0A2540] hover:bg-[#133A63] text-white font-semibold px-6 py-2.5 rounded-lg transition cursor-pointer"
            >
              {submitting ? 'Processando...' : 'Confirmar Devolução'}
            </button>
          </div>

          {formError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {formError}
            </div>
          )}
        </form>
      )}

      {/* Modal de Sucesso & Emissão de PDF */}
      {completedMovement && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {completedMovement.type === 'EXIT' ? 'Entrega Registrada!' : 'Devolução Registrada!'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    UUID: {completedMovement.id.slice(0, 18)}...
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCompletedMovement(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-sm space-y-1.5">
              <div>
                <span className="text-slate-500">Colaborador:</span>{' '}
                <strong>{completedMovement.employee_name}</strong> ({completedMovement.employee_code})
              </div>
              {completedMovement.wo_number && (
                <div>
                  <span className="text-slate-500">WO:</span>{' '}
                  <strong>{completedMovement.wo_number}</strong>
                </div>
              )}
              <div>
                <span className="text-slate-500">Motivo:</span>{' '}
                <strong>{completedMovement.reason}</strong>
              </div>
              <div>
                <span className="text-slate-500">Itens movimentados:</span>{' '}
                <strong>{completedMovement.items.length}</strong>
              </div>
              <div>
                <span className="text-slate-500">Status:</span>{' '}
                {completedMovement.approval_status === 'PENDING_APPROVAL' ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                    Aguardando Aprovação do Administrador
                  </span>
                ) : completedMovement.sap_status === 'SYNCED' ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                    Sincronizado · DocNum {completedMovement.sap_doc_num}
                  </span>
                ) : completedMovement.sap_status === 'PENDING' ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                    Na Fila Offline (Aguardando Conexão)
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-700">
                    {completedMovement.sap_status}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => generateEpiTermPdf(completedMovement)}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0A2540] hover:bg-[#133A63] text-white font-semibold py-2.5 px-4 rounded-lg transition cursor-pointer"
              >
                <FileText className="w-4 h-4 text-sky-400" />
                Baixar / Imprimir Termo PDF (NR-06)
              </button>
              <button
                type="button"
                onClick={() => setCompletedMovement(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

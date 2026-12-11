import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { v4 as uuidv4 } from 'uuid';
import { Briefcase, Check, Plus, Trash2 } from 'lucide-react';
import { localDb } from '../db/dexie';
import type { Kit } from '../types';

export const KitsPage: React.FC = () => {
  const kits = useLiveQuery(() => localDb.kits.orderBy('name').toArray(), [], []);
  const epiItems = useLiveQuery(() => localDb.epiItems.orderBy('sap_item_code').toArray(), [], []);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !role.trim() || selectedIds.length === 0) return;

    const newKit: Kit = {
      id: `kit-${uuidv4().slice(0, 8)}`,
      name: name.trim(),
      role: role.trim(),
      description: description.trim(),
      items: selectedIds.map((id) => {
        const epi = epiItems.find((x) => x.id === id);
        return {
          epi_item_id: id,
          sap_item_code: epi?.sap_item_code || '',
          quantity: 1
        };
      })
    };

    await localDb.kits.put(newKit);
    try {
      await fetch('/api/kits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newKit)
      });
    } catch {
      // Salvo localmente offline
    }

    setName('');
    setRole('');
    setDescription('');
    setSelectedIds([]);
    setShowForm(false);
  };

  const handleDeleteKit = async (id: string) => {
    await localDb.kits.delete(id);
    try {
      await fetch(`/api/kits/${id}`, { method: 'DELETE' });
    } catch {
      // Offline
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Kits de EPI por Cargo / Função
          </h2>
          <p className="text-sm text-slate-500">
            Padronize os EPIs obrigatórios por função para entregas em 1 clique no pré-embarque.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 bg-[#0A2540] hover:bg-[#133A63] text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4 text-sky-400" />
          Novo Kit por Cargo
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreateKit} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Nome do Kit</label>
              <input
                type="text"
                required
                placeholder="Ex: Kit Instrumentação Ex"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Cargo / Função</label>
              <input
                type="text"
                required
                placeholder="Ex: Técnico de Instrumentação e Elétrica Ex"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Descrição</label>
            <input
              type="text"
              placeholder="Finalidade do kit..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-2">
              Selecione os EPIs do Kit
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {epiItems.map((epi) => {
                const checked = selectedIds.includes(epi.id);
                return (
                  <button
                    key={epi.id}
                    type="button"
                    onClick={() => toggleItem(epi.id)}
                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left text-xs transition cursor-pointer ${
                      checked
                        ? 'bg-sky-50 border-sky-400 text-sky-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate pr-2">
                      {epi.sap_item_code} · {epi.name}
                    </span>
                    {checked && <Check className="w-4 h-4 text-sky-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-600 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
            >
              Salvar Kit
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {kits.map((kit) => (
          <div key={kit.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center">
                    <Briefcase className="w-4 h-4 text-sky-700" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{kit.name}</h3>
                    <span className="text-[11px] font-semibold text-sky-700">{kit.role}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteKit(kit.id)}
                  className="text-slate-300 hover:text-red-500 cursor-pointer"
                  title="Remover Kit"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {kit.description && (
                <p className="text-xs text-slate-500 mt-3">{kit.description}</p>
              )}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Itens ({kit.items.length})
                </div>
                {kit.items.map((ref) => {
                  const epi = epiItems.find((e) => e.id === ref.epi_item_id);
                  return (
                    <div key={ref.epi_item_id} className="text-xs text-slate-700 flex items-center justify-between">
                      <span className="truncate pr-2">
                        • {epi?.name || ref.sap_item_code}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                        {ref.quantity}x
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

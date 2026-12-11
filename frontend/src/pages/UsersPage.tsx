import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { v4 as uuidv4 } from 'uuid';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Shield,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserX
} from 'lucide-react';
import { localDb } from '../db/dexie';
import { hashUserPasswordClient } from '../utils/passwordHash';
import type { AppUser, UserRole } from '../types';

const ROLE_INFO: Record<
  UserRole,
  { label: string; badge: string; desc: string }
> = {
  ADMIN: {
    label: 'Administrador',
    badge: 'bg-purple-100 text-purple-800 border-purple-200',
    desc: 'Acesso total: Dashboard, Movimentações, Cadastros, Fila SAP, Usuários & Perfis e Configurações SAP B1.'
  },
  TST: {
    label: 'Supervisor / TST',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    desc: 'Acesso SST: Dashboard, Entregas/Devoluções, Colaboradores, EPIs, Kits e Fila SAP (sem Configurações/Usuários).'
  },
  ALMOXARIFE: {
    label: 'Almoxarife / Operador',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    desc: 'Acesso restrito: Apenas lançar Retirada (Entrega) e Devolução de EPIs + Base de Conhecimento.'
  }
};

export const UsersPage: React.FC = () => {
  const rawUsers = useLiveQuery(() => localDb.users.toArray(), [], []);
  const users = [...rawUsers].sort((a, b) => a.name.localeCompare(b.name));

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('ALMOXARIFE');
  const [unit, setUnit] = useState('FPSO-01');
  const [active, setActive] = useState(true);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setEmail('');
    setPassword('');
    setRole('ALMOXARIFE');
    setUnit('FPSO-01');
    setActive(true);
    setShowForm(false);
  };

  const handleEdit = (u: AppUser) => {
    setEditingId(u.id);
    setName(u.name);
    setEmail(u.email);
    setPassword('');
    setRole(u.role);
    setUnit(u.unit);
    setActive(u.active);
    setShowForm(true);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!editingId && !password.trim()) {
      setFeedback({ ok: false, text: 'Informe uma senha inicial para o novo usuário.' });
      return;
    }

    const now = new Date().toISOString();
    const existing = editingId ? await localDb.users.get(editingId) : null;
    const passwordHash = password.trim()
      ? await hashUserPasswordClient(password.trim())
      : existing?.password_hash || '';

    const userRecord: AppUser = {
      id: editingId || `usr-${uuidv4().slice(0, 8)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password_hash: passwordHash,
      role,
      unit,
      active,
      created_at: existing?.created_at || now
    };

    await localDb.users.put(userRecord);

    try {
      if (editingId) {
        await fetch(`/api/users/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: userRecord.name,
            email: userRecord.email,
            password: password.trim() || undefined,
            role: userRecord.role,
            unit: userRecord.unit,
            active: userRecord.active
          })
        });
      } else {
        await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: userRecord.id,
            name: userRecord.name,
            email: userRecord.email,
            password: password.trim(),
            role: userRecord.role,
            unit: userRecord.unit,
            active: userRecord.active
          })
        });
      }
    } catch {
      // Persistido localmente no IndexedDB
    }

    setFeedback({
      ok: true,
      text: editingId
        ? `Usuário ${userRecord.name} atualizado com sucesso.`
        : `Usuário ${userRecord.name} (${ROLE_INFO[userRecord.role].label}) cadastrado!`
    });
    resetForm();
  };

  const toggleActive = async (u: AppUser) => {
    const nextActive = !u.active;
    await localDb.users.update(u.id, { active: nextActive });
    try {
      await fetch(`/api/users/${u.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: nextActive })
      });
    } catch {
      // Offline
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <UserCog className="w-6 h-6 text-sky-600" />
            Usuários &amp; Perfis de Acesso
          </h2>
          <p className="text-sm text-slate-500">
            Cadastre operadores e defina quem tem acesso total ou apenas lançamento de retirada e devolução de EPIs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
          className="inline-flex items-center gap-2 bg-[#0A2540] hover:bg-[#133A63] text-white text-sm font-semibold px-4 py-2.5 rounded-lg shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4 text-sky-400" />
          Novo Usuário
        </button>
      </div>

      {/* Resumo dos 3 Perfis */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(Object.keys(ROLE_INFO) as UserRole[]).map((r) => (
          <div key={r} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-1.5">
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${ROLE_INFO[r].badge}`}>
              <Shield className="w-3 h-3" />
              {ROLE_INFO[r].label}
            </span>
            <p className="text-xs text-slate-600 pt-1">{ROLE_INFO[r].desc}</p>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            {editingId ? 'Editar Usuário' : 'Cadastrar Novo Usuário'}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Nome Completo</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: João Paulo (Almoxarife P-74)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">E-mail de Acesso</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="joao.paulo@offshore-epi.com.br"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                {editingId ? 'Nova Senha (deixe em branco para manter)' : 'Senha de Acesso'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 4 caracteres"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Perfil de Acesso</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALMOXARIFE">Almoxarife / Operador (Só Retirada e Devolução)</option>
                <option value="TST">Supervisor / TST (Operacional + Dashboard + Fila SAP)</option>
                <option value="ADMIN">Administrador (Acesso Total)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Unidade Padrão</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="FPSO-01">FPSO-01</option>
                <option value="PLATAFORMA-P74">PLATAFORMA-P74</option>
                <option value="BASE-MACAE">BASE-MACAE</option>
              </select>
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
                Usuário Ativo
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-600 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {editingId ? 'Salvar Alterações' : 'Cadastrar Usuário'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de Usuários */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-3">Usuário</th>
                <th className="text-left px-5 py-3">Perfil</th>
                <th className="text-left px-5 py-3">Unidade</th>
                <th className="text-center px-5 py-3">Status</th>
                <th className="text-right px-5 py-3">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const info = ROLE_INFO[u.role] || ROLE_INFO.ALMOXARIFE;
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${info.badge}`}>
                        {info.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">{u.unit}</td>
                    <td className="px-5 py-3.5 text-center">
                      {u.active ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          <UserCheck className="w-3 h-3" />
                          Ativo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-600">
                          <UserX className="w-3 h-3" />
                          Inativo
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(u)}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(u)}
                        className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                      >
                        {u.active ? 'Desativar' : 'Ativar'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

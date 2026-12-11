import React, { useState, useEffect } from 'react';
import { Anchor, Lock, Mail, ShieldCheck, WifiOff } from 'lucide-react';
import { localDb } from '../db/dexie';
import { bootstrapFromServer } from '../services/syncEngine';
import { hashUserPasswordClient } from '../utils/passwordHash';
import type { AuthSession } from '../types';

interface LoginScreenProps {
  onLogin: (session: AuthSession) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [email, setEmail] = useState('admin@offshore-epi.com.br');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    localDb.users.count().then((c) => {
      if (c === 0) {
        bootstrapFromServer();
      }
    });
  }, []);

  const performLogin = async (targetEmail: string, targetPassword: string) => {
    setError('');
    setLoading(true);
    const cleanEmail = targetEmail.trim().toLowerCase();

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: targetPassword })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.user) {
          onLogin(data.user);
          return;
        }
      } else if (res.status === 401) {
        const errData = await res.json();
        setError(errData.message || 'Credenciais inválidas.');
        return;
      }
    } catch {
      // Offline ou ambiente estático -> autentica no IndexedDB local
    } finally {
      setLoading(false);
    }

    if ((await localDb.users.count()) === 0) {
      await bootstrapFromServer();
    }
    const localUser = await localDb.users.where('email').equals(cleanEmail).first();
    if (!localUser || !localUser.active) {
      setError('Usuário não encontrado ou inativo.');
      return;
    }
    const hash = await hashUserPasswordClient(targetPassword);
    if (localUser.password_hash !== hash) {
      setError('Senha incorreta.');
      return;
    }

    onLogin({
      id: localUser.id,
      name: localUser.name,
      email: localUser.email,
      role: localUser.role,
      unit: localUser.unit
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email, password);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#071A2F] via-[#0A2540] to-[#0F3559] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="bg-[#0A2540] px-8 py-7 text-white border-b border-sky-900/50">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center">
              <Anchor className="w-6 h-6 text-sky-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">EPI-ONE Offshore</h1>
              <p className="text-xs text-sky-200">Gestão de EPIs Offline-First &amp; SAP B1</p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] bg-sky-950/70 text-sky-200 px-2.5 py-1 rounded-full border border-sky-700/50">
            <WifiOff className="w-3 h-3 text-amber-400" />
            Operação embarcada 100% funcional mesmo sem internet
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              E-mail Corporativo
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Senha de Acesso
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
              />
            </div>
          </div>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#0A2540] hover:bg-[#12385E] text-white font-semibold py-2.5 rounded-lg transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            {loading ? 'Autenticando...' : 'Entrar no Sistema'}
          </button>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
              Acesso Rápido Demo (Senha: 123456)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@offshore-epi.com.br');
                  setPassword('123456');
                  performLogin('admin@offshore-epi.com.br', '123456');
                }}
                className="text-xs font-semibold py-1.5 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Admin (Total)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('almoxarife@offshore-epi.com.br');
                  setPassword('123456');
                  performLogin('almoxarife@offshore-epi.com.br', '123456');
                }}
                className="text-xs font-semibold py-1.5 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 cursor-pointer"
              >
                Almoxarife (Retirada/Dev.)
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

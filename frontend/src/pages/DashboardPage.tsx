import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CloudOff,
  HardHat,
  PackageMinus,
  ShieldAlert,
  TrendingUp
} from 'lucide-react';
import { localDb } from '../db/dexie';
import { getCaStatus } from '../utils/caStatus';
import type { PageId } from '../types';

interface DashboardPageProps {
  onNavigate: (page: PageId) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const movements = useLiveQuery(() => localDb.movements.toArray(), [], []);
  const possessions = useLiveQuery(() => localDb.possessions.toArray(), [], []);
  const epiItems = useLiveQuery(() => localDb.epiItems.toArray(), [], []);
  const syncQueue = useLiveQuery(() => localDb.syncQueue.toArray(), [], []);

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  const deliveriesThisMonth = movements.filter((m) => {
    if (m.type !== 'EXIT') return false;
    const d = new Date(m.created_at);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  }).length;

  const activePossessions = possessions.filter((p) => p.status === 'ACTIVE');
  const totalInPossession = activePossessions.reduce((acc, p) => acc + p.quantity, 0);

  const caAlerts = epiItems
    .map((item) => ({ item, ca: getCaStatus(item.ca_expiry) }))
    .filter((x) => x.ca.status !== 'VALID');

  const lowStockItems = epiItems.filter((item) => item.stock_local <= item.min_stock);

  // Consumo por Unidade / Centro de Custo
  const unitCounts: Record<string, number> = {
    'FPSO-01': 0,
    'PLATAFORMA-P74': 0,
    'BASE-MACAE': 0
  };
  for (const m of movements) {
    if (m.type === 'EXIT') {
      const qty = m.items.reduce((s, i) => s + i.quantity, 0);
      unitCounts[m.unit] = (unitCounts[m.unit] || 0) + qty;
    }
  }
  const maxUnitQty = Math.max(1, ...Object.values(unitCounts));

  // Trocas previstas para os próximos 7 dias
  const in7Days = new Date();
  in7Days.setDate(in7Days.getDate() + 7);
  const upcomingReplacements = activePossessions
    .filter((p) => {
      const exp = new Date(p.expected_return_at);
      return exp <= in7Days;
    })
    .sort((a, b) => new Date(a.expected_return_at).getTime() - new Date(b.expected_return_at).getTime());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Sinaleira SST Offshore
          </h2>
          <p className="text-sm text-slate-500">
            Visão consolidada de entregas NR-06 / NR-37, validade de CAs, estoque e fila de sincronização SAP B1.
          </p>
        </div>
        <button
          onClick={() => onNavigate('movements')}
          className="inline-flex items-center gap-2 bg-[#0A2540] hover:bg-[#133A63] text-white text-sm font-semibold px-4 py-2.5 rounded-lg shadow-sm transition cursor-pointer"
        >
          <HardHat className="w-4 h-4 text-sky-400" />
          Nova Entrega de EPI
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Entregas no Mês</span>
            <TrendingUp className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{deliveriesThisMonth}</div>
          <p className="text-xs text-slate-500 mt-1">Termos emitidos no período</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Em Posse da Tripulação</span>
            <HardHat className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{totalInPossession}</div>
          <p className="text-xs text-slate-500 mt-1">EPIs ativos com colaboradores</p>
        </div>

        <div
          onClick={() => onNavigate('items')}
          className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm cursor-pointer hover:border-amber-300 transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Alertas de CA</span>
            <ShieldAlert className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-red-600">{caAlerts.length}</div>
          <p className="text-xs text-slate-500 mt-1">Vencido ou vencendo em 30d</p>
        </div>

        <div
          onClick={() => onNavigate('items')}
          className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm cursor-pointer hover:border-amber-300 transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Estoque Mínimo</span>
            <PackageMinus className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-amber-600">{lowStockItems.length}</div>
          <p className="text-xs text-slate-500 mt-1">Itens abaixo do mínimo</p>
        </div>

        <div
          onClick={() => onNavigate('sync')}
          className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm cursor-pointer hover:border-sky-300 transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Fila Offline (SAP)</span>
            <CloudOff className={`w-4 h-4 ${syncQueue.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`} />
          </div>
          <div className={`mt-2 text-3xl font-bold ${syncQueue.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
            {syncQueue.length}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {syncQueue.length > 0 ? 'Pendentes de envio FIFO' : 'Tudo sincronizado'}
          </p>
        </div>
      </div>

      {/* Gráfico + Trocas Previstas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gráfico de Consumo por Unidade / Centro de Custo */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Consumo de EPIs por Unidade / Centro de Custo
              </h3>
              <p className="text-xs text-slate-500">
                Distribuição de itens entregues por embarcação, plataforma e base portuária
              </p>
            </div>
          </div>

          <div className="space-y-4 mt-4">
            {Object.entries(unitCounts).map(([unit, qty]) => {
              const pct = Math.round((qty / maxUnitQty) * 100);
              return (
                <div key={unit} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-700">{unit}</span>
                    <span className="font-bold text-slate-900">{qty} itens</span>
                  </div>
                  <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#0A2540] to-sky-500 rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(pct, qty > 0 ? 8 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Alertas de CA em destaque */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Monitoramento Crítico de CAs e Estoque
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {caAlerts.map(({ item, ca }) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      ca.status === 'EXPIRED' ? 'text-red-600' : 'text-amber-600'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {item.sap_item_code} · CA {item.ca_number}
                    </div>
                    <span className={`inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${ca.badgeClass}`}>
                      {ca.label}
                    </span>
                  </div>
                </div>
              ))}
              {lowStockItems.map((item) => (
                <div
                  key={`low-${item.id}`}
                  className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/60 border border-amber-200"
                >
                  <PackageMinus className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-amber-800 mt-0.5">
                      Saldo Local: <strong>{item.stock_local}</strong> (Mínimo: {item.min_stock})
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Lista rápida de trocas previstas nos próximos 7 dias */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <CalendarClock className="w-5 h-5 text-sky-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">Trocas Previstas (7 dias)</h3>
              <p className="text-xs text-slate-500">Baseado na vida útil NR-06</p>
            </div>
          </div>

          {upcomingReplacements.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-slate-400">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
              <p className="text-sm font-medium text-slate-600">Nenhuma troca vencendo nos próximos 7 dias.</p>
            </div>
          ) : (
            <div className="space-y-3 mt-2">
              {upcomingReplacements.map((p) => {
                const days = Math.ceil(
                  (new Date(p.expected_return_at).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
                );
                return (
                  <div
                    key={p.id}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100/70 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">{p.item_name}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          days <= 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {days <= 0 ? 'Vencida' : `Em ${days}d`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {p.sap_item_code} · CA {p.ca_number} · Prev: {new Date(p.expected_return_at).toLocaleDateString('pt-BR')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

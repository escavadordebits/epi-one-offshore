import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  FileText,
  HardHat,
  Search,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { localDb } from '../db/dexie';
import { generateEpiTermPdf } from '../utils/pdfGenerator';
import type { Employee } from '../types';

export const EmployeesPage: React.FC = () => {
  const employees = useLiveQuery(() => localDb.employees.orderBy('name').toArray(), [], []);
  const possessions = useLiveQuery(() => localDb.possessions.toArray(), [], []);
  const movements = useLiveQuery(() => localDb.movements.orderBy('created_at').reverse().toArray(), [], []);

  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return employees.filter((e) => {
      const matchUnit = unitFilter === 'ALL' || e.unit === unitFilter;
      const matchSearch =
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q) ||
        e.unit.toLowerCase().includes(q);
      return matchUnit && matchSearch;
    });
  }, [employees, search, unitFilter]);

  const empPossessions = useMemo(() => {
    if (!selectedEmp) return [];
    return possessions.filter((p) => p.employee_id === selectedEmp.id && p.status === 'ACTIVE');
  }, [possessions, selectedEmp]);

  const empMovements = useMemo(() => {
    if (!selectedEmp) return [];
    return movements.filter((m) => m.employee_id === selectedEmp.id);
  }, [movements, selectedEmp]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Colaboradores &amp; Tripulação Offshore
          </h2>
          <p className="text-sm text-slate-500">
            Sincronizado via <code className="text-xs bg-slate-200 px-1.5 py-0.5 rounded">GET /b1s/v1/EmployeesInfo</code>. Acesse a Ficha Individual e termos assinados.
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar por nome, matrícula, cargo ou unidade..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todas as Unidades</option>
          <option value="FPSO-01">FPSO-01</option>
          <option value="PLATAFORMA-P74">PLATAFORMA-P74</option>
          <option value="BASE-MACAE">BASE-MACAE</option>
        </select>
      </div>

      {/* Tabela de Colaboradores */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-3">Matrícula / Colaborador</th>
                <th className="text-left px-5 py-3">Cargo / Função</th>
                <th className="text-left px-5 py-3">Unidade</th>
                <th className="text-center px-5 py-3">EPIs em Posse</th>
                <th className="text-center px-5 py-3">Status</th>
                <th className="text-right px-5 py-3">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((emp) => {
                const activeCount = possessions.filter(
                  (p) => p.employee_id === emp.id && p.status === 'ACTIVE'
                ).length;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{emp.name}</div>
                      <div className="text-xs text-slate-500">
                        {emp.code} · SAP ID #{emp.sap_employee_id}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="text-slate-800 font-medium">{emp.role}</div>
                      <div className="text-xs text-slate-500">{emp.department}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                        {emp.unit}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-center font-bold text-slate-800">{activeCount}</td>
                    <td className="px-5 py-3.5 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                        <UserCheck className="w-3 h-3" />
                        Ativo
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEmp(emp)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0A2540] text-white hover:bg-[#133A63] cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-sky-400" />
                        Ficha Individual
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Ficha Individual do Colaborador */}
      {selectedEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="bg-[#0A2540] text-white px-6 py-4 flex items-center justify-between sticky top-0 z-10">
              <div>
                <h3 className="text-lg font-bold">{selectedEmp.name}</h3>
                <p className="text-xs text-sky-200">
                  {selectedEmp.code} · {selectedEmp.role} · {selectedEmp.unit}
                </p>
              </div>
              <button
                onClick={() => setSelectedEmp(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div>
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2 mb-3">
                  <HardHat className="w-4 h-4 text-sky-600" />
                  EPIs Atualmente em Posse ({empPossessions.length})
                </h4>
                {empPossessions.length === 0 ? (
                  <div className="p-4 rounded-lg bg-slate-50 text-xs text-slate-500 border border-slate-200">
                    Nenhum EPI ativo em posse deste colaborador.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                        <tr>
                          <th className="text-left px-3 py-2">EPI</th>
                          <th className="text-left px-3 py-2">CA</th>
                          <th className="text-center px-3 py-2">Qtd</th>
                          <th className="text-left px-3 py-2">Entrega</th>
                          <th className="text-left px-3 py-2">Prev. Troca</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {empPossessions.map((p) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2.5 font-semibold text-slate-800">
                              {p.item_name}
                              <div className="text-[11px] text-slate-400 font-normal">{p.sap_item_code}</div>
                            </td>
                            <td className="px-3 py-2.5">CA {p.ca_number}</td>
                            <td className="px-3 py-2.5 text-center font-bold">{p.quantity}</td>
                            <td className="px-3 py-2.5">
                              {new Date(p.delivered_at).toLocaleDateString('pt-BR')}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-sky-700">
                              {new Date(p.expected_return_at).toLocaleDateString('pt-BR')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2 mb-3">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  Histórico de Termos e Movimentações ({empMovements.length})
                </h4>
                {empMovements.length === 0 ? (
                  <div className="p-4 rounded-lg bg-slate-50 text-xs text-slate-500 border border-slate-200">
                    Nenhuma movimentação registrada.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {empMovements.map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            {m.type === 'EXIT' ? 'Entrega de EPI' : 'Devolução de EPI'} · {m.reason}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {new Date(m.created_at).toLocaleString('pt-BR')} · {m.items.length} item(ns) ·{' '}
                            {m.sap_doc_num ? `SAP DocNum ${m.sap_doc_num}` : `Status SAP: ${m.sap_status}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => generateEpiTermPdf(m)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
                        >
                          <FileText className="w-3.5 h-3.5 text-sky-600" />
                          Baixar Termo PDF
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

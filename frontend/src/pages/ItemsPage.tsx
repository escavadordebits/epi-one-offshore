import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Barcode, Package, Search } from 'lucide-react';
import { localDb } from '../db/dexie';
import { getCaStatus } from '../utils/caStatus';

export const ItemsPage: React.FC = () => {
  const epiItems = useLiveQuery(() => localDb.epiItems.orderBy('sap_item_code').toArray(), [], []);
  const [search, setSearch] = useState('');
  const [barcodeMsg, setBarcodeMsg] = useState('');

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return epiItems;
    return epiItems.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.sap_item_code.toLowerCase().includes(q) ||
        i.ca_number.includes(q) ||
        (i.barcode && i.barcode.includes(q))
    );
  }, [epiItems, search]);

  const simulateBarcodeScan = () => {
    if (epiItems.length === 0) return;
    const randomItem = epiItems[Math.floor(Math.random() * epiItems.length)];
    setSearch(randomItem.barcode || randomItem.sap_item_code);
    setBarcodeMsg(`Leitura simulada: ${randomItem.barcode} (${randomItem.sap_item_code})`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Catálogo de EPIs &amp; Saldos (SAP B1)
          </h2>
          <p className="text-sm text-slate-500">
            Sincronizado via <code className="text-xs bg-slate-200 px-1.5 py-0.5 rounded">GET /b1s/v1/Items</code>. Comparativo de saldo local offline vs. saldo SAP B1.
          </p>
        </div>

        <button
          type="button"
          onClick={simulateBarcodeScan}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-xs cursor-pointer"
        >
          <Barcode className="w-4 h-4 text-sky-600" />
          Simular Leitura Código de Barras
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Filtrar por código SAP, descrição, nº CA ou código de barras..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setBarcodeMsg('');
            }}
            className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
          />
        </div>
        {barcodeMsg && (
          <div className="text-xs text-sky-700 font-medium flex items-center justify-between">
            <span>{barcodeMsg}</span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setBarcodeMsg('');
              }}
              className="underline cursor-pointer"
            >
              Limpar filtro
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-3">Código SAP / Descrição</th>
                <th className="text-left px-5 py-3">Nº CA &amp; Validade</th>
                <th className="text-center px-5 py-3">Vida Útil</th>
                <th className="text-center px-5 py-3">Saldo Local</th>
                <th className="text-center px-5 py-3">Saldo SAP</th>
                <th className="text-center px-5 py-3">Mínimo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const ca = getCaStatus(item.ca_expiry);
                const isLow = item.stock_local <= item.min_stock;
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <div className="flex items-start gap-2.5">
                        <Package className="w-4 h-4 text-sky-600 shrink-0 mt-1" />
                        <div>
                          <div className="font-semibold text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500">
                            {item.sap_item_code} · {item.category} · EAN {item.barcode}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="text-xs font-bold text-slate-800">CA {item.ca_number}</div>
                      <span className={`inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${ca.badgeClass}`}>
                        {ca.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-center text-xs font-medium text-slate-600">
                      {item.lifespan_days} dias
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <span
                        className={`font-bold text-sm ${isLow ? 'text-amber-600' : 'text-slate-900'}`}
                      >
                        {item.stock_local}
                      </span>{' '}
                      <span className="text-xs text-slate-400">{item.unit_measure}</span>
                    </td>
                    <td className="px-5 py-3.5 text-center font-semibold text-slate-700">
                      {item.stock_sap} <span className="text-xs text-slate-400">{item.unit_measure}</span>
                    </td>
                    <td className="px-5 py-3.5 text-center text-xs text-slate-500">
                      {item.min_stock}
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

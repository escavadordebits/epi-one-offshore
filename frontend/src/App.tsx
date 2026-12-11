import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Anchor,
  ArrowLeftRight,
  BookOpen,
  Briefcase,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Users,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { localDb } from './db/dexie';
import { bootstrapFromServer, processSyncQueue } from './services/syncEngine';
import { LoginScreen } from './components/LoginScreen';
import { DashboardPage } from './pages/DashboardPage';
import { MovementsPage } from './pages/MovementsPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { ItemsPage } from './pages/ItemsPage';
import { KitsPage } from './pages/KitsPage';
import { SyncQueuePage } from './pages/SyncQueuePage';
import { KnowledgeBasePage } from './pages/KnowledgeBasePage';
import { SettingsPage } from './pages/SettingsPage';
import type { PageId } from './types';

export function App() {
  const [userEmail, setUserEmail] = useState<string | null>(() =>
    localStorage.getItem('epi_one_user')
  );
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [browserOnline, setBrowserOnline] = useState<boolean>(navigator.onLine);
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const syncQueueCount = useLiveQuery(() => localDb.syncQueue.count(), [], 0);
  const isEffectiveOffline = !browserOnline || simulatedOffline;

  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Carrega dados iniciais do backend para IndexedDB ao iniciar
  useEffect(() => {
    if (userEmail && !isEffectiveOffline) {
      bootstrapFromServer();
    }
  }, [userEmail]);

  // Ao voltar para Online, dispara processamento automático FIFO da fila
  useEffect(() => {
    if (userEmail && !isEffectiveOffline) {
      processSyncQueue();
    }
  }, [userEmail, isEffectiveOffline]);

  const handleLogin = (email: string) => {
    localStorage.setItem('epi_one_user', email);
    setUserEmail(email);
  };

  const handleLogout = () => {
    localStorage.removeItem('epi_one_user');
    setUserEmail(null);
  };

  if (!userEmail) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const navItems: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard SST', icon: LayoutDashboard },
    { id: 'movements', label: 'Entregas & Devoluções', icon: ArrowLeftRight },
    { id: 'employees', label: 'Colaboradores', icon: Users },
    { id: 'items', label: 'Itens de EPI & Saldos', icon: Package },
    { id: 'kits', label: 'Kits por Cargo', icon: Briefcase },
    { id: 'sync', label: 'Fila & Logs SAP', icon: RefreshCw },
    { id: 'knowledge', label: 'Base de Conhecimento', icon: BookOpen },
    { id: 'settings', label: 'Integração SAP B1', icon: Settings }
  ];

  const navigate = (page: PageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      {/* Barra Superior Fixa (Status de Rede + Simulador Offline + Fila de Sync) */}
      <header className="sticky top-0 z-40 h-14 bg-[#0A2540] text-white border-b border-sky-900/60 px-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center">
              <Anchor className="w-4 h-4 text-sky-400" />
            </div>
            <div className="leading-tight">
              <span className="font-bold text-sm tracking-tight">EPI-ONE Offshore</span>
              <span className="hidden sm:inline text-[11px] text-sky-300 ml-2">
                SAP Business One · NR-06 / NR-37
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Status de Rede */}
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
              isEffectiveOffline
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
            }`}
          >
            {isEffectiveOffline ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                <span>Offline - Modo Embarcado</span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span>Online</span>
              </>
            )}
          </div>

          {/* Botão Simular Modo Offline */}
          <button
            type="button"
            onClick={() => setSimulatedOffline((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              simulatedOffline
                ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
            }`}
          >
            {simulatedOffline ? 'Voltar Online' : 'Simular Modo Offline'}
          </button>

          {/* Contador Fila de Sync */}
          <button
            type="button"
            onClick={() => navigate('sync')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              syncQueueCount > 0
                ? 'bg-amber-600/90 text-white border-amber-400 hover:bg-amber-600'
                : 'bg-white/10 text-sky-100 border-white/20 hover:bg-white/20'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncQueueCount > 0 ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline">Fila de Sync</span> ({syncQueueCount} pendentes)
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar Lateral */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-14 left-0 z-30 block' : 'hidden'
          } lg:block w-64 bg-white border-r border-slate-200 shrink-0 flex flex-col justify-between`}
        >
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-[#0A2540] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-sky-400' : 'text-slate-500'}`} />
                    {item.label}
                  </span>
                  {item.id === 'sync' && syncQueueCount > 0 && (
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-white">
                      {syncQueueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2">
            <div className="text-xs text-slate-600 truncate font-medium">{userEmail}</div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-red-600 py-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:border-red-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair da Sessão
            </button>
          </div>
        </aside>

        {/* Área Principal */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            {activePage === 'dashboard' && <DashboardPage onNavigate={navigate} />}
            {activePage === 'movements' && <MovementsPage isSimulatedOffline={isEffectiveOffline} />}
            {activePage === 'employees' && <EmployeesPage />}
            {activePage === 'items' && <ItemsPage />}
            {activePage === 'kits' && <KitsPage />}
            {activePage === 'sync' && <SyncQueuePage isEffectiveOffline={isEffectiveOffline} />}
            {activePage === 'knowledge' && <KnowledgeBasePage />}
            {activePage === 'settings' && <SettingsPage />}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;

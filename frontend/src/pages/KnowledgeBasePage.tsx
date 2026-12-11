import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  CheckSquare,
  FileText,
  Layers,
  Search,
  Server,
  ShieldCheck,
  Square,
  Users,
  WifiOff
} from 'lucide-react';

interface KbArticle {
  id: string;
  category: string;
  title: string;
  summary: string;
  keywords: string[];
  content: string[];
}

const ARTICLES: KbArticle[] = [
  {
    id: 'offline-arch',
    category: 'arquitetura',
    title: 'Visão Geral e Arquitetura Offline-First',
    summary: 'Como o EPI-ONE opera sem internet em plataformas, FPSOs e embarcações com IndexedDB e fila FIFO.',
    keywords: ['offline', 'indexeddb', 'dexie', 'fifo', 'fila', 'embarcado', 'plataforma', 'sync'],
    content: [
      'Em operações Offshore (plataformas, FPSOs e embarcações de apoio marítimo), a conectividade via satélite ou rádio pode sofrer quedas frequentes. Por isso, o EPI-ONE foi projetado com arquitetura Offline-First.',
      'Armazenamento Local (IndexedDB via Dexie.js): Todos os cadastros de colaboradores, catálogo de EPIs, kits por cargo, entregas, devoluções e assinaturas digitais são gravados instantaneamente no navegador local, garantindo latência zero.',
      'Fila de Sincronização Automática (FIFO): Quando o sistema está em "Offline - Modo Embarcado", cada entrega ou devolução incrementa o contador "Fila de Sync (X pendentes)". Assim que a conexão retorna, o motor de sincronização envia as transações na ordem exata de criação (First-In, First-Out) para a API central e para o SAP Business One.'
    ]
  },
  {
    id: 'sap-integration',
    category: 'sap',
    title: 'Integração com SAP Business One (Service Layer)',
    summary: 'Entenda os endpoints EmployeesInfo, Items, InventoryGenExits, InventoryGenEntries e o usuário B1i.',
    keywords: ['sap', 'service layer', 'b1i', 'employeesinfo', 'items', 'inventorygenexits', 'inventorygenentries', 'docnum'],
    content: [
      'Consulta de Cadastros: O sistema consome /b1s/v1/EmployeesInfo (Colaboradores) e /b1s/v1/Items (Itens de EPI e saldos) utilizando o usuário técnico de serviço (ex: B1i), cuja senha é armazenada criptografada em AES-256 no backend.',
      'Saída de Mercadorias (Entrega de EPI): Ao confirmar uma entrega com o toggle "Integrar movimentação de estoque no SAP Business One" ativado, o sistema dispara POST /b1s/v1/InventoryGenExits baixando o estoque no depósito configurado (ex: ALM-OFF01) e gravando o DocEntry e DocNum retornados.',
      'Entrada de Mercadorias (Devolução): No desembarque ou devolução de itens reutilizáveis/higienizáveis, o sistema dispara POST /b1s/v1/InventoryGenEntries. Caso o toggle de integração seja desmarcado, a movimentação fica registrada apenas localmente.',
      'Modo Simulador SAP (Demo): Permite demonstrar todo o fluxo end-to-end com geração realista de DocEntry e DocNum mesmo sem acesso de rede a um servidor SAP B1.'
    ]
  },
  {
    id: 'deliveries-nr06',
    category: 'entregas',
    title: 'Gestão de Entregas, Kits por Cargo e Trava de CA (NR-06 / NR-37)',
    summary: 'Entregas em 1 clique com Kits por Cargo, alertas de CA vencido, troca prematura e Termo PDF.',
    keywords: ['entrega', 'kit', 'cargo', 'ca', 'vencido', 'troca prematura', 'nr-06', 'nr-37', 'assinatura', 'pdf'],
    content: [
      'Kits por Cargo em 1 Clique: Após selecionar o colaborador na tela de Movimentação, clique em "Carregar Kit do Cargo" para preencher automaticamente todos os EPIs obrigatórios da função (ex: Kit Embarque Básico, Kit Movimentação de Carga ou Kit Trabalho em Altura).',
      'Travas Inteligentes NR-06: O sistema valida automaticamente a data de validade do Certificado de Aprovação (CA) — exibindo alerta vermelho para CAs vencidos (ex: Respirador H2S CA 12011) — e alerta amarelo de Troca Prematura quando o colaborador já possui o mesmo EPI dentro do prazo de vida útil.',
      'Assinatura Digital e PDF Instantâneo: O colaborador assina diretamente na tela (mouse ou touch). Mesmo sem internet, o sistema gera na hora o Termo de Responsabilidade e Entrega de EPI (NR-06 / NR-37) em PDF com UUID de rastreabilidade e imagem da assinatura.'
    ]
  },
  {
    id: 'returns-possession',
    category: 'devolucoes',
    title: 'Devoluções, Posse do Colaborador e Ficha Individual',
    summary: 'Controle completo dos EPIs em carga por tripulante e registro de devoluções no desembarque.',
    keywords: ['devolução', 'desembarque', 'posse', 'ficha individual', 'colaborador', 'histórico'],
    content: [
      'Ficha Individual do Colaborador: No menu Colaboradores, clique em "Ficha Individual" para visualizar todos os EPIs atualmente em posse do tripulante, a data prevista de troca e o histórico completo de termos assinados (com reimpressão de PDF a qualquer momento).',
      'Devolução / Desembarque: Na aba "Entrada / Devolução" do menu Movimentação, selecione o colaborador para listar seus EPIs ativos. Marque os itens devolvidos e indique se são reutilizáveis/higienizáveis para retornar ao saldo de estoque local e SAP.'
    ]
  }
];

const DEMO_STEPS = [
  {
    id: 'step-1',
    title: '1. Carregar massa Offshore',
    desc: 'Acesse Configurações -> Integração SAP e clique em "Carregar Massa de Dados Demo (Offshore)" (ou use a carga automática inicial).'
  },
  {
    id: 'step-2',
    title: '2. Testar conexão SAP B1',
    desc: 'Na mesma tela, clique em "Testar Conexão" para validar o login /b1s/v1/Login com o usuário B1i (Simulador ou Real).'
  },
  {
    id: 'step-3',
    title: '3. Ativar Modo Offline',
    desc: 'Clique no botão "Simular Modo Offline" na barra superior e observe o indicador mudar para Offline - Modo Embarcado.'
  },
  {
    id: 'step-4',
    title: '4. Fazer entrega com Kit + Assinatura + PDF',
    desc: 'Vá em Movimentação -> Saída, selecione um colaborador, clique em "Carregar Kit do Cargo", colete a assinatura na tela, confirme e baixe o Termo PDF. Veja a Fila de Sync subir.'
  },
  {
    id: 'step-5',
    title: '5. Voltar Online e acompanhar envio ao SAP B1',
    desc: 'Desative o Modo Offline na barra superior. A fila FIFO sincroniza automaticamente e gera o DocNum na tela "Fila & Logs SAP".'
  }
];

export const KnowledgeBasePage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('epi_one_demo_checklist');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem('epi_one_demo_checklist', JSON.stringify(checkedSteps));
  }, [checkedSteps]);

  const toggleStep = (id: string) => {
    setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredArticles = useMemo(() => {
    const q = search.toLowerCase().trim();
    return ARTICLES.filter((a) => {
      const matchCat = activeCategory === 'all' || a.category === activeCategory;
      const matchQ =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.content.some((c) => c.toLowerCase().includes(q)) ||
        a.keywords.some((k) => k.includes(q));
      return matchCat && matchQ;
    });
  }, [search, activeCategory]);

  const showDemoChecklist =
    activeCategory === 'all' || activeCategory === 'demo';

  const completedCount = DEMO_STEPS.filter((s) => checkedSteps[s.id]).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-sky-600" />
            Base de Conhecimento &amp; Guia de Uso
          </h2>
          <p className="text-sm text-slate-500">
            Documentação interativa 100% embutida e disponível offline a bordo.
          </p>
        </div>
      </div>

      {/* Busca e Categorias */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar por palavra-chave (ex: offline, FIFO, B1i, NR-06, CA, PDF, Kit)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Todos os Tópicos', icon: Layers },
            { id: 'arquitetura', label: 'Arquitetura Offline-First', icon: WifiOff },
            { id: 'sap', label: 'Integração SAP B1', icon: Server },
            { id: 'entregas', label: 'Entregas, Kits & NR-06', icon: ShieldCheck },
            { id: 'devolucoes', label: 'Devoluções & Ficha', icon: Users },
            { id: 'demo', label: 'Roteiro de Demo', icon: FileText }
          ].map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#0A2540] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Artigos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filteredArticles.map((art) => (
          <div key={art.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900">{art.title}</h3>
            <p className="text-xs font-medium text-sky-700 bg-sky-50 px-3 py-2 rounded-lg border border-sky-100">
              {art.summary}
            </p>
            <div className="space-y-2.5 text-sm text-slate-600 leading-relaxed">
              {art.content.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Roteiro Guiado de Demonstração (Checklist Interativo) */}
      {showDemoChecklist && (
        <div className="bg-gradient-to-br from-[#0A2540] to-[#12385E] text-white rounded-2xl p-6 shadow-md space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold">
                Roteiro Guiado de Demonstração (Passo a Passo)
              </h3>
              <p className="text-xs text-sky-200">
                Checklist interativo para apresentar o fluxo completo Offline-First + SAP B1 em reuniões comerciais.
              </p>
            </div>
            <div className="text-xs font-bold bg-sky-500/20 border border-sky-400/40 px-3 py-1.5 rounded-full">
              {completedCount} / {DEMO_STEPS.length} concluídos
            </div>
          </div>

          <div className="space-y-2.5">
            {DEMO_STEPS.map((step) => {
              const done = Boolean(checkedSteps[step.id]);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition flex items-start gap-3 cursor-pointer ${
                    done
                      ? 'bg-emerald-500/15 border-emerald-400/40'
                      : 'bg-white/5 border-white/15 hover:bg-white/10'
                  }`}
                >
                  {done ? (
                    <CheckSquare className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className={`text-sm font-bold ${done ? 'line-through text-emerald-200' : 'text-white'}`}>
                      {step.title}
                    </div>
                    <div className="text-xs text-sky-100/80 mt-0.5">{step.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

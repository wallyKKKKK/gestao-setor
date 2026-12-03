'use client';

import {
  ArrowUpRight,
  BadgePercent,
  Bell,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  Clock3,
  Database,
  FileText,
  LayoutGrid,
  ListTodo,
  NotebookPen,
  PackageSearch,
  PackageX,
  Search,
  ShoppingCart,
  Shuffle,
  Tags,
  Truck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { AppSection } from '@/app/components/app-sidebar';
import { getSectionTheme } from '@/lib/section-theme';

interface DailyOverview {
  todayTasks: number;
  overdueTasks: number;
  oneOffTasks: number;
  futureTasks: number;
  completedToday: number;
  meetingsToday: number;
  nextMeetingTitle: string;
  nextMeetingTime: string;
  unreadNotifications: number;
  focusItems: Array<{ id: string; title: string; detail: string; tab: string }>;
}

interface ModuleMeta {
  section: AppSection;
  title: string;
  description: string;
  icon: LucideIcon;
  defaultTab?: string;
}

interface ModuleHomeProps {
  availableSections: AppSection[];
  dailyOverview: DailyOverview;
  userName: string;
  userSector: string;
  onOpenSection: (section: AppSection, tab?: string) => void;
  onOpenGlobalSearch: () => void;
}

const MODULES: ModuleMeta[] = [
  { section: 'TAREFAS', title: 'Tarefas', description: 'Rotina, prioridades e acompanhamento.', icon: ListTodo, defaultTab: 'HOJE' },
  { section: 'REUNIAO', title: 'Agenda', description: 'Agenda mensal e compromissos.', icon: CalendarDays },
  { section: 'NOTAS', title: 'Bloco de notas', description: 'Suas anotações pessoais.', icon: NotebookPen },
  { section: 'FERRAMENTAS', title: 'Ferramentas', description: 'Programas e utilitários para download.', icon: Wrench },
  { section: 'COMPRAS_IA', title: 'Compras IA', description: 'Cotações e análise de fornecedores.', icon: ShoppingCart },
  { section: 'COTACOES', title: 'Cotações de Compras', description: 'Cotação externa do A7 e conferência de custos.', icon: FileText },
  { section: 'RUPTURAS', title: 'Histórico de rupturas', description: 'Itens não atendidos pelos fornecedores.', icon: PackageX },
  { section: 'CADASTROS', title: 'Cadastros', description: 'Produtos, lojas e regras base.', icon: Database },
  { section: 'ESTOQUE_ERP', title: 'Estoque ERP', description: 'Saldo por loja, curva e produto.', icon: PackageSearch },
  { section: 'PRECIFICACAO', title: 'Price', description: 'Preços, ofertas e exportações.', icon: Tags },
  { section: 'PRE_VENCIDOS', title: 'Pré-vencidos', description: 'Descontos por validade e TXT.', icon: BadgePercent },
  { section: 'PRAZOS', title: 'Prazos', description: 'Condições comerciais e fornecedores.', icon: Clock3 },
  { section: 'TRANSPORTE', title: 'Transporte', description: 'Fretes, débitos e conferências.', icon: Truck },
  { section: 'BALACUBACO', title: 'Remanejamento', description: 'Sugestões e pedidos de transferência.', icon: Shuffle },
  { section: 'AUDITORIA', title: 'Auditoria', description: 'Logs e rastreabilidade do sistema.', icon: ClipboardList },
  { section: 'USUARIOS', title: 'Usuários e permissões', description: 'Contas, cargos e acessos.', icon: Users },
];

export function ModuleHome({ availableSections, dailyOverview, userName, userSector, onOpenSection, onOpenGlobalSearch }: ModuleHomeProps) {
  const availableSet = new Set(availableSections);
  const modules = MODULES.filter((module) => availableSet.has(module.section));
  const firstName = userName.trim().split(/\s+/)[0];
  const shortcuts = [
    { label: 'Hoje', value: dailyOverview.todayTasks, icon: ListTodo, section: 'TAREFAS', tab: 'HOJE', tone: 'bg-blue-50 text-blue-700' },
    { label: 'Atrasadas', value: dailyOverview.overdueTasks, icon: CircleAlert, section: 'TAREFAS', tab: 'ATRASADOS', tone: dailyOverview.overdueTasks ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600' },
    { label: 'Semana', value: dailyOverview.futureTasks, icon: Clock3, section: 'TAREFAS', tab: 'SEMANA', tone: 'bg-slate-100 text-slate-600' },
    { label: 'Agenda', value: dailyOverview.meetingsToday, icon: CalendarDays, section: 'REUNIAO', tab: undefined, tone: 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300' },
    { label: 'Avisos', value: dailyOverview.unreadNotifications, icon: Bell, section: 'TAREFAS', tab: 'COMUNICADOS', tone: 'bg-amber-50 text-amber-800' },
  ] as const;
  const visibleShortcuts = shortcuts.filter(({ section }) => availableSet.has(section));
  const focusItems = availableSet.has('TAREFAS') ? dailyOverview.focusItems.slice(0, 2) : [];

  return (
    <main className="flex h-[calc(100dvh-4rem)] min-h-0 flex-col overflow-hidden bg-[var(--app-bg)] px-4 pb-2 pt-4 text-[var(--app-text)] sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-0 w-full max-w-[1480px] flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-200 pb-3 dark:border-b-[var(--app-border)]">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold sm:text-3xl">{firstName ? `Olá, ${firstName}` : 'Início'}</h1>
            {userSector && <p className="mt-1 text-sm text-[var(--app-text-muted)]">{userSector}</p>}
          </div>
          <button
            type="button"
            onClick={onOpenGlobalSearch}
            title="Buscar no sistema"
            className="inline-flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg bg-white px-3.5 text-sm font-semibold ring-1 ring-black/5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:ring-white/10"
          >
            <Search size={17} aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Buscar no sistema</span>
          </button>
        </div>

        {visibleShortcuts.length > 0 && (
          <div className="grid shrink-0 items-start gap-3 border-b border-slate-200 py-2 dark:border-b-[var(--app-border)] lg:grid-cols-[minmax(0,2.4fr)_minmax(15rem,1fr)] lg:gap-5">
            <section aria-labelledby="module-home-summary">
              <h2 id="module-home-summary" className="mb-2 text-sm font-semibold">Resumo do dia</h2>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {visibleShortcuts.map(({ label, value, icon: Icon, section, tab, tone }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onOpenSection(section, tab)}
                    className="group flex min-h-14 min-w-0 flex-col justify-between gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:px-3"
                  >
                    <span className="flex items-center gap-2">
                      <span className={`grid size-6 shrink-0 place-items-center rounded-md ${tone}`}><Icon size={15} aria-hidden="true" /></span>
                      <span className="break-all text-xl font-semibold leading-none tabular-nums">{value}</span>
                    </span>
                    <span className="text-xs font-medium text-[var(--app-text-muted)]">{label}</span>
                  </button>
                ))}
              </div>
            </section>
            <section aria-labelledby="module-home-focus" className="min-w-0">
              <h2 id="module-home-focus" className="mb-2 text-sm font-semibold">Foco do dia</h2>
              {focusItems.length ? (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white p-1">
                  {focusItems.map((item) => (
                    <li key={item.id}>
                      <button type="button" onClick={() => onOpenSection('TAREFAS', item.tab)} className="group flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                        <span className="min-w-0 lg:flex lg:items-center lg:gap-3">
                          <span className="block truncate text-sm font-semibold lg:max-w-[60%] lg:shrink-0">{item.title}</span>
                          <span className="block truncate text-xs text-[var(--app-text-muted)]">{item.detail}</span>
                        </span>
                        <ArrowUpRight size={15} aria-hidden="true" className="shrink-0 text-[var(--app-text-muted)]" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex min-h-14 items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[var(--app-text-muted)]">
                  <span className="grid size-7 shrink-0 place-items-center rounded-md bg-emerald-50 text-emerald-700"><CircleCheck size={16} aria-hidden="true" /></span>
                  Nada urgente por aqui
                </p>
              )}
            </section>
          </div>
        )}

        <section aria-labelledby="module-home-modules" className="flex min-h-0 flex-1 flex-col pt-3">
          <div className="mb-1 flex shrink-0 items-center gap-2">
            <LayoutGrid size={17} aria-hidden="true" className="text-[var(--app-text-muted)]" />
            <h2 id="module-home-modules" className="text-lg font-semibold">Módulos</h2>
            <span className="text-xs tabular-nums text-[var(--app-text-muted)]">{modules.length}</span>
          </div>
          <div role="region" aria-label="Lista de módulos" tabIndex={0} className="-mx-2 min-h-0 flex-1 snap-y snap-mandatory scroll-py-2 overflow-y-auto overscroll-contain p-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 lg:max-h-[calc(496px+3.25rem)]">
          {modules.length ? (
            <ul className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {modules.map(({ section, title, description, icon: Icon, defaultTab }) => (
                <li key={section} className="module-home-tile relative min-w-0 snap-start">
                  <button
                    type="button"
                    onClick={() => onOpenSection(section, defaultTab)}
                    aria-labelledby={`module-home-${section}-title`}
                    aria-describedby={`module-home-${section}-description`}
                    className={`relative isolate flex h-full min-h-[124px] w-full flex-col items-start overflow-hidden rounded-lg bg-gradient-to-br ${getSectionTheme(section).gradientClassName} p-3.5 text-left text-[white] text-shadow-[0_1px_2px_#0008] before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:bg-[linear-gradient(to_bottom,transparent,rgba(0,0,0,0.18)_56px,rgba(0,0,0,0.23))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600`}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-black/20">
                        <Icon size={20} strokeWidth={2.3} aria-hidden="true" />
                      </span>
                      <ArrowUpRight size={17} aria-hidden="true" className="shrink-0" />
                    </span>
                    <span id={`module-home-${section}-title`} className="mt-2.5 block text-base font-semibold leading-snug">{title}</span>
                    <span id={`module-home-${section}-description`} className="mt-1 block text-xs leading-relaxed">{description}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="py-4 text-sm text-[var(--app-text-muted)]">Nenhum módulo disponível para sua conta.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}

'use client';

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BadgePercent,
  Bell,
  CalendarDays,
  ClipboardList,
  Clock3,
  Database,
  Eye,
  EyeOff,
  FileText,
  LayoutGrid,
  ListTodo,
  Moon,
  NotebookPen,
  PackageSearch,
  PackageX,
  Search,
  RefreshCw,
  Settings,
  ShoppingCart,
  Shuffle,
  Sun,
  Tags,
  Truck,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { NAV_CATEGORIES } from '@/app/constants';
import { MultiCheckboxFilter } from '@/app/components/multi-checkbox-filter';
import { MARGIN_FLOW_CATEGORY, canUseMarginFlowTasks } from '@/lib/margin-flow-task';
import type { AppSection } from '@/app/components/app-sidebar';
import { getSectionTheme } from '@/lib/section-theme';
import type { AppNotification, NotificationPreferences, Profile, UserRole } from '@/lib/types';

interface AppShellNavProps {
  section: AppSection;
  sectionTitle: string;
  sectionSubtitle?: string;
  showTaskTools: boolean;
  taskAction?: ReactNode;
  taskLegend?: ReactNode;
  userId: string;
  userRole: UserRole;
  profiles: Profile[];
  activeTab: string;
  filterUsers: string[];
  userSector: string;
  searchTerm: string;
  theme: 'light' | 'dark';
  onActiveTabChange: (tab: string) => void;
  onFilterUsersChange: (userIds: string[]) => void;
  onSearchTermChange: (term: string) => void;
  onThemeToggle: () => void;
  onOpenGlobalSearch: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  notifications: AppNotification[];
  unreadNotificationIds: string[];
  browserNotificationPermission: NotificationPermission | "unsupported";
  notificationPreferences: NotificationPreferences;
  onNotificationSelect: (notification: AppNotification) => void;
  onMarkAllNotificationsRead: () => void;
  onRequestBrowserNotifications: () => void;
  onNotificationPreferenceChange: (key: keyof NotificationPreferences, value: boolean) => void;
}

const SECTION_NAV_META: Record<AppSection, { icon: LucideIcon }> = {
  INICIO: { icon: LayoutGrid },
  TAREFAS: { icon: ListTodo },
  REUNIAO: { icon: CalendarDays },
  NOTAS: { icon: NotebookPen },
  FERRAMENTAS: { icon: Wrench },
  COMPRAS_IA: { icon: ShoppingCart },
  COTACOES: { icon: FileText },
  RUPTURAS: { icon: PackageX },
  CADASTROS: { icon: Database },
  ESTOQUE_ERP: { icon: PackageSearch },
  PRECIFICACAO: { icon: Tags },
  PRE_VENCIDOS: { icon: BadgePercent },
  PRAZOS: { icon: Clock3 },
  TRANSPORTE: { icon: Truck },
  BALACUBACO: { icon: Shuffle },
  AUDITORIA: { icon: ClipboardList },
  USUARIOS: { icon: Users },
};

const NOTIFICATION_GROUPS = [
  { id: 'today', label: 'Hoje', helper: 'Lembretes do dia' },
  { id: 'alerts', label: 'Avisos', helper: 'Comunicados internos' },
  { id: 'system', label: 'Sistema', helper: 'Movimentos e atualizacoes' },
] as const;

const NOTIFICATION_PREFERENCE_OPTIONS: Array<{
  key: keyof NotificationPreferences;
  label: string;
  helper: string;
}> = [
  { key: 'nativeBrowserNotifications', label: 'Fora do app', helper: 'Alertas do navegador' },
  { key: 'morningBriefing', label: 'Bom dia', helper: 'Resumo das 8h' },
  { key: 'closingSummary', label: 'Fechamento', helper: 'Pendencias das 17h' },
  { key: 'meetingReminders', label: 'Reunioes', helper: 'Agenda e lembretes' },
  { key: 'oneOffTasks', label: 'Pontuais', helper: 'Tarefas sem repeticao' },
  { key: 'teamCompletions', label: 'Equipe', helper: 'Conclusoes do setor' },
];

function getNotificationGroupId(notification: AppNotification) {
  if (
    notification.id.startsWith('daily-')
    || notification.id.startsWith('meeting-reminder:')
    || notification.id.startsWith('one-off-task:')
  ) return 'today';
  if (notification.id.startsWith('announcement:')) return 'alerts';
  return 'system';
}

export function AppShellNav({
  section,
  sectionTitle,
  sectionSubtitle,
  showTaskTools,
  taskAction,
  taskLegend,
  userId,
  userRole,
  profiles,
  activeTab,
  filterUsers,
  userSector,
  searchTerm,
  theme,
  onActiveTabChange,
  onFilterUsersChange,
  onSearchTermChange,
  onThemeToggle,
  onOpenGlobalSearch,
  onOpenProfile,
  onOpenSettings,
  onRefresh,
  isRefreshing,
  notifications,
  unreadNotificationIds,
  browserNotificationPermission,
  notificationPreferences,
  onNotificationSelect,
  onMarkAllNotificationsRead,
  onRequestBrowserNotifications,
  onNotificationPreferenceChange,
}: AppShellNavProps) {
  const currentProfile = profiles.find((profile) => profile.id === userId);
  const visibleProfiles = profiles.filter((profile) => userRole === 'admin' || profile.sector === userSector);
  const visibleTaskTabs = NAV_CATEGORIES.filter((tab) => tab.id !== MARGIN_FLOW_CATEGORY || canUseMarginFlowTasks(userSector));
  const SectionIcon = SECTION_NAV_META[section].icon;
  const sectionTheme = getSectionTheme(section);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showNotificationPreferences, setShowNotificationPreferences] = useState(false);
  const unreadCount = unreadNotificationIds.length;
  const groupedNotifications = useMemo(() => {
    const unreadSet = new Set(unreadNotificationIds);

    return NOTIFICATION_GROUPS.map((group) => {
      const items = notifications.filter((notification) => getNotificationGroupId(notification) === group.id);

      return {
        ...group,
        items,
        unreadCount: items.filter((notification) => unreadSet.has(notification.id)).length,
      };
    }).filter((group) => group.items.length > 0);
  }, [notifications, unreadNotificationIds]);

  useLayoutEffect(() => {
    if (showTaskTools) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [activeTab, showTaskTools]);

  useEffect(() => {
    if (!showNotifications) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowNotifications(false);
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showNotifications]);

  return (
    <div className="sticky top-0 z-[200] w-full">
      <nav className={`flex h-16 items-center justify-between border-b border-transparent bg-[#151D33] px-3 text-white sm:px-5 ${section !== 'INICIO' ? 'md:-ml-1 md:pl-6' : ''}`}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 overflow-visible">
          <div data-theme-accent-fill className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-lg ${sectionTheme.iconClassName}`}>
            <SectionIcon size={22} strokeWidth={2.8} />
          </div>

          <div className="min-w-0 overflow-visible pr-3">
            <p className="overflow-visible whitespace-nowrap py-1 pr-2 text-[15px] sm:text-lg font-black italic tracking-tight uppercase leading-[1.35]">
              {sectionTitle}
            </p>
            {sectionSubtitle && (
              <p
                className="mt-0.5 truncate text-[9px] font-black uppercase tracking-[0.18em]"
                style={{ color: `var(--section-ink, ${sectionTheme.accent})` }}
              >
                {sectionSubtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={onOpenGlobalSearch}
            className="hidden h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-[10px] font-black uppercase tracking-widest text-slate-300 transition-all hover:bg-white/10 hover:text-white lg:flex"
            aria-label="Abrir busca global"
            title="Busca global"
          >
            <Search size={16} />
            Buscar
            <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[8px] text-slate-400">Ctrl K</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-transparent bg-white/5 text-slate-200 transition-all hover:bg-white/10 hover:text-white disabled:cursor-wait disabled:opacity-60 lg:w-auto lg:px-3"
            aria-label="Atualizar dados do sistema"
            title="Atualizar dados"
          >
            <RefreshCw size={17} className={isRefreshing ? 'animate-spin' : ''} />
            <span className="hidden text-[10px] font-black uppercase tracking-widest lg:inline">Atualizar</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications((current) => !current)}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-all hover:bg-white/10 hover:text-white"
              aria-label="Abrir notificacoes"
              title="Notificacoes"
            >
              <Bell size={20} />
              {unreadCount > 0 && (
                <span
                  className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#151D33] px-1 text-[9px] font-black text-white"
                  style={{ backgroundColor: sectionTheme.accent }}
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <>
                <div className="fixed inset-0 z-[120]" onMouseDown={() => setShowNotifications(false)} />
                <div
                  role="region"
                  aria-label="Notificações"
                  className="fixed right-3 top-[4.5rem] z-[130] flex max-h-[min(620px,calc(100vh-5.25rem))] w-[min(430px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[28px] border border-slate-200 bg-white text-slate-900 shadow-[0_24px_70px_rgba(15,23,42,0.24)] sm:right-5"
                  onMouseDown={(event) => event.stopPropagation()}
                >
                  <header className="border-b border-slate-100 bg-gradient-to-br from-white to-blue-50/70 px-4 py-4 dark:bg-[var(--app-surface-soft)] dark:bg-none">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-[0_10px_24px_rgba(37,99,235,0.24)]">
                          <Bell size={18} strokeWidth={2.8} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[12px] font-black uppercase tracking-[0.18em] text-slate-950">Notificacoes</p>
                          <p className="mt-0.5 text-[10px] font-bold text-slate-500">
                            {unreadCount === 0 ? 'Tudo lido por aqui' : `${unreadCount} nova${unreadCount === 1 ? '' : 's'} para revisar`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowNotifications(false)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/80 text-slate-400 transition hover:bg-white hover:text-slate-700"
                        aria-label="Fechar notificacoes"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowNotificationPreferences((current) => !current)}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[9px] font-black uppercase tracking-widest transition ${
                            showNotificationPreferences
                              ? 'border-blue-200 bg-blue-600 text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600'
                          }`}
                          aria-expanded={showNotificationPreferences}
                          aria-label={showNotificationPreferences ? 'Ocultar preferencias de avisos' : 'Mostrar preferencias de avisos'}
                          title={showNotificationPreferences ? 'Ocultar preferencias' : 'Mostrar preferencias'}
                        >
                          {showNotificationPreferences ? <EyeOff size={13} /> : <Eye size={13} />}
                          Preferencias
                        </button>
                        <button
                          type="button"
                          onClick={onMarkAllNotificationsRead}
                          disabled={notifications.length === 0 || unreadCount === 0}
                          className="rounded-full bg-slate-950 px-3 py-1.5 text-[9px] font-black uppercase tracking-widest text-[white] transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-[var(--app-surface-muted)] dark:disabled:text-[var(--app-text-faint)]"
                        >
                          Marcar tudo como lido
                        </button>
                      </div>
                    </div>
                  </header>

                  {browserNotificationPermission !== 'granted' && (
                    <div className="border-b border-slate-100 bg-white px-3 py-3">
                      <button
                        type="button"
                        onClick={onRequestBrowserNotifications}
                        disabled={browserNotificationPermission === 'unsupported' || browserNotificationPermission === 'denied'}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 px-3 py-2.5 text-left transition enabled:hover:border-blue-300 enabled:hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-55 dark:bg-[var(--section-tint)] dark:enabled:hover:bg-[var(--app-surface-muted)]"
                      >
                        <span className="min-w-0">
                          <span className="block text-[10px] font-black uppercase tracking-[0.16em] text-slate-900">
                            Avisos fora do sistema
                          </span>
                          <span className="mt-0.5 block text-[10px] font-bold text-slate-400">
                            {browserNotificationPermission === 'denied'
                              ? 'Notificacoes bloqueadas no navegador'
                              : browserNotificationPermission === 'unsupported'
                                ? 'Este navegador nao suporta notificacoes'
                                : 'Receba alertas mesmo fora da aba'}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-blue-600 px-3 py-1.5 text-[9px] font-black uppercase text-white">
                          {browserNotificationPermission === 'denied' ? 'Bloqueado' : 'Ativar'}
                        </span>
                      </button>
                    </div>
                  )}

                  {showNotificationPreferences && (
                    <div className="border-b border-slate-100 bg-white px-3 py-3">
                      <div className="mb-2 px-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Preferencias de avisos</p>
                        <p className="text-[9px] font-bold uppercase tracking-wide text-slate-300">Escolha o que deve aparecer aqui</p>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {NOTIFICATION_PREFERENCE_OPTIONS.map((option) => {
                          const enabled = notificationPreferences[option.key];

                          return (
                            <button
                              key={option.key}
                              type="button"
                              onClick={() => onNotificationPreferenceChange(option.key, !enabled)}
                              className={`flex min-h-[54px] items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${
                                enabled
                                  ? 'border-blue-200 bg-blue-50 text-slate-900 shadow-sm'
                                  : 'border-slate-100 bg-slate-50 text-slate-400'
                              }`}
                              aria-pressed={enabled}
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-[10px] font-black uppercase tracking-wide">{option.label}</span>
                                <span className="mt-0.5 block truncate text-[9px] font-bold uppercase tracking-wide text-slate-400">{option.helper}</span>
                              </span>
                              <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${enabled ? 'bg-blue-600' : 'bg-slate-300'}`}>
                                <span className={`absolute top-1 h-3 w-3 rounded-full bg-white shadow-sm transition ${enabled ? 'left-5' : 'left-1'}`} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto bg-slate-50/80 p-3 dark:bg-[var(--app-bg)]">
                    {notifications.length === 0 ? (
                      <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-8 text-center">
                        <p className="text-[11px] font-black uppercase tracking-widest text-slate-400">Nada novo por aqui</p>
                        <p className="mt-1 text-[10px] font-bold text-slate-300">Quando surgir algo importante, aparece neste painel.</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {groupedNotifications.map((group) => (
                          <section key={group.id} className="rounded-3xl border border-slate-200 bg-white p-2 shadow-sm">
                            <div className="flex items-center justify-between px-2 py-2">
                              <div>
                                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-600">{group.label}</p>
                                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-300">{group.helper}</p>
                              </div>
                              {group.unreadCount > 0 && (
                                <span className="rounded-full bg-blue-600 px-2.5 py-1 text-[9px] font-black text-white shadow-sm">
                                  {group.unreadCount}
                                </span>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              {group.items.map((notification) => {
                                const isUnread = unreadNotificationIds.includes(notification.id);
                                const toneClass = {
                                  blue: 'bg-blue-500',
                                  amber: 'bg-amber-500',
                                  red: 'bg-red-500',
                                  green: 'bg-emerald-500',
                                  slate: 'bg-slate-500',
                                }[notification.tone];

                                return (
                                  <button
                                    key={notification.id}
                                    type="button"
                                    onClick={() => {
                                      onNotificationSelect(notification);
                                      setShowNotifications(false);
                                    }}
                                    className={`flex w-full gap-3 rounded-2xl border p-3 text-left transition hover:border-blue-200 hover:bg-blue-50/70 dark:hover:bg-[var(--app-surface-muted)] ${
                                      isUnread ? 'border-blue-100 bg-blue-50/80 shadow-sm dark:bg-[var(--section-tint)]' : 'border-transparent bg-slate-50/70'
                                    }`}
                                  >
                                    <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${toneClass}`} />
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-[11px] font-black uppercase tracking-wide text-slate-950">
                                        {notification.title}
                                      </span>
                                      <span className="mt-1 line-clamp-2 block text-[11px] font-bold leading-snug text-slate-500">
                                        {notification.description}
                                      </span>
                                    </span>
                                    {isUnread && <span className="mt-1 h-2 w-2 rounded-full bg-blue-600" />}
                                  </button>
                                );
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            onClick={onOpenProfile}
            className="flex items-center gap-3 bg-white/5 p-1.5 sm:pl-2 sm:pr-4 sm:py-1.5 rounded-full border border-white/10 hover:bg-white/10 transition-all shadow-sm"
          >
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-black text-white shadow-lg"
              style={{ backgroundColor: sectionTheme.accent }}
            >
              {currentProfile?.full_name?.charAt(0) || 'U'}
            </div>
            <span className="text-[11px] font-bold uppercase text-slate-300 hidden md:block">
              {currentProfile?.full_name || 'Meu Perfil'}
              {userRole === 'admin' ? ' ADMIN' : userRole === 'gerente' ? ' GERENTE' : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={onThemeToggle}
            className="w-10 h-10 flex items-center justify-center bg-white/5 rounded-xl border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 transition-all"
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>

          <button
            onClick={onOpenSettings}
            className="w-10 h-10 flex items-center justify-center bg-white/5 rounded-xl border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
          >
            <Settings size={20} />
          </button>
        </div>
      </nav>

      {showTaskTools && (
        <div className="relative w-full">
          <div className="bg-[#DCE7F5] px-3 pt-3 sm:px-5 dark:bg-[var(--app-bg)]">
            <div className="mx-auto flex h-[82px] max-w-[1180px] items-end justify-start gap-2 overflow-x-auto no-scrollbar lg:justify-center">
                {visibleTaskTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;

                  return (
                    <button
                      key={tab.id}
                      onClick={() => onActiveTabChange(tab.id)}
                      className={`task-nav-tab flex min-w-[104px] flex-col items-center justify-center gap-1.5 rounded-t-[16px] border px-4 transition-all dark:transition-colors ${
                        isActive
                          ? 'h-[82px] bg-white border-white'
                          : 'h-[66px] bg-slate-100 text-slate-600 border-slate-200/80 hover:bg-slate-50'
                      }`}
                      style={isActive ? { color: `var(--section-ink, ${sectionTheme.accent})`, boxShadow: `var(--task-tab-shadow, 0 14px 28px ${sectionTheme.accent}22)` } : undefined}
                    >
                      <Icon
                        size={isActive ? 25 : 21}
                        className={isActive ? '' : 'text-slate-500'}
                        strokeWidth={isActive ? 3 : 2.4}
                      />
                      <span className="text-[10px] font-black uppercase tracking-tight">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="border-b border-slate-200 bg-white px-3 py-4 sm:px-5">
            <div className="mx-auto grid max-w-[1760px] grid-cols-1 items-center gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)_minmax(0,1fr)]">
              <MultiCheckboxFilter
                label="Equipe"
                allLabel={userRole === 'admin' ? 'Equipe Total' : `Equipe ${userSector}`}
                selectedValues={filterUsers}
                onChange={onFilterUsersChange}
                options={visibleProfiles.map((profile) => ({
                  value: profile.id,
                  label: profile.full_name || 'Usuario',
                  helper: profile.sector || 'Geral',
                }))}
                className="w-full lg:max-w-[260px] lg:justify-self-start"
                buttonClassName="h-12 rounded-2xl border-2 border-slate-200 bg-white text-slate-900 shadow-[0_4px_12px_rgba(15,23,42,0.06)] hover:border-[var(--section-accent)] hover:text-[var(--section-ink)]"
              />

              <div className="flex justify-center">
                {taskAction}
              </div>

              <div className="group w-full lg:max-w-[260px] lg:justify-self-end">
                <div className="relative flex h-12 items-center">
                  <Search
                    size={18}
                    className="absolute left-5 top-1/2 z-10 -translate-y-1/2 transition-colors duration-300 text-slate-400"
                    style={{ color: searchTerm ? `var(--section-ink, ${sectionTheme.accent})` : undefined }}
                  />
                  <input
                    type="text"
                    aria-label="Buscar tarefas"
                    placeholder="BUSCAR TAREFAS..."
                    value={searchTerm}
                    onChange={(event) => onSearchTermChange(event.target.value)}
                    className={`h-full w-full rounded-2xl border-2 border-slate-200 bg-white pl-14 pr-12 text-[11px] font-black text-slate-900 outline-none transition-all placeholder:text-slate-400 shadow-[0_4px_12px_rgba(15,23,42,0.06)] ${
                      searchTerm
                        ? 'ring-2 ring-[var(--section-accent)]'
                        : 'hover:border-[var(--section-accent)] focus:border-[var(--section-accent)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--section-accent)_18%,white)]'
                    }`}
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => onSearchTermChange('')}
                      className="absolute right-4 bg-slate-100 hover:bg-red-100 text-slate-400 p-1.5 rounded-lg transition-all"
                    >
                      <X size={14} strokeWidth={3} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {taskLegend}
        </div>
      )}
    </div>
  );
}

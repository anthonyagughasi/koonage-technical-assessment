import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Plus,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { notificationsApi } from '../services/api';
import { formatRelativeTime } from '../utils/format';
import { UserAvatar } from '../components/UserAvatar';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'All Requests', to: '/admin/requests', icon: ListChecks, end: true },
  { label: 'Unassigned', to: '/admin/unassigned', icon: Inbox },
  { label: 'Categories', to: '/admin/categories', icon: FolderKanban },
  { label: 'Customers', to: '/admin/customers', icon: Users },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Profile Settings', to: '/settings', icon: Settings },
];

const CUSTOMER_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'My Requests', to: '/requests', icon: ListChecks, end: true },
  { label: 'New Request', to: '/requests/new', icon: Plus },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Profile Settings', to: '/settings', icon: Settings },
];

export function DashboardLayout({
  breadcrumbs,
  actions,
  children,
}: {
  breadcrumbs: BreadcrumbItem[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, isDemo, enterDemo, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [switchingDemo, setSwitchingDemo] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const isAdmin = user?.role === 'ADMINISTRATOR';
  const navItems = isAdmin ? ADMIN_NAV : CUSTOMER_NAV;

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
    refetchInterval: 30000,
    enabled: Boolean(user),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const unreadCount = notifData?.unread_count || 0;
  const recentNotifications = (notifData?.items || []).slice(0, 5);

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const handleSwitchDemoRole = async () => {
    const nextRole = isAdmin ? 'CUSTOMER' : 'ADMINISTRATOR';
    setSwitchingDemo(true);
    try {
      await enterDemo(nextRole);
      showToast(
        nextRole === 'ADMINISTRATOR'
          ? 'Switched to Operations Desk view'
          : 'Switched to Client Portal view',
        'info'
      );
      navigate(nextRole === 'ADMINISTRATOR' ? '/admin/dashboard' : '/dashboard', {
        replace: true,
      });
    } finally {
      setSwitchingDemo(false);
    }
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-midnight-950 text-slate-200">
      <div
        className={`flex h-14 items-center border-b border-midnight-800 px-4 ${
          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between'
        }`}
      >
        <Link
          to={isAdmin ? '/admin/dashboard' : '/dashboard'}
          className="overflow-hidden whitespace-nowrap font-display text-sm font-semibold tracking-tight text-porcelain-50"
        >
          {collapsed && !isMobile ? (
            <span className="sr-only">Koonage ServiceDesk</span>
          ) : (
            <span>Koonage ServiceDesk</span>
          )}
        </Link>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded p-1 text-slate-400 hover:bg-midnight-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isNotifications = item.to === '/notifications';
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-midnight-900 text-electric-300'
                    : 'text-slate-300 hover:bg-midnight-900/70 hover:text-porcelain-50'
                } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              {(!collapsed || isMobile) && isNotifications && unreadCount > 0 && (
                <span className="ml-auto tabular-nums text-xs font-semibold text-electric-300">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-midnight-800 p-3">
        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`mb-2 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-midnight-900 hover:text-porcelain-50 ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        )}

        {user && (!collapsed || isMobile) && (
          <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="sm" dark />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
              <p className="truncate text-[11px] text-slate-400">
                {user.role === 'ADMINISTRATOR' ? 'Administrator' : 'Customer'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-porcelain-50 text-midnight-950">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-midnight-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main content shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {isDemo && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-200 bg-violet-50 px-4 py-2 text-xs text-midnight-950 lg:px-6">
            <p>
              <span className="font-semibold text-violet-800">Demo mode</span> · Viewing as{' '}
              <span className="font-medium">
                {isAdmin ? 'Operations Administrator' : 'Client Portal User'}
              </span>
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={switchingDemo}
                onClick={handleSwitchDemoRole}
                className="font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900 disabled:opacity-60"
              >
                {switchingDemo
                  ? 'Switching...'
                  : isAdmin
                    ? 'Switch to Client View'
                    : 'Switch to Admin View'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded border border-violet-200 bg-white px-2.5 py-1 font-medium text-midnight-950 hover:bg-violet-100/60"
              >
                Exit demo
              </button>
            </div>
          </div>
        )}

        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-porcelain-200 bg-white px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span
                    key={`${crumb.label}-${idx}`}
                    className="flex min-w-0 items-center gap-1.5"
                  >
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-slate-300">
                        /
                      </span>
                    )}
                    {crumb.to && !isLast ? (
                      <Link
                        to={crumb.to}
                        className="truncate whitespace-nowrap text-slate-500 transition-colors hover:text-slate-900"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="truncate whitespace-nowrap font-medium text-slate-900">
                        {crumb.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {actions}

            {/* Notification popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-semibold tabular-nums text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-lg border border-porcelain-200 bg-white shadow-lg">
                  <div className="flex items-center justify-between border-b border-porcelain-200 px-4 py-2.5">
                    <span className="text-sm font-semibold text-midnight-950">
                      Notifications
                    </span>
                    <Link
                      to="/notifications"
                      className="text-xs font-medium text-violet-700 hover:text-violet-800"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {recentNotifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-500">
                        No notifications yet.
                      </p>
                    ) : (
                      recentNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.is_read) markReadMutation.mutate(n.id);
                            setNotifOpen(false);
                            if (n.request_id) {
                              navigate(
                                isAdmin
                                  ? `/admin/requests/${n.request_id}`
                                  : `/requests/${n.request_id}`
                              );
                            }
                          }}
                          className={`block w-full px-4 py-3 text-left transition-colors hover:bg-porcelain-50 ${
                            n.is_read ? 'bg-white' : 'bg-violet-50/60'
                          }`}
                        >
                          <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                            {n.message}
                          </p>
                          <p className="mt-1 tabular-nums text-[11px] text-slate-400">
                            {formatRelativeTime(n.created_at)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User profile menu */}
            {user && (
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  aria-label="User profile menu"
                  className="flex items-center gap-2 rounded-md p-1 pr-2 transition-colors hover:bg-slate-100"
                >
                  <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="sm" />
                  <span className="hidden max-w-[140px] truncate text-sm font-medium text-slate-800 sm:block">
                    {user.full_name}
                  </span>
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-lg border border-porcelain-200 bg-white shadow-lg">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {user.full_name}
                      </p>
                      <p className="truncate text-xs text-slate-500">{user.email}</p>
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <UserCheck className="h-3 w-3" />
                        {user.role === 'ADMINISTRATOR' ? 'Administrator' : 'Customer'}
                      </p>
                    </div>
                    <div className="py-1">
                      <Link
                        to="/settings"
                        className="flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-porcelain-50"
                      >
                        <Settings className="h-4 w-4 text-slate-400" />
                        Profile Settings
                      </Link>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                      >
                        <LogOut className="h-4 w-4" />
                        {isDemo ? 'Exit Demo' : 'Sign Out'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

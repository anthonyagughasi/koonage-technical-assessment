import type { RequestPriority, RequestStatus } from '../types';

export const STATUS_LABELS: Record<RequestStatus, string> = {
  OPEN: 'Open',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  ON_HOLD: 'On Hold',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

export const PRIORITY_LABELS: Record<RequestPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const STATUS_TEXT_COLOR: Record<RequestStatus, string> = {
  OPEN: 'text-violet-700',
  ASSIGNED: 'text-midnight-700',
  IN_PROGRESS: 'text-electric-700',
  ON_HOLD: 'text-slate-600',
  RESOLVED: 'text-emerald-700',
  CLOSED: 'text-slate-500',
};

export const STATUS_BAR_COLOR: Record<RequestStatus, string> = {
  OPEN: '#6d28d9',
  ASSIGNED: '#1c1f42',
  IN_PROGRESS: '#84cc16',
  ON_HOLD: '#64748b',
  RESOLVED: '#15803d',
  CLOSED: '#a8a29e',
};

export const PRIORITY_TEXT_COLOR: Record<RequestPriority, string> = {
  LOW: 'text-slate-500',
  MEDIUM: 'text-midnight-700',
  HIGH: 'text-violet-700',
  URGENT: 'text-red-700 font-semibold',
};

export const PRIORITY_BAR_COLOR: Record<RequestPriority, string> = {
  LOW: '#a8a29e',
  MEDIUM: '#262a59',
  HIGH: '#7c3aed',
  URGENT: '#b91c1c',
};

export const ALLOWED_NEXT_STATUSES: Record<RequestStatus, RequestStatus[]> = {
  OPEN: ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED'],
  ASSIGNED: ['IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['ON_HOLD', 'RESOLVED', 'CLOSED', 'ASSIGNED'],
  ON_HOLD: ['IN_PROGRESS', 'ASSIGNED', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
};

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return '—';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

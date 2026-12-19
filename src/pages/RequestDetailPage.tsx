import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Lock,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  ApiError,
  categoriesApi,
  requestsApi,
  usersApi,
} from '../services/api';
import { PriorityText, StatusText } from '../components/StatusLabel';
import { UserAvatar } from '../components/UserAvatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  ALLOWED_NEXT_STATUSES,
  PRIORITY_LABELS,
  STATUS_LABELS,
  formatDateTime,
} from '../utils/format';
import type {
  CommentVisibility,
  RequestPriority,
  RequestStatus,
} from '../types';

export function RequestDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMINISTRATOR';

  const [commentText, setCommentText] = useState('');
  const [commentVisibility, setCommentVisibility] =
    useState<CommentVisibility>('PUBLIC');
  const [statusTarget, setStatusTarget] = useState<RequestStatus | ''>('');
  const [statusNote, setStatusNote] = useState('');
  const [reopenDialogOpen, setReopenDialogOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');

  const {
    data: request,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['request', id],
    queryFn: () => requestsApi.getById(id),
    enabled: Boolean(id),
    retry: false,
  });

  const { data: history = [] } = useQuery({
    queryKey: ['request', id, 'history'],
    queryFn: () => requestsApi.history(id),
    enabled: Boolean(request),
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['request', id, 'comments'],
    queryFn: () => requestsApi.comments(id),
    enabled: Boolean(request),
  });

  const { data: admins = [] } = useQuery({
    queryKey: ['users', 'admins'],
    queryFn: usersApi.admins,
    enabled: isAdmin,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => categoriesApi.list(false),
    enabled: editing,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['request', id] });
    queryClient.invalidateQueries({ queryKey: ['request', id, 'history'] });
    queryClient.invalidateQueries({ queryKey: ['request', id, 'comments'] });
    queryClient.invalidateQueries({ queryKey: ['requests'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const assignMutation = useMutation({
    mutationFn: (adminId: string | null) => requestsApi.assign(id, adminId),
    onSuccess: () => {
      invalidateAll();
      showToast('Assignment updated', 'success');
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Assignment failed', 'error'),
  });

  const priorityMutation = useMutation({
    mutationFn: (priority: RequestPriority) =>
      requestsApi.updatePriority(id, priority),
    onSuccess: () => {
      invalidateAll();
      showToast('Priority updated', 'success');
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Priority update failed', 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: {
      status: RequestStatus;
      comment?: string;
      reopen?: boolean;
    }) => requestsApi.updateStatus(id, vars.status, vars.comment, vars.reopen),
    onSuccess: () => {
      setStatusTarget('');
      setStatusNote('');
      setReopenDialogOpen(false);
      setReopenReason('');
      invalidateAll();
      showToast('Status transition saved', 'success');
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Status update failed', 'error'),
  });

  const commentMutation = useMutation({
    mutationFn: () => requestsApi.addComment(id, commentText.trim(), commentVisibility),
    onSuccess: () => {
      setCommentText('');
      invalidateAll();
      showToast(
        commentVisibility === 'INTERNAL' ? 'Internal note added' : 'Reply posted',
        'success'
      );
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Could not post comment', 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      requestsApi.update(id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        category_id: editCategoryId,
      }),
    onSuccess: () => {
      setEditing(false);
      invalidateAll();
      showToast('Request details updated', 'success');
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => requestsApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      showToast('Request deleted', 'success');
      navigate(isAdmin ? '/admin/requests' : '/requests', { replace: true });
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Delete failed', 'error'),
  });

  const backTo = isAdmin ? '/admin/requests' : '/requests';

  if (isLoading) {
    return (
      <DashboardLayout
        breadcrumbs={[
          { label: isAdmin ? 'All Requests' : 'My Requests', to: backTo },
          { label: 'Loading...' },
        ]}
      >
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
          <div className="h-48 animate-pulse rounded-lg border border-porcelain-200 bg-white" />
        </div>
      </DashboardLayout>
    );
  }

  if (isError || !request) {
    const status = error instanceof ApiError ? error.status : 500;
    return (
      <DashboardLayout
        breadcrumbs={[
          { label: isAdmin ? 'All Requests' : 'My Requests', to: backTo },
          { label: status === 403 ? 'Access Denied' : 'Not Found' },
        ]}
      >
        <div className="mx-auto max-w-xl rounded-lg border border-porcelain-200 bg-white p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h1 className="mt-3 font-display text-lg font-semibold text-slate-900">
            {status === 403
              ? 'You do not have permission to view this request'
              : 'Service request not found'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {error instanceof ApiError
              ? error.message
              : 'The request may have been deleted or belongs to another account.'}
          </p>
          <Link
            to={backTo}
            className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-electric-400 px-4 py-2 text-sm font-semibold text-midnight-950 hover:bg-electric-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to requests
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const nextStatuses = ALLOWED_NEXT_STATUSES[request.status];
  const canEdit =
    isAdmin || (request.status !== 'RESOLVED' && request.status !== 'CLOSED');
  const canDelete = isAdmin || request.status === 'OPEN';

  const startEdit = () => {
    setEditTitle(request.title);
    setEditDescription(request.description);
    setEditCategoryId(request.category_id);
    setEditing(true);
  };

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Dashboard', to: isAdmin ? '/admin/dashboard' : '/dashboard' },
        { label: isAdmin ? 'All Requests' : 'My Requests', to: backTo },
        { label: request.request_number },
      ]}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header block */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold tabular-nums text-slate-700">
                {request.request_number}
              </span>
              <span aria-hidden="true">·</span>
              <span>{request.category_name}</span>
              <span aria-hidden="true">·</span>
              <StatusText status={request.status} />
              <span aria-hidden="true">·</span>
              <PriorityText priority={request.priority} />
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-slate-900">
              {request.title}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Created {formatDateTime(request.created_at)} · Last updated{' '}
              {formatDateTime(request.updated_at)}
              {request.resolved_at ? ` · Resolved ${formatDateTime(request.resolved_at)}` : ''}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canEdit && !editing && (
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-porcelain-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Primary left column: Description + Conversation */}
          <div className="space-y-6 lg:col-span-8">
            <section className="rounded-lg border border-porcelain-200 bg-white p-6">
              <h2 className="text-sm font-semibold text-slate-900">Description</h2>
              {editing ? (
                <div className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor="edit-title"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Title
                    </label>
                    <input
                      id="edit-title"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-category"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Category
                    </label>
                    <select
                      id="edit-category"
                      value={editCategoryId}
                      onChange={(e) => setEditCategoryId(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="edit-desc"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Description
                    </label>
                    <textarea
                      id="edit-desc"
                      rows={5}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-porcelain-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={updateMutation.isPending}
                      onClick={() => updateMutation.mutate()}
                      className="rounded-md bg-electric-400 px-4 py-1.5 text-xs font-semibold text-midnight-950 hover:bg-electric-500 disabled:opacity-60"
                    >
                      {updateMutation.isPending ? 'Saving...' : 'Save changes'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {request.description}
                </p>
              )}
            </section>

            {/* Comments & Internal Notes */}
            <section className="rounded-lg border border-porcelain-200 bg-white">
              <div className="flex items-center justify-between border-b border-porcelain-200 px-6 py-4">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <MessageSquare className="h-4 w-4 text-slate-400" />
                  Conversation
                  <span className="tabular-nums text-xs font-normal text-slate-500">
                    ({comments.length})
                  </span>
                </h2>
              </div>

              <div className="divide-y divide-slate-100">
                {comments.length === 0 ? (
                  <p className="px-6 py-8 text-center text-sm text-slate-500">
                    No comments yet. Post a reply below to start the conversation.
                  </p>
                ) : (
                  comments.map((comment) => {
                    const isInternal = comment.visibility === 'INTERNAL';
                    return (
                      <div
                        key={comment.id}
                        className={`px-6 py-4 ${isInternal ? 'bg-amber-50/60' : 'bg-white'}`}
                      >
                        <div className="flex items-start gap-3">
                          <UserAvatar
                            name={comment.author_name}
                            avatarUrl={comment.author_avatar_url}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-semibold text-slate-900">
                                {comment.author_name}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500">
                                {comment.author_role === 'ADMINISTRATOR'
                                  ? 'Koonage Team'
                                  : 'Customer'}
                              </span>
                              {isInternal && (
                                <>
                                  <span className="text-slate-400">·</span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                    <Lock className="h-3 w-3" />
                                    Internal note
                                  </span>
                                </>
                              )}
                              <span className="ml-auto font-mono text-[11px] tabular-nums text-slate-400">
                                {formatDateTime(comment.created_at)}
                              </span>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                              {comment.content}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentText.trim()) return;
                  commentMutation.mutate();
                }}
                className="border-t border-porcelain-200 bg-porcelain-50/70 p-5"
              >
                {isAdmin && (
                  <div className="mb-3 flex items-center gap-1 rounded-md bg-slate-200/70 p-1 w-fit">
                    <button
                      type="button"
                      onClick={() => setCommentVisibility('PUBLIC')}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                        commentVisibility === 'PUBLIC'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Public reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentVisibility('INTERNAL')}
                      className={`inline-flex items-center gap-1 rounded px-3 py-1 text-xs font-medium transition-colors ${
                        commentVisibility === 'INTERNAL'
                          ? 'bg-amber-100 text-amber-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      Internal note
                    </button>
                  </div>
                )}

                <label htmlFor="comment-input" className="sr-only">
                  Add a comment
                </label>
                <textarea
                  id="comment-input"
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={
                    isAdmin && commentVisibility === 'INTERNAL'
                      ? 'Add an internal note visible only to administrators...'
                      : 'Write a public reply...'
                  }
                  className="block w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                />
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {isAdmin && commentVisibility === 'INTERNAL'
                      ? 'Hidden from the customer.'
                      : 'Visible to the customer and assigned team.'}
                  </span>
                  <button
                    type="submit"
                    disabled={!commentText.trim() || commentMutation.isPending}
                    className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      isAdmin && commentVisibility === 'INTERNAL'
                        ? 'bg-amber-700 text-white hover:bg-amber-800'
                        : 'bg-electric-400 text-midnight-950 hover:bg-electric-500'
                    }`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {commentMutation.isPending
                      ? 'Posting...'
                      : isAdmin && commentVisibility === 'INTERNAL'
                        ? 'Save Note'
                        : 'Post Reply'}
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Right sidebar: Metadata, Admin controls, and Status History */}
          <div className="space-y-6 lg:col-span-4">
            {/* Details & Controls */}
            <section className="rounded-lg border border-porcelain-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">Request Details</h2>

              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Customer</dt>
                  <dd className="mt-1 flex items-center gap-2">
                    <UserAvatar
                      name={request.customer_name}
                      avatarUrl={request.customer_avatar_url}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {request.customer_name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {request.customer_email}
                      </p>
                    </div>
                  </dd>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <dt className="text-xs text-slate-500">Assigned Administrator</dt>
                  {isAdmin ? (
                    <select
                      aria-label="Assign administrator"
                      value={request.assigned_admin_id || ''}
                      disabled={assignMutation.isPending}
                      onChange={(e) =>
                        assignMutation.mutate(e.target.value || null)
                      }
                      className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-violet-600 focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {admins.map((admin) => (
                        <option key={admin.id} value={admin.id}>
                          {admin.full_name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <dd className="mt-1 text-xs font-medium text-slate-800">
                      {request.assigned_admin_name || 'Pending assignment'}
                    </dd>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <dt className="text-xs text-slate-500">Priority</dt>
                  {isAdmin ? (
                    <select
                      aria-label="Change priority"
                      value={request.priority}
                      disabled={priorityMutation.isPending}
                      onChange={(e) =>
                        priorityMutation.mutate(e.target.value as RequestPriority)
                      }
                      className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-violet-600 focus:outline-none"
                    >
                      {(Object.keys(PRIORITY_LABELS) as RequestPriority[]).map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <dd className="mt-1">
                      <PriorityText priority={request.priority} />
                    </dd>
                  )}
                </div>

                {isAdmin && (
                  <div className="border-t border-slate-100 pt-3">
                    <dt className="text-xs text-slate-500">Update Status</dt>
                    {request.status === 'CLOSED' ? (
                      <div className="mt-2">
                        <p className="text-xs text-slate-600">
                          This request is closed. Reopening requires an explanatory comment recorded in history.
                        </p>
                        <button
                          type="button"
                          onClick={() => setReopenDialogOpen(true)}
                          className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-porcelain-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reopen Request
                        </button>
                      </div>
                    ) : (
                      <div className="mt-1.5 space-y-2.5">
                        <select
                          aria-label="Select new status"
                          value={statusTarget}
                          onChange={(e) =>
                            setStatusTarget(e.target.value as RequestStatus | '')
                          }
                          className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-violet-600 focus:outline-none"
                        >
                          <option value="">
                            Current: {STATUS_LABELS[request.status]} — move to...
                          </option>
                          {nextStatuses.map((s) => (
                            <option key={s} value={s}>
                              {STATUS_LABELS[s]}
                            </option>
                          ))}
                        </select>

                        {statusTarget && (
                          <>
                            <input
                              type="text"
                              value={statusNote}
                              onChange={(e) => setStatusNote(e.target.value)}
                              placeholder="Optional explanatory note..."
                              className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-violet-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({
                                  status: statusTarget,
                                  comment: statusNote,
                                })
                              }
                              className="w-full rounded-md bg-electric-400 px-3 py-2 text-xs font-semibold text-midnight-950 hover:bg-electric-500 disabled:opacity-60"
                            >
                              {statusMutation.isPending
                                ? 'Updating...'
                                : `Set Status to ${STATUS_LABELS[statusTarget]}`}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </dl>
            </section>

            {/* Status History Audit Timeline */}
            <section className="rounded-lg border border-porcelain-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Status History</h2>
              <ol className="mt-4 space-y-4">
                {history.map((item) => (
                  <li key={item.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {item.previous_status ? (
                        <>
                          <span className="text-slate-500">
                            {STATUS_LABELS[item.previous_status]}
                          </span>
                          <span className="text-slate-400">→</span>
                          <StatusText status={item.new_status} />
                        </>
                      ) : (
                        <StatusText status={item.new_status} />
                      )}
                    </div>
                    {item.comment && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {item.comment}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-slate-400">
                      {item.changed_by_name} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatDateTime(item.created_at)}
                      </span>
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>

      {/* Explicit reopen modal */}
      {reopenDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-midnight-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-porcelain-200 bg-white p-6 shadow-lg">
            <h2 className="text-base font-semibold text-slate-900">
              Reopen Closed Request
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Provide a reason for reopening {request.request_number}. This will be logged in the audit timeline.
            </p>
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Explain why this closed request needs to be reopened..."
              className="mt-4 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReopenDialogOpen(false)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-porcelain-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reopenReason.trim().length < 5 || statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate({
                    status: 'OPEN',
                    comment: reopenReason.trim(),
                    reopen: true,
                  })
                }
                className="rounded-md bg-electric-400 px-4 py-2 text-sm font-semibold text-midnight-950 hover:bg-electric-500 disabled:opacity-50"
              >
                {statusMutation.isPending ? 'Reopening...' : 'Reopen to Open'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete service request?"
        description={`This will permanently remove ${request.request_number} along with its comments and history. This action cannot be undone.`}
        confirmLabel="Delete request"
        destructive
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteDialogOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </DashboardLayout>
  );
}

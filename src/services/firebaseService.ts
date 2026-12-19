import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  ADMIN_NOTIFICATION_QUEUE_ID,
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import type {
  AdminAssignee,
  AdminDashboardData,
  Category,
  CommentVisibility,
  CustomerDashboardData,
  CustomerSummary,
  NotificationItem,
  PaginatedResponse,
  RequestComment,
  RequestPriority,
  RequestStatus,
  ServiceRequest,
  StatusHistoryItem,
  UserProfile,
  UserRole,
} from '../types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly errors: Array<{ field?: string; message: string }>;

  constructor(
    status: number,
    message: string,
    errors: Array<{ field?: string; message: string }> = []
  ) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export interface ListRequestsParams {
  search?: string;
  status?: RequestStatus | '';
  priority?: RequestPriority | '';
  category_id?: string;
  assigned_admin_id?: string;
  unassigned?: boolean;
  date_from?: string;
  date_to?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

const PRIORITY_RANK: Record<RequestPriority, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  URGENT: 4,
};

const ALL_STATUSES: RequestStatus[] = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'RESOLVED',
  'CLOSED',
];

const ALL_PRIORITIES: RequestPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

const DEFAULT_CATEGORIES: Array<{ id: string; name: string; description: string }> = [
  {
    id: 'cat-technical-support',
    name: 'Technical Support',
    description: 'Platform errors, integrations, API troubleshooting, and bug reports.',
  },
  {
    id: 'cat-access-security',
    name: 'Access & Security',
    description: 'Account permissions, SSO setup, password recovery, and security audits.',
  },
  {
    id: 'cat-billing-invoicing',
    name: 'Billing & Invoicing',
    description: 'Subscription questions, invoice adjustments, and payment confirmations.',
  },
  {
    id: 'cat-onboarding',
    name: 'Onboarding & Setup',
    description: 'Workspace provisioning, team training, and initial configuration.',
  },
  {
    id: 'cat-feature-request',
    name: 'Feature Request',
    description: 'Workflow enhancements, reporting ideas, and product feedback.',
  },
  {
    id: 'cat-infrastructure',
    name: 'Infrastructure & SLA',
    description: 'Uptime inquiries, maintenance windows, and performance escalations.',
  },
];

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function nullableTsToIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return null;
}

function clamp(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function slugId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`.slice(0, 64);
}

function mapFirebaseAuthError(error: unknown): ApiError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return new ApiError(409, 'An account with this email address already exists.', [
        { field: 'email', message: 'This email address is already registered.' },
      ]);
    case 'auth/invalid-email':
      return new ApiError(422, 'Please enter a valid email address.', [
        { field: 'email', message: 'Invalid email format.' },
      ]);
    case 'auth/weak-password':
      return new ApiError(422, 'Password is too weak. Use at least 8 characters.', [
        { field: 'password', message: 'Choose a stronger password.' },
      ]);
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return new ApiError(401, 'Invalid email address or password.');
    case 'auth/too-many-requests':
      return new ApiError(429, 'Too many attempts. Please wait a few minutes and try again.');
    case 'auth/user-disabled':
      return new ApiError(403, 'This account has been deactivated. Contact an administrator.');
    case 'auth/popup-closed-by-user':
      return new ApiError(400, 'Sign-in popup was closed before completing authentication.');
    case 'auth/popup-blocked':
      return new ApiError(400, 'Sign-in popup was blocked by your browser. Please allow popups and try again.');
    case 'auth/unauthorized-domain':
      return new ApiError(
        403,
        'This domain is not yet authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.'
      );
    case 'auth/operation-not-allowed':
      return new ApiError(
        403,
        'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method → Email/Password, or continue with Google Sign-In.'
      );
    case 'auth/requires-recent-login':
      return new ApiError(401, 'Please sign out and sign back in before changing your password.');
    default:
      return new ApiError(
        500,
        error instanceof Error ? error.message : 'Authentication failed. Please try again.'
      );
  }
}

function mapProfile(id: string, data: DocumentData): UserProfile {
  return {
    id,
    full_name: String(data.full_name || 'User'),
    email: String(data.email || ''),
    role: data.role === 'ADMINISTRATOR' ? 'ADMINISTRATOR' : 'CUSTOMER',
    company: String(data.company || ''),
    phone: String(data.phone || ''),
    avatar_url: typeof data.avatar_url === 'string' ? data.avatar_url : null,
    is_active: data.is_active === false ? 0 : 1,
    created_at: tsToIso(data.created_at),
    updated_at: tsToIso(data.updated_at),
  };
}

function mapCategory(id: string, data: DocumentData, requestCount?: number): Category {
  return {
    id,
    name: String(data.name || ''),
    description: String(data.description || ''),
    is_active: data.is_active === false ? 0 : 1,
    request_count: requestCount,
    created_at: tsToIso(data.created_at),
    updated_at: tsToIso(data.updated_at),
  };
}

function mapServiceRequest(id: string, data: DocumentData): ServiceRequest {
  return {
    id,
    request_number: String(data.request_number || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    category_id: String(data.category_id || ''),
    category_name: String(data.category_name || ''),
    priority: (data.priority as RequestPriority) || 'MEDIUM',
    status: (data.status as RequestStatus) || 'OPEN',
    customer_id: String(data.customer_id || ''),
    customer_name: String(data.customer_name || ''),
    customer_email: String(data.customer_email || ''),
    customer_company: String(data.customer_company || ''),
    customer_avatar_url:
      typeof data.customer_avatar_url === 'string' ? data.customer_avatar_url : null,
    assigned_admin_id:
      typeof data.assigned_admin_id === 'string' ? data.assigned_admin_id : null,
    assigned_admin_name:
      typeof data.assigned_admin_name === 'string' ? data.assigned_admin_name : null,
    assigned_admin_email:
      typeof data.assigned_admin_email === 'string' ? data.assigned_admin_email : null,
    assigned_admin_avatar_url:
      typeof data.assigned_admin_avatar_url === 'string'
        ? data.assigned_admin_avatar_url
        : null,
    comment_count: typeof data.comment_count === 'number' ? data.comment_count : 0,
    created_at: tsToIso(data.created_at),
    updated_at: tsToIso(data.updated_at),
    resolved_at: nullableTsToIso(data.resolved_at),
  };
}

function mapHistory(id: string, data: DocumentData): StatusHistoryItem {
  return {
    id,
    request_id: String(data.request_id || ''),
    previous_status: (data.previous_status as RequestStatus | null) ?? null,
    new_status: (data.new_status as RequestStatus) || 'OPEN',
    changed_by: String(data.changed_by || ''),
    changed_by_name: String(data.changed_by_name || ''),
    changed_by_role: data.changed_by_role === 'ADMINISTRATOR' ? 'ADMINISTRATOR' : 'CUSTOMER',
    comment: String(data.comment || ''),
    created_at: tsToIso(data.created_at),
  };
}

function mapComment(id: string, data: DocumentData): RequestComment {
  return {
    id,
    request_id: String(data.request_id || ''),
    author_id: String(data.author_id || ''),
    author_name: String(data.author_name || ''),
    author_role: data.author_role === 'ADMINISTRATOR' ? 'ADMINISTRATOR' : 'CUSTOMER',
    author_avatar_url:
      typeof data.author_avatar_url === 'string' ? data.author_avatar_url : null,
    content: String(data.content || ''),
    visibility: data.visibility === 'INTERNAL' ? 'INTERNAL' : 'PUBLIC',
    created_at: tsToIso(data.created_at),
    updated_at: tsToIso(data.updated_at),
  };
}

function mapNotification(id: string, data: DocumentData): NotificationItem {
  return {
    id,
    user_id: String(data.user_id || ''),
    request_id: typeof data.request_id === 'string' ? data.request_id : null,
    request_number: typeof data.request_number === 'string' ? data.request_number : null,
    title: String(data.title || ''),
    message: String(data.message || ''),
    is_read: data.is_read === true ? 1 : 0,
    created_at: tsToIso(data.created_at),
  };
}

async function resolveTrustedRole(fbUser: User): Promise<UserRole> {
  const email = (fbUser.email || '').toLowerCase();
  if (fbUser.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return 'ADMINISTRATOR';
  }
  const markerPath = `admins/${fbUser.uid}`;
  try {
    const markerSnap = await getDoc(doc(db, 'admins', fbUser.uid));
    return markerSnap.exists() ? 'ADMINISTRATOR' : 'CUSTOMER';
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, markerPath);
  }
}

let seedCategoriesPromise: Promise<void> | null = null;

async function seedDefaultCategoriesInternal(
  profile: UserProfile,
  options: { ignoreSeedMarker?: boolean } = {}
): Promise<void> {
  const seedRef = doc(db, 'meta', 'seed_v1');
  try {
    if (!options.ignoreSeedMarker) {
      const seedSnap = await getDoc(seedRef);
      if (seedSnap.exists()) return;
    }

    const existingSnap = await getDocs(query(collection(db, 'categories'), limit(100)));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    let wroteAny = false;
    for (const cat of DEFAULT_CATEGORIES) {
      if (!existingIds.has(cat.id)) {
        batch.set(doc(db, 'categories', cat.id), {
          name: cat.name,
          description: cat.description,
          is_active: true,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
        wroteAny = true;
      }
    }

    if (profile.role === 'ADMINISTRATOR' && !options.ignoreSeedMarker) {
      batch.set(seedRef, {
        seeded_by: profile.id,
        seeded_at: serverTimestamp(),
      });
      wroteAny = true;
    }

    if (wroteAny) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'categories');
  }
}

export async function ensureDefaultCategoriesIfAdmin(
  profile: UserProfile
): Promise<void> {
  if (!seedCategoriesPromise) {
    seedCategoriesPromise = seedDefaultCategoriesInternal(profile).finally(() => {
      seedCategoriesPromise = null;
    });
  }
  await seedCategoriesPromise;
}

export async function ensureUserProfile(
  fbUser: User,
  overrides?: { full_name?: string; company?: string; phone?: string }
): Promise<UserProfile> {
  const profilePath = `profiles/${fbUser.uid}`;
  const profileRef = doc(db, 'profiles', fbUser.uid);

  let snap;
  try {
    snap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  const trustedRole = await resolveTrustedRole(fbUser);

  if (snap.exists()) {
    const mapped = mapProfile(snap.id, snap.data());
    if (!mapped.is_active) {
      await signOut(auth);
      throw new ApiError(403, 'Your account has been deactivated. Contact an administrator.');
    }
    // Never elevate privileges from profile.role — always reflect trusted admin source.
    mapped.role = trustedRole;
    await ensureDefaultCategoriesIfAdmin(mapped).catch(() => {});
    return mapped;
  }

  const fullName = clamp(
    overrides?.full_name || fbUser.displayName || fbUser.email?.split('@')[0] || 'Koonage User',
    100
  );
  const safeName = fullName.length >= 2 ? fullName : 'Koonage User';
  const email = clamp((fbUser.email || '').toLowerCase(), 160);
  const company = clamp(overrides?.company || '', 120);
  const phone = clamp(overrides?.phone || '', 40);
  const avatarUrl = fbUser.photoURL ? fbUser.photoURL.slice(0, 500) : null;

  try {
    await setDoc(profileRef, {
      full_name: safeName,
      email,
      // Public signup strictly writes CUSTOMER unless caller is already a trusted admin.
      role: trustedRole,
      company,
      phone,
      avatar_url: avatarUrl,
      is_active: true,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, profilePath);
  }

  if (trustedRole === 'ADMINISTRATOR') {
    const markerRef = doc(db, 'admins', fbUser.uid);
    try {
      const m = await getDoc(markerRef);
      if (!m.exists()) {
        await setDoc(markerRef, {
          granted_by: fbUser.uid,
          email,
          created_at: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal if marker already exists or managed externally
    }
  }

  let fresh;
  try {
    fresh = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  const created = mapProfile(fresh.id, fresh.data() || {});
  created.role = trustedRole;
  await ensureDefaultCategoriesIfAdmin(created).catch(() => {});
  return created;
}

async function getCurrentProfile(): Promise<UserProfile> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new ApiError(401, 'Authentication required. Please sign in to continue.');
  }
  return ensureUserProfile(fbUser);
}

async function allocateRequestNumber(): Promise<string> {
  const year = new Date().getUTCFullYear();
  const yearKey = String(year);
  const counterRef = doc(db, 'counters', yearKey);
  try {
    const nextVal = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        tx.set(counterRef, { year, last_value: 1 });
        return 1;
      }
      const current = Number(snap.data().last_value || 0);
      const incremented = current + 1;
      tx.update(counterRef, { last_value: incremented });
      return incremented;
    });
    return `KNG-${year}-${String(nextVal).padStart(4, '0')}`;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `counters/${yearKey}`);
  }
}

async function fetchAccessibleRequests(profile: UserProfile): Promise<ServiceRequest[]> {
  const colPath = 'serviceRequests';
  try {
    const q =
      profile.role === 'ADMINISTRATOR'
        ? query(collection(db, colPath), limit(500))
        : query(
            collection(db, colPath),
            where('customer_id', '==', profile.id),
            limit(500)
          );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapServiceRequest(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

// ---------- Auth API ----------
export const authApi = {
  register: async (data: {
    full_name: string;
    email: string;
    password: string;
    company?: string;
    phone?: string;
  }) => {
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        data.email.trim().toLowerCase(),
        data.password
      );
      await updateProfile(cred.user, {
        displayName: clamp(data.full_name, 100),
      });
      void sendEmailVerification(cred.user).catch(() => {});
      const user = await ensureUserProfile(cred.user, {
        full_name: data.full_name,
        company: data.company || '',
        phone: data.phone || '',
      });
      return { user };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw mapFirebaseAuthError(err);
    }
  },

  login: async (data: { email: string; password: string }) => {
    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        data.email.trim().toLowerCase(),
        data.password
      );
      const user = await ensureUserProfile(cred.user);
      return { user };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw mapFirebaseAuthError(err);
    }
  },

  loginWithGoogle: async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = await ensureUserProfile(cred.user);
      return { user };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw mapFirebaseAuthError(err);
    }
  },

  logout: async () => {
    await signOut(auth);
    return {} as Record<string, never>;
  },

  me: async () => {
    const user = await getCurrentProfile();
    return { user };
  },

  updateMe: async (data: { full_name?: string; company?: string; phone?: string }) => {
    const current = await getCurrentProfile();
    const profilePath = `profiles/${current.id}`;
    const nextName = clamp(data.full_name ?? current.full_name, 100);
    if (nextName.length < 2) {
      throw new ApiError(422, 'Full name must be at least 2 characters.');
    }
    try {
      await updateDoc(doc(db, 'profiles', current.id), {
        full_name: nextName,
        company: clamp(data.company ?? current.company, 120),
        phone: clamp(data.phone ?? current.phone, 40),
        updated_at: serverTimestamp(),
      });
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: nextName }).catch(() => {});
      }
      const updated = await getDoc(doc(db, 'profiles', current.id));
      const profile = mapProfile(updated.id, updated.data() || {});
      profile.role = current.role;
      return { user: profile };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, profilePath);
    }
  },

  changePassword: async (data: { current_password: string; new_password: string }) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new ApiError(401, 'Authentication required.');
    }
    if (data.new_password.length < 8) {
      throw new ApiError(422, 'New password must be at least 8 characters long.');
    }
    try {
      const cred = EmailAuthProvider.credential(fbUser.email, data.current_password);
      await reauthenticateWithCredential(fbUser, cred);
      await updatePassword(fbUser, data.new_password);
      return {} as Record<string, never>;
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  forgotPassword: async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return { sent: true };
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },
};

// ---------- Categories API ----------
export const categoriesApi = {
  list: async (includeInactive = false): Promise<Category[]> => {
    const profile = await getCurrentProfile();
    const colPath = 'categories';
    let snap;
    try {
      snap = await getDocs(query(collection(db, colPath), limit(100)));
      if (snap.empty) {
        await ensureDefaultCategoriesIfAdmin(profile).catch(() => {});
        snap = await getDocs(query(collection(db, colPath), limit(100)));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }

    let requestCounts: Map<string, number> | null = null;
    if (profile.role === 'ADMINISTRATOR') {
      const reqs = await fetchAccessibleRequests(profile);
      requestCounts = new Map();
      for (const r of reqs) {
        requestCounts.set(r.category_id, (requestCounts.get(r.category_id) || 0) + 1);
      }
    }

    return snap.docs
      .map((d) => mapCategory(d.id, d.data(), requestCounts?.get(d.id) ?? 0))
      .filter((c) => includeInactive || c.is_active === 1)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  seedDefaults: async (): Promise<void> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Only administrators can restore default categories.');
    }
    await seedDefaultCategoriesInternal(profile, { ignoreSeedMarker: true });
  },

  create: async (data: {
    name: string;
    description?: string;
    is_active?: boolean;
  }): Promise<Category> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Only administrators can create categories.');
    }
    const id = slugId('cat');
    const path = `categories/${id}`;
    try {
      await setDoc(doc(db, 'categories', id), {
        name: clamp(data.name, 80),
        description: clamp(data.description || '', 300),
        is_active: data.is_active !== false,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      const created = await getDoc(doc(db, 'categories', id));
      return mapCategory(created.id, created.data() || {}, 0);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  update: async (
    id: string,
    data: { name?: string; description?: string; is_active?: boolean }
  ): Promise<Category> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Only administrators can update categories.');
    }
    const path = `categories/${id}`;
    try {
      const ref = doc(db, 'categories', id);
      const existing = await getDoc(ref);
      if (!existing.exists()) throw new ApiError(404, 'Category not found.');
      const cur = existing.data();
      await updateDoc(ref, {
        name: clamp(data.name ?? String(cur.name || ''), 80),
        description: clamp(data.description ?? String(cur.description || ''), 300),
        is_active: data.is_active ?? Boolean(cur.is_active),
        updated_at: serverTimestamp(),
      });
      const updated = await getDoc(ref);
      return mapCategory(updated.id, updated.data() || {});
    } catch (err) {
      if (err instanceof ApiError) throw err;
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  remove: async (id: string): Promise<void> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Only administrators can delete categories.');
    }
    const path = `categories/${id}`;
    try {
      await deleteDoc(doc(db, 'categories', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },
};

// ---------- Requests API ----------
export const requestsApi = {
  list: async (params: ListRequestsParams): Promise<PaginatedResponse<ServiceRequest>> => {
    const profile = await getCurrentProfile();
    let items = await fetchAccessibleRequests(profile);

    if (params.status) {
      items = items.filter((r) => r.status === params.status);
    }
    if (params.priority) {
      items = items.filter((r) => r.priority === params.priority);
    }
    if (params.category_id) {
      items = items.filter((r) => r.category_id === params.category_id);
    }
    if (params.unassigned) {
      items = items.filter(
        (r) => !r.assigned_admin_id && !['RESOLVED', 'CLOSED'].includes(r.status)
      );
    } else if (params.assigned_admin_id) {
      items = items.filter((r) => r.assigned_admin_id === params.assigned_admin_id);
    }
    if (params.date_from) {
      const fromMs = new Date(`${params.date_from}T00:00:00.000Z`).getTime();
      items = items.filter((r) => new Date(r.created_at).getTime() >= fromMs);
    }
    if (params.date_to) {
      const toMs = new Date(`${params.date_to}T23:59:59.999Z`).getTime();
      items = items.filter((r) => new Date(r.created_at).getTime() <= toMs);
    }
    if (params.search && params.search.trim()) {
      const needle = params.search.trim().toLowerCase();
      items = items.filter(
        (r) =>
          r.title.toLowerCase().includes(needle) ||
          r.description.toLowerCase().includes(needle) ||
          r.request_number.toLowerCase().includes(needle) ||
          r.customer_name.toLowerCase().includes(needle) ||
          r.category_name.toLowerCase().includes(needle)
      );
    }

    const dir = params.sort_order === 'asc' ? 1 : -1;
    const sortBy = params.sort_by || 'created_at';
    items.sort((a, b) => {
      switch (sortBy) {
        case 'priority':
          return (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * dir;
        case 'status':
          return a.status.localeCompare(b.status) * dir;
        case 'request_number':
          return a.request_number.localeCompare(b.request_number) * dir;
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'updated_at':
          return (new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime()) * dir;
        case 'created_at':
        default:
          return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      }
    });

    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(100, Math.max(1, params.page_size || 10));
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;

    return {
      items: items.slice(start, start + pageSize),
      pagination: {
        page,
        page_size: pageSize,
        total,
        total_pages: totalPages,
        has_next: page < totalPages,
        has_prev: page > 1,
      },
    };
  },

  getById: async (id: string): Promise<ServiceRequest> => {
    await getCurrentProfile();
    const path = `serviceRequests/${id}`;
    try {
      const snap = await getDoc(doc(db, 'serviceRequests', id));
      if (!snap.exists()) {
        throw new ApiError(404, 'Service request not found.');
      }
      return mapServiceRequest(snap.id, snap.data());
    } catch (err) {
      if (err instanceof ApiError) throw err;
      handleFirestoreError(err, OperationType.GET, path);
    }
  },

  create: async (data: {
    title: string;
    description: string;
    category_id: string;
    priority: RequestPriority;
  }): Promise<ServiceRequest> => {
    const profile = await getCurrentProfile();
    const catSnap = await getDoc(doc(db, 'categories', data.category_id));
    if (!catSnap.exists()) {
      throw new ApiError(422, 'Selected category does not exist.');
    }
    const categoryName = clamp(String(catSnap.data().name || 'General'), 80);
    const requestNumber = await allocateRequestNumber();
    const requestId = slugId('req');
    const historyId = slugId('hist');
    const notifId = slugId('ntf');

    const batch = writeBatch(db);
    batch.set(doc(db, 'serviceRequests', requestId), {
      request_number: requestNumber,
      title: clamp(data.title, 160),
      description: clamp(data.description, 4000),
      category_id: data.category_id,
      category_name: categoryName,
      priority: data.priority,
      status: 'OPEN',
      customer_id: profile.id,
      customer_name: clamp(profile.full_name, 100),
      customer_email: clamp(profile.email, 160),
      customer_company: clamp(profile.company, 120),
      customer_avatar_url: profile.avatar_url,
      assigned_admin_id: null,
      assigned_admin_name: null,
      assigned_admin_email: null,
      assigned_admin_avatar_url: null,
      comment_count: 0,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      resolved_at: null,
    });

    batch.set(doc(db, 'requestStatusHistory', historyId), {
      request_id: requestId,
      customer_id: profile.id,
      previous_status: null,
      new_status: 'OPEN',
      changed_by: profile.id,
      changed_by_name: clamp(profile.full_name, 100),
      changed_by_role: profile.role,
      comment: 'Service request submitted.',
      created_at: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', notifId), {
      user_id: ADMIN_NOTIFICATION_QUEUE_ID,
      request_id: requestId,
      request_number: requestNumber,
      title: `New request ${requestNumber}`,
      message: clamp(`${profile.full_name} submitted: ${data.title}`, 500),
      is_read: false,
      created_at: serverTimestamp(),
    });

    try {
      await batch.commit();
      return await requestsApi.getById(requestId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `serviceRequests/${requestId}`);
    }
  },

  update: async (
    id: string,
    data: {
      title?: string;
      description?: string;
      category_id?: string;
      priority?: RequestPriority;
    }
  ): Promise<ServiceRequest> => {
    await getCurrentProfile();
    const current = await requestsApi.getById(id);
    const nextCategoryId = data.category_id ?? current.category_id;
    let nextCategoryName = current.category_name;
    if (data.category_id && data.category_id !== current.category_id) {
      const catSnap = await getDoc(doc(db, 'categories', data.category_id));
      if (!catSnap.exists()) throw new ApiError(422, 'Selected category does not exist.');
      nextCategoryName = clamp(String(catSnap.data().name || ''), 80);
    }

    const path = `serviceRequests/${id}`;
    try {
      await updateDoc(doc(db, 'serviceRequests', id), {
        title: clamp(data.title ?? current.title, 160),
        description: clamp(data.description ?? current.description, 4000),
        category_id: nextCategoryId,
        category_name: nextCategoryName,
        priority: data.priority ?? current.priority,
        updated_at: serverTimestamp(),
      });
      return await requestsApi.getById(id);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  remove: async (id: string): Promise<void> => {
    await getCurrentProfile();
    const path = `serviceRequests/${id}`;
    try {
      await deleteDoc(doc(db, 'serviceRequests', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  assign: async (
    id: string,
    assigned_admin_id: string | null,
    comment = ''
  ): Promise<ServiceRequest> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Only administrators can assign service requests.');
    }
    const current = await requestsApi.getById(id);
    let assigneeName: string | null = null;
    let assigneeEmail: string | null = null;
    let assigneeAvatar: string | null = null;

    if (assigned_admin_id) {
      const aSnap = await getDoc(doc(db, 'profiles', assigned_admin_id));
      if (!aSnap.exists()) throw new ApiError(404, 'Selected administrator was not found.');
      const aData = aSnap.data();
      assigneeName = clamp(String(aData.full_name || ''), 100);
      assigneeEmail = clamp(String(aData.email || ''), 160);
      assigneeAvatar = typeof aData.avatar_url === 'string' ? aData.avatar_url.slice(0, 500) : null;
    }

    const nextStatus: RequestStatus =
      assigned_admin_id && current.status === 'OPEN' ? 'ASSIGNED' : current.status;
    const batch = writeBatch(db);
    batch.update(doc(db, 'serviceRequests', id), {
      assigned_admin_id,
      assigned_admin_name: assigneeName,
      assigned_admin_email: assigneeEmail,
      assigned_admin_avatar_url: assigneeAvatar,
      status: nextStatus,
      resolved_at: current.resolved_at ? Timestamp.fromDate(new Date(current.resolved_at)) : null,
      updated_at: serverTimestamp(),
    });

    batch.set(doc(db, 'requestStatusHistory', slugId('hist')), {
      request_id: id,
      customer_id: current.customer_id,
      previous_status: current.status,
      new_status: nextStatus,
      changed_by: profile.id,
      changed_by_name: clamp(profile.full_name, 100),
      changed_by_role: 'ADMINISTRATOR',
      comment: clamp(
        comment ||
          (assigneeName
            ? `Assigned to ${assigneeName}.`
            : 'Request returned to the unassigned queue.'),
        1000
      ),
      created_at: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', slugId('ntf')), {
      user_id: current.customer_id,
      request_id: id,
      request_number: current.request_number,
      title: `Assignment updated on ${current.request_number}`,
      message: clamp(
        assigneeName
          ? `Your request is now assigned to ${assigneeName}.`
          : 'Your request has been returned to the triage queue.',
        500
      ),
      is_read: false,
      created_at: serverTimestamp(),
    });

    try {
      await batch.commit();
      return await requestsApi.getById(id);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `serviceRequests/${id}`);
    }
  },

  updateStatus: async (
    id: string,
    status: RequestStatus,
    comment = '',
    reopen = false
  ): Promise<ServiceRequest> => {
    const profile = await getCurrentProfile();
    const current = await requestsApi.getById(id);
    const isAdmin = profile.role === 'ADMINISTRATOR';

    if (!isAdmin && !reopen) {
      throw new ApiError(403, 'Only administrators can change workflow status.');
    }
    if (reopen && !['RESOLVED', 'CLOSED'].includes(current.status)) {
      throw new ApiError(400, 'Only resolved or closed requests can be reopened.');
    }
    const targetStatus: RequestStatus = reopen ? 'OPEN' : status;
    const resolvedAt =
      targetStatus === 'RESOLVED' || targetStatus === 'CLOSED'
        ? current.resolved_at
          ? Timestamp.fromDate(new Date(current.resolved_at))
          : serverTimestamp()
        : null;

    const batch = writeBatch(db);
    batch.update(doc(db, 'serviceRequests', id), {
      status: targetStatus,
      resolved_at: resolvedAt,
      updated_at: serverTimestamp(),
    });

    batch.set(doc(db, 'requestStatusHistory', slugId('hist')), {
      request_id: id,
      customer_id: current.customer_id,
      previous_status: current.status,
      new_status: targetStatus,
      changed_by: profile.id,
      changed_by_name: clamp(profile.full_name, 100),
      changed_by_role: profile.role,
      comment: clamp(
        comment ||
          (reopen
            ? 'Request reopened.'
            : `Status changed from ${current.status} to ${targetStatus}.`),
        1000
      ),
      created_at: serverTimestamp(),
    });

    const recipientId = isAdmin
      ? current.customer_id
      : current.assigned_admin_id || ADMIN_NOTIFICATION_QUEUE_ID;
    batch.set(doc(db, 'notifications', slugId('ntf')), {
      user_id: recipientId,
      request_id: id,
      request_number: current.request_number,
      title: `Status updated: ${current.request_number}`,
      message: clamp(
        `Moved from ${current.status.replace('_', ' ')} to ${targetStatus.replace('_', ' ')}.`,
        500
      ),
      is_read: false,
      created_at: serverTimestamp(),
    });

    try {
      await batch.commit();
      return await requestsApi.getById(id);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `serviceRequests/${id}`);
    }
  },

  updatePriority: async (
    id: string,
    priority: RequestPriority,
    comment = ''
  ): Promise<ServiceRequest> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Only administrators can change request priority.');
    }
    const current = await requestsApi.getById(id);
    const batch = writeBatch(db);
    batch.update(doc(db, 'serviceRequests', id), {
      priority,
      updated_at: serverTimestamp(),
    });
    batch.set(doc(db, 'requestStatusHistory', slugId('hist')), {
      request_id: id,
      customer_id: current.customer_id,
      previous_status: current.status,
      new_status: current.status,
      changed_by: profile.id,
      changed_by_name: clamp(profile.full_name, 100),
      changed_by_role: 'ADMINISTRATOR',
      comment: clamp(comment || `Priority changed from ${current.priority} to ${priority}.`, 1000),
      created_at: serverTimestamp(),
    });

    try {
      await batch.commit();
      return await requestsApi.getById(id);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `serviceRequests/${id}`);
    }
  },

  history: async (id: string): Promise<StatusHistoryItem[]> => {
    const profile = await getCurrentProfile();
    const path = 'requestStatusHistory';
    try {
      const q =
        profile.role === 'ADMINISTRATOR'
          ? query(collection(db, path), where('request_id', '==', id), limit(200))
          : query(
              collection(db, path),
              where('request_id', '==', id),
              where('customer_id', '==', profile.id),
              limit(200)
            );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapHistory(d.id, d.data()))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  comments: async (id: string): Promise<RequestComment[]> => {
    const profile = await getCurrentProfile();
    const path = 'requestComments';
    try {
      const q =
        profile.role === 'ADMINISTRATOR'
          ? query(collection(db, path), where('request_id', '==', id), limit(300))
          : query(
              collection(db, path),
              where('request_id', '==', id),
              where('customer_id', '==', profile.id),
              where('visibility', '==', 'PUBLIC'),
              limit(300)
            );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapComment(d.id, d.data()))
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  addComment: async (
    id: string,
    content: string,
    visibility: CommentVisibility
  ): Promise<RequestComment> => {
    const profile = await getCurrentProfile();
    const current = await requestsApi.getById(id);
    const safeVisibility: CommentVisibility =
      profile.role === 'ADMINISTRATOR' ? visibility : 'PUBLIC';
    const commentId = slugId('cmt');

    const batch = writeBatch(db);
    batch.set(doc(db, 'requestComments', commentId), {
      request_id: id,
      customer_id: current.customer_id,
      author_id: profile.id,
      author_name: clamp(profile.full_name, 100),
      author_role: profile.role,
      author_avatar_url: profile.avatar_url,
      content: clamp(content, 3000),
      visibility: safeVisibility,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    batch.update(doc(db, 'serviceRequests', id), {
      comment_count: current.comment_count + 1,
      updated_at: serverTimestamp(),
    });

    // Only notify customers on PUBLIC replies — never expose INTERNAL notes.
    if (safeVisibility === 'PUBLIC') {
      const targetUser =
        profile.role === 'ADMINISTRATOR'
          ? current.customer_id
          : current.assigned_admin_id || ADMIN_NOTIFICATION_QUEUE_ID;
      batch.set(doc(db, 'notifications', slugId('ntf')), {
        user_id: targetUser,
        request_id: id,
        request_number: current.request_number,
        title: `New reply on ${current.request_number}`,
        message: clamp(`${profile.full_name}: ${content}`, 500),
        is_read: false,
        created_at: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      const created = await getDoc(doc(db, 'requestComments', commentId));
      return mapComment(created.id, created.data() || {});
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `requestComments/${commentId}`);
    }
  },
};

// ---------- Dashboard API ----------
export const dashboardApi = {
  admin: async (): Promise<AdminDashboardData> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Administrator access required.');
    }
    const [reqs, cats, profilesSnap] = await Promise.all([
      fetchAccessibleRequests(profile),
      categoriesApi.list(true),
      getDocs(query(collection(db, 'profiles'), where('role', '==', 'CUSTOMER'), limit(500))),
    ]);

    const statusCounts = new Map<RequestStatus, number>();
    const priorityCounts = new Map<RequestPriority, number>();
    const catCounts = new Map<string, number>();

    let urgent = 0;
    let unassigned = 0;

    for (const r of reqs) {
      statusCounts.set(r.status, (statusCounts.get(r.status) || 0) + 1);
      priorityCounts.set(r.priority, (priorityCounts.get(r.priority) || 0) + 1);
      catCounts.set(r.category_id, (catCounts.get(r.category_id) || 0) + 1);
      if (r.priority === 'URGENT' && !['RESOLVED', 'CLOSED'].includes(r.status)) {
        urgent++;
      }
      if (!r.assigned_admin_id && !['RESOLVED', 'CLOSED'].includes(r.status)) {
        unassigned++;
      }
    }

    // 14-day trend calculation
    const trends: AdminDashboardData['trends'] = [];
    const createdByDay = new Map<string, number>();
    const resolvedByDay = new Map<string, number>();
    for (const r of reqs) {
      const cKey = r.created_at.slice(0, 10);
      createdByDay.set(cKey, (createdByDay.get(cKey) || 0) + 1);
      if (r.resolved_at) {
        const resKey = r.resolved_at.slice(0, 10);
        resolvedByDay.set(resKey, (resolvedByDay.get(resKey) || 0) + 1);
      }
    }
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      const isoDay = d.toISOString().slice(0, 10);
      trends.push({
        date: isoDay,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        created: createdByDay.get(isoDay) || 0,
        resolved: resolvedByDay.get(isoDay) || 0,
      });
    }

    const recentActivity = [...reqs]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        request_number: r.request_number,
        title: r.title,
        priority: r.priority,
        status: r.status,
        category_name: r.category_name,
        customer_name: r.customer_name,
        assigned_admin_name: r.assigned_admin_name,
        created_at: r.created_at,
        updated_at: r.updated_at,
      }));

    return {
      metrics: {
        total: reqs.length,
        open: statusCounts.get('OPEN') || 0,
        assigned: statusCounts.get('ASSIGNED') || 0,
        in_progress: statusCounts.get('IN_PROGRESS') || 0,
        on_hold: statusCounts.get('ON_HOLD') || 0,
        resolved: statusCounts.get('RESOLVED') || 0,
        closed: statusCounts.get('CLOSED') || 0,
        urgent,
        unassigned,
        customers: profilesSnap.size,
      },
      by_status: ALL_STATUSES.map((s) => ({ status: s, count: statusCounts.get(s) || 0 })),
      by_priority: ALL_PRIORITIES.map((p) => ({
        priority: p,
        count: priorityCounts.get(p) || 0,
      })),
      category_breakdown: cats.map((c) => ({
        id: c.id,
        name: c.name,
        count: catCounts.get(c.id) || 0,
      })),
      trends,
      recent_activity: recentActivity,
    };
  },

  customer: async (): Promise<CustomerDashboardData> => {
    const profile = await getCurrentProfile();
    const reqs = await fetchAccessibleRequests(profile);
    const statusCounts = new Map<RequestStatus, number>();
    for (const r of reqs) {
      statusCounts.set(r.status, (statusCounts.get(r.status) || 0) + 1);
    }

    const recentRequests = [...reqs]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 6)
      .map((r) => ({
        id: r.id,
        request_number: r.request_number,
        title: r.title,
        priority: r.priority,
        status: r.status,
        category_name: r.category_name,
        assigned_admin_name: r.assigned_admin_name,
        created_at: r.created_at,
        updated_at: r.updated_at,
      }));

    return {
      metrics: {
        total: reqs.length,
        open:
          (statusCounts.get('OPEN') || 0) +
          (statusCounts.get('ASSIGNED') || 0) +
          (statusCounts.get('ON_HOLD') || 0),
        in_progress: statusCounts.get('IN_PROGRESS') || 0,
        resolved: statusCounts.get('RESOLVED') || 0,
        status_open: statusCounts.get('OPEN') || 0,
        status_closed: statusCounts.get('CLOSED') || 0,
      },
      by_status: ALL_STATUSES.map((s) => ({ status: s, count: statusCounts.get(s) || 0 })),
      recent_requests: recentRequests,
    };
  },
};

// ---------- Notifications API ----------
export const notificationsApi = {
  list: async (): Promise<{ items: NotificationItem[]; unread_count: number }> => {
    const profile = await getCurrentProfile();
    const path = 'notifications';
    try {
      const ownSnap = await getDocs(
        query(collection(db, path), where('user_id', '==', profile.id), limit(100))
      );
      const map = new Map<string, NotificationItem>();
      ownSnap.docs.forEach((d) => map.set(d.id, mapNotification(d.id, d.data())));

      if (profile.role === 'ADMINISTRATOR') {
        const queueSnap = await getDocs(
          query(
            collection(db, path),
            where('user_id', '==', ADMIN_NOTIFICATION_QUEUE_ID),
            limit(100)
          )
        );
        queueSnap.docs.forEach((d) => map.set(d.id, mapNotification(d.id, d.data())));
      }

      const items = [...map.values()].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      const unread_count = items.filter((n) => n.is_read === 0).length;
      return { items, unread_count };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  markRead: async (id: string): Promise<NotificationItem> => {
    await getCurrentProfile();
    const ref = doc(db, 'notifications', id);
    try {
      await updateDoc(ref, { is_read: true });
      const snap = await getDoc(ref);
      return mapNotification(snap.id, snap.data() || {});
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  },

  markAllRead: async () => {
    const { items } = await notificationsApi.list();
    const unread = items.filter((n) => n.is_read === 0);
    if (unread.length === 0) return {} as Record<string, never>;
    const batch = writeBatch(db);
    for (const item of unread.slice(0, 400)) {
      batch.update(doc(db, 'notifications', item.id), { is_read: true });
    }
    try {
      await batch.commit();
      return {} as Record<string, never>;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'notifications');
    }
  },
};

// ---------- Users API (Admin Only) ----------
export const usersApi = {
  admins: async (): Promise<AdminAssignee[]> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Administrator access required.');
    }
    try {
      const snap = await getDocs(
        query(collection(db, 'profiles'), where('role', '==', 'ADMINISTRATOR'), limit(100))
      );
      return snap.docs
        .map((d) => mapProfile(d.id, d.data()))
        .filter((u) => u.is_active === 1)
        .map((u) => ({
          id: u.id,
          full_name: u.full_name,
          email: u.email,
          company: u.company,
          avatar_url: u.avatar_url,
        }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'profiles');
    }
  },

  customers: async (search = ''): Promise<CustomerSummary[]> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Administrator access required.');
    }
    try {
      const [custSnap, reqs] = await Promise.all([
        getDocs(query(collection(db, 'profiles'), where('role', '==', 'CUSTOMER'), limit(500))),
        fetchAccessibleRequests(profile),
      ]);

      const totals = new Map<string, number>();
      const opens = new Map<string, number>();
      for (const r of reqs) {
        totals.set(r.customer_id, (totals.get(r.customer_id) || 0) + 1);
        if (!['RESOLVED', 'CLOSED'].includes(r.status)) {
          opens.set(r.customer_id, (opens.get(r.customer_id) || 0) + 1);
        }
      }

      const needle = search.trim().toLowerCase();
      return custSnap.docs
        .map((d) => {
          const p = mapProfile(d.id, d.data());
          return {
            ...p,
            total_requests: totals.get(p.id) || 0,
            open_requests: opens.get(p.id) || 0,
          };
        })
        .filter((c) => {
          if (!needle) return true;
          return (
            c.full_name.toLowerCase().includes(needle) ||
            c.email.toLowerCase().includes(needle) ||
            c.company.toLowerCase().includes(needle)
          );
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'profiles');
    }
  },

  setCustomerStatus: async (id: string, is_active: boolean): Promise<CustomerSummary> => {
    const profile = await getCurrentProfile();
    if (profile.role !== 'ADMINISTRATOR') {
      throw new ApiError(403, 'Administrator access required.');
    }
    const ref = doc(db, 'profiles', id);
    try {
      await updateDoc(ref, { is_active, updated_at: serverTimestamp() });
      const snap = await getDoc(ref);
      const p = mapProfile(snap.id, snap.data() || {});
      return { ...p, total_requests: 0, open_requests: 0 };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${id}`);
    }
  },
};

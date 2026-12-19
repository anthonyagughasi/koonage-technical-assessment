export const REQUEST_STATUSES = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'RESOLVED',
  'CLOSED',
] as const;

export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type RequestPriority = (typeof REQUEST_PRIORITIES)[number];

export const USER_ROLES = ['CUSTOMER', 'ADMINISTRATOR'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const COMMENT_VISIBILITIES = ['PUBLIC', 'INTERNAL'] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];

/**
 * Finite state machine governing permitted transitions between service request statuses.
 * CLOSED requests cannot silently return to OPEN; an explicit reopen=true operation
 * with an explanatory comment is required (handled separately in validateStatusTransition).
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  OPEN: ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED'],
  ASSIGNED: ['IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['ON_HOLD', 'RESOLVED', 'CLOSED', 'ASSIGNED'],
  ON_HOLD: ['IN_PROGRESS', 'ASSIGNED', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
};

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
}

export function validateStatusTransition(
  currentStatus: RequestStatus,
  nextStatus: RequestStatus,
  options: { reopen?: boolean; comment?: string } = {}
): TransitionCheckResult {
  if (currentStatus === nextStatus) {
    return {
      allowed: false,
      reason: `Request is already in ${currentStatus} status.`,
    };
  }

  // Explicit reopen workflow for CLOSED requests
  if (currentStatus === 'CLOSED') {
    if (options.reopen && nextStatus === 'OPEN') {
      if (!options.comment || options.comment.trim().length < 5) {
        return {
          allowed: false,
          reason: 'Reopening a closed request requires an explanatory comment (at least 5 characters).',
        };
      }
      return { allowed: true };
    }
    return {
      allowed: false,
      reason:
        'Closed requests cannot transition directly to another status. Use the explicit reopen action to move a closed request back to OPEN.',
    };
  }

  const permitted = ALLOWED_STATUS_TRANSITIONS[currentStatus];
  if (!permitted.includes(nextStatus)) {
    return {
      allowed: false,
      reason: `Invalid status transition from ${currentStatus} to ${nextStatus}.`,
    };
  }

  return { allowed: true };
}

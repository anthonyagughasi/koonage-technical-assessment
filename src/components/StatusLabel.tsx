import type { RequestPriority, RequestStatus } from '../types';
import {
  PRIORITY_LABELS,
  PRIORITY_TEXT_COLOR,
  STATUS_LABELS,
  STATUS_TEXT_COLOR,
} from '../utils/format';

export function StatusText({ status }: { status: RequestStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap text-xs font-semibold ${STATUS_TEXT_COLOR[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function PriorityText({ priority }: { priority: RequestPriority }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap text-xs font-medium ${PRIORITY_TEXT_COLOR[priority]}`}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

import { useState } from 'react';
import { getInitials } from '../utils/format';

export function UserAvatar({
  name,
  avatarUrl,
  size = 'sm',
  dark = false,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  dark?: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  const dims = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-base',
  }[size];

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dims} shrink-0 rounded-full object-cover ring-1 ${
          dark ? 'ring-white/15' : 'ring-slate-200'
        }`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${
        dark
          ? 'bg-slate-700 text-slate-100'
          : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200'
      }`}
    >
      {getInitials(name)}
    </span>
  );
}

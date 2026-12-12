import type { Lease } from '../../lib/qci/live.ts';

export let liveLease: Lease | undefined;

export function observeLiveAttempts(listener: NonNullable<Lease['listener']>) {
  if (liveLease) throw new Error('Observer already bound');
  const lease: Lease = { listener };
  liveLease = lease;
  return () => {
    if (liveLease === lease) liveLease = undefined;
    lease.listener = undefined;
  };
}

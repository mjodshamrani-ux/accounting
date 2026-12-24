// Static build: there is no subscriber. Only the separate loopback preview
// resolves this module to a live binding, never a runtime or environment flag.
import type { QciTechnicalAttemptEvent } from './schema.ts';

export type Lease = { listener?: (event: QciTechnicalAttemptEvent) => void };
export const liveLease: Lease | undefined = undefined;

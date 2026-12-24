import { storeOn } from './core.mjs';
import { atomic, connect } from './migrations.mjs';
import { requireValue } from './policy.mjs';

export { StoreError } from './policy.mjs';

export function openStore({ filename = ':memory:', now = Date.now, dailyLimit = 500 } = {}) {
  requireValue(typeof now === 'function' && typeof filename === 'string' &&
    Number.isSafeInteger(dailyLimit) && dailyLimit > 0 && dailyLimit <= 1000);
  return storeOn(connect(filename), atomic, { now, dailyLimit });
}

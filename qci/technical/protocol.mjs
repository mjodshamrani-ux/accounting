import { validateQciAttemptEvent } from '../../lib/qci/schema.ts';

// Exact tuples of own data properties only. Never call accessors, coerce a
// field, spread the caller or forward an arbitrary object to the network.
export function match(value, shape) {
  try {
    if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype ||
        Reflect.ownKeys(value).length !== Object.keys(shape).length) return false;
    return Object.entries(shape).every(([key, expected]) => {
      const field = Object.getOwnPropertyDescriptor(value, key);
      return field?.enumerable && Object.hasOwn(field, 'value') && field.value === expected;
    });
  } catch { return false; }
}
export const handshake = (type, capability) => ({
  type, capability, schema: 1, broker: 1, consent: 'technical-v1',
});
export function trusted(event, origin, source, type, capability, ports) {
  return Boolean(event.isTrusted === true && source && event.source === source && event.origin === origin &&
    event.ports.length === ports && typeof capability === 'string' && /^[a-f0-9]{32}$/.test(capability) &&
    match(event.data, handshake(type, capability)));
}
export function project(candidate) {
  const checked = validateQciAttemptEvent(candidate);
  return checked.ok && checked.value.operation !== 'startup' ? checked.value : null;
}

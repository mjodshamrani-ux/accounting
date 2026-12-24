import { check, guard } from './gate.ts';
import type { SourceFile } from '../types.ts';

// Consume the claimed cells in order, without parsing the CSV again. FIN
// fixes the separator. Generic CSV must show one consistent delimiter, even
// when leading rows have just one field. Quoted newlines stay in the cell.
export function csvWitness(text: string, separator = '') {
  let offset = 0;
  let possible = ',;\t';
  return {
    record(fields: string[]) {
      check(fields.length > 0 && offset < text.length);
      for (let i = 0; i < fields.length; i++) {
        if (i) {
          const mark = text[offset++];
          if (!separator) {
            check(possible.includes(mark));
            separator = mark;
          }
          check(mark === separator);
        }
        const raw = fields[i];
        if (text[offset] === '"') {
          const encoded = '"' + raw.replaceAll('"', '""') + '"';
          check(text.startsWith(encoded, offset));
          offset += encoded.length;
        } else {
          check(!/["\r\n]/.test(raw) && text.startsWith(raw, offset));
          if (separator) check(!raw.includes(separator));
          else {
            for (const mark of possible)
              if (raw.includes(mark)) possible = possible.replace(mark, '');
          }
          offset += raw.length;
        }
      }
      if (offset < text.length) {
        check(text[offset] === '\r' || text[offset] === '\n');
        offset += text.startsWith('\r\n', offset) ? 2 : 1;
      }
    },
    finish() {
      check(!!separator && offset === text.length);
    },
  };
}

// A well-formed read under the right name can still be a different upload.
// Compare the captured source, not the caller's potentially changed buffer.
export async function verifyRead(buffer: ArrayBuffer, value: unknown) {
  let digest: ArrayBuffer;
  try {
    digest = await crypto.subtle.digest('SHA-256', buffer);
  } catch {
    throw new Error('QCI3_UNKNOWN');
  }
  const hash = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const r = value as SourceFile;
  return guard(r, () => {
    const bytes = new Uint8Array(buffer);
    check(
      r?.original instanceof ArrayBuffer &&
        r.original.byteLength === bytes.length &&
        r.sha256 === hash,
    );
    const received = new Uint8Array(r.original);
    for (let i = 0; i < bytes.length; i++) check(bytes[i] === received[i]);
    if (/\.csv$/i.test(r.name)) {
      check(r.sheets.length === 1);
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      const witness = csvWitness(text.replace(/^\uFEFF/, ''));
      for (const row of r.sheets[0].rows) witness.record(row);
      witness.finish();
    }
  });
}

// Captured originals only. Preserve input order (including the first failure).
// Allow independent digests of small CSV sets to overlap. Keep ZIP expansion
// and larger source sets sequential to limit peak working memory.
export async function readCaptured<
  T extends { name: string; original?: ArrayBuffer },
  R,
>(
  originals: readonly T[],
  read: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (
    originals.length <= 5 &&
    originals.every(
      (f) => /\.csv$/i.test(f.name) && f.original instanceof ArrayBuffer,
    ) &&
    originals.reduce((n, f) => n + f.original!.byteLength, 0) <= 8 * 1024 * 1024
  ) {
    const settled = await Promise.allSettled(originals.map(read));
    return settled.map((item) => {
      if (item.status === 'rejected') throw item.reason;
      return item.value;
    });
  }
  const output: R[] = [];
  for (const [index, item] of originals.entries())
    output.push(await read(item, index));
  return output;
}

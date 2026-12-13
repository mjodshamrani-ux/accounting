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

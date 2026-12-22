// Infer a single unambiguous delimiter from the first record only; mixed or
// absent delimiters fall back to comma rather than guessing by majority.
export function declaredDelimiter(input: string): ',' | ';' | '\t' {
  let comma = 0;
  let semi = 0;
  let tab = 0;
  let quoted = false;
  const start = input.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (let i = start; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') i++;
        else quoted = false;
      }
      continue;
    }
    if (c === '"') {
      quoted = true;
      continue;
    }
    if (c === '\r' || c === '\n') break;
    if (c === ',') comma++;
    else if (c === ';') semi++;
    else if (c === '\t') tab++;
  }
  const present = (comma > 0 ? 1 : 0) + (semi > 0 ? 1 : 0) + (tab > 0 ? 1 : 0);
  if (present !== 1) return ',';
  if (semi > 0) return ';';
  if (tab > 0) return '\t';
  return ',';
}

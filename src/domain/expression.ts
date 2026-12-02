export type ExprResult = { ok: true; value: number } | { ok: false; error: string };

type Token = { kind: 'num'; value: number } | { kind: 'op'; op: '+' | '-' | '*' };

const OPS: Record<string, '+' | '-' | '*'> = { '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', x: '*', X: '*' };

function tokenize(expr: string): Token[] | ExprResult {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ') { i++; continue; }
    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < expr.length && expr[j] >= '0' && expr[j] <= '9') j++;
      tokens.push({ kind: 'num', value: Number(expr.slice(i, j)) });
      i = j;
      continue;
    }
    if (ch in OPS) { tokens.push({ kind: 'op', op: OPS[ch] }); i++; continue; }
    return { ok: false, error: 'Invalid character' };
  }
  return tokens;
}

/** Evaluates integers joined by + − ×, with × binding tighter. Never uses eval. */
export function evaluateExpression(expr: string): ExprResult {
  const tokens = tokenize(expr.trim().replace(/^=/, ''));
  if (!Array.isArray(tokens)) return tokens;
  // Must alternate num, op, num, ... and start and end with a number.
  if (tokens.length === 0 || tokens.length % 2 === 0) return { ok: false, error: 'Incomplete' };
  for (let k = 0; k < tokens.length; k++) {
    if ((k % 2 === 0) !== (tokens[k].kind === 'num')) return { ok: false, error: 'Incomplete' };
  }
  let total = 0;
  let sign = 1;
  let product = (tokens[0] as { value: number }).value;
  for (let k = 1; k < tokens.length; k += 2) {
    const op = (tokens[k] as { op: string }).op;
    const n = (tokens[k + 1] as { value: number }).value;
    if (op === '*') { product *= n; continue; }
    total += sign * product;
    sign = op === '+' ? 1 : -1;
    product = n;
  }
  total += sign * product;
  return { ok: true, value: total };
}

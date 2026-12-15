export function rational(value) {
  const parts = Array.isArray(value) ? value : String(value).split("/");
  let n = BigInt(parts[0]),
    d = BigInt(parts.length > 1 ? parts[1] : 1);
  if (!d) throw new Error("Zero denominator");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  let a = n < 0n ? -n : n,
    b = d;
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return [n / (a || 1n), d / (a || 1n)];
}
export const add = (a, b) => {
  a = rational(a);
  b = rational(b);
  return rational([a[0] * b[1] + b[0] * a[1], a[1] * b[1]]);
};
export const multiply = (a, b) => {
  a = rational(a);
  b = rational(b);
  return rational([a[0] * b[0], a[1] * b[1]]);
};
export const divide = (a, b) => {
  a = rational(a);
  b = rational(b);
  if (!b[0]) throw new Error("Zero divisor");
  return rational([a[0] * b[1], a[1] * b[0]]);
};
export const compare = (a, b) => {
  a = rational(a);
  b = rational(b);
  const x = a[0] * b[1] - b[0] * a[1];
  return x > 0n ? 1 : x < 0n ? -1 : 0;
};
export const text = (a) => {
  a = rational(a);
  return a[1] === 1n ? String(a[0]) : a[0] + "/" + a[1];
};
export const number = (a) => {
  a = rational(a);
  return Number(a[0]) / Number(a[1]);
};
const sum = (xs) => xs.reduce((a, b) => add(a, b), rational(0));
const dot = (a, b) => sum(a.map((x, i) => multiply(x, b[i])));
export function policyStats(game, policy) {
  if (policy.length !== game.normalized[0].length)
    throw new Error("Action count mismatch");
  const p = policy.map(rational);
  if (p.some((x) => compare(x, 0) < 0) || compare(sum(p), 1) !== 0)
    throw new Error("Policy must be a probability distribution");
  const retention = game.normalized.map((row) => dot(row, p));
  let minimum = retention[0];
  for (const x of retention) if (compare(x, minimum) < 0) minimum = x;
  return {
    p: p.map(text),
    by_group: retention.map(text),
    minimum: text(minimum),
    limiting_groups: retention.flatMap((x, i) =>
      compare(x, minimum) === 0 ? [i] : [],
    ),
  };
}
export function checkCertificate(game) {
  const proof = game.certificate.all_action_dual,
    weights = proof.weights;
  if (weights.some((x) => compare(x, 0) < 0) || compare(sum(weights), 1) !== 0)
    throw new Error("Invalid dual weights");
  const columns = game.normalized[0].map((_, a) =>
    dot(
      weights,
      game.normalized.map((row) => row[a]),
    ),
  );
  if (columns.some((x) => compare(x, proof.upper) > 0))
    throw new Error("Dual bound violated");
  const primal = policyStats(game, game.all.p);
  if (compare(primal.minimum, proof.upper) !== 0)
    throw new Error("Primal and dual differ");
  let restrictedUpper = rational(0);
  for (const bound of game.certificate.two_action_duals) {
    if (
      bound.weights.some((x) => compare(x, 0) < 0) ||
      compare(sum(bound.weights), 1) !== 0
    )
      throw new Error("Invalid restricted dual");
    for (const a of bound.subset) {
      const value = dot(
        bound.weights,
        game.normalized.map((row) => row[a]),
      );
      if (compare(value, bound.upper) > 0)
        throw new Error("Restricted action bound violated");
    }
    if (compare(bound.upper, restrictedUpper) > 0)
      restrictedUpper = rational(bound.upper);
  }
  const two = policyStats(game, game.two.p);
  if (
    two.p.filter((x) => compare(x, 0) > 0).length > 2 ||
    compare(two.minimum, restrictedUpper) !== 0
  )
    throw new Error("Restricted optimum certificate differs");
  return {
    weights,
    weighted_actions: columns.map(text),
    upper: proof.upper,
    attained: primal.minimum,
    equality: true,
  };
}

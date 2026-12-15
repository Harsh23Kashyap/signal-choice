import fs from "node:fs";
import {
  policyStats,
  checkCertificate,
  compare,
  rational,
  divide,
  text,
} from "./site/math.mjs";
const root = new URL(".", import.meta.url),
  index = JSON.parse(fs.readFileSync(new URL("site/index.json", root)));
let games = 0,
  policies = 0;
for (const row of index.cases) {
  const c = JSON.parse(fs.readFileSync(new URL("site/" + row.file, root)));
  for (const g of c.signals) {
    checkCertificate(g);
    games++;
    for (const method of ["all", "two", "pure", "uniform"]) {
      const computed = policyStats(g, g[method].p);
      if (computed.minimum !== g[method].retention)
        throw new Error(c.id + " " + method + " canonical arithmetic");
      policies++;
    }
    let rejected = false;
    try {
      policyStats(g, Array(g.normalized[0].length).fill("0"));
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("Invalid probability vector accepted");
  }
}
if (
  text(rational("2/4")) !== "1/2" ||
  text(divide(1, "2/3")) !== "3/2" ||
  compare("1/3", "2/6") !== 0
)
  throw new Error("Rational canonicalization");
let rejected = false;
try {
  rational("1/0");
} catch {
  rejected = true;
}
if (!rejected) throw new Error("Zero denominator accepted");
console.log(
  JSON.stringify({
    state: "passed",
    signal_certificates: games,
    saved_policies: policies,
    invalid_vectors_rejected: games,
  }),
);

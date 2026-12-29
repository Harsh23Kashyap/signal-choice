# Signal / Choice

[Open the public workbench](https://harsh23kashyap.github.io/signal-choice/) · [Read the findings](FINDINGS.md) · [Inspect the fixed protocol](PROTOCOL.json)

An exact finite-menu workbench for inspecting how a shared signal can leave different incentives to act. Choose a saved context, compare the full mixture with the strongest two-action, pure and uniform policies, inspect the limiting batch and mathematical certificate, then export a review. Draft action weights remain separate from the saved optimum.

**Research source:** Andrew Morgan and Rafael Pass, [Paradoxes in Fair Computer-Aided Decision Making](https://arxiv.org/abs/1711.11066v2). The pinned 25-page paper motivates the distinction between fair treatment and multiplicative, ex-interim decision incentives. Its rational-fairness definition quantifies over every finite action space and utility function. A certificate for these fixed menus does not establish that universal property.

## Finite result

The frozen grid has 42 prior triples, five shared class-to-signal channels and four utility menus: **840 cases and 1,848 supported signal games**. All probabilities, utilities, policies and dual bounds use exact rational arithmetic. The batch labels are authored examples, not personal or protected-group records.

Allowing all actions improves worst-signal retention over the exact best policy using at most two actions in **24 cases**, ties in **816**, and regresses in none. The largest exact increase is **13/75**; the median is zero. Zero regression follows from nesting the policy sets. Uniform mixing already attains the optimum in eight of the 24 improvement cases. This is a diagnostic with exact certificates, not a new optimization algorithm or fairness theorem.

Every full-menu and two-action-subset optimum has an independently solved dual check. The runner uses rational Gaussian elimination; the checker uses a transposed dual problem and integer determinants. A fresh execution reproduced the complete result and certificate files byte for byte. [FINDINGS.md](FINDINGS.md), [CONTROL_SUMMARY.json](CONTROL_SUMMARY.json) and [PROTOCOL.json](PROTOCOL.json) retain the controls and limits.

## Open the application

```sh
python3 -m http.server 8000 --directory site
```

Open `http://127.0.0.1:8000/`. Cases load on demand and are checksum-verified. The browser checks the exact primal and full/restricted dual arithmetic with BigInt fractions. Missing data, changed data or an invalid draft blocks export. Notes and saved reviews stay in this browser until downloaded.

Three-action policies use a simplex. Four-action menus show all four allocations explicitly. A finite explanation has Stop, static stepping and reduced-motion behavior. Source details, all 840 cases and stronger controls remain available through separate workspaces.

## Reproduce the study

Python 3.14 and its standard library are sufficient. Node 22 checks the browser arithmetic; the application itself needs no build framework or package install.

```sh
python3 run_study.py fresh-review
python3 check_study.py fresh-review
python3 compare_fresh.py fresh-review
python3 verify_projection.py
node check_browser_math.mjs
```

The output directory must not already exist. Preserve the first execution before any amendment. The fresh comparison requires byte equality for the complete results and independent certificates. A failed comparison requires investigation; do not replace the original outcomes to pass it.

The protocol and first runner/checker were committed before numerical outcomes. The recorded local provenance identifiers are references to that private execution chronology, not an external preregistration or commits in this curated public snapshot. The original nine scientific files and the full projected dataset have separate integrity manifests.

## Scope and attribution

This work does not train a classifier, execute author code, establish operational fairness, or recommend decisions about actual people. Utility retention is measured at each supported batch/signal and then by the worst signal; it is not average accuracy. Linear programming, mixed strategies and minimax duality are established mathematics.

The source PDF margin, cover and conference-list dates are recorded separately in the website. No author paper PDF, private intake, correspondence or browser captures are redistributed. Big Shoulders and Public Sans font source and license notices are in `site/fonts/`. Authored implementation and finite numerical data use the repository MIT license.

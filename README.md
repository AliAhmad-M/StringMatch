# String Matching (CS-251 Project T6)

TypeScript implementations and empirical benchmarks of **Naive**, **Rabin-Karp**, and **Knuth-Morris-Pratt (KMP)** exact string matching over UTF-8 byte arrays (`Uint8Array`).

## Project Structure

```text
StringMatching/
  src/                        # Importable library (plain Uint8Array, no Node-only APIs)
    index.ts                  # Public exports
    types.ts                  # Shared types and counter interfaces
    naive.ts                  # Naive search (plain + counted)
    rabinKarp.ts              # Rabin-Karp search (plain + counted)
    kmp.ts                    # KMP search (plain + counted)
    text.ts                   # UTF-8 encoding and message-offset lookup helpers
  tools/                      # Generators, reference matcher, benchmarks, and plotting
    reference.ts              # Buffer.indexOf reference matcher (tests only)
    gen/
      prng.ts                 # Seeded 32-bit Mulberry32 PRNG
      synthetic.ts            # DNA, binary, repetitive, and adversarial generators
      corpus.ts               # Synthetic assistant-style log corpus generator
      queries.ts              # Planted patterns and E4/E7 query builders
    bench/
      timing.ts               # Warm-up, interleaved timing, GC, and counted passes
      experiments.ts          # Experiment definitions (E1-E8) and committed base seed
      run.ts                  # Benchmark CLI runner
    plots/
      analysis.ipynb          # Matplotlib notebook for E1-E8 plots
  test/                       # Automated test suites (tsx --test)
    reference.test.ts         # Reference matcher checks
    algorithms.test.ts        # Hand-checked, boundaries, edge cases, 3,000 differential cases
    counters.test.ts          # Hand-checked counters, parity, and invariants
    planted.test.ts           # Generator determinism and planted-pattern validation
  results/                    # Generated CSV summaries, raw samples, and run metadata
  report/
    report.tex                # Elsevier-style LaTeX report
    figures/                  # Exported PNG plots from analysis.ipynb
```

## Setup and Build

Requires Node.js (LTS, tested on v24) and Python 3 with `matplotlib` for plotting.

```powershell
npm install
npm run build
```

## Running Tests

Run the full test suite (21 tests across all 4 files):

```powershell
npm test
```

Run a single test file or filter by test name:

```powershell
npx tsx --test test/algorithms.test.ts
npx tsx --test --test-name-pattern="Rabin-Karp" test/algorithms.test.ts
```

## Running Experiments (E1–E8)

Build first so `dist/` is up to date:

```powershell
npm run build
```

### Pilot run (fast, smaller `n`)

```powershell
npm run bench:pilot
```

Writes `results/pilot-summary.csv`, `results/pilot-samples.csv`, and `results/pilot-meta.json`.

### Full run (up to `n = 10^7`)

Run plugged in on a high-performance power plan with heavy apps closed:

```powershell
npm run bench
```

Writes `results/full-summary.csv`, `results/full-samples.csv`, and `results/full-meta.json`.

### Running specific experiments

You can run a subset of experiments with `--exp` and set a custom output prefix with `--out`:

```powershell
node --expose-gc dist/tools/bench/run.js --exp=E1,E5 --out=e1-e5
```

## Plotting Results (Analysis Notebook)

1. Make sure `matplotlib` is installed:
   ```powershell
   pip install matplotlib
   ```
2. Open `tools/plots/analysis.ipynb` in VS Code or Jupyter and run all cells.
3. By default `MODE = "auto"` loads `results/full-summary.csv` if it exists, otherwise `results/pilot-summary.csv`. You can change `MODE` at the top of the first cell to `"full"` or `"pilot"`.
4. Plots render inline and save as PNGs in `report/figures/`.

## Report

The LaTeX source and the compiled pdf are in `report/report.tex` and `report/report.pdf` respectively. To compile the Latex manually:

```powershell
cd report
pdflatex report.tex
pdflatex report.tex
```

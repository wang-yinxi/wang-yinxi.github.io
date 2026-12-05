/* All numbers shown on this page, in one place. Sources: round 01 report, methods and direction register; the
   TASA-gradient study (12-01). One-session (single-stream) figures unless noted. */
window.D = {
  episode: { medianMin: 10.0, modelShare: 0.983, reasoningShare: 0.957, turns: "30–40", historyK: 200 },
  arch: {
    layers: 64, fullEvery: 4, gdnLayers: 48, attnLayers: 16, hidden: 5120, mlp: 17408,
    qHeads: 24, kvHeads: 4, headDim: 256, kvBytesPerToken: 65536, gdnStateMB: 153.9,
    vocab: 248320, headGB: 2.54, weightsGB: 51.2, maxContext: 262144,
    draft: { layers: 5, window: 2048, block: 16, bf16GB: 3.85, w4GB: 1.30 }
  },
  latency: {
    bandwidthTBs: 1.525,
    production: { stepMs: 46.85, tokens: 2.72, readGB: 61.43, weightMs: 40.28, kvMs: 1.26, otherMs: 5.31 },
    microbench: { gdnMs48: 2.62, attnMsPerLayer69k: 0.264 },
    presets: [
      { key: "prod", name: "Production (vLLM + MTP)", gb: 61.4, tokens: 2.72, overheadMs: 6.6 },
      { key: "dflash", name: "SGLang + official block-diffusion draft (BF16)", gb: 55.1, tokens: 3.62, overheadMs: 11.3 },
      { key: "ours", name: "Ours", gb: 20.1, tokens: 4.50, overheadMs: 7.5 }
    ],
    mtpSurvival: [0.756, 0.554, 0.405], mtpCap: 1.47, dflashStock: { gain: 1.096, ci: [0.98, 1.19] }
  },
  quant: [
    { label: "All weights to 8 bits (51 → 28 GB)", verdict: "pass", note: "KL 0.0004" },
    { label: "MLPs to 6 bits", verdict: "pass", note: "another 1.26× faster" },
    { label: "Down to 4 bits", verdict: "fail", note: "top-1 agreement 96.95% < 97%" },
    { label: "Below 3 bits", verdict: "fail", note: "KL 0.035–0.198" }
  ],
  shortLong: { short: 0.0056, long: 0.0145, shortGate: 0.010, longGate: 0.0085 },
  swap: { cells: { "orig,orig": 0.006422, "orig,comp": 0.006688, "comp,orig": 0.013618, "comp,comp": 0.014481 },
          memoryShare: 0.93, ci: [0.903, 0.942] },
  depth: { top12Recover: 0.869, deepSave: 0.002981, shallowSave: 0.000092 },
  horizon: { w6: [[1, 0.655], [64, 0.934], [128, 0.966], [256, 1.0]], w6Native: [[1, -0.008], [64, 0.791], [128, 0.953], [256, 1.0]] },
  amplification: { w4: 5.97, w6: 6.61, w8: 6.63 },
  tasa: { diagOver: 1.65, diagCI: [1.46, 1.88], prospOver: 1.57, prospCI: [1.31, 2.14], instTie: 0.97, handTie: 1.03 },
  derivative: {
    rho: { w4: 0.992, w6: 0.983, w8: 0.988 }, sameMaps: "4/5", truncSameMaps: "4/4", memoryTerm: 0.82,
    cost: { tasaSeqTotal: 119.43, tasaArms: 96, derivFlat: 39.9, parallelTotal96: 13.1, loadMin: 6.3 },
    perLayer: [
      { budget: "16.5 GB", grouped: 0.011139, layer: 0.010248, prospGrouped: 0.009776, prospLayer: 0.008527, ci: [1.020, 1.154] },
      { budget: "17.2 GB", grouped: 0.009321, layer: 0.008425, prospGrouped: 0.008148, prospLayer: 0.007049, ci: [1.068, 1.155] },
      { budget: "18.76 GB", grouped: 0.006439, layer: 0.006426, prospGrouped: 0.005637, prospLayer: 0.005875, ci: [0.951, 1.053] }
    ],
    maps: {"grouped_17_2": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 6], [8, 6], [8, 6], [8, 6], [6, 6], [6, 6], [6, 6], [6, 6], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4]], "layer_17_2": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [6, 4], [4, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [8, 4], [6, 4], [8, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [8, 4], [6, 6], [6, 6], [8, 6], [8, 6], [6, 6], [6, 6], [6, 6], [6, 6], [6, 6], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 8]], "grouped_18_76": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 6], [8, 6], [8, 6], [8, 6], [8, 4], [8, 4], [8, 4], [8, 4], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [4, 4], [4, 4], [4, 4], [4, 4], [8, 6], [8, 6], [8, 6], [8, 6]], "layer_18_76": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [8, 4], [4, 4], [8, 4], [8, 4], [4, 4], [8, 4], [8, 4], [8, 4], [8, 4], [8, 6], [8, 4], [8, 4], [8, 6], [8, 6], [8, 6], [8, 6], [8, 4], [8, 6], [8, 4], [8, 4], [8, 4], [8, 4], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 6], [8, 4], [4, 4], [4, 4], [4, 4], [8, 4], [4, 4], [8, 6], [8, 6]]}
  },
  prefill: { original: { kl: 0.0079, top1: 97.27, ms: 571.67 }, recompressed: { kl: 0.0169, top1: 95.38, ms: 570.33 }, gate: 97.0, speedup: 1.13 },
  spec: {
    widths: [[12, 3.955], [16, 4.186], [24, 4.463], [32, 4.641], [63, 4.994]], w32Passes: -0.0865, w32Cycle: 0.1583,
    draftTrain: { restartWeighted: 1.042, conventional: 0.963 }, head: { before: 1.73, after: 0.55, hot: 2560 },
    history: 0.0010
  },
  steps: { production: { gb: 61.4, ms: 46.9, tokens: 2.72 }, ours: { gb: 20.1, ms: 20.7, tokens: 4.50 } },
  memory: {
    retentionAfter2k: 0.00017, slowHeads: "9–19",
    keepOld: [[100, 0.008038], [30, 0.063429], [20, 0.080046]], restoredStateDropOld: 0.068138
  },
  kvpage: {
    treeRows: 16, qPerKv: 6, queries: 96,
    fp8: { bytes: [572.6, 419.5], instr: [165.5, 269.7], ms16: [8.114, 9.009] },
    k4v4: { bf16Ms: 0.831, k4Ms: 1.530 }, fp4: { layers: 4, gain: 1.012 },
    oracle: { avg: [23.8, 31.2], best: 41.3, need: [55, 75] }
  },
  capacity: { steps: [["Coupled baseline", 312589], ["Free the duplicate vocabulary", 337994], ["Size the draft pool to its window", 364193], ["Both together", 397537], ["+ compact body", 408770]],
              fullContext: 262144, imageGiB: 3.8 },
  host: { before: 436.6, after: 176.3, gain: 2.48, ttft: [76.7, 2.9], sessions: 3 },
  progress: [
    { name: "Production (vLLM + MTP)", tok: 51.38, gain: 1.0 },
    { name: "6/8-bit weights + tree speculation", tok: 139.71, gain: 2.4988, ci: [2.18, 2.83] },
    { name: "+ FP8 prefill weights made from the original", tok: 154.64, gain: 2.8395, ci: [2.58, 3.11] },
    { name: "+ compact output head + retrained draft", tok: 169.90, gain: 3.0579, ci: [2.70, 3.47] },
    { name: "+ depth-asymmetric layout, lifetime-based memory, host tier", tok: 181.65, gain: 3.2182, ci: [2.80, 3.67] }
  ],
  headline: { gain: 3.22, ci: [2.80, 3.67], ar: 10.5, kl: 0.0053, top1: 97.5 },
  closedLoop: { prod: 145, ours: 143, n: 200, diff: -1.0, ci: [-6.7, 4.7], p: 0.86,
    variants: [{ kl: 0.005056, solved: 144 }, { kl: 0.005056, solved: 135 }, { kl: 0.005056, solved: 129 },
               { kl: 0.002433, solved: 147 }, { kl: 0.002441, solved: 130 }] },
  fork: { tv: 0.17, cut: 1024, long: 8192, identifyEnds: 5829, verifyOpenPast: 7379,
          others: [["face / door", 4470, true], ["to / z", 3184, false], ["right / to", -2103, false]],
          effect1024: [88, -233, 424], effect8192: [12647, 1529, 28395], auc: 0.41 },
  walls: {
    weights: { kl17: 0.0105, kl15: 0.0163, gate: 0.0085, speed: [0.994, 1.046], w6us: 392, w8us: 334, w4us: 169, weightsOnly: 342, cut16: { gain: 5.18, agree: 44 } },
    draft: { twoPass: [0.905, 0.92], freeFuture: [3.8, 5.1] },
    amdahl: { zeroTTFT: 6.85, decode10x: 6.92 }
  }
};

/* 16.5 GB maps (per layer: [mixer bits, MLP bits]) — TASA (rolled, H=256), the single-step rule (instantaneous KL, H=1),
   diagonal weight-statistics sensitivity, and the per-layer derivative map. The derivative reproduces the first two exactly. */
window.D.maps16 = {"tasa_16_5": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [8, 8], [8, 8], [8, 8], [8, 8], [6, 6], [6, 6], [6, 6], [6, 6], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4]], "single_16_5": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [6, 4], [6, 4], [6, 4], [6, 4], [4, 4], [4, 4], [4, 4], [4, 4], [6, 4], [6, 4], [6, 4], [6, 4], [8, 4], [8, 4], [8, 4], [8, 4], [6, 6], [6, 6], [6, 6], [6, 6], [6, 4], [6, 4], [6, 4], [6, 4], [4, 4], [4, 4], [4, 4], [4, 4], [6, 8], [6, 8], [6, 8], [6, 8]], "diag_16_5": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 6], [4, 6], [4, 6], [4, 6], [4, 8], [4, 8], [4, 8], [4, 8], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [8, 4], [8, 4], [8, 4], [8, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4], [6, 4]], "layer_16_5": [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [6, 4], [4, 4], [4, 4], [4, 4], [6, 4], [4, 4], [4, 4], [4, 4], [6, 4], [4, 4], [4, 4], [4, 4], [8, 4], [4, 4], [6, 4], [6, 4], [8, 4], [6, 4], [6, 4], [6, 4], [8, 4], [4, 4], [4, 4], [4, 4], [8, 4], [6, 4], [6, 4], [6, 4], [8, 4], [6, 4], [6, 4], [6, 4], [8, 8], [6, 6], [6, 8], [6, 8], [6, 6], [4, 4], [4, 4], [4, 4], [6, 4], [4, 4], [4, 4], [4, 4], [6, 4], [4, 4], [4, 4], [6, 4], [6, 8]]};

/* Mean full-vocabulary KL of the four 16.5 GB layouts over eight real long histories (report table, 16.499 GB,
   all eight tasks; per-layer from the TASA-gradient study). */
window.D.maps16kl = { diag_16_5: 0.013964, single_16_5: 0.011599, tasa_16_5: 0.011139, layer_16_5: 0.010248 };

/* Uniform-precision steps for the "fewer bits" figure. Bytes are one full target sweep. Short = the usual short
   development tests; long = four real RGB histories of 200k–225k tokens (only measured for the 4-bit system).
   Sources: direction register (w8, sealed W6/W8 tree, ephemeral-w4-turn-rebase, sub-four-bit, w4). */
window.D.quantSteps = [
  { bits: "16", label: "BF16 (original)", gb: 51.244, shortKL: 0, longKL: null, note: "reference" },
  { bits: "8", label: "8 bits everywhere", gb: 28.443, shortKL: 0.000392, longKL: null, note: "passes" },
  { bits: "6", label: "6-bit MLPs, 8-bit rest", gb: 24.694, shortKL: 0.002433, longKL: null, note: "passes; 6-bit MLPs alone gave 1.26× over BF16 MLPs" },
  { bits: "4", label: "4-bit MLPs and projections", gb: 15.94, shortKL: 0.005573, longKL: 0.014481, note: "passes short tests, fails long histories" },
  { bits: "<3", label: "2–3-bit MLPs", gb: null, shortKL: [0.03503, 0.19834], longKL: null, note: "fails" }
];
window.D.plainW4Top1 = 96.953; /* plain scaled 4-bit everywhere: top-1 agreement %, below the 97% gate */

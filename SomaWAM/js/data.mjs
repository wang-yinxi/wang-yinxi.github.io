// Verified experimental data, video catalog, and chapter choreography for SomaWAM.

export const HERO_REEL = [
  { key: 'carry_box', name: 'Carry Box', score: '94.7%', src: 'assets/videos/real/carry_v2.mp4', poster: 'assets/videos/real/carry_v2.jpg', speed: 2.0 },
  { key: 'push_cart', name: 'Push Cart', score: '65.3%', src: 'assets/videos/real/cart_v2.mp4', poster: 'assets/videos/real/cart_v2.jpg', speed: 1.8 },
  { key: 'throw_trash', name: 'Throw Trash', score: '90.0%', src: 'assets/videos/real/trash_a.mp4', poster: 'assets/videos/real/trash_a.jpg', speed: 2.4 },
  { key: 'cabinet_to_table', name: 'Cabinet to Table', score: '63.3%', src: 'assets/videos/real/cabinet_a.mp4', poster: 'assets/videos/real/cabinet_a.jpg', speed: 2.6 },
  { key: 'wipe_table', name: 'Wipe Table', score: '95.3%', src: 'assets/videos/real/wipe_a.mp4', poster: 'assets/videos/real/wipe_a.jpg', speed: 1.8 },
  { key: 'tidy_clothes', name: 'Tidy Clothes', score: '49.3%', src: 'assets/videos/real/cloth_a.mp4', poster: 'assets/videos/real/cloth_a.jpg', speed: 2.4 },
];

export const REAL_TASKS = [
  {
    key: 'carry_box',
    name: 'Carry Box',
    shortDesc: 'Lift a box from a high table, turn, walk forward, kneel, and place it on a lower table.',
    instruction: '“Lift the box from the table, turn around, walk to the lower table, and place it down.”',
    skills: ['Two-hand grasp', 'Whole-body turning', 'Locomotion', 'Single-knee kneel'],
    subs: ['Grasp the box', 'Lift it off the table', 'Turn toward low table', 'Walk to low table', 'Kneel & place box'],
    ticks: [5.0, 9.0, 12.0, 17.0, 23.0],
    scores: { ours: 94.7, fastwam: 81.3, pi05: 62.7, groot: 84.0, psi0: 57.3 },
    bestBaseline: { name: 'GR00T N1.7', score: 84.0 },
    views: [
      { id: 'v1', label: 'Side-Front View', src: 'assets/videos/real/carry_a.mp4', poster: 'assets/videos/real/carry_a.jpg', defaultSpeed: 2, primary: true },
      { id: 'v2', label: 'Opposite Angle', src: 'assets/videos/real/carry_b.mp4', poster: 'assets/videos/real/carry_b.jpg', defaultSpeed: 2 },
      { id: 'v3', label: 'Rear-Quarter View', src: 'assets/videos/real/carry_v2.mp4', poster: 'assets/videos/real/carry_v2.jpg', defaultSpeed: 2 },
      { id: 'ego', label: 'Onboard Head Camera', src: 'assets/videos/real/head_carry.mp4', poster: 'assets/videos/real/head_carry.jpg', defaultSpeed: 2, landscape: true },
    ],
  },
  {
    key: 'push_cart',
    name: 'Push Cart',
    shortDesc: 'Approach a utility cart, grasp the handle with both hands, and push it forward smoothly.',
    instruction: '“Walk to the utility cart, grasp its handle with both hands, and push it forward to the target.”',
    skills: ['Approach & alignment', 'Bimanual handle grasp', 'Forceful pushing', 'Gait balance'],
    subs: ['Walk to the cart', 'Grasp the handle', 'Start pushing cart', 'Push to target', 'Release handle'],
    ticks: [2.5, 5.0, 7.0, 11.0, 15.5],
    scores: { ours: 65.3, fastwam: 43.3, pi05: 25.3, groot: 56.0, psi0: 33.3 },
    bestBaseline: { name: 'GR00T N1.7', score: 56.0 },
    views: [
      { id: 'v1', label: 'Rear Tracking View', src: 'assets/videos/real/cart_v2.mp4', poster: 'assets/videos/real/cart_v2.jpg', defaultSpeed: 2, primary: true },
      { id: 'v2', label: 'Front Room View', src: 'assets/videos/real/cart_room.mp4', poster: 'assets/videos/real/cart_room.jpg', defaultSpeed: 2 },
    ],
  },
  {
    key: 'cabinet_to_table',
    name: 'Cabinet to Table',
    shortDesc: 'Retrieve a bottle from a shelf cabinet, turn 180°, walk across the room, and place it on the table.',
    instruction: '“Retrieve the Coca-Cola bottle from the cabinet, turn toward the table, walk over, and place it down.”',
    skills: ['Shelf reach & grasp', '180° navigation turn', 'Long-horizon walk', 'Precise placement'],
    subs: ['Grasp the bottle', 'Remove from cabinet', 'Turn toward table', 'Walk to table', 'Place on table'],
    ticks: [4.0, 10.0, 16.0, 24.0, 32.0],
    scores: { ours: 63.3, fastwam: 32.0, pi05: 21.3, groot: 22.7, psi0: 35.3 },
    bestBaseline: { name: 'Ψ₀', score: 35.3 },
    views: [
      { id: 'v1', label: 'Side View', src: 'assets/videos/real/cabinet_a.mp4', poster: 'assets/videos/real/cabinet_a.jpg', defaultSpeed: 3, primary: true },
      { id: 'v2', label: 'Front-Quarter View', src: 'assets/videos/real/cabinet_coke.mp4', poster: 'assets/videos/real/cabinet_coke.jpg', defaultSpeed: 3 },
    ],
  },
  {
    key: 'throw_trash',
    name: 'Throw Trash',
    shortDesc: 'Pick up a bottle from the table, turn toward the bin, kneel for clearance, and drop it inside.',
    instruction: '“Pick up the bottle from the table, turn to the trash bin, kneel down, and dispose of it.”',
    skills: ['Table pickup', 'Whole-body pivot', 'Knee-support kneel', 'Targeted drop'],
    subs: ['Grasp the bottle', 'Lift off the table', 'Turn toward bin', 'Kneel beside bin', 'Drop into bin'],
    ticks: [6.0, 10.0, 18.0, 28.0, 32.0],
    scores: { ours: 90.0, fastwam: 79.3, pi05: 82.0, groot: 80.0, psi0: 79.3 },
    bestBaseline: { name: 'π₀.₅', score: 82.0 },
    views: [
      { id: 'v1', label: 'Rear-Side View', src: 'assets/videos/real/trash_a.mp4', poster: 'assets/videos/real/trash_a.jpg', defaultSpeed: 3, primary: true },
      { id: 'v2', label: 'Front-Angle View', src: 'assets/videos/real/trash_coke.mp4', poster: 'assets/videos/real/trash_coke.jpg', defaultSpeed: 2 },
    ],
  },
  {
    key: 'wipe_table',
    name: 'Wipe Table',
    shortDesc: 'Grasp a microfiber cloth, lean across the table for three continuous strokes, and set it down.',
    instruction: '“Pick up the cloth and wipe across the tabletop with repeated contact strokes.”',
    skills: ['Deformable grasp', 'Sustained table contact', 'Multi-stroke motion', 'Torso lean'],
    subs: ['Grasp the cloth', 'First wiping stroke', 'Second wiping stroke', 'Third wiping stroke', 'Put cloth down'],
    ticks: [2.0, 5.0, 8.0, 11.0, 15.0],
    scores: { ours: 95.3, fastwam: 67.3, pi05: 93.3, groot: 38.0, psi0: 40.0 },
    bestBaseline: { name: 'π₀.₅', score: 93.3 },
    views: [
      { id: 'v1', label: 'Side Profile View', src: 'assets/videos/real/wipe_a.mp4', poster: 'assets/videos/real/wipe_a.jpg', defaultSpeed: 2, primary: true },
      { id: 'v2', label: 'Front-Quarter View', src: 'assets/videos/real/wipe_v2.mp4', poster: 'assets/videos/real/wipe_v2.jpg', defaultSpeed: 2 },
    ],
  },
  {
    key: 'tidy_clothes',
    name: 'Tidy Clothes',
    shortDesc: 'Pick up wrinkled clothes from a sofa, turn, walk to the laundry basket, kneel, and place them inside.',
    instruction: '“Pick up the clothes from the sofa, walk to the laundry basket, kneel down, and place them inside.”',
    skills: ['Deformable pickup', 'Sofa clearance', 'Locomotion', 'Kneel & release'],
    subs: ['Pick up clothes', 'Turn toward basket', 'Walk to basket', 'Kneel beside basket', 'Put in basket'],
    ticks: [4.0, 8.0, 18.0, 26.0, 30.0],
    scores: { ours: 49.3, fastwam: 26.7, pi05: 35.3, groot: 40.0, psi0: 18.7 },
    bestBaseline: { name: 'GR00T N1.7', score: 40.0 },
    views: [
      { id: 'v1', label: 'Rear-Quarter View', src: 'assets/videos/real/cloth_a.mp4', poster: 'assets/videos/real/cloth_a.jpg', defaultSpeed: 3, primary: true },
      { id: 'v2', label: 'Side-Front View', src: 'assets/videos/real/cloth_v2.mp4', poster: 'assets/videos/real/cloth_v2.jpg', defaultSpeed: 3 },
    ],
  },
];

export const GENERALIZATION_CASES = [
  {
    id: 'bg',
    tag: 'Background',
    title: 'Unseen Living-Room Scene',
    desc: 'A printed living-room backdrop replaces the original window background seen during training, with zero additional fine-tuning.',
    src: 'assets/videos/real/gen_bg.mp4',
    poster: 'assets/videos/real/gen_bg.jpg',
    defaultSpeed: 2,
    scores: { ours: 90.7, fastwam: 76.0, pi05: 50.0, groot: 79.3, psi0: 50.7 },
    bestBase: { name: 'GR00T N1.7', score: 79.3 },
  },
  {
    id: 'color',
    tag: 'Object color',
    title: 'Unseen Blue Box',
    desc: 'The dark box is swapped for a bright blue box, testing robustness of body-contact grounding to appearance shifts.',
    src: 'assets/videos/real/gen_blue.mp4',
    poster: 'assets/videos/real/gen_blue.jpg',
    defaultSpeed: 2,
    scores: { ours: 79.3, fastwam: 62.0, pi05: 48.0, groot: 40.0, psi0: 49.3 },
    bestBase: { name: 'Fast-WAM', score: 62.0 },
  },
  {
    id: 'shape',
    tag: 'Object shape',
    title: 'Unseen Soft Plush Doll',
    desc: 'A non-rigid yellow plush doll replaces the rigid box. SomaWAM maintains 61.3% progress while all baselines drop to ≤35.3%.',
    src: 'assets/videos/real/gen_doll.mp4',
    poster: 'assets/videos/real/gen_doll.jpg',
    defaultSpeed: 2,
    scores: { ours: 61.3, fastwam: 32.0, pi05: 20.7, groot: 21.3, psi0: 35.3 },
    bestBase: { name: 'Ψ₀', score: 35.3 },
  },
];

export const SIM_TASKS = [
  {
    key: 'XMovePick',
    name: 'XMovePick',
    scores: '100 / 100 / 100',
    avg: 100.0,
    psi0: 90.0,
    tp: 'assets/videos/sim/XMovePick_tp.mp4',
    tpPoster: 'assets/videos/sim/XMovePick_tp.jpg',
    head: 'assets/videos/sim/XMovePick_head.mp4',
    desc: 'Side-step locomotion to align with an object and pick it up cleanly across L0, L1, and L2 randomization.',
  },
  {
    key: 'BendPick',
    name: 'BendPick',
    scores: '100 / 95 / 97',
    avg: 97.3,
    psi0: 76.0,
    tp: 'assets/videos/sim/BendPick_tp.mp4',
    tpPoster: 'assets/videos/sim/BendPick_tp.jpg',
    head: 'assets/videos/sim/BendPick_head.mp4',
    desc: 'Deep torso flexion and whole-body balance under AMO control to grasp a low object.',
  },
  {
    key: 'Handover',
    name: 'Handover',
    scores: '97 / 100 / 99',
    avg: 98.7,
    psi0: 66.7,
    tp: 'assets/videos/sim/Handover_tp.mp4',
    tpPoster: 'assets/videos/sim/Handover_tp.jpg',
    head: 'assets/videos/sim/Handover_head.mp4',
    desc: 'Coordinated bimanual transfer between the left and right hands with strict spatial timing.',
  },
  {
    key: 'Mobile_Pick_Place',
    name: 'Mobile P&P',
    scores: '96 / 94 / 77',
    avg: 89.0,
    psi0: 44.7,
    tp: 'assets/videos/sim/Mobile_Pick_Place_tp.mp4',
    tpPoster: 'assets/videos/sim/Mobile_Pick_Place_tp.jpg',
    head: 'assets/videos/sim/Mobile_Pick_Place_head.mp4',
    desc: 'Pick from table A, walk across the workspace while carrying, and place on table B (+44.3 pp over Ψ₀).',
  },
  {
    key: 'Grasp',
    name: 'Grasp',
    scores: '100 / 100 / 90',
    avg: 96.7,
    psi0: 89.3,
    tp: 'assets/videos/sim/Grasp_tp.mp4',
    tpPoster: 'assets/videos/sim/Grasp_tp.jpg',
    head: 'assets/videos/sim/Grasp_head.mp4',
    desc: 'Tabletop precision grasp across distractor, lighting, and initial-pose randomization.',
  },
  {
    key: 'XMoveBendPick',
    name: 'XMoveBendPick',
    scores: '99 / 97 / 100',
    avg: 98.7,
    psi0: 84.7,
    tp: 'assets/videos/sim/XMoveBendPick_tp.mp4',
    tpPoster: 'assets/videos/sim/XMoveBendPick_tp.jpg',
    head: 'assets/videos/sim/XMoveBendPick_head.mp4',
    desc: 'Combined lateral locomotion and low bending grasp in one continuous loco-manipulation rollout.',
  },
];

export const PRED_CASES = [
  {
    id: 'carry_box',
    name: 'Carry Box',
    subtitle: 'Bimanual lift & lower-body stance transition',
    metrics: { egoPck: '96.2%', backPck: '95.8%', slotAcc: '97.9%', contactF1: '88.2%' },
  },
  {
    id: 'throw_trash',
    name: 'Throw Trash',
    subtitle: 'Single-hand grasp with kneeling support load',
    metrics: { egoPck: '95.9%', backPck: '95.4%', slotAcc: '98.8%', contactF1: '95.4%' },
  },
  {
    id: 'tidy_clothes',
    name: 'Tidy Clothes',
    subtitle: 'Deformable cloth manipulation & basket placement',
    metrics: { egoPck: '94.8%', backPck: '94.1%', slotAcc: '98.3%', contactF1: '94.1%' },
  },
];

// Complete Table 1 (SIMPLE Benchmark)
export const SIMPLE_TABLE = [
  { group: 'Imitation learning', method: 'DP', xmove: '44/49/17', bend: '93/84/57', hand: '50/32/58', mobile: '10/18/4', grasp: '96/86/86', xmb: '0/0/0', overall: 43.6, std: 1.5 },
  { group: 'Imitation learning', method: 'H-RDT', xmove: '63/66/57', bend: '35/25/32', hand: '7/16/11', mobile: '0/0/0', grasp: '46/41/53', xmb: '0/0/0', overall: 25.1, std: 1.7 },
  { group: 'Vision-language-action models', method: 'π₀.₅', xmove: '37/56/71', bend: '92/92/78', hand: '82/81/95', mobile: '25/23/30', grasp: '98/98/76', xmb: '0/0/0', overall: 57.4, std: 1.2 },
  { group: 'Vision-language-action models', method: 'GR00T N1.7', xmove: '96/100/100', bend: '91/76/79', hand: '40/56/66', mobile: '43/37/24', grasp: '91/84/67', xmb: '89/77/86', overall: 72.3, std: 2.1 },
  { group: 'Vision-language-action models', method: 'InternVLA-M1', xmove: '51/79/78', bend: '55/63/40', hand: '0/2/0', mobile: '11/27/20', grasp: '57/54/51', xmb: '41/42/57', overall: 40.4, std: 3.0 },
  { group: 'Vision-language-action models', method: 'Ψ₀', xmove: '89/89/92', bend: '80/75/73', hand: '61/64/75', mobile: '36/57/41', grasp: '89/97/82', xmb: '83/82/89', overall: 75.2, std: 1.9 },
  { group: 'World action models', method: 'DreamZero', xmove: '91/91/78', bend: '99/93/82', hand: '77/66/93', mobile: '28/35/19', grasp: '98/96/58', xmb: '54/40/46', overall: 69.1, std: 1.8 },
  { group: 'World action models', method: 'Fast-WAM', xmove: '74/87/98', bend: '76/62/67', hand: '95/89/97', mobile: '14/11/12', grasp: '88/95/68', xmb: '44/39/33', overall: 63.8, std: 1.8 },
  { group: 'World action models', method: 'ω-0', xmove: '43/75/54', bend: '71/63/34', hand: '13/1/10', mobile: '14/0/0', grasp: '88/95/79', xmb: '69/73/72', overall: 47.4, std: 1.7 },
  { group: 'Code as policies', method: 'GPT-6 Astra (zero-shot)', xmove: '35/47/37', bend: '33/39/38', hand: '3/12/8', mobile: '29/25/25', grasp: '57/62/69', xmb: '41/33/43', overall: 35.3, std: 2.2 },
  { group: 'Code as policies', method: 'GPT-6 Astra (ICL on demos)', xmove: '84/84/64', bend: '100/100/96', hand: '98/76/94', mobile: '76/79/52', grasp: '100/100/100', xmb: '74/66/79', overall: 84.6, std: 1.0 },
  { group: 'Ours', method: 'SomaWAM (ours)', xmove: '100/100/100', bend: '100/95/97', hand: '97/100/99', mobile: '96/94/77', grasp: '100/100/90', xmb: '99/97/100', overall: 96.7, std: 0.3, ours: true },
];

// Complete Table 3 (Ablations on SIMPLE)
export const ABLATION_GROUPS = [
  {
    title: 'World prediction & body representation',
    note: 'Cumulative additions (+) and single-factor body representation swaps.',
    rows: [
      { label: '① w/o world model', l0: 73.2, l1: 72.3, l2: 77.0, overall: 74.2, delta: -22.5 },
      { label: '② + world model (RGB)', l0: 87.8, l1: 90.3, l2: 81.7, overall: 86.6, delta: -10.1 },
      { label: '③ + skeletal maps (no torque)', l0: 91.7, l1: 93.7, l2: 88.9, overall: 91.4, delta: -5.3 },
      { label: '④ + torque coloring (SomaWAM)', l0: 98.7, l1: 97.7, l2: 93.8, overall: 96.7, delta: 0, ours: true },
      { label: '⑤ no future prediction', l0: 91.8, l1: 92.3, l2: 89.0, overall: 91.0, delta: -5.7, indent: true },
      { label: '⑥ scalar pose & torque', l0: 90.2, l1: 91.8, l2: 89.4, overall: 90.5, delta: -6.3, indent: true },
      { label: '⑦ SMPL-24 proxy', l0: 95.3, l1: 94.8, l2: 91.4, overall: 93.8, delta: -2.9, indent: true },
      { label: '⑧ 44 full-link tree', l0: 88.4, l1: 94.2, l2: 89.2, overall: 90.6, delta: -6.1, indent: true },
    ],
  },
  {
    title: 'Skeletal views & integration',
    note: 'Batch-level stacking preserves each view’s spatial grid and allows RGB-only inference.',
    rows: [
      { label: '① image-level concatenation', l0: 79.3, l1: 73.7, l2: 76.8, overall: 76.6, delta: -20.1 },
      { label: '② ego view only', l0: 92.5, l1: 89.0, l2: 82.3, overall: 87.9, delta: -8.8 },
      { label: '③ back view only', l0: 91.3, l1: 89.8, l2: 82.3, overall: 87.8, delta: -8.9 },
      { label: '④ action attends to skeletal maps (237.9 ms)', l0: 94.8, l1: 94.7, l2: 91.7, overall: 93.7, delta: -3.0 },
      { label: '⑤ batch-level stacking (SomaWAM · 113.7 ms)', l0: 98.7, l1: 97.7, l2: 93.8, overall: 96.7, delta: 0, ours: true },
    ],
  },
  {
    title: 'Relation-code components & format',
    note: 'Structured 60-slot parallel decoding beats natural language by +4.4 pp at 15× lower latency.',
    rows: [
      { label: '① w/o relation code', l0: 88.7, l1: 90.5, l2: 80.5, overall: 86.6, delta: -10.1 },
      { label: '② + posture', l0: 92.4, l1: 93.4, l2: 83.8, overall: 89.9, delta: -6.8 },
      { label: '③ + scene relations', l0: 94.0, l1: 94.2, l2: 93.6, overall: 93.9, delta: -2.8 },
      { label: '④ + body contacts (SomaWAM · 113.7 ms)', l0: 98.7, l1: 97.7, l2: 93.8, overall: 96.7, delta: 0, ours: true },
      { label: '⑤ natural-language relations (1.75 s)', l0: 93.0, l1: 92.8, l2: 91.0, overall: 92.3, delta: -4.4, indent: true },
    ],
  },
];

export const REAL_ABLATIONS = [
  { label: 'SomaWAM (full)', score: 94.7, std: 1.2, delta: '—', ours: true },
  { label: 'w/o skeletal maps', score: 81.3, std: 1.2, delta: '−13.4' },
  { label: 'w/o relation code', score: 80.7, std: 1.2, delta: '−14.0' },
  { label: 'w/o world model', score: 64.7, std: 3.1, delta: '−30.0' },
];

export const BODY_STAGE_STEPS = [
  { t: 0.0, label: 'Whole-body replay', text: 'A real Unitree G1 Carry Box demonstration replayed in 3D: lift from Table A, turn, walk, kneel, and place.' },
  { t: 3.2, label: '21-keypoint skeleton', text: 'Forward kinematics maps the 29-DoF robot state to 21 keypoints connected by a compact, embodiment-agnostic skeleton.' },
  { t: 6.4, label: 'Dual virtual views', text: 'Two complementary virtual cameras—ego (looking down from the head) and back (behind the pelvis)—resolve depth ambiguity.' },
  { t: 9.8, label: 'Torque heat coloring', text: 'Each bone is colored by normalized joint torque |τⱼ| / (0.35 Lⱼ), surfacing contact loads in arms during lifting and legs during kneeling.' },
  { t: 13.5, label: 'Relation code & contacts', text: 'Body contacts and anticipated _next transitions bind kinematic motion to the environment—notice r_knee anticipating floor support before kneeling.' },
];
export const BODY_STAGE_END = 19.0;

export const ARCH_STAGE_STEPS = [
  { t: 0.0, label: 'Three-expert MoT', text: 'Whole-Body World Expert (Wan2.2-5B), Coding Expert (Qwen3-VL-4B), and Action Expert (0.58B DiT) joined by Cross-Expert Attention.' },
  { t: 2.4, label: 'World & Body streams', text: 'Head RGB and ego/back skeletal maps enter via separate VAEs using batch-level stacking, with joint cross-view attention every 3rd block.' },
  { t: 5.8, label: 'Coding Expert bridge', text: 'World features flow into the Coding Expert, which fills all 60 single-token relation-code slots in parallel in one forward pass.' },
  { t: 9.4, label: 'Cross-Expert Attention', text: 'The completed relation code is re-encoded and fused with world features through Cross-Expert Attention to condition the Action Expert.' },
  { t: 12.6, label: 'Whole-body action', text: 'Four Euler flow-matching steps denoise a 16-step whole-body action chunk executed at 50 Hz via SONIC.' },
  { t: 16.0, label: 'RGB-only inference', text: 'Skeletal maps serve as training-only supervision. At deployment, inference runs RGB-only in 113.7 ms (8.8 Hz) on a single RTX 4090.' },
];
export const ARCH_STAGE_END = 20.5;

export const OVERVIEW_CHAPTERS = [
  { t: 0, label: '0:00 Opening & Highlights' },
  { t: 32, label: '0:32 Motivation' },
  { t: 68, label: '1:08 3D Architecture' },
  { t: 100, label: '1:40 Skeletal Maps' },
  { t: 125, label: '2:05 Relation Code' },
  { t: 156, label: '2:36 Real-World (6 Tasks)' },
  { t: 222, label: '3:42 Generalization' },
  { t: 238, label: '3:58 SIMPLE & Ablations' },
  { t: 266, label: '4:26 Summary' },
];

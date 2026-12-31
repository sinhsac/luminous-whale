import * as THREE from 'three';

/**
 * Deterministic PRNG (Mulberry32) so particle layouts are reproducible & balanced
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Analytical Humpback Whale Body Cross-Section
 * u = 0.0 -> tip of snout (x = +4.45)
 * u = 1.0 -> tail peduncle end where flukes attach (x = -3.45)
 */
const BODY_START_X = 4.45;
const BODY_END_X = -3.45;
const BODY_LENGTH = BODY_START_X - BODY_END_X; // 7.90 units

interface BodySlice {
  x: number;
  yCenter: number;
  ryTop: number;
  ryBot: number;
  rz: number;
}

function sampleBodySlice(u: number): BodySlice {
  const x = BODY_START_X - u * BODY_LENGTH;

  // Streamlined, gracefully tapered baleen whale rostrum -> arched crown -> sleek caudal peduncle
  const uc = clamp(u, 0.0, 1.0);
  const dorsalEnv = Math.sin(Math.pow(uc, 0.62) * Math.PI);
  const ventralEnv = Math.sin(Math.pow(uc, 0.58) * Math.PI);
  const widthEnv = Math.sin(Math.pow(uc, 0.56) * Math.PI);
  const rearSlim = smoothstep(0.30, 1.0, uc);
  const tipClose = smoothstep(0.0, 0.025, uc);

  let yTop = 0.96 * Math.pow(dorsalEnv, 0.96);
  yTop = lerp(yTop, 0.15, Math.pow(rearSlim, 1.25));
  yTop += 0.04 * Math.exp(-Math.pow((uc - 0.57) / 0.09, 2));
  yTop *= tipClose;

  let yBot = -0.98 * Math.pow(ventralEnv, 0.96);
  yBot = lerp(yBot, -0.15, Math.pow(rearSlim, 1.2));
  yBot -= 0.08 * Math.exp(-Math.pow((uc - 0.25) / 0.14, 2));
  yBot *= tipClose;

  let rz = 1.15 * Math.pow(widthEnv, 0.84);
  rz = lerp(rz, 0.12, Math.pow(rearSlim, 1.12));
  rz *= tipClose;

  const yCenter = 0.5 * (yTop + yBot);
  const ryTop = Math.max(0.015, yTop - yCenter);
  const ryBot = Math.max(0.015, yCenter - yBot);

  return { x, yCenter, ryTop, ryBot, rz: Math.max(0.015, rz) };
}

/**
 * Evaluate a 3D surface point & outward normal on the whale body.
 * theta = 0 -> right/near side (+Z)
 * theta = PI/2 -> dorsal (+Y)
 * theta = PI -> left/far side (-Z)
 * theta = 3*PI/2 -> ventral (-Y)
 */
function sampleBodyPoint(
  u: number,
  theta: number,
  subsurface = 0,
): { pos: [number, number, number]; normal: [number, number, number]; isPleat: number; brightness: number } {
  const s = sampleBodySlice(u);
  const ct = Math.cos(theta);
  const st = Math.sin(theta);

  // Superellipse shaping: slightly flatter dorsal rostrum, rounder throat, sharper tail keel
  const ry = st >= 0 ? s.ryTop : s.ryBot;
  const keelBlend = smoothstep(0.55, 0.98, u);

  // Subtle cranial flattening on top of head
  const rostrumFlat = (1.0 - smoothstep(0.0, 0.30, u)) * Math.max(0, st);
  const yScale = 1.0 - 0.14 * rostrumFlat;

  // Ventral throat pleats (parallel grooves running along lower jaw & throat)
  const pleatRegion = (1.0 - smoothstep(0.18, 0.48, u)) * smoothstep(-0.08, -0.32, st) * smoothstep(0.015, 0.07, u);
  const pleatWave = Math.sin(theta * 26.0 + u * 6.0);
  const pleatRelief = 1.0 + 0.032 * pleatRegion * pleatWave;

  // Caudal peduncle vertical keel sharpness
  const zPinch = 1.0 - 0.24 * keelBlend * Math.pow(Math.abs(st), 1.4);

  const scale = (1.0 - subsurface) * pleatRelief;
  let y = s.yCenter + ry * st * yScale * scale;
  let z = s.rz * ct * zPinch * scale;

  // Subtle arch along the spine (graceful natural swimming posture)
  const spineArch = Math.sin(u * Math.PI) * 0.18 - 0.06;
  y += spineArch;

  // Slight organic tail twist so the broad flukes read dramatically in hero profile
  const naturalBank = smoothstep(0.45, 1.0, u) * 0.34;
  const cosB = Math.cos(naturalBank);
  const sinB = Math.sin(naturalBank);
  const yRot = y * cosB - z * sinB;
  const zRot = y * sinB + z * cosB;

  // Outward normal approximation (ellipsoid gradient)
  const nx = -0.25 * (1.0 - 2.0 * u);
  const nyRaw = st / Math.max(0.12, ry);
  const nzRaw = ct / Math.max(0.12, s.rz);
  const nyRot = nyRaw * cosB - nzRaw * sinB;
  const nzRot = nyRaw * sinB + nzRaw * cosB;
  const nLen = Math.hypot(nx, nyRot, nzRot) || 1;

  // Highlight brightness: head, brow, dorsal crest, mouthline, pleat ridges
  const headGlow = Math.pow(1.0 - smoothstep(0.0, 0.44, u), 1.35);
  const pleatHighlight = pleatRegion * Math.max(0, pleatWave) * 0.65;
  const mouthLine =
    (1.0 - smoothstep(0.0, 0.26, u)) * Math.exp(-Math.pow((st + 0.08 - 0.14 * u) / 0.09, 2)) * 0.45;
  const dorsalCrest = Math.pow(Math.max(0, st), 3.0) * 0.35;

  return {
    pos: [s.x, yRot, zRot],
    normal: [nx / nLen, nyRot / nLen, nzRot / nLen],
    isPleat: pleatRegion,
    brightness: clamp(0.42 + headGlow * 0.72 + pleatHighlight + mouthLine + dorsalCrest, 0.25, 1.55),
  };
}

/**
 * Evaluate a point on the Left (+1, near) or Right (-1, far) Humpback Pectoral Fin
 * t in [0, 1] -> root to tip
 * c in [-1, 1] -> leading edge (+1) to trailing edge (-1)
 */
function samplePectoralFinPoint(
  side: 1 | -1,
  t: number,
  c: number,
  thicknessSign: number,
): { pos: [number, number, number]; normal: [number, number, number]; brightness: number } {
  // Root anchor on lower-lateral shoulder
  const rootX = 1.65;
  const rootY = side === 1 ? -0.32 : -0.12;
  const rootZ = side * 0.84;

  // Streamlined graceful humpback flippers
  const finSpan = side === 1 ? 2.15 : 2.35;
  const sweepBack =
    side === 1
      ? -1.45 * Math.pow(t, 1.08) - 0.18 * Math.sin(t * Math.PI)
      : -1.15 * Math.pow(t, 1.05) - 0.22 * Math.sin(t * Math.PI);
  const outZ = side * (finSpan * Math.pow(t, 0.90));

  // Near fin (+1) sweeps gently downward-back hugging the throat silhouette;
  // Far fin (-1) arches upward behind the dorsal shoulder so its luminous tip rises above the back!
  const verticalPose =
    side === 1
      ? -0.78 * Math.pow(t, 0.92) + 0.14 * Math.sin(t * Math.PI)
      : 1.52 * Math.pow(t, 0.96) + 0.18 * Math.sin(t * Math.PI);

  const baseChord = 0.52 * Math.pow(Math.sin(clamp(t * 0.94 + 0.06, 0, 1) * Math.PI), 0.62) * (1.0 - 0.34 * t);
  const tubercle = c > 0.55 ? 0.038 * Math.sin(t * Math.PI * 8.0) * smoothstep(0.15, 0.85, t) : 0;
  const chordOffset = c * baseChord + tubercle;

  const airfoil = Math.sqrt(Math.max(0.0, 1.0 - c * c)) * 0.10 * (1.0 - 0.72 * t);

  const x = rootX + sweepBack + chordOffset * 0.92;
  const y = rootY + verticalPose + chordOffset * 0.20 + thicknessSign * airfoil * 0.7;
  const z = rootZ + outZ + thicknessSign * airfoil * side * 0.7;

  const nx = 0.15;
  const ny = thicknessSign * 0.78 + (side === 1 ? 0.18 : -0.18);
  const nz = side * 0.58 * thicknessSign;
  const nLen = Math.hypot(nx, ny, nz) || 1;

  const leadingGlow = smoothstep(0.20, 1.0, c) * 0.82;
  const tipGlow = smoothstep(0.55, 1.0, t) * 0.32;
  return {
    pos: [x, y, z],
    normal: [nx / nLen, ny / nLen, nz / nLen],
    brightness: clamp(0.58 + leadingGlow + tipGlow, 0.38, 1.65),
  };
}

/**
 * Evaluate a point on the Wide Scalloped Horizontal Tail Flukes
 * spanT in [-1, 1] -> left fluke tip (-1) through central V-notch (0) to right fluke tip (+1)
 * chordT in [0, 1] -> leading edge (0) to scalloped trailing edge (1)
 */
function sampleFlukePoint(
  spanT: number,
  chordT: number,
  thicknessSign: number,
): { pos: [number, number, number]; normal: [number, number, number]; brightness: number } {
  const absS = Math.abs(spanT);
  const halfSpan = 1.88;

  const localZ = spanT * halfSpan;

  // Leading edge flares seamlessly out of the tail peduncle (x = -3.18) toward graceful wingtips
  const leadX = -3.18 - 1.38 * Math.pow(absS, 1.42);

  // Broad, iconic scalloped crescent lobes with crisp central V-notch
  const notch = 0.34 * Math.exp(-Math.pow(absS / 0.13, 2));
  const lobeChord =
    1.34 * Math.pow(Math.max(0.001, 1.0 - Math.pow(absS, 1.72)), 0.54) * (0.76 + 0.34 * Math.sin(absS * Math.PI));
  const scallop = 0.055 * Math.sin(absS * Math.PI * 5.0) * smoothstep(0.18, 0.9, absS);
  const trailX = leadX - Math.max(0.06, lobeChord - notch + scallop);

  const x = lerp(leadX, trailX, chordT);

  const camber = Math.sin(chordT * Math.PI) * 0.07 + 0.10 * Math.pow(absS, 2.0) * (chordT - 0.35);
  const thickness = Math.sqrt(Math.max(0.0, chordT * (1.0 - chordT))) * 0.18 * (1.0 - 0.78 * absS);
  const localY = -0.02 + camber + thicknessSign * thickness;

  // Balanced bank angle (~0.84 rad around X) so BOTH crescent lobes read symmetrically & dramatically!
  const bankAngle = 0.84;
  const cosB = Math.cos(bankAngle);
  const sinB = Math.sin(bankAngle);
  const y = localY * cosB - localZ * sinB;
  const z = localY * sinB + localZ * cosB;

  const nyLocal = thicknessSign;
  const nzLocal = 0.12 * Math.sign(spanT);
  const ny = nyLocal * cosB - nzLocal * sinB;
  const nz = nyLocal * sinB + nzLocal * cosB;
  const nLen = Math.hypot(0.15, ny, nz) || 1;

  const edgeGlow = Math.pow(1.0 - chordT, 2.4) * 0.62 + Math.pow(chordT, 2.4) * 0.50 + Math.pow(absS, 1.8) * 0.36;

  return {
    pos: [x, y, z],
    normal: [0.15 / nLen, ny / nLen, nz / nLen],
    brightness: clamp(0.62 + edgeGlow, 0.42, 1.6),
  };
}

/**
 * Evaluate a point on the small curved humpback Dorsal Fin (around u = 0.59)
 */
function sampleDorsalFinPoint(
  h: number, // 0 at base -> 1 at tip
  c: number, // -1 trailing -> +1 leading
  thicknessSign: number,
): { pos: [number, number, number]; normal: [number, number, number]; brightness: number } {
  const baseX = -0.25;
  const baseY = 0.60;
  const height = 0.36;
  const sweep = -0.44 * Math.pow(h, 1.35);
  const halfChord = 0.42 * Math.pow(1.0 - h, 0.72);
  const thick = Math.sqrt(Math.max(0, 1 - c * c)) * 0.065 * (1 - 0.8 * h);

  const x = baseX + sweep + c * halfChord;
  const y = baseY + h * height;
  const z = thicknessSign * thick;

  return {
    pos: [x, y, z],
    normal: [0.1, 0.35, thicknessSign * 0.93],
    brightness: clamp(0.55 + h * 0.45 + Math.max(0, c) * 0.3, 0.4, 1.3),
  };
}

/**
 * Longitudinal swim parameter s in [0, 1] from snout (+4.45) to fluke tips (-5.3)
 */
function computeSwimS(x: number): number {
  return clamp((BODY_START_X - x) / (BODY_START_X - -5.35), 0.0, 1.0);
}

/**
 * Build Main Whale Particle BufferGeometry (~80,000+ luminous particles)
 * Combines:
 *  1) Structured longitudinal pleat/contour dot-streams (iconic bright rows on head & fins!)
 *  2) Area-weighted volumetric skin + subsurface cloud
 *  3) Pectoral fins with leading-edge tubercles & luminous veins
 *  4) Wide scalloped cobalt-sapphire tail flukes
 *  5) Falcate dorsal fin
 */
export function buildWhaleGeometry(densityScale = 1.0): THREE.BufferGeometry {
  const rng = createRng(20261231);

  const positions: number[] = [];
  const normals: number[] = [];
  const sizes: number[] = [];
  const seeds: number[] = [];
  const swimMeta: number[] = []; // (s, partId, finSide, finT)
  const colorAttr: number[] = []; // (colorGrad 0=head..1=tail, brightness, rimWeight)

  const pushParticle = (
    pos: [number, number, number],
    normal: [number, number, number],
    size: number,
    partId: number,
    finSide: number,
    finT: number,
    colorGrad: number,
    brightness: number,
    rimWeight: number,
  ) => {
    positions.push(pos[0], pos[1], pos[2]);
    normals.push(normal[0], normal[1], normal[2]);
    sizes.push(size);
    seeds.push(rng());
    swimMeta.push(computeSwimS(pos[0]), partId, finSide, finT);
    colorAttr.push(colorGrad, brightness, rimWeight);
  };

  // --- 1. STRUCTURED LONGITUDINAL CONTOUR & PLEAT DOT LINES ON BODY ---
  // Creates the mesmerizing parallel curved dot-lines along the head, throat pleats, and torso!
  const numStreams = Math.round(58 * Math.sqrt(densityScale));
  const dotsPerStream = Math.round(320 * Math.sqrt(densityScale));

  for (let i = 0; i < numStreams; i++) {
    const baseTheta = (i / numStreams) * Math.PI * 2.0;
    for (let j = 0; j < dotsPerStream; j++) {
      // Slightly denser toward the head for crisp illuminated rostrum/throat lines
      const tRaw = j / (dotsPerStream - 1);
      const u = Math.pow(tRaw, 1.18);

      // Gentle helical/anatomical sweep of throat pleats along the front 45%
      const pleatTwist = Math.sin(u * Math.PI * 1.15) * 0.24 * Math.cos(baseTheta);
      const theta = baseTheta + pleatTwist + (rng() - 0.5) * 0.014;
      const uJitter = clamp(u + (rng() - 0.5) * 0.0022, 0.001, 0.999);

      // Skip some rear particles so structured lines naturally dissolve into starry cloud toward the tail!
      const rearFade = smoothstep(0.32, 0.92, uJitter);
      if (rng() < rearFade * 0.42) continue;

      const pt = sampleBodyPoint(uJitter, theta, rng() * 0.012);
      const isHead = 1.0 - smoothstep(0.0, 0.40, uJitter);
      const size = (0.72 + rng() * 0.78) * (1.0 + isHead * 0.24);
      const colorGrad = clamp(uJitter * 0.88 + (rng() - 0.5) * 0.06, 0, 1);

      pushParticle(
        pt.pos,
        pt.normal,
        size,
        0, // body
        0,
        0,
        colorGrad,
        pt.brightness * (1.08 + isHead * 0.18),
        0.85,
      );
    }
  }

  // --- 2. VOLUMETRIC ORGANIC SURFACE & SUBSURFACE SKIN CLOUD ---
  const organicBodyCount = Math.round(32000 * densityScale);
  for (let i = 0; i < organicBodyCount; i++) {
    // Biased slightly by cross-section circumference so particle surface density stays even
    const u = Math.pow(rng(), 0.92) * 0.996 + 0.002;
    const theta = rng() * Math.PI * 2.0;

    // 75% right on skin, 25% gently glowing inside subsurface for rich 3D volume
    const subsurface = rng() < 0.75 ? rng() * 0.035 : 0.04 + rng() * 0.22;
    const pt = sampleBodyPoint(u, theta, subsurface);

    // Occasional bright "star" pinpoint sparks embedded in the skin
    const isSpark = rng() < 0.045;
    const size = isSpark ? 1.7 + rng() * 1.3 : 0.55 + rng() * 0.95;
    const colorGrad = clamp(u * 0.92 + (rng() - 0.5) * 0.1, 0, 1);
    const bright = pt.brightness * (subsurface > 0.05 ? 0.62 : 0.92) * (isSpark ? 1.45 : 1.0);

    pushParticle(pt.pos, pt.normal, size, 0, 0, 0, colorGrad, bright, subsurface > 0.05 ? 0.3 : 0.95);
  }

  // --- 3. PECTORAL FINS (LEFT +1 NEAR & RIGHT -1 FAR) ---
  for (const side of [1, -1] as const) {
    // 3a. Structured luminous vein/contour lines along each flipper
    const finRibs = Math.round(24 * Math.sqrt(densityScale));
    const finSteps = Math.round(135 * Math.sqrt(densityScale));
    for (let r = 0; r < finRibs; r++) {
      const cBase = -0.98 + (r / (finRibs - 1)) * 1.96;
      for (let s = 0; s < finSteps; s++) {
        const t = clamp(s / (finSteps - 1) + (rng() - 0.5) * 0.005, 0.0, 1.0);
        const c = clamp(cBase + (rng() - 0.5) * 0.025, -1.0, 1.0);
        const thicknessSign = rng() < 0.5 ? 1 : -1;
        const pt = samplePectoralFinPoint(side, t, c, thicknessSign);

        const isLeading = c > 0.72;
        const size = (isLeading ? 0.95 : 0.65) + rng() * 0.72;
        const colorGrad = clamp(0.16 + t * 0.32 + (1 - c) * 0.1, 0, 1);
        pushParticle(
          pt.pos,
          pt.normal,
          size,
          1, // pectoral fin
          side,
          t,
          colorGrad,
          pt.brightness * (side === 1 ? 1.12 : 0.95),
          0.9,
        );
      }
    }

    // 3b. Organic fill particles for fin volume & sparkling edges
    const finScatter = Math.round(3800 * densityScale);
    for (let i = 0; i < finScatter; i++) {
      const t = Math.pow(rng(), 0.85);
      // Concentrate slightly toward leading & trailing edges
      const cRaw = rng() * 2 - 1;
      const c = Math.sign(cRaw) * Math.pow(Math.abs(cRaw), 0.78);
      const thicknessSign = rng() * 2 - 1;
      const pt = samplePectoralFinPoint(side, t, c, thicknessSign);
      const size = 0.55 + rng() * 0.95;
      const colorGrad = clamp(0.14 + t * 0.38, 0, 1);
      pushParticle(pt.pos, pt.normal, size, 1, side, t, colorGrad, pt.brightness * 0.95, 0.85);
    }
  }

  // --- 4. WIDE SCALLOPED HORIZONTAL TAIL FLUKES ---
  // 4a. Structured fan-rays radiating across both sapphire lobes
  const flukeRays = Math.round(46 * Math.sqrt(densityScale));
  const flukeSteps = Math.round(125 * Math.sqrt(densityScale));
  for (let r = 0; r < flukeRays; r++) {
    const spanBase = -1.0 + (r / (flukeRays - 1)) * 2.0;
    for (let st = 0; st < flukeSteps; st++) {
      const chordT = clamp(st / (flukeSteps - 1) + (rng() - 0.5) * 0.008, 0, 1);
      const spanT = clamp(spanBase + (rng() - 0.5) * 0.018, -1, 1);
      const thicknessSign = rng() < 0.5 ? 1 : -1;
      const pt = sampleFlukePoint(spanT, chordT, thicknessSign);

      const isEdge = chordT < 0.12 || chordT > 0.88 || Math.abs(spanT) > 0.86;
      const size = (isEdge ? 0.95 : 0.68) + rng() * 0.82;
      const colorGrad = clamp(0.76 + Math.abs(spanT) * 0.22 + chordT * 0.08, 0, 1);
      pushParticle(pt.pos, pt.normal, size, 2, Math.sign(spanT), Math.abs(spanT), colorGrad, pt.brightness * 1.08, 0.9);
    }
  }

  // 4b. Rich cobalt-blue stardust scatter across the tail flukes
  const flukeScatter = Math.round(9200 * densityScale);
  for (let i = 0; i < flukeScatter; i++) {
    const spanT = rng() * 2 - 1;
    const chordT = rng();
    const thicknessSign = rng() * 2 - 1;
    const pt = sampleFlukePoint(spanT, chordT, thicknessSign);

    const isSpark = rng() < 0.06;
    const size = isSpark ? 1.6 + rng() * 1.1 : 0.58 + rng() * 0.95;
    const colorGrad = clamp(0.78 + Math.abs(spanT) * 0.22, 0, 1);
    pushParticle(
      pt.pos,
      pt.normal,
      size,
      2,
      Math.sign(spanT),
      Math.abs(spanT),
      colorGrad,
      pt.brightness * (isSpark ? 1.45 : 0.95),
      0.85,
    );
  }

  // --- 5. DORSAL FIN ---
  const dorsalCount = Math.round(1300 * densityScale);
  for (let i = 0; i < dorsalCount; i++) {
    const h = Math.pow(rng(), 0.78);
    const c = rng() * 2 - 1;
    const pt = sampleDorsalFinPoint(h, c, rng() < 0.5 ? 1 : -1);
    const size = 0.6 + rng() * 0.85;
    pushParticle(pt.pos, pt.normal, size, 0, 0, 0, 0.56 + h * 0.14, pt.brightness, 0.9);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aNormal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('aSwimMeta', new THREE.Float32BufferAttribute(swimMeta, 4));
  geometry.setAttribute('aColorAttr', new THREE.Float32BufferAttribute(colorAttr, 3));

  // Generous bounding sphere so frustum culling never clips animated particles
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 18);
  return geometry;
}

/**
 * Build Dynamic Shedding Wake & Trailing Bioluminescent Mist (~22,000 particles)
 * Spawned along tail fluke trailing edges, pectoral fin tips/edges, and dorsal ridge.
 * Advected purely on GPU in custom shader so the wake trails the moving flukes smoothly!
 */
export function buildWakeGeometry(densityScale = 1.0): THREE.BufferGeometry {
  const rng = createRng(90817263);
  const totalCount = Math.round(26000 * densityScale);

  const positions: number[] = [];
  const swimMeta: number[] = []; // (s, partId, finSide, finT)
  const wakeData: number[] = []; // (phaseOffset, driftSpeed, spreadScale, trailType 0=tail,1=fin,2=dorsal)
  const sizes: number[] = [];
  const seeds: number[] = [];

  for (let i = 0; i < totalCount; i++) {
    const r = rng();
    let pos: [number, number, number];
    let partId = 2;
    let finSide = 0;
    let finT = 0;
    let trailType = 0;
    let driftSpeed = 0.24 + rng() * 0.26;
    let spreadScale = 0.8 + rng() * 0.9;

    if (r < 0.58) {
      // 58%: Lush luminous mist streaming off the tail flukes & wingtips!
      const spanT = (rng() * 2 - 1) * (0.2 + 0.8 * Math.pow(rng(), 0.55));
      const chordT = 0.55 + rng() * 0.45;
      const pt = sampleFlukePoint(spanT, chordT, rng() * 2 - 1);
      pos = pt.pos;
      partId = 2;
      finSide = Math.sign(spanT);
      finT = Math.abs(spanT);
      trailType = 0;
      driftSpeed = 0.22 + rng() * 0.24;
      spreadScale = 0.75 + Math.abs(spanT) * 0.75;
    } else if (r < 0.84) {
      // 26%: Ethereal stardust plumes sweeping up & down off both pectoral fins!
      const side: 1 | -1 = rng() < 0.5 ? 1 : -1;
      const t = 0.25 + rng() * 0.75;
      const c = -1.0 + rng() * 0.55; // trailing edge of flipper
      const pt = samplePectoralFinPoint(side, t, c, rng() * 2 - 1);
      pos = pt.pos;
      partId = 1;
      finSide = side;
      finT = t;
      trailType = 1;
      driftSpeed = 0.16 + rng() * 0.20;
      spreadScale = 0.95 + t * 0.95;
    } else {
      // 16%: Delicate wisps shedding from the dorsal back & flanks
      const u = 0.18 + rng() * 0.76;
      const theta = rng() < 0.7 ? Math.PI * 0.5 + (rng() - 0.5) * 1.1 : Math.PI * 1.5 + (rng() - 0.5) * 0.9;
      const pt = sampleBodyPoint(u, theta, 0);
      pos = pt.pos;
      partId = 0;
      trailType = 2;
      driftSpeed = 0.18 + rng() * 0.20;
      spreadScale = 1.1 + rng() * 0.7;
    }

    positions.push(pos[0], pos[1], pos[2]);
    swimMeta.push(computeSwimS(pos[0]), partId, finSide, finT);
    wakeData.push(rng(), driftSpeed, spreadScale, trailType);
    sizes.push(0.45 + Math.pow(rng(), 1.6) * 1.45);
    seeds.push(rng());
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSwimMeta', new THREE.Float32BufferAttribute(swimMeta, 4));
  geometry.setAttribute('aWakeData', new THREE.Float32BufferAttribute(wakeData, 4));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(-2, 0, 0), 22);
  return geometry;
}

/**
 * Build Sweeping Ocean Current & Acoustic Light-Ribbon Arcs (~8,500 particles)
 * Recreates those delicate, sculptural dotted light-ribbons arcing over the whale's shoulder
 * and undulating gently across the upper black ocean void in the reference artwork!
 */
export function buildRibbonGeometry(densityScale = 1.0): THREE.BufferGeometry {
  const rng = createRng(44556677);

  const positions: number[] = [];
  const ribbonMeta: number[] = []; // (uAlongRibbon, vAcrossRibbon, ribbonId, brightness)
  const sizes: number[] = [];
  const seeds: number[] = [];

  // Ribbon 1: Iconic graceful glowing arch curving up and around the whale's shoulder/pectoral region
  const addRibbon = (
    ribbonId: number,
    uSteps: number,
    vSteps: number,
    baseBrightness: number,
    evalFn: (u: number, v: number) => [number, number, number],
  ) => {
    const us = Math.round(uSteps * Math.sqrt(densityScale));
    const vs = Math.round(vSteps * Math.sqrt(densityScale));
    for (let i = 0; i < us; i++) {
      const u = i / Math.max(1, us - 1);
      for (let j = 0; j < vs; j++) {
        const v = vs === 1 ? 0 : (j / (vs - 1)) * 2 - 1;
        const [x, y, z] = evalFn(u, v);
        // Subtle organic jitter
        const jx = (rng() - 0.5) * 0.04;
        const jy = (rng() - 0.5) * 0.04;
        const jz = (rng() - 0.5) * 0.04;
        positions.push(x + jx, y + jy, z + jz);

        // Edge-fade along ribbon ends & across width
        const endFade = Math.sin(u * Math.PI);
        const crossFade = 0.55 + 0.45 * (1.0 - Math.abs(v));
        ribbonMeta.push(u, v, ribbonId, baseBrightness * endFade * crossFade);
        sizes.push(0.55 + rng() * 0.72);
        seeds.push(rng());
      }
    }
  };

  // 1. Primary sculptural shoulder/torso light-ribbon arc (seen looping gracefully over the whale's back!)
  addRibbon(0, 190, 14, 1.15, (u, v) => {
    const ang = -0.25 + u * Math.PI * 1.38;
    const archH = Math.sin(u * Math.PI);
    const radiusY = 1.45 + 0.38 * archH;
    const radiusZ = 1.05 + 0.25 * Math.cos(ang);
    const x = 1.35 - u * 1.45 + Math.sin(ang) * 0.28 + v * 0.16;
    const y = 0.25 + Math.sin(ang) * radiusY + v * 0.10;
    const z = Math.cos(ang) * radiusZ + v * 0.16;
    return [x, y, z];
  });

  // 2. Secondary delicate diagonal vortex sweep rising behind the shoulder & sweeping down below belly
  addRibbon(1, 140, 12, 0.62, (u, v) => {
    const t = u * 2 - 1; // -1 to +1
    const x = -0.85 + t * 2.15 + Math.sin(t * 2.2) * 0.45 + v * 0.32;
    const y = -t * 3.15 + Math.cos(t * 1.6) * 0.35 + v * 0.12;
    const z = -1.25 + Math.sin(t * Math.PI) * 1.4 + v * 0.28;
    return [x, y, z];
  });

  // 3. Upper background sweeping ocean-current wave sheet (left to right across upper abyss)
  addRibbon(2, 165, 9, 0.42, (u, v) => {
    const x = -8.5 + u * 17.5;
    const y = 2.65 + Math.sin(u * Math.PI * 2.1 + 0.4) * 1.15 + v * 0.85;
    const z = -3.8 + Math.cos(u * Math.PI * 1.6) * 1.8 + v * 0.55;
    return [x, y, z];
  });

  // 4. Mid-upper gossamer acoustic contour wave
  addRibbon(3, 145, 7, 0.36, (u, v) => {
    const x = -7.8 + u * 16.5;
    const y = 1.65 + Math.cos(u * Math.PI * 1.85) * 0.95 + v * 0.65;
    const z = -4.6 + Math.sin(u * Math.PI * 2.0) * 1.5 + v * 0.4;
    return [x, y, z];
  });

  // 5. Lower subtle abyssal drift contour
  addRibbon(4, 110, 6, 0.30, (u, v) => {
    const x = -8.2 + u * 15.8;
    const y = -2.45 + Math.sin(u * Math.PI * 1.7 - 0.6) * 0.8 + v * 0.55;
    const z = -3.2 + Math.cos(u * Math.PI * 1.4) * 1.6 + v * 0.35;
    return [x, y, z];
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aRibbonMeta', new THREE.Float32BufferAttribute(ribbonMeta, 4));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -1), 22);
  return geometry;
}

/**
 * Build Deep-Sea / Cosmic Plankton & Bokeh Field (~4,500 particles)
 * Sparse crisp micro-stars + soft floating cyan/white bokeh motes gliding past the whale.
 */
export function buildAmbientGeometry(densityScale = 1.0): THREE.BufferGeometry {
  const rng = createRng(13579246);
  const count = Math.round(4200 * densityScale);

  const positions: number[] = [];
  const sizes: number[] = [];
  const seeds: number[] = [];
  const bokehFlag: number[] = []; // 0 = crisp pinpoint star, 1 = soft larger bokeh mote

  for (let i = 0; i < count; i++) {
    const x = (rng() - 0.5) * 32.0;
    const y = (rng() - 0.5) * 18.0;
    const z = (rng() - 0.5) * 20.0 - 1.5;

    const isBokeh = rng() < 0.038 ? 1.0 : 0.0;
    const size = isBokeh ? 2.4 + rng() * 3.4 : 0.45 + Math.pow(rng(), 2.2) * 1.55;

    positions.push(x, y, z);
    sizes.push(size);
    seeds.push(rng());
    bokehFlag.push(isBokeh);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('aBokeh', new THREE.Float32BufferAttribute(bokehFlag, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 26);
  return geometry;
}

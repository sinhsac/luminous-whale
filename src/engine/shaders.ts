/**
 * Shared GLSL kinematic swimming function so both the Whale body/fins/flukes
 * AND the dynamically shedding Wake particles share the exact same wave phase & posture!
 */
const SWIM_KINEMATICS_GLSL = /* glsl */ `
vec3 computeWhaleSwimOffset(vec3 basePos, vec4 swimMeta, float t, out float pitchSlope) {
  float s = swimMeta.x;       // 0.0 snout -> 1.0 fluke tips
  float partId = swimMeta.y;  // 0 body, 1 pectoral fin, 2 flukes
  float finSide = swimMeta.z; // +1 near, -1 far
  float finT = swimMeta.w;    // 0 root -> 1 tip

  // Traveling dorso-ventral propulsion wave from head to tail
  // Head glides with subtle stately poise; peduncle & flukes sweep powerfully
  float wavePhase = t * 1.65 - s * 4.25;
  float amp = 0.06 + pow(s, 1.92) * 0.86;
  float waveY = sin(wavePhase) * amp;

  // Spatial derivative approximation for realistic tail pitching & normal tilt
  pitchSlope = cos(wavePhase) * amp * 0.42;

  // Subtle horizontal S-sway & gentle buoyancy heave
  float heaveY = sin(t * 0.72) * 0.14;
  float swayZ = sin(t * 0.82 - s * 2.4) * (0.04 + 0.18 * pow(s, 1.35));

  // Slight arc-length foreshortening so the tail curves naturally instead of stretching
  float arcX = -0.14 * waveY * waveY * s;

  vec3 offset = vec3(arcX, waveY + heaveY, swayZ);

  // Graceful wing-like pectoral fin gliding & feathering
  if (partId > 0.5 && partId < 1.5) {
    float flapPhase = t * 1.65 - 1.15 - finT * 0.95;
    float flap = sin(flapPhase) * (0.28 * pow(finT, 1.35));
    float feather = cos(flapPhase) * (0.12 * finT);
    offset.y += flap * (finSide > 0.0 ? 1.0 : 0.85);
    offset.x += feather;
    offset.z += sin(flapPhase * 0.5) * 0.08 * finT * finSide;
  }

  // Extra elastic flex on outer fluke wingtips (hydrodynamic lag!)
  if (partId > 1.5) {
    float tipLag = sin(wavePhase - 0.55 - finT * 0.42) * 0.24 * pow(finT, 1.5);
    offset.y += tipLag;
  }

  return offset;
}
`;

export const WHALE_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;
uniform float uShimmer;
uniform vec3 uPointerWorld;
uniform float uPointerStrength;

attribute vec3 aNormal;
attribute float aSize;
attribute float aSeed;
attribute vec4 aSwimMeta;   // (s, partId, finSide, finT)
attribute vec3 aColorAttr;  // (colorGrad 0..1, brightness, rimWeight)

varying float vColorGrad;
varying float vBrightness;
varying float vTwinkle;
varying float vFresnel;
varying float vSpark;

${SWIM_KINEMATICS_GLSL}

void main() {
  float pitchSlope = 0.0;
  vec3 swimOffset = computeWhaleSwimOffset(position, aSwimMeta, uTime, pitchSlope);
  vec3 pos = position + swimOffset;

  // Subtle organic micro-breathing shimmer along normal
  float breathe = sin(uTime * 2.1 + aSeed * 6.28318 + aSwimMeta.x * 5.0) * 0.014 * uShimmer;
  pos += aNormal * breathe;

  // Gentle interactive pointer current ripple when hovering near the whale
  if (uPointerStrength > 0.001) {
    vec3 toPtr = pos - uPointerWorld;
    float d2 = dot(toPtr, toPtr);
    float influence = exp(-d2 * 0.28) * uPointerStrength;
    vec3 swirl = normalize(toPtr + vec3(0.0001));
    pos += swirl * influence * 0.36;
  }

  // Rotate normal slightly with local pitch slope for accurate view-dependent Fresnel rim
  vec3 bentNormal = normalize(vec3(aNormal.x - aNormal.y * pitchSlope * 0.35, aNormal.y, aNormal.z));
  vec3 viewNormal = normalize(normalMatrix * bentNormal);

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  vec3 viewDir = normalize(-mvPosition.xyz);

  // Fresnel rim glow: grazing edges of head, back, fins, and flukes shine crisp & bright!
  float ndv = abs(dot(viewNormal, viewDir));
  float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 1.85);
  vFresnel = fresnel * aColorAttr.z;

  // Per-particle bioluminescent scintillation
  float twinkleWave = 0.68 + 0.32 * sin(uTime * (2.4 + aSeed * 3.8) + aSeed * 62.8318);
  vTwinkle = mix(1.0, twinkleWave, uShimmer);

  // Traveling bio-pulse wave gliding softly from head to tail
  float bioPulse = 0.90 + 0.16 * sin(uTime * 1.15 - aSwimMeta.x * 6.0);

  vColorGrad = aColorAttr.x;
  vBrightness = aColorAttr.y * bioPulse;
  vSpark = step(0.955, aSeed);

  // Perspective-attenuated crisp point size
  float sizeScale = aSize * (0.92 + vFresnel * 0.32) * (0.88 + 0.22 * vTwinkle);
  float perspective = 26.5 / max(1.8, -mvPosition.z);
  gl_PointSize = clamp(sizeScale * perspective * uPixelRatio, 1.05, 16.0 * uPixelRatio);

  gl_Position = projectionMatrix * mvPosition;
}
`;

export const WHALE_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uHeadColor;
uniform vec3 uMidColor;
uniform vec3 uTailColor;
uniform vec3 uRimColor;

varying float vColorGrad;
varying float vBrightness;
varying float vTwinkle;
varying float vFresnel;
varying float vSpark;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float dist = length(uv);
  if (dist > 0.5) discard;

  // Hot pinpoint star core + delicate luminous halo (stays super crisp under bloom!)
  float core = exp(-dist * dist * 28.0);
  float halo = exp(-dist * dist * 7.5) * 0.42;
  float alpha = (core + halo);

  // Smooth 3-stop anatomical bioluminescent gradient (ice-white head -> cyan torso -> sapphire flukes)
  vec3 baseCol = vColorGrad < 0.48
    ? mix(uHeadColor, uMidColor, smoothstep(0.05, 0.48, vColorGrad))
    : mix(uMidColor, uTailColor, smoothstep(0.46, 0.96, vColorGrad));

  // Grazing rim highlights shift toward brilliant ice-white
  vec3 col = mix(baseCol, uRimColor, clamp(vFresnel * 0.72 + core * 0.38, 0.0, 1.0));

  // Extra sparkle for rare star-points
  col += uRimColor * vSpark * core * 0.55;

  float intensity = vBrightness * vTwinkle * (0.64 + vFresnel * 0.78);
  vec3 finalColor = col * intensity * alpha;

  gl_FragColor = vec4(finalColor, alpha * clamp(intensity, 0.0, 1.0));
}
`;

export const WAKE_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;
uniform float uWakeIntensity;

attribute vec4 aSwimMeta;  // (s, partId, finSide, finT)
attribute vec4 aWakeData;  // (phaseOffset, driftSpeed, spreadScale, trailType)
attribute float aSize;
attribute float aSeed;

varying float vLife;
varying float vTrailType;
varying float vSeed;

${SWIM_KINEMATICS_GLSL}

void main() {
  float phaseOffset = aWakeData.x;
  float driftSpeed = aWakeData.y;
  float spreadScale = aWakeData.z;
  float trailType = aWakeData.w;

  // Particle lifecycle [0..1]
  float life = fract(uTime * driftSpeed + phaseOffset);
  float ageSeconds = life / max(0.05, driftSpeed);

  // Compute emitter position at exact spawn time so wake faithfully follows the waving flukes!
  float spawnTime = uTime - ageSeconds * 0.72;
  float pitchSlope = 0.0;
  vec3 spawnOffset = computeWhaleSwimOffset(position, aSwimMeta, spawnTime, pitchSlope);
  vec3 pos = position + spawnOffset;

  // Backward hydrodynamic advection + multi-octave vortex curl turbulence
  float tailBoost = trailType < 0.5 ? 1.45 : (trailType < 1.5 ? 0.92 : 1.05);
  float backwardDist = life * (3.6 + aSeed * 2.2) * tailBoost;
  pos.x -= backwardDist;

  // Swirling fluid turbulence expanding smoothly with age
  float nPhase = aSeed * 62.8318 + life * 4.5 + uTime * 0.45;
  float radialSpread = pow(life, 1.15) * spreadScale;

  // Pectoral fin plumes rise & sweep gracefully diagonally like in the reference image
  float finLift = 0.0;
  if (trailType > 0.5 && trailType < 1.5) {
    finLift = aSwimMeta.z < 0.0 ? life * 2.35 : -life * 1.95;
  } else if (trailType > 1.5) {
    finLift = (position.y >= 0.0 ? 1.0 : -1.0) * life * 1.45;
  }

  vec3 turb = vec3(
    sin(nPhase * 0.9 + pos.y * 0.8) * 0.35,
    cos(nPhase * 1.2 + pos.x * 0.65) * 0.72 + finLift,
    sin(nPhase * 1.1 + pos.x * 0.55) * 0.85
  ) * (0.25 + radialSpread * 0.92);

  pos += turb;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  vLife = life;
  vTrailType = trailType;
  vSeed = aSeed;

  // Fade in fast, drift long, dissolve softly into cosmic dust
  float sizeEnv = smoothstep(0.0, 0.08, life) * (1.0 - 0.55 * life);
  float perspective = 24.0 / max(1.8, -mvPosition.z);
  gl_PointSize = clamp(aSize * sizeEnv * uWakeIntensity * perspective * uPixelRatio, 0.9, 13.0 * uPixelRatio);

  gl_Position = projectionMatrix * mvPosition;
}
`;

export const WAKE_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uWakeColor;
uniform vec3 uTailColor;
uniform vec3 uRimColor;
uniform float uWakeIntensity;

varying float vLife;
varying float vTrailType;
varying float vSeed;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float dist = length(uv);
  if (dist > 0.5) discard;

  float core = exp(-dist * dist * 24.0);
  float halo = exp(-dist * dist * 6.5) * 0.38;
  float shape = core + halo;

  // Smooth birth and long ethereal dissipation
  float env = smoothstep(0.0, 0.08, vLife) * pow(1.0 - vLife, 1.45);

  vec3 col = vTrailType < 0.5
    ? mix(uTailColor * 1.15, uWakeColor, vLife * 0.75 + vSeed * 0.25)
    : mix(uRimColor, uWakeColor, 0.45 + vLife * 0.45);

  float alpha = shape * env * 0.78 * uWakeIntensity;
  gl_FragColor = vec4(col * alpha * 1.35, alpha);
}
`;

export const RIBBON_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;

attribute vec4 aRibbonMeta; // (u, v, ribbonId, brightness)
attribute float aSize;
attribute float aSeed;

varying float vAlpha;
varying float vPulse;

void main() {
  float u = aRibbonMeta.x;
  float v = aRibbonMeta.y;
  float rId = aRibbonMeta.z;
  float baseBright = aRibbonMeta.w;

  vec3 pos = position;

  // Gentle oceanic current undulation
  if (rId < 0.5) {
    // Primary arch wrapping gracefully around the whale's shoulder
    float wave = sin(uTime * 1.15 - u * 4.5) * 0.16;
    pos.y += wave + sin(uTime * 0.72) * 0.14;
    pos.x += cos(uTime * 0.9 - u * 3.0) * 0.10;
  } else {
    // Sweeping abyssal wave ribbons drifting slowly through space
    float drift = sin(uTime * 0.55 + u * 5.0 + rId * 1.7) * 0.28;
    pos.y += drift;
    pos.z += cos(uTime * 0.45 + u * 3.5 + rId) * 0.22;
  }

  // Traveling luminous sonar/current wave pulse along each ribbon
  float pulse = 0.52 + 0.48 * sin(u * 10.0 - uTime * 1.6 + rId * 2.1);
  float shimmer = 0.78 + 0.22 * sin(uTime * 3.2 + aSeed * 62.8318);

  vPulse = pulse;
  vAlpha = baseBright * (0.48 + 0.52 * pulse) * shimmer;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  float perspective = 24.0 / max(2.2, -mvPosition.z);
  gl_PointSize = clamp(aSize * (0.85 + 0.3 * pulse) * perspective * uPixelRatio, 0.9, 10.0 * uPixelRatio);

  gl_Position = projectionMatrix * mvPosition;
}
`;

export const RIBBON_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uRibbonColor;
uniform vec3 uMidColor;

varying float vAlpha;
varying float vPulse;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float dist = length(uv);
  if (dist > 0.5) discard;

  float dotGlow = exp(-dist * dist * 24.0) + exp(-dist * dist * 7.0) * 0.30;
  vec3 col = mix(uMidColor, uRibbonColor, 0.55 + 0.45 * vPulse);
  float a = dotGlow * vAlpha * 0.62;
  gl_FragColor = vec4(col * a, a);
}
`;

export const AMBIENT_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;

attribute float aSize;
attribute float aSeed;
attribute float aBokeh;

varying float vBokeh;
varying float vAlpha;
varying float vSeed;

void main() {
  vec3 pos = position;

  // Gentle continuous leftward ocean drift (conveys the whale gliding forward!)
  float speed = 0.32 + aSeed * 0.48;
  pos.x = mod(pos.x - uTime * speed + 16.0, 32.0) - 16.0;
  pos.y += sin(uTime * 0.45 + aSeed * 62.8318) * 0.18;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  float depthFade = smoothstep(-22.0, -3.5, mvPosition.z) * smoothstep(-0.8, -3.2, mvPosition.z);

  float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + aSeed * 2.5) + aSeed * 62.8318);
  vBokeh = aBokeh;
  vSeed = aSeed;
  vAlpha = (aBokeh > 0.5 ? 0.52 : 0.68) * twinkle * depthFade;

  float perspective = 24.0 / max(2.2, -mvPosition.z);
  gl_PointSize = clamp(aSize * perspective * uPixelRatio, 1.0, 22.0 * uPixelRatio);

  gl_Position = projectionMatrix * mvPosition;
}
`;

export const AMBIENT_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uMidColor;
uniform vec3 uRimColor;

varying float vBokeh;
varying float vAlpha;
varying float vSeed;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float dist = length(uv);
  if (dist > 0.5) discard;

  float shape;
  if (vBokeh > 0.5) {
    // Soft luminous underwater bokeh disc
    shape = smoothstep(0.5, 0.12, dist) * 0.65 + exp(-dist * dist * 10.0) * 0.35;
  } else {
    // Crisp abyssal micro-star
    shape = exp(-dist * dist * 26.0);
  }

  vec3 col = mix(uRimColor, uMidColor, step(0.55, vSeed) * 0.85);
  float a = shape * vAlpha;
  gl_FragColor = vec4(col * a, a);
}
`;

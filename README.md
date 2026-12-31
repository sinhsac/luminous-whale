# Luminous Whale

An interactive real-time 3D bioluminescent humpback whale sculpted from **100,000+ GPU-accelerated light particles** swimming across an abyssal pitch-black void.

**Live Demo:** [https://sinhsac.github.io/luminous-whale/](https://sinhsac.github.io/luminous-whale/)

## Highlights & Tech Stack

- **Three.js + WebGL2 Custom GLSL Shaders** — Procedural analytical humpback whale anatomy with structured ventral throat pleats, sweeping scalloped pectoral fins, dorsal fin, and crescent sapphire tail flukes.
- **GPU Kinematic Swimming Engine** — Traveling dorso-ventral propulsion waves, phase-lagged fluke tip elasticity, wing-like pectoral feathering, and real-time Fresnel rim-density glow.
- **Synchronized Bioluminescent Wake** — 22,000+ GPU-advected shedding particles spawned directly from the moving tail flukes, flipper edges, and dorsal crest with curl-like vortex turbulence.
- **HDR Post-Processing** — `EffectComposer` with `UnrealBloomPass` and ACES Filmic tone mapping for crisp pinpoint starlight and ethereal halos.
- **Interactive 3D & Procedural Deep-Ocean Audio** — Silky damped `OrbitControls`, camera presets, pointer-driven current ripples, bioluminescent color palettes, Zen Mode (`H`), and zero-asset Web Audio API abyssal soundscape.
- **React 19 + TypeScript 5 + Vite 6 + Tailwind CSS v4** — Cleanly decoupled WebGL engine with zero React re-renders inside the 60fps loop.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```

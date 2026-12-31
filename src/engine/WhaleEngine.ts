import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  AMBIENT_FRAGMENT_SHADER,
  AMBIENT_VERTEX_SHADER,
  RIBBON_FRAGMENT_SHADER,
  RIBBON_VERTEX_SHADER,
  WAKE_FRAGMENT_SHADER,
  WAKE_VERTEX_SHADER,
  WHALE_FRAGMENT_SHADER,
  WHALE_VERTEX_SHADER,
} from './shaders';
import {
  buildAmbientGeometry,
  buildRibbonGeometry,
  buildWakeGeometry,
  buildWhaleGeometry,
} from './whaleGeometry';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  DEFAULT_CONFIG,
  PALETTES,
  WhaleSceneConfig,
} from './types';

export interface EngineStats {
  totalParticles: number;
  fps: number;
}

export class WhaleEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;

  private whaleMaterial: THREE.ShaderMaterial;
  private wakeMaterial: THREE.ShaderMaterial;
  private ribbonMaterial: THREE.ShaderMaterial;
  private ambientMaterial: THREE.ShaderMaterial;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.ShaderMaterial[] = [];

  private config: WhaleSceneConfig;
  private simTime = 0;
  private lastFrameTime = performance.now();
  private rafId = 0;
  private disposed = false;

  // Smooth camera transition state
  private camTransition: {
    active: boolean;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    progress: number;
    duration: number;
  } = {
    active: false,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
    progress: 0,
    duration: 1.4,
  };

  // Smooth color interpolation targets
  private targetHead = new THREE.Color();
  private targetMid = new THREE.Color();
  private targetTail = new THREE.Color();
  private targetRim = new THREE.Color();
  private targetWake = new THREE.Color();
  private targetRibbon = new THREE.Color();

  // Interactive pointer tracking
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private interactionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private pointerWorld = new THREE.Vector3();
  private pointerActive = false;
  private pointerStrength = 0;

  // Stats
  private totalParticles = 0;
  private fpsFrameCount = 0;
  private fpsLastSample = performance.now();
  private currentFps = 60;
  private onStats?: (stats: EngineStats) => void;

  constructor(
    container: HTMLElement,
    initialConfig: WhaleSceneConfig = DEFAULT_CONFIG,
    onStats?: (stats: EngineStats) => void,
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.onStats = onStats;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Pure pitch-black abyssal canvas with HDR tone mapping
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    // Camera framed in the iconic hero side-3/4 angle
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    const hero = CAMERA_PRESETS[0];
    this.camera.position.set(...hero.position);

    // Silky damped OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.045;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.45;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.85;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 24.0;
    this.controls.autoRotate = this.config.autoOrbit;
    this.controls.autoRotateSpeed = 0.48;
    this.controls.target.set(...hero.target);
    this.controls.update();

    // Cancel camera tween if user grabs the scene manually
    this.controls.addEventListener('start', () => {
      this.camTransition.active = false;
    });

    // HDR Post-processing pipeline (RenderPass -> UnrealBloomPass -> OutputPass)
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.config.bloomStrength,
      0.58,
      0.16,
    );
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);

    // Adaptive particle density for mobile vs desktop
    const isCompact = Math.min(width, height) < 640;
    const densityScale = isCompact ? 0.65 : 1.0;

    // Initial palette colors
    const pal = PALETTES[this.config.palette];
    this.applyPaletteTargets(pal.id);

    const whaleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uShimmer: { value: this.config.shimmer },
      uPointerWorld: { value: new THREE.Vector3() },
      uPointerStrength: { value: 0 },
      uHeadColor: { value: new THREE.Color(...pal.headColor) },
      uMidColor: { value: new THREE.Color(...pal.midColor) },
      uTailColor: { value: new THREE.Color(...pal.tailColor) },
      uRimColor: { value: new THREE.Color(...pal.rimColor) },
    };

    const wakeUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uWakeIntensity: { value: this.config.wakeIntensity },
      uWakeColor: { value: new THREE.Color(...pal.wakeColor) },
      uTailColor: { value: new THREE.Color(...pal.tailColor) },
      uRimColor: { value: new THREE.Color(...pal.rimColor) },
    };

    const ribbonUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uRibbonColor: { value: new THREE.Color(...pal.ribbonColor) },
      uMidColor: { value: new THREE.Color(...pal.midColor) },
    };

    const ambientUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uMidColor: { value: new THREE.Color(...pal.midColor) },
      uRimColor: { value: new THREE.Color(...pal.rimColor) },
    };

    // 1. Main Bioluminescent Whale Sculpture
    const whaleGeo = buildWhaleGeometry(densityScale);
    this.whaleMaterial = new THREE.ShaderMaterial({
      uniforms: whaleUniforms,
      vertexShader: WHALE_VERTEX_SHADER,
      fragmentShader: WHALE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const whalePoints = new THREE.Points(whaleGeo, this.whaleMaterial);
    whalePoints.frustumCulled = false;
    this.scene.add(whalePoints);

    // 2. Dynamic Trailing Wake & Shedding Mist
    const wakeGeo = buildWakeGeometry(densityScale);
    this.wakeMaterial = new THREE.ShaderMaterial({
      uniforms: wakeUniforms,
      vertexShader: WAKE_VERTEX_SHADER,
      fragmentShader: WAKE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const wakePoints = new THREE.Points(wakeGeo, this.wakeMaterial);
    wakePoints.frustumCulled = false;
    this.scene.add(wakePoints);

    // 3. Sweeping Oceanic Current & Acoustic Ribbon Arcs
    const ribbonGeo = buildRibbonGeometry(densityScale);
    this.ribbonMaterial = new THREE.ShaderMaterial({
      uniforms: ribbonUniforms,
      vertexShader: RIBBON_VERTEX_SHADER,
      fragmentShader: RIBBON_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ribbonPoints = new THREE.Points(ribbonGeo, this.ribbonMaterial);
    ribbonPoints.frustumCulled = false;
    this.scene.add(ribbonPoints);

    // 4. Deep-Sea / Cosmic Plankton & Bokeh Field
    const ambientGeo = buildAmbientGeometry(densityScale);
    this.ambientMaterial = new THREE.ShaderMaterial({
      uniforms: ambientUniforms,
      vertexShader: AMBIENT_VERTEX_SHADER,
      fragmentShader: AMBIENT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ambientPoints = new THREE.Points(ambientGeo, this.ambientMaterial);
    ambientPoints.frustumCulled = false;
    this.scene.add(ambientPoints);

    this.geometries.push(whaleGeo, wakeGeo, ribbonGeo, ambientGeo);
    this.materials.push(
      this.whaleMaterial,
      this.wakeMaterial,
      this.ribbonMaterial,
      this.ambientMaterial,
    );

    this.totalParticles =
      whaleGeo.attributes.position.count +
      wakeGeo.attributes.position.count +
      ribbonGeo.attributes.position.count +
      ambientGeo.attributes.position.count;

    // Bind events
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);

    // Report initial particle count
    this.onStats?.({ totalParticles: this.totalParticles, fps: 60 });

    // Start render loop
    this.lastFrameTime = performance.now();
    this.animate();
  }

  private applyPaletteTargets(paletteId: WhaleSceneConfig['palette']): void {
    const pal = PALETTES[paletteId];
    this.targetHead.setRGB(...pal.headColor);
    this.targetMid.setRGB(...pal.midColor);
    this.targetTail.setRGB(...pal.tailColor);
    this.targetRim.setRGB(...pal.rimColor);
    this.targetWake.setRGB(...pal.wakeColor);
    this.targetRibbon.setRGB(...pal.ribbonColor);
  }

  public updateConfig(partial: Partial<WhaleSceneConfig>): void {
    this.config = { ...this.config, ...partial };
    this.bloomPass.strength = this.config.bloomStrength;
    this.whaleMaterial.uniforms.uShimmer.value = this.config.shimmer;
    this.wakeMaterial.uniforms.uWakeIntensity.value = this.config.wakeIntensity;
    this.controls.autoRotate = this.config.autoOrbit;

    if (partial.palette) {
      this.applyPaletteTargets(partial.palette);
    }
  }

  public setCameraPreset(presetId: CameraPresetId): void {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    this.camTransition = {
      active: true,
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(...preset.position),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(...preset.target),
      progress: 0,
      duration: 1.35,
    };

    if (presetId === 'orbit') {
      this.controls.autoRotate = true;
    }
  }

  public getParticleCount(): number {
    return this.totalParticles;
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);

    for (const mat of this.materials) {
      if (mat.uniforms.uPixelRatio) {
        mat.uniforms.uPixelRatio.value = dpr;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    // Intersect a plane facing the camera through origin for natural 3D ripple interaction
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    this.interactionPlane.setFromNormalAndCoplanarPoint(camDir.negate(), new THREE.Vector3(0, 0, 0));

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.interactionPlane, this.pointerWorld);
    this.pointerActive = Boolean(hit);
  };

  private handlePointerLeave = (): void => {
    this.pointerActive = false;
  };

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    this.simTime += dt * this.config.swimSpeed;

    // Smooth camera preset interpolation (cubic ease-in-out)
    if (this.camTransition.active) {
      this.camTransition.progress += dt / this.camTransition.duration;
      const t = Math.min(1, this.camTransition.progress);
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      this.camera.position.lerpVectors(this.camTransition.startPos, this.camTransition.endPos, ease);
      this.controls.target.lerpVectors(this.camTransition.startTarget, this.camTransition.endTarget, ease);

      if (t >= 1) {
        this.camTransition.active = false;
      }
    }

    this.controls.update();

    // Smoothly ease interactive pointer disturbance
    const targetPtr = this.pointerActive ? 1.0 : 0.0;
    this.pointerStrength += (targetPtr - this.pointerStrength) * Math.min(1, dt * 4.5);
    this.whaleMaterial.uniforms.uPointerWorld.value.lerp(this.pointerWorld, Math.min(1, dt * 9.0));
    this.whaleMaterial.uniforms.uPointerStrength.value = this.pointerStrength;

    // Smoothly lerp palette colors
    const colorLerp = Math.min(1, dt * 3.8);
    this.whaleMaterial.uniforms.uHeadColor.value.lerp(this.targetHead, colorLerp);
    this.whaleMaterial.uniforms.uMidColor.value.lerp(this.targetMid, colorLerp);
    this.whaleMaterial.uniforms.uTailColor.value.lerp(this.targetTail, colorLerp);
    this.whaleMaterial.uniforms.uRimColor.value.lerp(this.targetRim, colorLerp);

    this.wakeMaterial.uniforms.uWakeColor.value.lerp(this.targetWake, colorLerp);
    this.wakeMaterial.uniforms.uTailColor.value.lerp(this.targetTail, colorLerp);
    this.wakeMaterial.uniforms.uRimColor.value.lerp(this.targetRim, colorLerp);

    this.ribbonMaterial.uniforms.uRibbonColor.value.lerp(this.targetRibbon, colorLerp);
    this.ribbonMaterial.uniforms.uMidColor.value.lerp(this.targetMid, colorLerp);

    this.ambientMaterial.uniforms.uMidColor.value.lerp(this.targetMid, colorLerp);
    this.ambientMaterial.uniforms.uRimColor.value.lerp(this.targetRim, colorLerp);

    // Update GPU shader clocks
    this.whaleMaterial.uniforms.uTime.value = this.simTime;
    this.wakeMaterial.uniforms.uTime.value = this.simTime;
    this.ribbonMaterial.uniforms.uTime.value = this.simTime;
    this.ambientMaterial.uniforms.uTime.value = this.simTime;

    // Render with HDR bloom
    this.composer.render();

    // FPS meter sampled twice per second
    this.fpsFrameCount++;
    if (now - this.fpsLastSample >= 600) {
      this.currentFps = Math.round((this.fpsFrameCount * 1000) / (now - this.fpsLastSample));
      this.fpsFrameCount = 0;
      this.fpsLastSample = now;
      this.onStats?.({ totalParticles: this.totalParticles, fps: this.currentFps });
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeave);

    this.controls.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.composer.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

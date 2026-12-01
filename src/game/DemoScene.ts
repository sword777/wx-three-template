import * as THREE from 'three';
import type { AtmospherePresetId } from '../config/gameConfig';
import { ATMOSPHERE_PRESETS, type AtmospherePreset } from '../graphics/AtmospherePresets';
import { disposeObject3D } from '../graphics/GraphicsEngine';
import {
  createProceduralGridTexture,
  createSoftParticleTexture,
} from '../graphics/ProceduralTextures';
import { createSkyDomeMaterial, type SkyDomeUniforms } from '../graphics/shaders/skyDomeShader';
import { createWaterMaterial, type WaterUniforms } from '../graphics/shaders/waterShader';
import type { PlatformBridge } from '../platform/types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 开箱即用的“纯代码高氛围微缩秘境”示例场景：
 * - 零外部贴图/模型/MP3，整包极小；
 * - 演示 SkyDome Shader + Fresnel 波纹水面 + InstancedMesh 孤岛植被 + 粒子雪/萤火虫 + 激励极光。
 */
export class DemoScene {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly cabinLight: THREE.PointLight;
  private readonly fog: THREE.FogExp2;

  private readonly skyUniforms: SkyDomeUniforms;
  private readonly waterUniforms: WaterUniforms;

  private readonly islandGroup = new THREE.Group();
  private readonly particlePoints: THREE.Points;
  private readonly particleBasePositions: Float32Array;
  private readonly particleSpeeds: Float32Array;
  private readonly particleMaterial: THREE.PointsMaterial;

  private readonly auroraMesh: THREE.Mesh;
  private readonly auroraUniforms: {
    [uniform: string]: THREE.IUniform<unknown>;
    uTime: THREE.IUniform<number>;
    uColorA: THREE.IUniform<THREE.Color>;
    uColorB: THREE.IUniform<THREE.Color>;
    uOpacity: THREE.IUniform<number>;
  };

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcPointer = new THREE.Vector2();
  private readonly hitPoint = new THREE.Vector3();
  private readonly waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private cabinWindowMat!: THREE.MeshStandardMaterial;
  private crystalMat!: THREE.MeshStandardMaterial;
  private currentPreset: AtmospherePreset;
  private seed = 2026;
  private auroraUnlocked = false;

  constructor(private readonly platform: PlatformBridge, initialPresetId: AtmospherePresetId) {
    const size = platform.getViewportSize();
    this.camera = new THREE.PerspectiveCamera(48, size.width / size.height, 0.2, 160);

    this.currentPreset = ATMOSPHERE_PRESETS[initialPresetId];
    this.fog = new THREE.FogExp2(this.currentPreset.fogColor, this.currentPreset.fogDensity);
    this.scene.fog = this.fog;

    // 1. 灯光组
    this.hemiLight = new THREE.HemisphereLight(
      this.currentPreset.hemiSky,
      this.currentPreset.hemiGround,
      this.currentPreset.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      this.currentPreset.sunColor,
      this.currentPreset.sunIntensity
    );
    this.scene.add(this.sunLight);

    this.cabinLight = new THREE.PointLight(this.currentPreset.accentEmissive, 2.2, 9);
    this.cabinLight.position.set(0.55, 1.85, 0.45);
    this.scene.add(this.cabinLight);

    // 2. 程序化天空穹顶
    const sky = createSkyDomeMaterial();
    this.skyUniforms = sky.uniforms;
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(85, 24, 16), sky.material);
    this.scene.add(skyMesh);

    // 3. 程序化反光水面
    const water = createWaterMaterial(4.3);
    this.waterUniforms = water.uniforms;
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(96, 96, 36, 36), water.material);
    waterMesh.rotation.x = -Math.PI * 0.5;
    this.scene.add(waterMesh);

    // 4. 程序化微缩孤岛 + 木屋 + InstancedMesh 植被与发光晶体
    this.scene.add(this.islandGroup);
    this.rebuildIsland(this.seed);

    // 5. 氛围粒子（雪花 / 萤火虫）
    const particleCount = 180;
    this.particleBasePositions = new Float32Array(particleCount * 3);
    this.particleSpeeds = new Float32Array(particleCount);
    const particlePositions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.0 + Math.random() * 11.5;
      const x = Math.cos(angle) * radius;
      const y = 0.3 + Math.random() * 8.5;
      const z = Math.sin(angle) * radius;
      this.particleBasePositions[i3] = x;
      this.particleBasePositions[i3 + 1] = y;
      this.particleBasePositions[i3 + 2] = z;
      particlePositions[i3] = x;
      particlePositions[i3 + 1] = y;
      particlePositions[i3 + 2] = z;
      this.particleSpeeds[i] = 0.45 + Math.random() * 0.85;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));

    const particleTex = createSoftParticleTexture(platform, 64);
    this.particleMaterial = new THREE.PointsMaterial({
      size: 0.24,
      map: particleTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: this.currentPreset.particleColor,
      opacity: 0.85,
    });
    this.particlePoints = new THREE.Points(particleGeo, this.particleMaterial);
    this.scene.add(this.particlePoints);

    // 6. 奖励解锁极光带（演示 IAA 激励视频正向情绪反馈）
    this.auroraUniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#2ef2ff') },
      uColorB: { value: new THREE.Color('#a855f7') },
      uOpacity: { value: 0 },
    };
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: this.auroraUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          pos.y += sin(pos.x * 0.28 + uTime * 1.1) * 1.4;
          pos.z += cos(pos.x * 0.22 - uTime * 0.8) * 1.8;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float vertFade = sin(vUv.y * 3.14159);
          float horizFade = smoothstep(0.0, 0.2, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x));
          float ribbon = 0.55 + 0.45 * sin(vUv.x * 18.0 + uTime * 1.6);
          vec3 col = mix(uColorA, uColorB, vUv.y);
          gl_FragColor = vec4(col * 1.4, vertFade * horizFade * ribbon * uOpacity);
        }
      `,
    });
    this.auroraMesh = new THREE.Mesh(new THREE.PlaneGeometry(52, 9, 36, 4), auroraMat);
    this.auroraMesh.position.set(0, 14, -22);
    this.auroraMesh.visible = false;
    this.scene.add(this.auroraMesh);

    this.applyAtmosphere(initialPresetId);
  }

  public getAtmosphere(): AtmospherePreset {
    return this.currentPreset;
  }

  public isAuroraUnlocked(): boolean {
    return this.auroraUnlocked;
  }

  public unlockAurora(): void {
    this.auroraUnlocked = true;
    this.auroraMesh.visible = true;
  }

  public applyAtmosphere(presetId: AtmospherePresetId): AtmospherePreset {
    const preset = ATMOSPHERE_PRESETS[presetId];
    this.currentPreset = preset;

    this.fog.color.set(preset.fogColor);
    this.fog.density = preset.fogDensity;

    this.hemiLight.color.set(preset.hemiSky);
    this.hemiLight.groundColor.set(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    const sunDir = new THREE.Vector3(...preset.sunDirection).normalize();
    this.sunLight.color.set(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;
    this.sunLight.position.copy(sunDir).multiplyScalar(25);

    this.cabinLight.color.set(preset.accentEmissive);
    if (this.cabinWindowMat) {
      this.cabinWindowMat.emissive.set(preset.accentEmissive);
    }
    if (this.crystalMat) {
      this.crystalMat.emissive.set(preset.accentEmissive);
    }

    this.skyUniforms.uTopColor.value.set(preset.skyTop);
    this.skyUniforms.uHorizonColor.value.set(preset.skyHorizon);
    this.skyUniforms.uSunColor.value.set(preset.sunColor);
    this.skyUniforms.uSunDir.value.copy(sunDir);
    this.skyUniforms.uStarStrength.value = preset.id === 'sunset_cove' ? 0.0 : 0.78;

    this.waterUniforms.uDeepColor.value.set(preset.waterDeep);
    this.waterUniforms.uShallowColor.value.set(preset.waterShallow);
    this.waterUniforms.uFoamColor.value.set(preset.waterFoam);
    this.waterUniforms.uSunColor.value.set(preset.sunColor);
    this.waterUniforms.uSunDir.value.copy(sunDir);
    this.waterUniforms.uFogColor.value.set(preset.fogColor);
    this.waterUniforms.uFogDensity.value = preset.fogDensity;

    this.particleMaterial.color.set(preset.particleColor);
    return preset;
  }

  public reseedIsland(): number {
    this.seed = (this.seed + 137) % 100000;
    this.rebuildIsland(this.seed);
    this.applyAtmosphere(this.currentPreset.id);
    return this.seed;
  }

  public triggerWaterRipple(screenX: number, screenY: number, elapsedSec: number): boolean {
    const size = this.platform.getViewportSize();
    this.ndcPointer.set((screenX / size.width) * 2 - 1, -(screenY / size.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndcPointer, this.camera);

    const hit = this.raycaster.ray.intersectPlane(this.waterPlane, this.hitPoint);
    if (!hit || this.hitPoint.length() > 32) {
      return false;
    }

    this.waterUniforms.uRipple.value.set(this.hitPoint.x, this.hitPoint.z, elapsedSec, 1.0);
    return true;
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public update(_dt: number, elapsedSec: number): void {
    this.skyUniforms.uTime.value = elapsedSec;
    this.waterUniforms.uTime.value = elapsedSec;

    if (this.auroraUnlocked) {
      this.auroraUniforms.uTime.value = elapsedSec;
      this.auroraUniforms.uOpacity.value = Math.min(
        0.55,
        this.auroraUniforms.uOpacity.value + 0.015
      );
    }

    const posAttr = this.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const isSnow = this.currentPreset.particleMode === 'snow';

    for (let i = 0; i < this.particleSpeeds.length; i++) {
      const i3 = i * 3;
      const spd = this.particleSpeeds[i];
      const bx = this.particleBasePositions[i3];
      const by = this.particleBasePositions[i3 + 1];
      const bz = this.particleBasePositions[i3 + 2];

      if (isSnow) {
        const fallY = ((by - elapsedSec * spd * 1.15) % 8.5 + 8.5) % 8.5 + 0.25;
        arr[i3] = bx + Math.sin(elapsedSec * 0.9 + i) * 0.35;
        arr[i3 + 1] = fallY;
        arr[i3 + 2] = bz + Math.cos(elapsedSec * 0.7 + i) * 0.35;
      } else {
        arr[i3] = bx + Math.sin(elapsedSec * spd + i) * 0.6;
        arr[i3 + 1] = 0.6 + Math.abs(Math.sin(elapsedSec * 1.3 + i)) * 1.1 + by * 0.45;
        arr[i3 + 2] = bz + Math.cos(elapsedSec * spd * 0.8 + i) * 0.6;
      }
    }
    posAttr.needsUpdate = true;
  }

  private rebuildIsland(seed: number): void {
    disposeObject3D(this.islandGroup);
    this.islandGroup.clear();

    const rand = mulberry32(seed);
    const gridTex = createProceduralGridTexture(this.platform, 128);

    // 1. 程序化微缩体素/台阶孤岛（1 个 InstancedMesh DrawCall）
    const blockGeo = new THREE.BoxGeometry(0.85, 1, 0.85);
    const blockMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.82,
      metalness: 0.08,
    });

    const blocks: Array<{ x: number; y: number; z: number; h: number; color: THREE.Color }> = [];
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        const r = Math.hypot(gx, gz);
        if (r > 4.2 + (rand() - 0.5) * 0.7) continue;

        const centerFactor = Math.max(0, 1 - r / 4.6);
        const h = 0.6 + centerFactor * 1.65 + rand() * 0.45;
        const snowCap = h > 1.55;
        const col = snowCap
          ? new THREE.Color('#c8d8e8')
          : new THREE.Color().setHSL(0.56 - rand() * 0.06, 0.24, 0.25 + centerFactor * 0.14);

        blocks.push({ x: gx * 0.82, y: h * 0.5 - 0.25, z: gz * 0.82, h, color: col });
      }
    }

    const islandInstanced = new THREE.InstancedMesh(blockGeo, blockMat, blocks.length);
    const dummy = new THREE.Object3D();
    blocks.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(1, b.h, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      islandInstanced.setMatrixAt(idx, dummy.matrix);
      islandInstanced.setColorAt(idx, b.color);
    });
    islandInstanced.instanceMatrix.needsUpdate = true;
    if (islandInstanced.instanceColor) {
      islandInstanced.instanceColor.needsUpdate = true;
    }
    this.islandGroup.add(islandInstanced);

    // 2. 暖光小木屋（极简高辨识度视觉锚点）
    const cabinGroup = new THREE.Group();
    cabinGroup.position.set(0.2, 1.75, 0.15);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#6b4c38', roughness: 0.88 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#d8e6f2', roughness: 0.72 });
    this.cabinWindowMat = new THREE.MeshStandardMaterial({
      color: '#ffdca8',
      emissive: this.currentPreset.accentEmissive,
      emissiveIntensity: 2.3,
      roughness: 0.3,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 0.82), wallMat);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.64, 4), roofMat);
    roof.position.y = 0.64;
    roof.rotation.y = Math.PI * 0.25;

    const windowFront = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.28), this.cabinWindowMat);
    windowFront.position.set(0, 0.02, 0.415);

    const windowSide = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.26), this.cabinWindowMat);
    windowSide.position.set(0.48, 0.02, 0);
    windowSide.rotation.y = Math.PI * 0.5;

    cabinGroup.add(body, roof, windowFront, windowSide);
    this.islandGroup.add(cabinGroup);

    // 3. InstancedMesh 风格化松树林（1 个 DrawCall 铺满森林层次）
    const treeCount = 16;
    const treeGeo = new THREE.ConeGeometry(0.34, 1.15, 6);
    const treeMat = new THREE.MeshStandardMaterial({
      color: '#2e594f',
      roughness: 0.82,
      flatShading: true,
    });
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + rand() * 0.35;
      const dist = 1.45 + rand() * 1.5;
      const scale = 0.7 + rand() * 0.75;
      dummy.position.set(Math.cos(ang) * dist, 1.35 + scale * 0.35, Math.sin(ang) * dist);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.updateMatrix();
      trees.setMatrixAt(i, dummy.matrix);
    }
    trees.instanceMatrix.needsUpdate = true;
    this.islandGroup.add(trees);

    // 4. InstancedMesh 发光浮空晶体（触发 Bloom 霓虹高光）
    const crystalCount = 5;
    const crystalGeo = new THREE.OctahedronGeometry(0.2, 0);
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: this.currentPreset.accentEmissive,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    });
    const crystals = new THREE.InstancedMesh(crystalGeo, this.crystalMat, crystalCount);
    for (let i = 0; i < crystalCount; i++) {
      const ang = (i / crystalCount) * Math.PI * 2 + 0.4;
      const dist = 2.6 + rand() * 0.9;
      dummy.position.set(Math.cos(ang) * dist, 1.3 + rand() * 0.8, Math.sin(ang) * dist);
      dummy.scale.setScalar(0.8 + rand() * 0.6);
      dummy.rotation.set(rand(), rand(), rand());
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
    }
    crystals.instanceMatrix.needsUpdate = true;
    this.islandGroup.add(crystals);
  }

  public dispose(): void {
    disposeObject3D(this.scene);
  }
}

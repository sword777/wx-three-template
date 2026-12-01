import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GAME_CONFIG, type QualityTier } from '../config/gameConfig';
import type { PlatformBridge, ViewportSize } from '../platform/types';

export interface GraphicsStats {
  drawCalls: number;
  triangles: number;
  isWebGL2: boolean;
  bloomActive: boolean;
  pixelRatio: number;
}

function acquireWebGLContext(canvas: HTMLCanvasElement): {
  context: WebGLRenderingContext | WebGL2RenderingContext;
  isWebGL2: boolean;
} {
  const attrs: WebGLContextAttributes = {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
  };

  let gl: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  let isWebGL2 = false;

  try {
    gl = canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null;
    if (gl) {
      isWebGL2 = true;
    }
  } catch {
    gl = null;
  }

  if (!gl) {
    gl =
      (canvas.getContext('webgl', attrs) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl', attrs) as WebGLRenderingContext | null);
  }

  if (!gl) {
    throw new Error('WebGL context initialization failed on current device.');
  }

  // 部分微信运行时缺失全局 WebGL2RenderingContext 构造器，会导致 Three.js instanceof 判断失效
  const globalObj = globalThis as unknown as Record<string, unknown>;
  if (isWebGL2 && typeof globalObj.WebGL2RenderingContext === 'undefined' && gl.constructor) {
    globalObj.WebGL2RenderingContext = gl.constructor;
  }
  if (!isWebGL2 && typeof globalObj.WebGLRenderingContext === 'undefined' && gl.constructor) {
    globalObj.WebGLRenderingContext = gl.constructor;
  }

  return { context: gl, isWebGL2 };
}

export class GraphicsEngine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isWebGL2: boolean;

  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;

  private quality: QualityTier = GAME_CONFIG.quality;
  private bloomEnabled = GAME_CONFIG.enableBloom;
  private currentSize: ViewportSize;

  constructor(private readonly platform: PlatformBridge) {
    const canvas = platform.getMainCanvas();
    this.currentSize = platform.getViewportSize();

    const { context, isWebGL2 } = acquireWebGLContext(canvas);
    this.isWebGL2 = isWebGL2;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: true,
      powerPreference: 'high-performance',
    });

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false; // 默认关闭高耗实时阴影，优先程序化光影

    this.applyViewport(this.currentSize);
  }

  public attachPostProcessing(scene: THREE.Scene, camera: THREE.Camera): void {
    this.disposePostProcessing();

    // 仅在 WebGL2 且非 performance 档位启用泛光，规避低端机 WebGL1 FBO 黑屏或掉帧
    if (!this.isWebGL2 || !this.bloomEnabled || this.quality === 'performance') {
      return;
    }

    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.getEffectivePixelRatio(this.currentSize.dpr));

    const renderPass = new RenderPass(scene, camera);
    const halfWidth = Math.max(1, Math.floor(this.currentSize.width * 0.5));
    const halfHeight = Math.max(1, Math.floor(this.currentSize.height * 0.5));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(halfWidth, halfHeight),
      0.45,
      0.35,
      0.78
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    this.composer = composer;
    this.renderPass = renderPass;
    this.bloomPass = bloomPass;
    this.outputPass = outputPass;

    this.applyViewport(this.currentSize);
  }

  public setBloomParams(strength: number, threshold: number, exposure: number): void {
    this.renderer.toneMappingExposure = exposure;
    if (this.bloomPass) {
      this.bloomPass.strength = strength;
      this.bloomPass.threshold = threshold;
    }
  }

  public setQuality(tier: QualityTier, scene: THREE.Scene, camera: THREE.Camera): void {
    this.quality = tier;
    this.applyViewport(this.currentSize);
    this.attachPostProcessing(scene, camera);
  }

  public getQuality(): QualityTier {
    return this.quality;
  }

  public warmup(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.compile(scene, camera);
  }

  public resize(size: ViewportSize): void {
    this.currentSize = size;
    this.applyViewport(size);
  }

  public render(
    scene: THREE.Scene,
    camera: THREE.Camera,
    overlay?: { scene: THREE.Scene; camera: THREE.Camera }
  ): void {
    if (this.composer && this.renderPass) {
      this.renderPass.scene = scene;
      this.renderPass.camera = camera;
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }

    if (overlay) {
      const prevAutoClear = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(overlay.scene, overlay.camera);
      this.renderer.autoClear = prevAutoClear;
    }
  }

  public getStats(): GraphicsStats {
    const info = this.renderer.info;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      isWebGL2: this.isWebGL2,
      bloomActive: this.composer !== null,
      pixelRatio: this.renderer.getPixelRatio(),
    };
  }

  private getEffectivePixelRatio(deviceDpr: number): number {
    const tierCap =
      this.quality === 'high' ? 2.0 : this.quality === 'balanced' ? 1.5 : 1.0;
    return Math.min(deviceDpr, GAME_CONFIG.maxPixelRatio, tierCap);
  }

  private applyViewport(size: ViewportSize): void {
    const pixelRatio = this.getEffectivePixelRatio(size.dpr);
    // 微信小游戏 canvas 没有 DOM style 缩放，需显式传 updateStyle=false（Three.js 仅在 Web 设 style）
    const updateStyle = this.platform.kind === 'web';
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(size.width, size.height, updateStyle);

    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(size.width, size.height);
      if (this.bloomPass) {
        // 强制维持半分辨率泛光缓冲，保护移动端像素填充率
        this.bloomPass.setSize(
          Math.max(1, Math.floor(size.width * 0.5)),
          Math.max(1, Math.floor(size.height * 0.5))
        );
      }
    }
  }

  private disposePostProcessing(): void {
    this.bloomPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.outputPass = null;
  }

  public dispose(): void {
    this.disposePostProcessing();
    this.renderer.dispose();
  }
}

/**
 * 递归释放场景对象持有的 GPU 几何体、材质与纹理资源，防止微信端 OOM。
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach(disposeMaterial);
    } else if (mat) {
      disposeMaterial(mat);
    }
  });
}

function disposeMaterial(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (const value of Object.values(matRecord)) {
    if (value && typeof value === 'object' && 'isTexture' in value) {
      (value as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

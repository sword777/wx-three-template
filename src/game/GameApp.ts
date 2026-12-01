import { ProceduralAudio } from '../audio/ProceduralAudio';
import { GAME_CONFIG, type QualityTier } from '../config/gameConfig';
import { ATMOSPHERE_ORDER } from '../graphics/AtmospherePresets';
import { GraphicsEngine } from '../graphics/GraphicsEngine';
import type { PlatformBridge, Unsubscribe } from '../platform/types';
import { CanvasHud, type HudActionId } from '../ui/CanvasHud';
import { DemoScene } from './DemoScene';
import { OrbitCameraRig } from './OrbitCameraRig';

const STORAGE_KEY_AURORA = 'wx_three_tpl_aurora_unlocked';

export class GameApp {
  private readonly graphics: GraphicsEngine;
  private readonly audio: ProceduralAudio;
  private readonly demo: DemoScene;
  private readonly cameraRig: OrbitCameraRig;
  private readonly hud: CanvasHud;
  private readonly unsubscribes: Unsubscribe[] = [];

  private atmosphereIdx = Math.max(0, ATMOSPHERE_ORDER.indexOf(GAME_CONFIG.defaultAtmosphere));
  private rafId: number | null = null;
  private running = false;
  private paused = false;

  private lastTimeMs = 0;
  private elapsedSec = 0;
  private fpsAccumSec = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private adRequestInFlight = false;

  constructor(private readonly platform: PlatformBridge) {
    this.graphics = new GraphicsEngine(platform);
    this.audio = new ProceduralAudio(platform);
    this.cameraRig = new OrbitCameraRig();
    this.demo = new DemoScene(platform, ATMOSPHERE_ORDER[this.atmosphereIdx]);

    const savedAurora = platform.getStorage<boolean>(STORAGE_KEY_AURORA, false);
    if (savedAurora) {
      this.demo.unlockAurora();
    }

    this.graphics.attachPostProcessing(this.demo.scene, this.demo.camera);
    const preset = this.demo.getAtmosphere();
    this.graphics.setBloomParams(preset.bloomStrength, preset.bloomThreshold, preset.exposure);
    this.graphics.warmup(this.demo.scene, this.demo.camera);

    const stats = this.graphics.getStats();
    this.hud = new CanvasHud(platform, {
      atmosphereLabel: preset.label,
      quality: this.graphics.getQuality(),
      ambientOn: this.audio.isAmbientPlaying(),
      fps: this.currentFps,
      drawCalls: stats.drawCalls,
      isWebGL2: stats.isWebGL2,
      auroraUnlocked: this.demo.isAuroraUnlocked(),
    });

    this.bindPlatformEvents();
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = this.platform.now();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (!this.running || this.paused) return;
    this.rafId = this.platform.requestFrame(this.tick);
  }

  private readonly tick = (nowMs: number): void => {
    if (!this.running || this.paused) return;

    const rawDt = (nowMs - this.lastTimeMs) * 0.001;
    this.lastTimeMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedSec += dt;

    this.cameraRig.update(dt, this.demo.camera);
    this.demo.update(dt, this.elapsedSec);

    this.fpsFrames += 1;
    this.fpsAccumSec += dt;
    if (this.fpsAccumSec >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccumSec);
      this.fpsFrames = 0;
      this.fpsAccumSec = 0;
      const stats = this.graphics.getStats();
      this.hud.updateState({
        fps: this.currentFps,
        drawCalls: stats.drawCalls,
      });
    }

    this.hud.flushIfDirty();
    this.graphics.render(this.demo.scene, this.demo.camera, {
      scene: this.hud.scene,
      camera: this.hud.camera,
    });

    this.scheduleNextFrame();
  };

  private handleHudAction(action: HudActionId): void {
    this.audio.playClick();
    this.platform.vibrate('light');

    switch (action) {
      case 'next_atmosphere': {
        this.atmosphereIdx = (this.atmosphereIdx + 1) % ATMOSPHERE_ORDER.length;
        const preset = this.demo.applyAtmosphere(ATMOSPHERE_ORDER[this.atmosphereIdx]);
        this.graphics.setBloomParams(preset.bloomStrength, preset.bloomThreshold, preset.exposure);
        this.hud.updateState({ atmosphereLabel: preset.label });
        break;
      }
      case 'reseed_island': {
        this.demo.reseedIsland();
        this.graphics.warmup(this.demo.scene, this.demo.camera);
        this.platform.showToast('已重新程序化生成微缩孤岛');
        break;
      }
      case 'toggle_quality': {
        const order: QualityTier[] = ['balanced', 'high', 'performance'];
        const nextTier = order[(order.indexOf(this.graphics.getQuality()) + 1) % order.length];
        this.graphics.setQuality(nextTier, this.demo.scene, this.demo.camera);
        const preset = this.demo.getAtmosphere();
        this.graphics.setBloomParams(preset.bloomStrength, preset.bloomThreshold, preset.exposure);
        this.hud.updateState({ quality: nextTier });
        break;
      }
      case 'toggle_audio': {
        const ambientOn = this.audio.toggleAmbient();
        this.hud.updateState({ ambientOn });
        break;
      }
      case 'watch_ad': {
        if (this.demo.isAuroraUnlocked()) {
          this.platform.shareAppMessage({ title: `我在《${GAME_CONFIG.title}》点亮了极光！` });
          return;
        }
        void this.handleUnlockAuroraViaAd();
        break;
      }
    }
  }

  private async handleUnlockAuroraViaAd(): Promise<void> {
    if (this.adRequestInFlight) return;
    this.adRequestInFlight = true;
    try {
      const result = await this.platform.showRewardedAd();
      if (result.rewarded) {
        this.demo.unlockAurora();
        this.platform.setStorage(STORAGE_KEY_AURORA, true);
        this.audio.playRewardFanfare();
        this.hud.updateState({ auroraUnlocked: true });
        this.platform.showToast('极光特效已解锁');
      } else if (result.reason === 'cancelled') {
        this.platform.showToast('完整观看广告即可解锁极光');
      }
    } finally {
      this.adRequestInFlight = false;
    }
  }

  private bindPlatformEvents(): void {
    let pointerConsumedByHud = false;

    this.unsubscribes.push(
      this.platform.onResize((size) => {
        this.graphics.resize(size);
        this.demo.resize(size.width, size.height);
        this.hud.resize(size);
      }),
      this.platform.onPointerDown((e) => {
        this.audio.unlock();
        const hitAction = this.hud.hitTest(e.x, e.y);
        if (hitAction) {
          pointerConsumedByHud = true;
          this.handleHudAction(hitAction);
          return;
        }
        pointerConsumedByHud = false;
        this.cameraRig.handlePointerDown(e);
      }),
      this.platform.onPointerMove((e) => {
        if (pointerConsumedByHud) return;
        this.cameraRig.handlePointerMove(e);
      }),
      this.platform.onPointerUp((e) => {
        if (pointerConsumedByHud) {
          pointerConsumedByHud = false;
          return;
        }
        const isTap = this.cameraRig.handlePointerUp(e);
        if (isTap && this.demo.triggerWaterRipple(e.x, e.y, this.elapsedSec)) {
          this.audio.playWaterDrop();
          this.platform.vibrate('light');
        }
      }),
      this.platform.onWheel((e) => {
        this.cameraRig.handleWheel(e.deltaY);
      }),
      this.platform.onHide(() => {
        this.paused = true;
        if (this.rafId !== null) {
          this.platform.cancelFrame(this.rafId);
          this.rafId = null;
        }
        this.audio.setMuted(true);
      }),
      this.platform.onShow(() => {
        if (!this.paused) return;
        this.paused = false;
        this.audio.setMuted(false);
        this.lastTimeMs = this.platform.now();
        this.scheduleNextFrame();
      })
    );
  }

  public dispose(): void {
    this.running = false;
    if (this.rafId !== null) {
      this.platform.cancelFrame(this.rafId);
      this.rafId = null;
    }
    for (const unsub of this.unsubscribes) {
      unsub();
    }
    this.hud.dispose();
    this.demo.dispose();
    this.audio.dispose();
    this.graphics.dispose();
    this.platform.dispose();
  }
}

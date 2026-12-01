export interface ViewportSize {
  width: number;
  height: number;
  dpr: number;
}

export interface SafeAreaInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PointerEventData {
  id: number;
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
  pointerCount: number;
}

export interface WheelEventData {
  deltaY: number;
}

export interface Offscreen2DSurface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  resize(width: number, height: number): void;
}

export interface RewardedAdResult {
  rewarded: boolean;
  reason: 'completed' | 'cancelled' | 'unavailable' | 'error';
}

export type Unsubscribe = () => void;

/**
 * 浏览器与微信小游戏统一平台桥接层。
 * 业务、图形、音频与 UI 模块严禁直接访问 window / document / wx，必须通过此接口交互。
 */
export interface PlatformBridge {
  readonly kind: 'web' | 'wechat';

  getMainCanvas(): HTMLCanvasElement;
  getViewportSize(): ViewportSize;
  getSafeArea(): SafeAreaInsets;

  createOffscreen2DCanvas(width: number, height: number): Offscreen2DSurface;
  createAudioContext(): AudioContext | null;

  requestFrame(callback: (timeMs: number) => void): number;
  cancelFrame(frameId: number): void;
  now(): number;

  onResize(callback: (size: ViewportSize) => void): Unsubscribe;
  onPointerDown(callback: (event: PointerEventData) => void): Unsubscribe;
  onPointerMove(callback: (event: PointerEventData) => void): Unsubscribe;
  onPointerUp(callback: (event: PointerEventData) => void): Unsubscribe;
  onWheel(callback: (event: WheelEventData) => void): Unsubscribe;
  onShow(callback: () => void): Unsubscribe;
  onHide(callback: () => void): Unsubscribe;

  vibrate(style?: 'light' | 'medium' | 'heavy'): void;
  showToast(title: string): void;
  showRewardedAd(placementId?: string): Promise<RewardedAdResult>;
  shareAppMessage(options?: { title?: string; query?: string }): void;

  getStorage<T>(key: string, fallback: T): T;
  setStorage<T>(key: string, value: T): void;

  dispose(): void;
}

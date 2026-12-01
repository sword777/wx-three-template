import * as THREE from 'three';
import type { PointerEventData } from '../platform/types';

/**
 * 跨端球面阻尼轨道相机控制器。
 * 直接消费 PlatformBridge 标准化指针事件，避免 Three.js OrbitControls 对浏览器 DOM/PointerCapture 的强依赖。
 */
export class OrbitCameraRig {
  public readonly target = new THREE.Vector3(0, 0.85, 0);

  private yaw = 0.65;
  private pitch = 0.42;
  private distance = 13.5;

  private targetYaw = 0.65;
  private targetPitch = 0.42;
  private targetDistance = 13.5;

  private readonly minPitch = 0.14;
  private readonly maxPitch = 1.28;
  private readonly minDistance = 6.5;
  private readonly maxDistance = 24;

  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private prevPinchDist: number | null = null;
  private dragMoved = false;

  public handlePointerDown(e: PointerEventData): void {
    this.activePointers.set(e.id, { x: e.x, y: e.y });
    if (this.activePointers.size === 1) {
      this.dragMoved = false;
      this.prevPinchDist = null;
    } else if (this.activePointers.size === 2) {
      this.prevPinchDist = this.measurePinchDistance();
      this.dragMoved = true;
    }
  }

  public handlePointerMove(e: PointerEventData): void {
    if (!this.activePointers.has(e.id)) return;
    this.activePointers.set(e.id, { x: e.x, y: e.y });

    if (this.activePointers.size >= 2) {
      const dist = this.measurePinchDistance();
      if (this.prevPinchDist !== null && dist > 0) {
        const delta = this.prevPinchDist - dist;
        this.targetDistance = THREE.MathUtils.clamp(
          this.targetDistance + delta * 0.035,
          this.minDistance,
          this.maxDistance
        );
      }
      this.prevPinchDist = dist;
      this.dragMoved = true;
      return;
    }

    if (Math.abs(e.deltaX) > 1.2 || Math.abs(e.deltaY) > 1.2) {
      this.dragMoved = true;
    }
    this.targetYaw -= e.deltaX * 0.0075;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch + e.deltaY * 0.006,
      this.minPitch,
      this.maxPitch
    );
  }

  /** 返回 true 表示本次是“轻点”而非拖拽（可用于触发水面波纹等点击交互） */
  public handlePointerUp(e: PointerEventData): boolean {
    const wasSingleTap = this.activePointers.size === 1 && !this.dragMoved;
    this.activePointers.delete(e.id);
    if (this.activePointers.size < 2) {
      this.prevPinchDist = null;
    }
    return wasSingleTap;
  }

  public handleWheel(deltaY: number): void {
    this.targetDistance = THREE.MathUtils.clamp(
      this.targetDistance + deltaY * 0.008,
      this.minDistance,
      this.maxDistance
    );
  }

  public update(dt: number, camera: THREE.PerspectiveCamera, autoRotateSpeed = 0.06): void {
    if (this.activePointers.size === 0) {
      this.targetYaw += autoRotateSpeed * dt;
    }

    const blend = 1 - Math.exp(-10 * dt);
    this.yaw += (this.targetYaw - this.yaw) * blend;
    this.pitch += (this.targetPitch - this.pitch) * blend;
    this.distance += (this.targetDistance - this.distance) * blend;

    const cosPitch = Math.cos(this.pitch);
    camera.position.set(
      this.target.x + this.distance * cosPitch * Math.sin(this.yaw),
      this.target.y + this.distance * Math.sin(this.pitch),
      this.target.z + this.distance * cosPitch * Math.cos(this.yaw)
    );
    camera.lookAt(this.target);
  }

  private measurePinchDistance(): number {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return 0;
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return Math.hypot(dx, dy);
  }
}

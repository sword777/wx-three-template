import type { PlatformBridge } from '../platform/types';

/**
 * 零外部 MP3 依赖的 WebAudio 程序化音效与环境白噪音合成器。
 * 兼容浏览器 AudioContext 与微信小游戏 wx.createWebAudioContext()。
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientEnabled = false;
  private activeVoices = 0;
  private readonly maxVoices = 8;

  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;

  constructor(private readonly platform: PlatformBridge) {}

  public unlock(): void {
    if (!this.ctx) {
      this.ctx = this.platform.createAudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(
        muted || !this.ambientEnabled ? 0 : 0.08,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public isAmbientPlaying(): boolean {
    return this.ambientEnabled;
  }

  public toggleAmbient(): boolean {
    this.unlock();
    this.ambientEnabled = !this.ambientEnabled;
    if (this.ambientEnabled) {
      this.startAmbientLoop();
    } else if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
    return this.ambientEnabled;
  }

  public playClick(): void {
    this.playTone({ freqStart: 660, freqEnd: 880, duration: 0.08, gain: 0.1, type: 'sine' });
  }

  public playWaterDrop(): void {
    this.playTone({ freqStart: 420, freqEnd: 790, duration: 0.14, gain: 0.12, type: 'triangle' });
  }

  public playRewardFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone({
          freqStart: freq,
          freqEnd: freq * 1.01,
          duration: 0.22,
          gain: 0.1,
          type: 'sine',
        });
      }, idx * 75);
    });
  }

  private playTone(opts: {
    freqStart: number;
    freqEnd: number;
    duration: number;
    gain: number;
    type: OscillatorType;
  }): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || this.activeVoices >= this.maxVoices) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + opts.duration);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(opts.gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    this.activeVoices += 1;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      osc.disconnect();
      amp.disconnect();
    };

    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  }

  private startAmbientLoop(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    if (!this.ambientSource) {
      // 生成 2 秒柔化海浪/风声循环缓存，运行时零 JS 计算开销
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 2);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);

      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.03 * white) / 1.03;
        // 首尾淡入淡出避免循环接缝爆音
        const edge = Math.min(1, i / 1200, (length - i) / 1200);
        data[i] = lastOut * 2.4 * edge;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;

      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.08;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);

      this.ambientSource = source;
      this.ambientGain = gain;
      return;
    }

    if (this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(this.muted ? 0 : 0.08, ctx.currentTime, 0.12);
    }
  }

  public dispose(): void {
    try {
      this.ambientSource?.stop();
    } catch {
      // 忽略重复 stop 异常
    }
    this.ambientSource?.disconnect();
    this.ambientGain?.disconnect();
    this.ambientSource = null;
    this.ambientGain = null;
    void this.ctx?.close?.().catch(() => {});
    this.ctx = null;
  }
}

export type QualityTier = 'high' | 'balanced' | 'performance';

export type AtmospherePresetId = 'sunset_cove' | 'hemu_snow' | 'cyber_neon';

export interface GameConfig {
  /** 应用名称（用于分享卡片标题与 HUD 展示） */
  title: string;
  /** 渲染质量档位：performance 跳过全屏后处理，balanced 开启半分辨率泛光，high 提高像素比上限 */
  quality: QualityTier;
  /** 设备像素比上限（防止 iPhone DPR=3 导致移动 GPU 过热掉帧） */
  maxPixelRatio: number;
  /** 默认氛围预设 */
  defaultAtmosphere: AtmospherePresetId;
  /** 是否开启全屏泛光后处理（受 quality 影响） */
  enableBloom: boolean;
  /** 微信激励视频广告位 ID（在微信公众平台申请后替换） */
  rewardedAdUnitId: string;
  /** 微信分享默认文案 */
  shareTitle: string;
}

export const GAME_CONFIG: GameConfig = {
  title: 'Isle & Shader',
  quality: 'balanced',
  maxPixelRatio: 1.75,
  defaultAtmosphere: 'hemu_snow',
  enableBloom: true,
  rewardedAdUnitId: '',
  shareTitle: '纯代码生成的 3D 微缩秘境，点开即玩',
};

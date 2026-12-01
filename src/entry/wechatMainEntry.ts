import { GameApp } from '../game/GameApp';
import { WechatPlatform } from '../platform/wechatPlatform';

const platform = new WechatPlatform();
const app = new GameApp(platform);
app.start();

import * as THREE from 'three';

export interface WaterUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uDeepColor: THREE.IUniform<THREE.Color>;
  uShallowColor: THREE.IUniform<THREE.Color>;
  uFoamColor: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogDensity: THREE.IUniform<number>;
  uIslandRadius: THREE.IUniform<number>;
  uRipple: THREE.IUniform<THREE.Vector4>; // x, z, startTime, strength
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;

  varying vec3 vWorldPos;
  varying float vWaveHeight;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float wave = sin(worldPos.x * 0.55 + uTime * 1.4) * 0.045
               + cos(worldPos.z * 0.65 - uTime * 1.1) * 0.04;
    worldPos.y += wave;
    vWorldPos = worldPos.xyz;
    vWaveHeight = wave;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uIslandRadius;
  uniform vec4 uRipple;

  varying vec3 vWorldPos;
  varying float vWaveHeight;

  // 移动端友好：三组正弦波叠加求解析法线，避免多次纹理采样
  vec3 computeWaveNormal(vec2 p, float t) {
    float dx = cos(p.x * 1.4 + t * 1.8) * 0.08
             + cos((p.x + p.y) * 2.1 - t * 1.3) * 0.05;
    float dz = -sin(p.y * 1.7 - t * 1.5) * 0.08
             + cos((p.x - p.y) * 2.4 + t * 1.6) * 0.05;
    return normalize(vec3(-dx, 1.0, -dz));
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float distCenter = length(xz);
    vec3 normal = computeWaveNormal(xz, uTime);

    // 交互点击涟漪
    float rippleAge = uTime - uRipple.z;
    float rippleMask = 0.0;
    if (uRipple.w > 0.01 && rippleAge >= 0.0 && rippleAge < 2.2) {
      float rDist = length(xz - uRipple.xy);
      float ringRadius = rippleAge * 3.8;
      float ring = exp(-abs(rDist - ringRadius) * 2.6);
      float fade = (1.0 - rippleAge / 2.2) * uRipple.w;
      rippleMask = ring * fade * sin((rDist - ringRadius) * 8.0);
      normal = normalize(normal + vec3(rippleMask * 0.35, 0.0, rippleMask * 0.35));
    }

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.2);

    // 岛屿周边浅水渐变
    float shoreFactor = 1.0 - smoothstep(uIslandRadius * 0.72, uIslandRadius + 7.5, distCenter);
    vec3 waterCol = mix(uDeepColor, uShallowColor, shoreFactor);

    // 天空反射与太阳高光
    waterCol = mix(waterCol, uFoamColor * 0.45 + uShallowColor * 0.55, fresnel * 0.68);
    vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 72.0);
    waterCol += uSunColor * spec * 1.15;

    // 岸边动态泡沫线 + 交互涟漪高光
    float shoreRing = smoothstep(0.65, 1.0, sin(distCenter * 3.2 - uTime * 2.2)) * shoreFactor * 0.45;
    float crestFoam = smoothstep(0.055, 0.085, vWaveHeight) * 0.25;
    waterCol = mix(waterCol, uFoamColor, clamp(shoreRing + crestFoam + max(rippleMask, 0.0) * 0.5, 0.0, 0.85));

    // 与 Three.js FogExp2 对齐的指数雾
    float viewDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * viewDist * viewDist);
    waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(waterCol, 0.96);
  }
`;

export function createWaterMaterial(islandRadius = 4.2): {
  material: THREE.ShaderMaterial;
  uniforms: WaterUniforms;
} {
  const uniforms: WaterUniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color('#091b2e') },
    uShallowColor: { value: new THREE.Color('#1f536e') },
    uFoamColor: { value: new THREE.Color('#c8ecff') },
    uSunColor: { value: new THREE.Color('#a8d5ff') },
    uSunDir: { value: new THREE.Vector3(-0.45, 0.55, -0.7).normalize() },
    uFogColor: { value: new THREE.Color('#1e3550') },
    uFogDensity: { value: 0.022 },
    uIslandRadius: { value: islandRadius },
    uRipple: { value: new THREE.Vector4(0, 0, -10, 0) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
  });

  return { material, uniforms };
}

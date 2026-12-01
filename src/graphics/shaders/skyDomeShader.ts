import * as THREE from 'three';

export interface SkyDomeUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTopColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uTime: THREE.IUniform<number>;
  uStarStrength: THREE.IUniform<number>;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uStarStrength;

  varying vec3 vWorldDir;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // 柔和地平线过渡
    float horizonMix = pow(1.0 - h, 2.2);
    vec3 col = mix(uTopColor, uHorizonColor, horizonMix);

    // 太阳 / 月晕散射
    float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunCos, 10.0) * 0.42;
    float disc = smoothstep(0.996, 0.9992, sunCos) * 1.4;
    col += uSunColor * (halo + disc);

    // 低算力伪星空闪烁（仅夜晚/雪夜预设显现）
    if (uStarStrength > 0.01 && dir.y > 0.08) {
      vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 90.0);
      float n = hash12(starUv);
      if (n > 0.986) {
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + n * 40.0);
        col += vec3(0.85, 0.92, 1.0) * twinkle * uStarStrength * smoothstep(0.08, 0.45, dir.y);
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkyDomeMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: SkyDomeUniforms;
} {
  const uniforms: SkyDomeUniforms = {
    uTopColor: { value: new THREE.Color('#081224') },
    uHorizonColor: { value: new THREE.Color('#2a4668') },
    uSunColor: { value: new THREE.Color('#a8d5ff') },
    uSunDir: { value: new THREE.Vector3(-0.45, 0.55, -0.7).normalize() },
    uTime: { value: 0 },
    uStarStrength: { value: 0.7 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
  });

  return { material, uniforms };
}

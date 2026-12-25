import * as THREE from 'three';

/**
 * Post-processing Chromatic Aberration + Scanline + Time-Warp Glitch Shader
 * Drives the quantum time-loop rewind and alarm glitch transitions.
 */
export const QuantumRewindShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uIntensity: { value: 0.0 },
    uTime: { value: 0.0 },
    uMode: { value: 0.0 }, // 0 = quantum cyan/violet rewind, 1 = crimson alarm glitch
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uIntensity;
    uniform float uTime;
    uniform float uMode;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      if (uIntensity <= 0.001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float dist = length(centered);

      // Subtle time-warp barrel pinch + expanding quantum shockwave ring
      float rippleRadius = (1.0 - uIntensity) * 0.85;
      float rippleRing = exp(-pow((dist - rippleRadius) * 14.0, 2.0)) * uIntensity;
      float warp = 1.0 - uIntensity * 0.12 * (1.0 - dist * 1.4) - rippleRing * 0.045;
      uv = 0.5 + centered * warp;

      // Quantized horizontal glitch slice displacement
      float band = floor(uv.y * 32.0);
      float tick = floor(uTime * 38.0);
      float sliceRnd = hash12(vec2(band, tick));
      float sliceMask = step(0.76 - uIntensity * 0.22, sliceRnd);
      float sliceShift = (sliceRnd - 0.5) * 0.075 * uIntensity * sliceMask;

      // High-frequency horizontal jitter wave
      float waveJitter = sin(uv.y * 105.0 + uTime * 52.0) * 0.003 * uIntensity;
      vec2 glitchUv = vec2(clamp(uv.x + sliceShift + waveJitter, 0.001, 0.999), clamp(uv.y, 0.001, 0.999));

      // Chromatic aberration (radial + horizontal RGB split)
      vec2 dir = normalize(centered + vec2(0.0001));
      float caMag = (0.010 + dist * 0.026 + rippleRing * 0.018) * uIntensity;
      vec2 rOffset = dir * caMag + vec2(0.010 * uIntensity, 0.0);
      vec2 bOffset = -dir * caMag - vec2(0.010 * uIntensity, 0.0);

      float r = texture2D(tDiffuse, clamp(glitchUv + rOffset, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, glitchUv).g;
      float b = texture2D(tDiffuse, clamp(glitchUv + bOffset, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      // Crisp holographic CRT scanlines
      float scanline = 0.90 + 0.10 * sin(vUv.y * 460.0 - uTime * 34.0);
      col *= mix(1.0, scanline, uIntensity * 0.72);

      // Quantum rewind tint (cyan/violet) vs alarm glitch tint (crimson)
      vec3 rewindTint = mix(vec3(0.14, 0.88, 0.98), vec3(0.62, 0.36, 1.0), clamp(dist * 1.6, 0.0, 1.0));
      vec3 alarmTint = vec3(1.0, 0.14, 0.28);
      vec3 tint = mix(rewindTint, alarmTint, uMode);

      // Edge vignette + subtle glitch band flash + shockwave ring glow (keeps 3D shockwave crystal clear)
      float edgeGlow = smoothstep(0.34, 0.88, dist) * uIntensity;
      col = mix(col, col * 0.78 + tint * 0.36, edgeGlow * 0.52);
      col += tint * (sliceMask * uIntensity * 0.14 + rippleRing * 0.24);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Volumetric-style additive spotlight cone shader with smooth Fresnel edge softening
 * and axial distance falloff (used for diamond spotlight and security camera overhead beams).
 */
export function createVolumetricConeMaterial(
  colorHex: number,
  opacity = 0.18
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        // Soft edge falloff so cone silhouettes look atmospheric rather than hard-edged
        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float edgeSoft = pow(ndotv, 1.45);
        // Axial fade from bright apex (vUv.y = 1) to soft floor base (vUv.y = 0)
        float axial = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.68, vUv.y * 0.96);
        // Subtle fluted volumetric dust shafts drifting through the beam
        float shafts = 0.78 + 0.14 * sin(vUv.x * 37.699 + uTime * 0.45) + 0.08 * sin(vUv.x * 75.398 - uTime * 0.32 + vUv.y * 4.0);
        float dustShimmer = 0.90 + 0.10 * sin(vUv.y * 28.0 - uTime * 2.8);
        float alpha = edgeSoft * axial * shafts * dustShimmer * uOpacity;
        gl_FragColor = vec4(uColor * (0.95 + edgeSoft * 0.38), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Volumetric-style floor vision fan shader with radial distance falloff and subtle radar pulse
 * (used for guard vision cones and camera ground sweep projections).
 */
export function createVisionFanMaterial(
  colorHex: number,
  maxRange: number,
  opacity = 0.34
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOrigin: { value: new THREE.Vector2(0, 0) },
      uMaxRange: { value: maxRange },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec2 uOrigin;
      uniform float uMaxRange;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        float dist = length(vWorldPos.xz - uOrigin);
        float normDist = clamp(dist / max(0.01, uMaxRange), 0.0, 1.0);
        float radialFade = pow(1.0 - normDist, 0.65);
        // Traveling sonar sweep ring inside the cone
        float sweepWave = fract(normDist * 1.4 - uTime * 0.55);
        float pulse = smoothstep(0.0, 0.12, sweepWave) * smoothstep(0.32, 0.12, sweepWave);
        // Subtle blueprint grid resonance
        float grid = 0.92 + 0.08 * sin(dist * 9.0);
        float alpha = (radialFade * 0.85 + pulse * 0.35) * grid * uOpacity;
        vec3 col = uColor * (0.95 + pulse * 0.55 + (1.0 - normDist) * 0.35);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Generates a soft circular radial glow texture for dust motes, diamond shimmer, and ghost trails.
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(220, 248, 255, 0.82)');
  grad.addColorStop(0.62, 'rgba(120, 220, 255, 0.25)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Animated wireframe/hologram decoy shader with crisp horizontal scanlines,
 * Fresnel rim luminescence, subtle glitch jitter, and phase-in / fizzle-out dissolve.
 */
export function createHoloDecoyMaterial(
  colorHex: number,
  uTime: { value: number },
  uPhase: { value: number },
  uFlicker: { value: number }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime,
      uPhase,
      uFlicker,
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlicker;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        // Subtle holographic scanline glitch jitter
        float glitchWave = sin(pos.y * 28.0 + uTime * 32.0);
        float glitchMask = step(0.86 - uFlicker * 0.35, fract(sin(floor(uTime * 18.0) * 12.9898 + pos.y * 7.0) * 43758.5453));
        pos.x += glitchWave * glitchMask * (0.025 + uFlicker * 0.055);
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uPhase;
      uniform float uFlicker;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        float normY = clamp(vWorldPos.y / 2.05, 0.0, 1.0);
        if (normY > uPhase + 0.05) discard;
        float phaseEdge = smoothstep(uPhase + 0.05, uPhase - 0.12, normY);
        float scanHead = exp(-pow((normY - uPhase) * 20.0, 2.0)) * step(uPhase, 0.97);

        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 1.65);

        // Crisp scrolling scanlines + traveling bright sweep band
        float scan = 0.62 + 0.38 * sin(vWorldPos.y * 54.0 - uTime * 14.0);
        float sweepY = fract(uTime * 0.55);
        float sweepBand = exp(-pow((normY - sweepY) * 14.0, 2.0)) * 0.65;

        // Expiring flicker stutter
        float flickerMul = 1.0 - uFlicker * 0.55 * step(0.45, fract(sin(floor(uTime * 28.0) * 78.233) * 43758.5453));

        float alpha = clamp(0.18 + fresnel * 0.78 + sweepBand * 0.35, 0.12, 0.95) * scan * phaseEdge * flickerMul;
        vec3 holoAccent = mix(uColor, vec3(0.75, 0.96, 1.0), fresnel * 0.55 + sweepBand * 0.45);
        vec3 col = holoAccent * (1.1 + fresnel * 1.15) + vec3(0.95, 1.0, 1.0) * (scanHead * 1.8 + sweepBand * 0.6);
        gl_FragColor = vec4(col, clamp(alpha + scanHead * 0.85, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Brief expanding holographic distortion flare shell rendered around hologram decoy
 * spawn points: Fresnel rim glow + high-frequency horizontal scanline interference +
 * chromatic cyan/violet/white flare pulse.
 */
export function createHoloDistortionFlareMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      varying float vLocalY;
      void main() {
        vUv = uv;
        vLocalY = position.y;
        vec3 pos = position;
        // High-frequency radial holographic ripple & horizontal slice jitter
        float ripple = sin(pos.y * 22.0 - uTime * 36.0) * 0.065 * (1.0 - uProgress);
        float slice = step(0.76, fract(sin(floor(pos.y * 16.0) * 19.19 + floor(uTime * 30.0)) * 43758.5453));
        pos.x += (ripple + (slice - 0.25) * 0.14 * (1.0 - uProgress));
        pos.z += ripple;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uProgress;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      varying float vLocalY;
      void main() {
        float fade = pow(max(0.0, 1.0 - uProgress), 1.35);
        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 1.4);

        // Crisp horizontal digital scanlines + vertical hex/blueprint grid interference
        float scan = 0.45 + 0.55 * sin(vUv.y * 92.0 - uTime * 42.0);
        float gridX = smoothstep(0.86, 0.98, abs(sin(vUv.x * 37.699)));
        float sweepBand = exp(-pow((vUv.y - uProgress * 1.15) * 9.0, 2.0));

        // Chromatic white-cyan-violet distortion flare burst
        vec3 colA = mix(uColor, vec3(0.68, 0.45, 1.0), 0.32 * sin(vUv.y * 18.0 + uTime * 20.0) + 0.32);
        vec3 col = colA * (1.25 + fresnel * 1.6 + gridX * 0.85) + vec3(0.95, 0.99, 1.0) * (sweepBand * 1.65);

        float alpha = (0.14 + fresnel * 0.72 + gridX * 0.28 + sweepBand * 0.65) * scan * fade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Generates a crisp sci-fi optical anamorphic cross-flare texture for hologram deploy flashes.
 */
export function createHoloFlareTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  // Soft radial core
  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.48);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.25, 'rgba(180, 248, 255, 0.85)');
  core.addColorStop(0.65, 'rgba(56, 189, 248, 0.22)');
  core.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Horizontal anamorphic lens streak
  const hGrad = ctx.createLinearGradient(0, half, size, half);
  hGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
  hGrad.addColorStop(0.22, 'rgba(56, 232, 255, 0.35)');
  hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
  hGrad.addColorStop(0.78, 'rgba(56, 232, 255, 0.35)');
  hGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, half - 3, size, 6);

  // Vertical crisp digital glint streak
  const vGrad = ctx.createLinearGradient(half, 0, half, size);
  vGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
  vGrad.addColorStop(0.3, 'rgba(167, 139, 250, 0.3)');
  vGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
  vGrad.addColorStop(0.7, 'rgba(167, 139, 250, 0.3)');
  vGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(half - 2, 0, 4, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Contrast-Adaptive Sharpening (CAS-inspired) + ultra-subtle filmic clarity & edge vignette.
 * Runs in sRGB after OutputPass so normal-map micro-relief, obsidian tile bevels,
 * and character silhouettes read with razor-sharp 8K-style crispness without haloing.
 */
export const UltraClarityShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpness: { value: 0.42 },
    uVignette: { value: 0.20 },
    uContrast: { value: 1.045 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    uniform float uVignette;
    uniform float uContrast;
    varying vec2 vUv;

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 c = texture2D(tDiffuse, vUv).rgb;

      if (uSharpness > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;

        // Contrast-adaptive weight prevents ringing on high-contrast neon edges
        vec3 mn = min(c, min(min(n, s), min(e, w)));
        vec3 mx = max(c, max(max(n, s), max(e, w)));
        vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.001)), 0.0, 1.0);
        vec3 weight = sqrt(amp) * (-0.19 * uSharpness);

        vec3 sharpened = (c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight);
        c = clamp(sharpened, 0.0, 1.0);
      }

      // Subtle filmic micro-contrast S-curve & gentle saturation clarity for 8K Ultra sheen
      c = clamp((c - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = clamp(mix(vec3(lum), c, 1.05), 0.0, 1.0);

      // Subtle architectural perimeter vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette;
      c *= clamp(vig, 0.76, 1.0);

      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

/**
 * Generates a custom dark-architectural museum IBL environment map via PMREMGenerator.
 * Features crisp overhead gallery skylight ribs, warm-gold museum track spotlights,
 * and architectural cyan/violet bounce coves so clearcoated obsidian floors, brushed walls,
 * the faceted diamond, and the thief's gear pick up razor-sharp studio reflections.
 */
export function createMuseumEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050b16);

  // Dark architectural gallery enclosure
  const roomGeo = new THREE.BoxGeometry(26, 14, 26);
  const roomMat = new THREE.MeshBasicMaterial({
    color: 0x091324,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Crisp cool-white overhead museum gallery skylight strips (higher contrast for clearcoat reflections)
  const skyStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.15, 2.45, 2.85) });
  for (const z of [-7.5, -2.5, 2.5, 7.5]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(18, 0.75), skyStripMat);
    strip.position.set(0, 6.86, z);
    strip.rotation.x = Math.PI / 2;
    envScene.add(strip);
  }

  // Focused museum gallery track spotlights (subtle warm-ivory specular glints on marble & crystal)
  const trackSpotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.15, 1.75) });
  for (const [sx, sz] of [[-6, -5], [6, -5], [-6, 5], [6, 5], [0, 0]]) {
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.62, 16), trackSpotMat);
    spot.position.set(sx, 6.82, sz);
    spot.rotation.x = Math.PI / 2;
    envScene.add(spot);
  }

  // Crisp architectural cyan accent coves along upper perimeter
  const cyanCoveMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.38, 1.25, 1.85) });
  const coveN = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.48), cyanCoveMat);
  coveN.position.set(0, 5.3, -12.8);
  envScene.add(coveN);

  const coveS = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.48), cyanCoveMat);
  coveS.position.set(0, 5.3, 12.8);
  coveS.rotation.y = Math.PI;
  envScene.add(coveS);

  // Indigo-violet architectural accent strips on east/west upper cornices
  const violetCoveMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.58, 0.48, 1.55) });
  const coveW = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.42), violetCoveMat);
  coveW.position.set(-12.8, 5.1, 0);
  coveW.rotation.y = Math.PI / 2;
  envScene.add(coveW);

  const coveE = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.42), violetCoveMat);
  coveE.position.set(12.8, 5.1, 0);
  coveE.rotation.y = -Math.PI / 2;
  envScene.add(coveE);

  // Soft dark-slate floor bounce
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.MeshBasicMaterial({ color: 0x0d1b30 })
  );
  floorBounce.position.set(0, -6.9, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(floorBounce);

  const envRT = pmrem.fromScene(envScene, 0.024);

  // Clean up temporary geometry & materials
  envScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();

  return envRT;
}

/**
 * Generates crisp seamless 512x512 brushed-titanium normal and roughness maps
 * for metallic architectural caps, vault doors, laser emitters, cameras, and terminals.
 */
export function createBrushedMetalMicroMaps(maxAnisotropy = 8): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;

  const rImg = rCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);

  // Deterministic horizontal brushed streaks + subtle vertical panel seam
  const rowBase = new Float32Array(size);
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < size; y++) {
    rowBase[y] = (nextRand() - 0.5) * 0.45 + Math.sin(y * 0.35) * 0.15;
  }

  for (let y = 0; y < size; y++) {
    const rb = rowBase[y];
    const rbPrev = rowBase[(y - 1 + size) & (size - 1)];
    const rbNext = rowBase[(y + 1) & (size - 1)];
    const dy = (rbNext - rbPrev) * 0.55;

    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const micro = Math.sin(x * 0.09 + y * 1.7) * 0.12 + (nextRand() - 0.5) * 0.14;
      const seam = x < 2 || x > size - 3 ? 0.22 : 0.0;

      // Roughness centered around 0.42..0.72
      const rVal = Math.max(0, Math.min(255, Math.round((0.52 + rb * 0.18 + micro * 0.09 + seam) * 255)));
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;

      // Tangent-space normal
      const nx = Math.max(-1, Math.min(1, (micro * 0.25 + (x === 1 ? -0.45 : x === size - 2 ? 0.45 : 0))));
      const ny = Math.max(-1, Math.min(1, dy * 0.45));
      const nz = Math.sqrt(Math.max(0.1, 1 - nx * nx - ny * ny));
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }

  rCtx.putImageData(rImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

/**
 * Dynamic 3D expanding neon shockwave dome shader for time-loop rewind resets.
 * Renders a crisp Fresnel energy shell with horizontal scanline rings and a bright
 * equatorial leading wave rim synchronized with the chromatic aberration transition.
 */
export function createRewindShockwaveMaterial(
  colorHex: number,
  secondaryHex = 0x8b5cf6
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vElev;
      void main() {
        vElev = clamp(position.y, 0.0, 1.0);
        vec3 pos = position;
        float ripple = sin(position.y * 18.0 - uTime * 28.0) * 0.025 * (1.0 - uProgress);
        pos += normal * ripple;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSecondary;
      uniform float uProgress;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vElev;
      void main() {
        float fade = pow(max(0.0, 1.0 - uProgress), 1.25);
        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 1.65);

        // Bright ground-level leading shockwave rim + crisp holographic scanlines + radial ribs
        float baseRim = exp(-pow(vElev * 4.8, 2.0));
        float upperArc = exp(-pow((vElev - 0.32) * 7.5, 2.0)) * 0.45;
        float scan = 0.62 + 0.38 * sin(vElev * 56.0 - uTime * 38.0);
        vec3 tint = mix(uColor, uSecondary, clamp(vElev * 1.15, 0.0, 1.0));
        vec3 col = tint * (1.35 + fresnel * 2.0 + upperArc) + vec3(0.95, 0.99, 1.0) * (baseRim * 2.1);

        float alpha = clamp((fresnel * 0.78 + baseRim * 0.92 + upperArc * 0.45) * scan * fade, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Crisp 3D optical refraction & chromatic prism distortion ring shader triggered
 * when the thief or a ghost clips near or passes through a security laser grid.
 * Renders a razor-sharp spectral dispersion halo (cyan/magenta/amber RGB split)
 * with radial caustic ripples that integrates cleanly with UnrealBloomPass.
 */
export function createLaserRefractionRingMaterial(
  primaryHex = 0x22d3ee,
  secondaryHex = 0xf43f5e,
  tertiaryHex = 0xfbbf24
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
      uTertiary: { value: new THREE.Color(tertiaryHex) },
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uTertiary;
      uniform float uProgress;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float ang = atan(p.y, p.x);
        float fade = pow(max(0.0, 1.0 - uProgress), 1.35);

        // Expanding crisp refractive shock ring with RGB chromatic dispersion split
        float baseRad = mix(0.18, 0.86, pow(uProgress, 0.72));
        float caShift = 0.055 * (1.0 - uProgress * 0.55);

        float ringInner = exp(-pow((r - (baseRad - caShift)) * 22.0, 2.0));
        float ringMid = exp(-pow((r - baseRad) * 26.0, 2.0));
        float ringOuter = exp(-pow((r - (baseRad + caShift)) * 20.0, 2.0));

        // Subtle angular prism caustic facets & distortion ripple inside the lens
        float prismWave = 0.65 + 0.35 * sin(ang * 6.0 + uTime * 14.0 + r * 12.0);
        float ripple = exp(-pow((r - baseRad * 0.55) * 18.0, 2.0)) * 0.52 * prismWave;

        // Crisp 4-point optical prism star flare at the intersection center
        float starH = exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 3.8);
        float starV = exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 3.8);
        float centerFlash = (starH + starV) * pow(max(0.0, 1.0 - uProgress * 1.45), 1.6);

        vec3 col =
          uPrimary * (ringOuter * 1.55 + ripple * 0.9) +
          uSecondary * (ringInner * 1.45 + starV * 0.65 * fade) +
          uTertiary * (ringMid * 1.35 + centerFlash * 1.65) +
          vec3(0.95, 0.99, 1.0) * (ringMid * 0.85 + centerFlash * 0.95);

        float alpha = clamp((ringInner * 0.75 + ringMid * 0.95 + ringOuter * 0.75 + ripple * 0.5 + centerFlash * 0.9) * fade, 0.0, 0.98);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}




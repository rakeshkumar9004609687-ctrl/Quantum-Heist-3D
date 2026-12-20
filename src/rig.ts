import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHoloDecoyMaterial } from './shaders';
import { OutfitDef } from './cosmetics';

export interface CharacterJoints {
  root: THREE.Group;
  pelvis: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  basePelvisY: number;
  holoUniforms?: { uTime: { value: number }; uPhase: { value: number }; uFlicker?: { value: number } };
  edgeMat?: THREE.LineBasicMaterial;
  diamondCarryMesh?: THREE.Object3D;
  floorRing?: THREE.Mesh;
  // Smooth animation state for fluid pose blending
  smoothSpeed: number;
  smoothCrouch: number;
  stridePhase: number;
  celebrateTimer: number;
  phaseProgress: number;
}

export interface LoadedModels {
  thief: THREE.Group;
  guard: THREE.Group;
  pedestal: THREE.Group;
  pillar: THREE.Group;
}

export async function loadAllModels(microMaps?: {
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}): Promise<LoadedModels> {
  const loader = new GLTFLoader();
  const [thiefGltf, guardGltf, pedestalGltf, pillarGltf] = await Promise.all([
    loader.loadAsync('assets/models/thief.glb'),
    loader.loadAsync('assets/models/guard.glb'),
    loader.loadAsync('assets/models/pedestal_diamond.glb'),
    loader.loadAsync('assets/models/pillar.glb'),
  ]);

  const upgradeToPhysical = (
    mat: THREE.MeshStandardMaterial,
    opts: {
      clearcoat: number;
      clearcoatRoughness: number;
      envMapIntensity: number;
      roughnessScale?: number;
      metalnessBoost?: number;
      useMicroMaps?: boolean;
    }
  ): THREE.MeshPhysicalMaterial => {
    const hasEmissive = mat.emissive && (mat.emissive.r > 0.05 || mat.emissive.g > 0.05 || mat.emissive.b > 0.05);
    const phys = new THREE.MeshPhysicalMaterial({
      name: mat.name,
      color: mat.color.clone(),
      map: mat.map,
      normalMap: mat.normalMap ?? (opts.useMicroMaps && !hasEmissive ? microMaps?.normalMap ?? null : null),
      normalScale: mat.normalMap ? mat.normalScale.clone() : new THREE.Vector2(0.28, 0.28),
      roughnessMap: mat.roughnessMap ?? (opts.useMicroMaps && !hasEmissive ? microMaps?.roughnessMap ?? null : null),
      metalnessMap: mat.metalnessMap,
      aoMap: mat.aoMap,
      aoMapIntensity: mat.aoMapIntensity,
      emissive: mat.emissive.clone(),
      emissiveMap: mat.emissiveMap,
      emissiveIntensity: mat.emissiveIntensity,
      roughness: Math.max(0.06, Math.min(1.0, mat.roughness * (opts.roughnessScale ?? 1.0))),
      metalness: Math.max(0.0, Math.min(1.0, mat.metalness + (opts.metalnessBoost ?? 0))),
      clearcoat: hasEmissive ? Math.min(1.0, opts.clearcoat + 0.25) : opts.clearcoat,
      clearcoatRoughness: opts.clearcoatRoughness,
      reflectivity: 0.92,
      envMapIntensity: opts.envMapIntensity,
      vertexColors: mat.vertexColors,
      flatShading: mat.flatShading,
      side: mat.side,
    });
    mat.dispose();
    return phys;
  };

  const normalize = (
    scene: THREE.Group,
    kind: 'character' | 'pedestal' | 'pillar'
  ): THREE.Group => {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    if (Number.isFinite(box.min.y)) {
      scene.position.y -= box.min.y;
    }
    const diamondRoot = kind === 'pedestal' ? scene.getObjectByName('diamond_node') : null;
    const isUnderDiamond = (obj: THREE.Object3D): boolean => {
      if (!diamondRoot) return false;
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (cur === diamondRoot) return true;
        cur = cur.parent;
      }
      return false;
    };

    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;

        if (kind === 'pedestal' && isUnderDiamond(m)) {
          // Crisp faceted crystal diamond with physical IOR, iridescence, and controlled emissive so facets never wash out
          const oldMat = m.material as THREE.Material | undefined;
          if (oldMat && !Array.isArray(oldMat)) oldMat.dispose();
          m.material = new THREE.MeshPhysicalMaterial({
            color: 0xdff8ff,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.52,
            roughness: 0.03,
            metalness: 0.14,
            clearcoat: 1.0,
            clearcoatRoughness: 0.02,
            ior: 2.418,
            reflectivity: 1.0,
            iridescence: 0.88,
            iridescenceIOR: 1.65,
            envMapIntensity: 2.25,
            flatShading: true,
          });
          return;
        }

        const mat = m.material as THREE.MeshStandardMaterial | undefined;
        if (mat && mat.isMeshStandardMaterial && !(mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
          if (kind === 'character') {
            m.material = upgradeToPhysical(mat, {
              clearcoat: 0.58,
              clearcoatRoughness: 0.16,
              envMapIntensity: 1.38,
              roughnessScale: 0.88,
              metalnessBoost: 0.08,
              useMicroMaps: true,
            });
          } else if (kind === 'pedestal') {
            m.material = upgradeToPhysical(mat, {
              clearcoat: 0.86,
              clearcoatRoughness: 0.11,
              envMapIntensity: 1.32,
              roughnessScale: 0.78,
              metalnessBoost: 0.14,
              useMicroMaps: true,
            });
          } else {
            m.material = upgradeToPhysical(mat, {
              clearcoat: 0.68,
              clearcoatRoughness: 0.16,
              envMapIntensity: 1.22,
              roughnessScale: 0.85,
              metalnessBoost: 0.1,
              useMicroMaps: true,
            });
          }
        }
      }
    });
    return scene;
  };

  return {
    thief: normalize(thiefGltf.scene, 'character'),
    guard: normalize(guardGltf.scene, 'character'),
    pedestal: normalize(pedestalGltf.scene, 'pedestal'),
    pillar: normalize(pillarGltf.scene, 'pillar'),
  };
}

function createGhostHologramMaterial(
  colorHex: number,
  uTime: { value: number },
  uPhase: { value: number }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime,
      uPhase,
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uPhase;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vLocalY;
      void main() {
        // Vertical holographic phase-in / phase-out sweep
        float normY = clamp(vWorldPos.y / 2.05, 0.0, 1.0);
        if (normY > uPhase + 0.04) discard;
        float phaseEdge = smoothstep(uPhase + 0.04, uPhase - 0.10, normY);
        float scanHead = exp(-pow((normY - uPhase) * 24.0, 2.0)) * step(uPhase, 0.98);

        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 1.75);
        float sharpRim = pow(1.0 - ndotv, 3.6);
        // Fine 8K-style dual-frequency holographic blueprint scanlines
        float scanFine = 0.84 + 0.16 * sin(vWorldPos.y * 62.0 - uTime * 9.5);
        float scanBand = exp(-pow(fract(normY - uTime * 0.35) * 9.0, 2.0)) * 0.32;
        float pulse = 0.94 + 0.06 * sin(uTime * 4.2 + vWorldPos.y * 5.0);
        float alpha = clamp(0.13 + fresnel * 0.86 + scanBand * 0.25, 0.13, 0.96) * scanFine * phaseEdge;
        vec3 rimBoost = mix(uColor, vec3(0.76, 0.96, 1.0), 0.65) * sharpRim * 1.45;
        vec3 col = (uColor * (0.78 + fresnel * 1.15 + scanBand) + rimBoost) * pulse + vec3(0.92, 0.99, 1.0) * scanHead * 1.65;
        gl_FragColor = vec4(col, clamp(alpha + scanHead * 0.8, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createMiniDiamond(): THREE.Mesh {
  const geo = new THREE.OctahedronGeometry(0.24, 0);
  geo.scale(0.85, 1.32, 0.85);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xcffafe,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.95,
    roughness: 0.04,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

export function createCharacterRig(
  template: THREE.Group,
  options?: { ghostColor?: number; isGuard?: boolean; isHoloDecoy?: boolean; labelText?: string }
): CharacterJoints {
  const root = new THREE.Group();
  const clone = template.clone(true);
  root.add(clone);

  let holoUniforms: { uTime: { value: number }; uPhase: { value: number }; uFlicker?: { value: number } } | undefined;
  let edgeMat: THREE.LineBasicMaterial | undefined;
  let floorRing: THREE.Mesh | undefined;

  if (options?.isHoloDecoy) {
    const decoyColor = options.ghostColor ?? 0x00f0ff;
    const uTime = { value: 0 };
    const uPhase = { value: 0.04 };
    const uFlicker = { value: 0 };
    holoUniforms = { uTime, uPhase, uFlicker };
    const holoMat = createHoloDecoyMaterial(decoyColor, uTime, uPhase, uFlicker);
    edgeMat = new THREE.LineBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
    });

    const meshes: THREE.Mesh[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        meshes.push(child as THREE.Mesh);
      }
    });

    for (const m of meshes) {
      m.material = holoMat;
      m.castShadow = false;
      m.receiveShadow = false;
      const edges = new THREE.EdgesGeometry(m.geometry, 18);
      const line = new THREE.LineSegments(edges, edgeMat);
      m.add(line);
    }

    // Emitter projector puck on floor
    const puck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.30, 0.07, 16),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: decoyColor,
        emissiveIntensity: 1.4,
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    puck.position.y = 0.035;
    root.add(puck);

    // Pulsing holographic floor ring
    const ringGeo = new THREE.RingGeometry(0.56, 0.72, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: decoyColor,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.position.y = 0.05;
    root.add(floorRing);
  } else if (options?.ghostColor !== undefined) {
    const uTime = { value: 0 };
    const uPhase = { value: 0.02 };
    holoUniforms = { uTime, uPhase };
    const holoMat = createGhostHologramMaterial(options.ghostColor, uTime, uPhase);
    edgeMat = new THREE.LineBasicMaterial({
      color: options.ghostColor,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
    });

    const meshes: THREE.Mesh[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        meshes.push(child as THREE.Mesh);
      }
    });

    for (const m of meshes) {
      m.material = holoMat;
      m.castShadow = false;
      m.receiveShadow = false;
      const edges = new THREE.EdgesGeometry(m.geometry, 20);
      const line = new THREE.LineSegments(edges, edgeMat);
      m.add(line);
    }

    // Crisp holographic floor ring under ghost
    const ringGeo = new THREE.RingGeometry(0.38, 0.52, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: options.ghostColor,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.position.y = 0.04;
    root.add(floorRing);
  } else {
    // Crisp cyan ring under live player, crimson ring under guards
    const ringColor = options?.isGuard ? 0xf43f5e : 0x38bdf8;
    const ringGeo = new THREE.RingGeometry(0.42, 0.55, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: options?.isGuard ? 0.72 : 0.88,
      side: THREE.DoubleSide,
    });
    floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.position.y = 0.04;
    root.add(floorRing);
  }

  const pelvis = clone.getObjectByName('pelvis') ?? null;
  const torso = clone.getObjectByName('torso') ?? null;
  const head = clone.getObjectByName('head') ?? null;
  const armL = clone.getObjectByName('arm_l') ?? null;
  const armR = clone.getObjectByName('arm_r') ?? null;
  const legL = clone.getObjectByName('leg_l') ?? null;
  const legR = clone.getObjectByName('leg_r') ?? null;

  // Floating carried diamond indicator above backpack/head when carrying
  const diamondCarryMesh = createMiniDiamond();
  diamondCarryMesh.position.set(0, 2.28, 0);
  root.add(diamondCarryMesh);

  return {
    root,
    pelvis,
    torso,
    head,
    armL,
    armR,
    legL,
    legR,
    basePelvisY: pelvis ? pelvis.position.y : 0.92,
    holoUniforms,
    edgeMat,
    diamondCarryMesh,
    floorRing,
    smoothSpeed: 0,
    smoothCrouch: 0,
    stridePhase: 0,
    celebrateTimer: 0,
    phaseProgress: options?.ghostColor !== undefined || options?.isHoloDecoy ? 0.04 : 1.0,
  };
}

export function triggerRigCelebration(rig: CharacterJoints): void {
  rig.celebrateTimer = 0.9;
}

export function animateCharacterRig(
  rig: CharacterJoints,
  time: number,
  speed: number,
  crouching: boolean,
  carryingDiamond: boolean,
  isGuard = false,
  dt = 1 / 60,
  targetPhase = 1.0,
  stagger = 0
): void {
  if (rig.holoUniforms) {
    rig.holoUniforms.uTime.value = time;
    rig.phaseProgress += (targetPhase - rig.phaseProgress) * Math.min(1, dt * 6.5);
    rig.holoUniforms.uPhase.value = rig.phaseProgress;
    if (rig.edgeMat) {
      rig.edgeMat.opacity = 0.94 * Math.min(1, rig.phaseProgress * 1.15);
    }
  }

  if (rig.celebrateTimer > 0) {
    rig.celebrateTimer = Math.max(0, rig.celebrateTimer - dt);
  }
  const cel = rig.celebrateTimer > 0 ? Math.sin((rig.celebrateTimer / 0.9) * Math.PI) : 0;
  const stag = Math.max(0, Math.min(1, stagger));
  const stagShake = stag > 0 ? Math.sin(time * 28.0) * 0.16 * stag : 0;

  // Smoothly damp speed & crouch transitions so limbs never snap
  const blend = Math.min(1, dt * 12);
  rig.smoothSpeed += (speed - rig.smoothSpeed) * blend;
  rig.smoothCrouch += ((crouching ? 1 : 0) - rig.smoothCrouch) * blend;

  if (rig.diamondCarryMesh) {
    rig.diamondCarryMesh.visible = carryingDiamond;
    if (carryingDiamond) {
      rig.diamondCarryMesh.rotation.y = time * 3.6;
      rig.diamondCarryMesh.rotation.z = Math.sin(time * 2.4) * 0.16;
      rig.diamondCarryMesh.position.y = 2.28 + Math.sin(time * 4.8) * 0.09 + cel * 0.22;
      const ds = 1.0 + cel * 0.28;
      rig.diamondCarryMesh.scale.setScalar(ds);
    }
  }

  if (rig.floorRing) {
    const pulse = 1.0 + Math.sin(time * 4.0) * 0.045 + cel * 0.16 + stag * 0.12;
    rig.floorRing.scale.set(pulse, pulse, 1);
  }

  const moveFactor = Math.min(1, rig.smoothSpeed / 4.2);
  const idleFactor = 1.0 - moveFactor;
  const strideRate = (7.4 + (1 - rig.smoothCrouch) * 4.6) * Math.max(0.25, moveFactor);
  if (moveFactor > 0.05) {
    rig.stridePhase += dt * strideRate;
  }

  const phase = rig.stridePhase;
  const swingAmp = (0.58 + (1 - rig.smoothCrouch) * 0.36) * moveFactor * (1 - stag * 0.7);
  const swing = Math.sin(phase) * swingAmp;
  const bob = Math.abs(Math.sin(phase)) * 0.09 * moveFactor;
  const breath = Math.sin(time * 2.6) * (0.018 + idleFactor * 0.012);

  if (rig.pelvis) {
    const crouchDrop = -0.24 * rig.smoothCrouch;
    const celHop = cel * 0.16;
    const stagDrop = -0.10 * stag;
    rig.pelvis.position.y = rig.basePelvisY + crouchDrop + bob + breath + celHop + stagDrop;
    rig.pelvis.rotation.z = Math.cos(phase) * 0.058 * moveFactor + stagShake;
  }

  if (rig.torso) {
    const leanForward =
      0.40 * rig.smoothCrouch +
      0.18 * moveFactor * (1 - rig.smoothCrouch * 0.5) -
      cel * 0.16 -
      0.46 * stag;
    rig.torso.rotation.x = leanForward + breath * 1.5;
    rig.torso.rotation.y = Math.sin(phase) * 0.15 * moveFactor + stagShake * 1.3;
  }

  if (rig.head) {
    rig.head.rotation.x = -0.26 * rig.smoothCrouch - 0.05 * moveFactor - cel * 0.15 - 0.28 * stag;
    if (isGuard) {
      // Guards scan left and right when pausing or patrolling slowly, or shake head when staggered
      const scanAmp = moveFactor < 0.15 ? 0.38 : 0.14;
      rig.head.rotation.y = stag > 0 ? Math.sin(time * 22.0) * 0.42 * stag : Math.sin(time * 1.75) * scanAmp;
    } else {
      // Subtle alert micro-look when idle, stabilizing during sprint
      rig.head.rotation.y =
        -Math.sin(phase) * 0.06 * moveFactor + Math.sin(time * 1.15) * 0.12 * idleFactor;
    }
  }

  if (rig.legL) rig.legL.rotation.x = swing - 0.22 * stag;
  if (rig.legR) rig.legR.rotation.x = -swing + 0.18 * stag;

  if (rig.armL) {
    const idleArm = Math.sin(time * 2.6 + 0.5) * 0.045 * idleFactor;
    rig.armL.rotation.x = -swing * 0.9 - 0.26 * rig.smoothCrouch + idleArm - cel * 1.35 - stag * 1.15;
    rig.armL.rotation.z = 0.06 + 0.09 * rig.smoothCrouch + cel * 0.32 + stag * 0.58;
  }
  if (rig.armR) {
    if (isGuard) {
      // Guard sweeps tactical scanner torch slightly side-to-side, or flails defensively when staggered
      rig.armR.rotation.x = -0.38 + swing * 0.22 - stag * 0.95;
      rig.armR.rotation.y = Math.sin(time * 1.75) * 0.2 * (1 - stag);
      rig.armR.rotation.z = -stag * 0.55;
    } else {
      const idleArm = -Math.sin(time * 2.6 + 0.5) * 0.045 * idleFactor;
      rig.armR.rotation.x = swing * 0.9 - 0.26 * rig.smoothCrouch + idleArm - cel * 1.35 - stag * 1.15;
      rig.armR.rotation.z = -0.06 - 0.09 * rig.smoothCrouch - cel * 0.32 - stag * 0.58;
    }
  }
}

/**
 * Blends a ghost's base loop color subtly toward the equipped Master Thief outfit accent
 * so timelines remain distinguishable while harmonizing with the thief's loadout.
 */
export function blendGhostColor(baseHex: number, outfitTintHex: number, weight = 0.28): number {
  const cBase = new THREE.Color(baseHex);
  const cTint = new THREE.Color(outfitTintHex);
  cBase.lerp(cTint, weight);
  return cBase.getHex();
}

/**
 * Applies an unlocked Master Thief outfit palette and 3D glowing accessories to a live thief rig.
 */
export function applyOutfitToRig(rig: CharacterJoints, outfit: OutfitDef): void {
  const suitColor = new THREE.Color(outfit.suitHex);
  const accentColor = new THREE.Color(outfit.accentHex);
  const emissiveColor = new THREE.Color(outfit.emissiveHex);

  // Clone and style PBR materials on the thief GLB without mutating the shared template
  rig.root.traverse((child) => {
    if (child.userData?.isOutfitAccessory) return;
    if (child === rig.floorRing || child === rig.diamondCarryMesh) return;
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      if (!mesh.userData.outfitCloned) {
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
        mesh.userData.outfitCloned = true;
      }

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std || !std.isMeshStandardMaterial) continue;
        // Identify glowing/accent/visor materials vs dark suit body materials
        const hasEmissive = std.emissive && (std.emissive.r + std.emissive.g + std.emissive.b) > 0.12;
        const isBrightAccent = std.color && (std.color.r + std.color.g + std.color.b) > 1.25;
        if (hasEmissive || isBrightAccent) {
          std.color.copy(accentColor);
          std.emissive.copy(emissiveColor);
          std.emissiveIntensity = Math.max(std.emissiveIntensity || 1.1, 1.35);
        } else {
          std.color.copy(suitColor);
          std.emissive.copy(emissiveColor).multiplyScalar(0.08);
        }
      }
    }
  });

  // Update floor ring color to match outfit
  if (rig.floorRing) {
    const rMat = rig.floorRing.material as THREE.MeshBasicMaterial;
    if (rMat && rMat.color) {
      rMat.color.setHex(outfit.ringHex);
    }
  }

  // Remove any previously attached outfit accessory group
  const clearAcc = (parent: THREE.Object3D | null) => {
    if (!parent) return;
    const old = parent.getObjectByName('outfit_accessories');
    if (old) {
      old.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else (m.material as THREE.Material).dispose();
        }
      });
      parent.remove(old);
    }
  };
  clearAcc(rig.head);
  clearAcc(rig.torso);
  clearAcc(rig.root);

  if (outfit.accessory === 'none') return;

  const glowMat = new THREE.MeshBasicMaterial({
    color: outfit.emissiveHex,
    transparent: true,
    opacity: 0.92,
  });
  const holoMat = new THREE.MeshBasicMaterial({
    color: outfit.accentHex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const accGroup = new THREE.Group();
  accGroup.name = 'outfit_accessories';
  accGroup.userData.isOutfitAccessory = true;

  if (outfit.accessory === 'visor_halo') {
    const parent = rig.head ?? rig.root;
    const yOff = rig.head ? 0.24 : 1.82;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 28), glowMat);
    halo.rotation.x = Math.PI / 2 - 0.18;
    halo.position.set(0, yOff, 0);
    halo.userData.isOutfitAccessory = true;
    accGroup.add(halo);
    parent.add(accGroup);
  } else if (outfit.accessory === 'shoulder_nodes') {
    const parent = rig.torso ?? rig.root;
    const yOff = rig.torso ? 0.34 : 1.38;
    for (const sx of [-0.30, 0.30]) {
      const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), glowMat);
      node.position.set(sx, yOff, 0);
      node.userData.isOutfitAccessory = true;
      accGroup.add(node);
    }
    parent.add(accGroup);
  } else if (outfit.accessory === 'solar_crest') {
    const parent = rig.head ?? rig.root;
    const yOff = rig.head ? 0.28 : 1.86;
    const crest = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.27, 6), holoMat);
    crest.rotation.x = Math.PI / 2;
    crest.position.set(0, yOff, 0);
    crest.userData.isOutfitAccessory = true;
    accGroup.add(crest);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), glowMat);
    core.position.set(0, yOff + 0.08, 0);
    core.userData.isOutfitAccessory = true;
    accGroup.add(core);
    parent.add(accGroup);
  } else if (outfit.accessory === 'prism_fins') {
    const parent = rig.torso ?? rig.root;
    const yOff = rig.torso ? 0.26 : 1.32;
    for (const sx of [-0.28, 0.28]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 4), holoMat);
      fin.position.set(sx, yOff, -0.14);
      fin.rotation.z = -sx * 2.1;
      fin.rotation.x = -0.35;
      fin.userData.isOutfitAccessory = true;
      accGroup.add(fin);
    }
    parent.add(accGroup);
  } else if (outfit.accessory === 'quantum_crown') {
    const parent = rig.head ?? rig.root;
    const yOff = rig.head ? 0.30 : 1.88;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.018, 8, 32), glowMat);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.set(0, yOff, 0);
    ring1.userData.isOutfitAccessory = true;
    accGroup.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.014, 8, 24), holoMat);
    ring2.rotation.x = Math.PI / 2 + 0.42;
    ring2.position.set(0, yOff + 0.06, 0);
    ring2.userData.isOutfitAccessory = true;
    accGroup.add(ring2);

    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), glowMat);
      gem.position.set(Math.cos(ang) * 0.27, yOff + 0.04, Math.sin(ang) * 0.27);
      gem.userData.isOutfitAccessory = true;
      accGroup.add(gem);
    }
    parent.add(accGroup);
  }
}


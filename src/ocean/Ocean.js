// Oceano: mesh polare a densita' variabile + shader fisicamente ispirato.
//
// Effetti principali dello shader:
//  - onde di Gerstner (stesse della fisica CPU) con LOD per distanza;
//  - normali analitiche per pixel + increspature di dettaglio guidate dal vento;
//  - riflesso del cielo (cubemap) + riflesso planare della zattera;
//  - rifrazione con assorbimento per lunghezza d'onda (le parti sommerse si
//    vedono attraverso l'acqua e diventano blu-verdi in profondita');
//  - subsurface scattering sulle creste controluce;
//  - schiuma sulle creste che frangono (Jacobiano di Gerstner) e attorno
//    agli oggetti che bucano la superficie;
//  - riflesso speculare GGX del sole e foschia verso l'orizzonte.

import * as THREE from 'three';
import { NUM_WAVES } from './waves.js';
import { createFoamTexture, createRippleNormalMap } from './oceanTextures.js';

const COMMON = /* glsl */ `
#define NUM_WAVES ${NUM_WAVES}
uniform vec4 uWaveA[NUM_WAVES]; // dir.x, dir.z, k, omega
uniform vec4 uWaveB[NUM_WAVES]; // ampiezza, fase, Q, -
uniform float uTime;
uniform float uCalm;
uniform vec2 uCalmCenter;
uniform float uCalmRadius;

float calmFactor(vec2 p) {
  if (uCalm < 0.001) return 1.0;
  float d = length(p - uCalmCenter);
  float s = smoothstep(uCalmRadius, uCalmRadius + 35.0, d);
  return mix(1.0, 0.02 + 0.98 * s, uCalm);
}
`;

const VERTEX = /* glsl */ `
${COMMON}
uniform vec2 uOrigin;      // centro della griglia (snappato)
uniform vec2 uFocus;       // centro di massimo dettaglio (zattera)
uniform mat4 uReflMatrix;
varying vec3 vWorldPos;
varying vec2 vRest;
varying vec4 vReflCoord;
varying vec3 vViewPos;
varying float vHeight;

void main() {
  vec2 x0 = position.xz + uOrigin;
  float dist = length(x0 - uFocus);
  float m = calmFactor(x0);
  vec3 p = vec3(x0.x, 0.0, x0.y);
  for (int i = 0; i < NUM_WAVES; i++) {
    vec4 A = uWaveA[i];
    vec4 B = uWaveB[i];
    float a = B.x * m;
    if (a < 1e-5) continue;
    float lambda = 6.2831853 / A.z;
    // LOD: le onde corte svaniscono dove la griglia e' troppo rada.
    a *= 1.0 - smoothstep(lambda * 9.0, lambda * 18.0, dist);
    float th = A.z * dot(A.xy, x0) - A.w * uTime + B.y;
    float s = sin(th);
    float c = cos(th);
    p.xz += B.z * a * A.xy * c;
    p.y += a * s;
  }
  vWorldPos = p;
  vRest = x0;
  vHeight = p.y;
  vReflCoord = uReflMatrix * vec4(p.x, 0.0, p.z, 1.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vViewPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAGMENT = /* glsl */ `
#include <packing>
${COMMON}
uniform samplerCube uSkyCube;
uniform sampler2D tReflect;
uniform sampler2D tRefract;
uniform sampler2D tDepth;
uniform sampler2D uRipple;
uniform sampler2D uFoamTex;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uWaterColor;
uniform vec3 uScatterColor;
uniform vec3 uExtinction;
uniform vec2 uWindDir;
uniform float uWindSpeed;
uniform float uSeaHeight;
uniform float uFogDensity;
uniform float uRippleStrength;

varying vec3 vWorldPos;
varying vec2 vRest;
varying vec4 vReflCoord;
varying vec3 vViewPos;
varying float vHeight;

float D_GGX(float NdotH, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265 * d * d);
}

void main() {
  vec3 toCam = cameraPosition - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 x0 = vRest;
  float m = calmFactor(x0);

  // --- Normale analitica di Gerstner e Jacobiano (compressione => schiuma)
  float sx = 0.0, sz = 0.0;
  float jxx = 1.0, jzz = 1.0, jxz = 0.0;
  for (int i = 0; i < NUM_WAVES; i++) {
    vec4 A = uWaveA[i];
    vec4 B = uWaveB[i];
    float a = B.x * m;
    if (a < 1e-5) continue;
    float lambda = 6.2831853 / A.z;
    a *= 1.0 - smoothstep(lambda * 45.0, lambda * 150.0, dist);
    float th = A.z * dot(A.xy, x0) - A.w * uTime + B.y;
    float s = sin(th);
    float c = cos(th);
    float wa = A.z * a;
    sx += A.x * wa * c;
    sz += A.y * wa * c;
    float qs = B.z * wa * s;
    jxx -= qs * A.x * A.x;
    jzz -= qs * A.y * A.y;
    jxz -= qs * A.x * A.y;
  }
  vec3 N = normalize(cross(vec3(jxz, sz, jzz), vec3(jxx, sx, jxz)));
  float J = jxx * jzz - jxz * jxz;

  // --- Increspature di dettaglio (tre scale che scorrono col vento)
  vec2 wd = uWindDir;
  vec2 wp = vWorldPos.xz;
  float t = uTime;
  float windK = clamp(uWindSpeed / 10.0, 0.15, 1.6);
  vec3 r1 = texture2D(uRipple, wp * 0.105 + wd * t * 0.05).xyz * 2.0 - 1.0;
  vec3 r2 = texture2D(uRipple, wp * 0.31 + vec2(-wd.y, wd.x) * t * 0.035 + wd * t * 0.09).xyz * 2.0 - 1.0;
  vec3 r3 = texture2D(uRipple, wp * 0.021 + wd * t * 0.014).xyz * 2.0 - 1.0;
  vec2 ripple = r1.xy * 0.55 + r2.xy * 0.35 * windK + r3.xy * 0.7;
  float rs = uRippleStrength * windK * mix(1.0, 0.3, smoothstep(15.0, 350.0, dist));
  N = normalize(N + vec3(ripple.x, 0.0, ripple.y) * rs);

  float NdotV = dot(N, V);
  if (NdotV < 0.03) {
    N = normalize(N + V * (0.03 - NdotV));
    NdotV = 0.03;
  }

  vec3 L = normalize(uSunDir);

  // --- Fresnel (Schlick, IOR acqua ~1.33 => F0 = 0.02)
  float F = 0.02 + 0.98 * pow(1.0 - clamp(NdotV, 0.0, 1.0), 5.0);

  // --- Riflessione: cielo + riflesso planare della zattera
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 skyRefl = textureCube(uSkyCube, R).rgb;
  vec2 ruv = vReflCoord.xy / vReflCoord.w + N.xz * 0.05 / (1.0 + dist * 0.03);
  vec4 planar = texture2D(tReflect, ruv);
  vec3 reflection = mix(skyRefl, planar.rgb, planar.a * 0.92);

  // --- Rifrazione con assorbimento
  vec2 suv = gl_FragCoord.xy / uResolution;
  vec2 duv = suv + N.xz * 0.04 * clamp(1.0 - dist / 150.0, 0.15, 1.0);
  float waterZ = -vViewPos.z;
  float sceneD = texture2D(tDepth, duv).x;
  float sceneZ = -perspectiveDepthToViewZ(sceneD, uNear, uFar);
  if (sceneZ < waterZ) {
    duv = suv;
    sceneD = texture2D(tDepth, duv).x;
    sceneZ = -perspectiveDepthToViewZ(sceneD, uNear, uFar);
  }
  bool hitObject = sceneD < 0.99999;
  float thickness = hitObject ? max(sceneZ - waterZ, 0.0) : 1000.0;
  vec3 sceneCol = texture2D(tRefract, duv).rgb;
  vec3 transmittance = exp(-uExtinction * thickness);

  // Luce che entra nell'acqua e viene diffusa verso l'osservatore.
  float sunUp = clamp(L.y, 0.0, 1.0);
  vec3 lightIn = uAmbient * 0.85 + uSunColor * sunUp * 0.22;
  vec3 body = uWaterColor * lightIn;

  // Subsurface scattering: creste controluce color smeraldo.
  float crest = clamp(vHeight / max(uSeaHeight * 0.5, 0.06) * 0.5 + 0.5, 0.0, 1.0);
  vec2 dh = normalize(-V.xz + 1e-5);
  vec2 lh = normalize(L.xz + 1e-5);
  float sssView = pow(clamp(dot(dh, lh), 0.0, 1.0), 3.0) * (1.0 - clamp(V.y, 0.0, 1.0));
  float facing = clamp(1.0 - dot(N, vec3(0.0, 1.0, 0.0)) * 0.6, 0.0, 1.0);
  vec3 sss = uScatterColor * (uSunColor * sssView * 0.55 * facing + lightIn * 0.18) * crest * crest;
  body += sss;

  vec3 refracted = sceneCol * transmittance + body * (1.0 - transmittance);

  // --- Riflesso speculare del sole (GGX)
  vec3 H = normalize(L + V);
  float NdotL = max(dot(N, L), 0.0);
  float NdotH = max(dot(N, H), 0.0);
  float rough = clamp(0.045 + uWindSpeed * 0.0045 + dist * 0.00009, 0.04, 0.35);
  float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  float spec = D_GGX(NdotH, rough) * Fs * 0.25 / max(NdotV, 0.15);
  vec3 specular = uSunColor * min(spec * NdotL, 80.0) * smoothstep(-0.02, 0.06, L.y);

  // --- Schiuma
  float windF = clamp(uWindSpeed / 16.0, 0.0, 1.0);
  float foamT = mix(0.7, 0.98, windF);
  float whitecap = smoothstep(foamT, foamT - 0.45, J) * smoothstep(2.5, 6.0, uWindSpeed);
  float f1 = texture2D(uFoamTex, wp * 0.055 + wd * t * 0.018).r;
  float f2 = texture2D(uFoamTex, wp * 0.19 - wd * t * 0.025).r;
  float pattern = f1 * 0.62 + f2 * 0.58;
  // Schiuma "a pizzo": filamenti netti, piena solo nel cuore del frangente.
  float lace = smoothstep(0.42, 0.78, pattern);
  float foam = clamp(whitecap * lace * 1.25 + pow(whitecap, 3.0) * 0.35 * pattern, 0.0, 1.0);
  if (hitObject) {
    float vdepth = thickness * max(V.y, 0.2);
    float edge = 1.0 - smoothstep(0.0, 0.2, vdepth);
    float agitation = 0.35 + 0.65 * clamp(uWindSpeed / 12.0, 0.0, 1.0);
    foam = max(foam, clamp(edge * smoothstep(0.35, 0.8, f2 + f1 * 0.4) * 1.3, 0.0, 1.0) * 0.75 * agitation);
  }
  foam *= 1.0 - smoothstep(250.0, 1100.0, dist);
  vec3 foamCol = vec3(0.93, 0.96, 0.98) * (uAmbient * 1.05 + uSunColor * sunUp * 0.5);

  vec3 col = mix(refracted, reflection, F) + specular * (1.0 - foam);
  col = mix(col, foamCol, foam * 0.92);

  // --- Foschia atmosferica verso l'orizzonte
  vec3 Dv = -V;
  vec3 haze = textureCube(uSkyCube, normalize(vec3(Dv.x, 0.035, Dv.z))).rgb;
  float fog = 1.0 - exp(-dist * uFogDensity);
  col = mix(col, haze, clamp(fog, 0.0, 1.0));

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Griglia polare: anelli sempre piu' radi allontanandosi dal centro. */
function createPolarGrid(segments = 384, firstStep = 0.075, growth = 1.027, maxRadius = 6000) {
  const radii = [];
  let r = 0;
  let step = firstStep;
  while (r < maxRadius) {
    r += step;
    radii.push(r);
    step *= growth;
  }
  const ringCount = radii.length;
  const positions = new Float32Array((1 + ringCount * segments) * 3);
  let p = 3; // vertice 0 = centro
  for (let j = 0; j < ringCount; j++) {
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      positions[p++] = Math.cos(a) * radii[j];
      positions[p++] = 0;
      positions[p++] = Math.sin(a) * radii[j];
    }
  }
  const idx = [];
  const v = (j, s) => 1 + j * segments + (s % segments);
  for (let s = 0; s < segments; s++) idx.push(0, v(0, s + 1), v(0, s));
  for (let j = 0; j < ringCount - 1; j++) {
    for (let s = 0; s < segments; s++) {
      const a = v(j, s);
      const b = v(j, s + 1);
      const c = v(j + 1, s);
      const d = v(j + 1, s + 1);
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  return geo;
}

export class Ocean {
  constructor(waves, skyCubeTexture) {
    this.waves = waves;
    this.reflectRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.refractRT = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(4, 4),
    });
    this.mirrorCamera = new THREE.PerspectiveCamera();
    this.reflMatrix = new THREE.Matrix4();

    this.uniforms = {
      uWaveA: { value: waves.uniformA },
      uWaveB: { value: waves.uniformB },
      uTime: { value: 0 },
      uCalm: { value: 1 },
      uCalmCenter: { value: waves.calmCenter },
      uCalmRadius: { value: 8 },
      uOrigin: { value: new THREE.Vector2() },
      uFocus: { value: new THREE.Vector2() },
      uReflMatrix: { value: this.reflMatrix },
      uSkyCube: { value: skyCubeTexture },
      tReflect: { value: this.reflectRT.texture },
      tRefract: { value: this.refractRT.texture },
      tDepth: { value: this.refractRT.depthTexture },
      uRipple: { value: createRippleNormalMap() },
      uFoamTex: { value: createFoamTexture() },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.1 },
      uFar: { value: 1000 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(3, 3, 3) },
      uAmbient: { value: new THREE.Color(0.5, 0.6, 0.7) },
      uWaterColor: { value: new THREE.Color(0.006, 0.042, 0.068) },
      uScatterColor: { value: new THREE.Color(0.05, 0.42, 0.36) },
      uExtinction: { value: new THREE.Vector3(0.62, 0.17, 0.12) },
      uWindDir: { value: new THREE.Vector2(1, 0) },
      uWindSpeed: { value: 5 },
      uSeaHeight: { value: 1 },
      uFogDensity: { value: 0.00028 },
      uRippleStrength: { value: 0.32 },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.mesh = new THREE.Mesh(createPolarGrid(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'ocean';
    this.mesh.renderOrder = -1;
  }

  setSize(width, height) {
    this.uniforms.uResolution.value.set(width, height);
    this.reflectRT.setSize(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    this.refractRT.setSize(Math.max(1, Math.floor(width * 0.75)), Math.max(1, Math.floor(height * 0.75)));
  }

  /**
   * @param focus Vector3: punto di massimo dettaglio (zattera / target camera)
   */
  update(camera, focus, env) {
    const u = this.uniforms;
    const w = this.waves;
    u.uTime.value = w.time;
    u.uCalm.value = w.calm;
    u.uCalmRadius.value = w.calmRadius;
    const snap = 1.0;
    u.uOrigin.value.set(Math.round(focus.x / snap) * snap, Math.round(focus.z / snap) * snap);
    u.uFocus.value.set(focus.x, focus.z);
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uWindDir.value.set(Math.cos(env.windDirTo), Math.sin(env.windDirTo));
    u.uWindSpeed.value = env.windSpeed;
    u.uSeaHeight.value = Math.max(w.significantHeight, 0.05);
    u.uSunDir.value.copy(env.sunDir);
    u.uSunColor.value.copy(env.sunColor);
    u.uAmbient.value.copy(env.ambient);
    u.uFogDensity.value = env.fogDensity;
  }

  _updateMirrorCamera(camera) {
    const mc = this.mirrorCamera;
    const normal = new THREE.Vector3(0, 1, 0);
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const planePoint = new THREE.Vector3(camPos.x, 0, camPos.z);
    const rot = new THREE.Matrix4().extractRotation(camera.matrixWorld);

    const view = planePoint.clone().sub(camPos).reflect(normal).negate().add(planePoint);
    const lookAt = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(camPos);
    const target = planePoint.clone().sub(lookAt).reflect(normal).negate().add(planePoint);

    mc.position.copy(view);
    mc.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal);
    mc.lookAt(target);
    mc.near = camera.near;
    mc.far = camera.far;
    mc.updateMatrixWorld();
    mc.projectionMatrix.copy(camera.projectionMatrix);
    mc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);

    this.reflMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.reflMatrix.multiply(mc.projectionMatrix);
    this.reflMatrix.multiply(mc.matrixWorldInverse);
  }

  /**
   * Passate preliminari: riflesso planare e rifrazione (colore + profondita').
   * `hideAlways`: oggetti da nascondere in entrambe (cielo, nuvole, griglia...)
   */
  renderPrepasses(renderer, scene, camera, hideAlways) {
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevVis = hideAlways.map((o) => o.visible);
    hideAlways.forEach((o) => (o.visible = false));
    this.mesh.visible = false;

    // Rifrazione: scena senza acqua, sfondo nero.
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(this.refractRT);
    renderer.clear();
    renderer.render(scene, camera);

    // Riflesso planare: solo oggetti sopra il pelo dell'acqua, alpha = copertura.
    this._updateMirrorCamera(camera);
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.reflectRT);
    renderer.clear();
    const prevPlanes = renderer.clippingPlanes;
    renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02)];
    renderer.render(scene, this.mirrorCamera);
    renderer.clippingPlanes = prevPlanes;

    this.mesh.visible = true;
    hideAlways.forEach((o, i) => (o.visible = prevVis[i]));
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
  }
}

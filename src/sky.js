// Cielo atmosferico (Preetham) + strato di nuvole procedurali + luce solare.
// Il cielo viene catturato in una cubemap (riflessi dell'acqua) e in una
// mappa PMREM (illuminazione d'ambiente dei materiali PBR della zattera).

import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

const CLOUD_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  vec4 p = projectionMatrix * viewMatrix * wp;
  p.z = p.w; // sempre sul piano lontano
  gl_Position = p;
}
`;

const CLOUD_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCoverage;
uniform vec2 uWind;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
varying vec3 vDir;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 6; i++) {
    v += a * noise(p);
    p = r * p * 2.03 + 3.1;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  if (d.y < 0.0) discard;
  // Proiezione su un piano di nubi a quota fissa.
  vec2 uv = d.xz / (d.y + 0.12) * 1.4;
  vec2 drift = uWind * uTime * 0.0035;
  float base = fbm(uv + drift);
  float detail = fbm(uv * 3.1 + drift * 1.7 + 7.3);
  float shape = base * 0.75 + detail * 0.32;
  float cov = mix(0.78, 0.42, uCoverage);
  float density = smoothstep(cov, cov + 0.22, shape);
  // Illuminazione: piu' chiare verso il sole, base grigia.
  float towardSun = fbm(uv + drift + uSunDir.xz * 0.06);
  float shade = clamp(0.55 + (shape - towardSun) * 2.6, 0.15, 1.0);
  float silver = pow(max(dot(d, normalize(uSunDir)), 0.0), 10.0);
  vec3 lit = uSunColor * (0.32 * shade + silver * 0.9 * (1.0 - density * 0.6)) + uAmbient * (0.9 + 0.25 * shade);
  float horizonFade = smoothstep(0.0, 0.16, d.y);
  float alpha = density * horizonFade * 0.95;
  gl_FragColor = vec4(lit, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class SkySystem {
  constructor(renderer) {
    this.renderer = renderer;
    this.sky = new Sky();
    this.sky.scale.setScalar(450000);
    this.sky.name = 'sky';
    const su = this.sky.material.uniforms;
    su.turbidity.value = 6;
    su.rayleigh.value = 1.6;
    su.mieCoefficient.value = 0.004;
    su.mieDirectionalG.value = 0.82;

    this.cloudUniforms = {
      uTime: { value: 0 },
      uCoverage: { value: 0.35 },
      uWind: { value: new THREE.Vector2(1, 0) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 1, 1) },
      uAmbient: { value: new THREE.Color(0.5, 0.6, 0.7) },
    };
    this.clouds = new THREE.Mesh(
      new THREE.SphereGeometry(5000, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: this.cloudUniforms,
        vertexShader: CLOUD_VERTEX,
        fragmentShader: CLOUD_FRAGMENT,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.clouds.name = 'clouds';
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = -5;

    // Scena dedicata alla cattura del cielo.
    this.captureScene = new THREE.Scene();
    this.captureSky = new Sky();
    this.captureSky.scale.setScalar(450000);
    this.captureSky.material = this.sky.material; // condivide gli uniform
    this.captureClouds = new THREE.Mesh(this.clouds.geometry, this.clouds.material);
    this.captureClouds.frustumCulled = false;
    this.captureScene.add(this.captureSky, this.captureClouds);

    this.cubeRT = new THREE.WebGLCubeRenderTarget(256, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.cubeCamera = new THREE.CubeCamera(1, 100000, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;

    // Luce del sole + ambiente.
    this.sunLight = new THREE.DirectionalLight(0xffffff, 3);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const sc = this.sunLight.shadow.camera;
    sc.left = -14;
    sc.right = 14;
    sc.top = 14;
    sc.bottom = -14;
    sc.near = 1;
    sc.far = 80;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.radius = 3;
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x0b2a3a, 0.35);

    this.sunDir = new THREE.Vector3();
    this.sunColor = new THREE.Color(); // intensita' HDR per l'acqua
    this.ambient = new THREE.Color();
    this.fogDensity = 0.00028;
    this._dirty = true;
    this._cubeTimer = 0;
    this._pmremTimer = 0;
    this._lastPmrem = -1;
    this.hour = 16;
  }

  addTo(scene) {
    scene.add(this.sky, this.clouds, this.sunLight, this.sunLight.target, this.hemi);
  }

  /** Ora del giorno (5..21) -> posizione del sole. */
  setHour(hour) {
    this.hour = hour;
    const t = (hour - 6) / 14; // 0 alba, 1 tramonto
    const elevation = Math.max(-0.04, Math.sin(Math.PI * t)) * THREE.MathUtils.degToRad(62) + THREE.MathUtils.degToRad(0.8);
    const azimuth = THREE.MathUtils.degToRad(100 + 160 * t); // da Est a Ovest passando a Sud
    // Nord = -Z, Est = +X
    this.sunDir.set(
      Math.cos(elevation) * Math.sin(azimuth),
      Math.sin(elevation),
      -Math.cos(elevation) * Math.cos(azimuth),
    );
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);
    this._computeLight();
    this._dirty = true;
  }

  setCoverage(c) {
    if (Math.abs(this.cloudUniforms.uCoverage.value - c) > 0.01) {
      this.cloudUniforms.uCoverage.value = c;
      this._dirty = true;
    }
  }

  _computeLight() {
    const el = Math.max(this.sunDir.y, 0);
    // Colore del sole: arancio basso sull'orizzonte, bianco caldo a mezzogiorno.
    const warm = new THREE.Color(1.0, 0.42, 0.16);
    const noon = new THREE.Color(1.0, 0.95, 0.88);
    const k = THREE.MathUtils.smoothstep(el, 0.0, 0.45);
    const c = warm.clone().lerp(noon, k);
    const intensity = THREE.MathUtils.smoothstep(this.sunDir.y, -0.05, 0.12) * (1.4 + 2.2 * k);
    const cov = this.cloudUniforms.uCoverage.value;
    const cloudDim = 1 - cov * 0.45;
    this.sunColor.copy(c).multiplyScalar(intensity * 2.2 * cloudDim);
    this.sunLight.color.copy(c);
    this.sunLight.intensity = intensity * 1.25 * cloudDim;
    // Ambiente: cielo azzurro di giorno, viola/blu scuro al crepuscolo.
    const dayAmb = new THREE.Color(0.42, 0.58, 0.8);
    const duskAmb = new THREE.Color(0.32, 0.27, 0.38);
    this.ambient.copy(duskAmb).lerp(dayAmb, k).multiplyScalar(0.35 + 0.75 * THREE.MathUtils.smoothstep(this.sunDir.y, -0.08, 0.3));
    this.ambient.lerp(new THREE.Color(0.55, 0.58, 0.62).multiplyScalar(0.9), cov * 0.35);
    this.hemi.intensity = 0.25 + 0.25 * k;
    this.cloudUniforms.uSunDir.value.copy(this.sunDir);
    this.cloudUniforms.uSunColor.value.copy(c).multiplyScalar(0.25 + intensity * 0.35);
    this.cloudUniforms.uAmbient.value.copy(this.ambient).multiplyScalar(0.55);
    this.fogDensity = 0.00022 + cov * 0.00018;
  }

  /**
   * @param focus posizione attorno a cui proiettare le ombre (zattera)
   */
  update(dt, camera, focus, wind) {
    this.cloudUniforms.uTime.value += dt;
    this.cloudUniforms.uWind.value.set(wind.x, wind.y);
    this.clouds.position.copy(camera.position);
    this._computeLight();

    // Ombra: la luce segue la zattera.
    this.sunLight.position.copy(focus).addScaledVector(this.sunDir, 40);
    this.sunLight.target.position.copy(focus);

    // Cubemap del cielo: aggiornata spesso (le nubi si muovono), PMREM solo
    // quando cambia il sole/copertura.
    this._cubeTimer -= dt;
    if (this._dirty || this._cubeTimer <= 0) {
      this._cubeTimer = 0.2;
      this.cubeCamera.position.set(0, 0, 0);
      this.captureClouds.position.set(0, 0, 0);
      this.cubeCamera.update(this.renderer, this.captureScene);
    }
    this._pmremTimer -= dt;
    if (this._dirty && this._pmremTimer <= 0) {
      this._pmremTimer = 0.35;
      this._dirty = false;
      const old = this.envRT;
      this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture);
      if (old) old.dispose();
      return this.envRT.texture;
    }
    return null;
  }
}

// Spruzzi d'acqua: particelle morbide che nascono dove lo scafo sbatte
// sulle onde, volano con la gravita' e vengono spinte dal vento.

import * as THREE from 'three';

const MAX = 2400;

export class Spray {
  constructor() {
    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.size = new Float32Array(MAX);
    this.alpha = new Float32Array(MAX);
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = {
      uColor: { value: new THREE.Color(1, 1, 1) },
      uScale: { value: 600 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        uniform float uScale;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uScale / max(-mv.z, 0.1);
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float a = smoothstep(0.5, 0.0, d);
          a *= a;
          if (a * vAlpha < 0.004) discard;
          gl_FragColor = vec4(uColor * (0.85 + 0.3 * (0.5 - c.y)), a * vAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.name = 'spray';
    this.points.renderOrder = 5;
  }

  emit(x, y, z, strength, baseVel = { x: 0, z: 0 }) {
    const n = Math.floor(6 + strength * 40);
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.35;
      this.pos[i * 3] = x + Math.cos(a) * r;
      this.pos[i * 3 + 1] = y + Math.random() * 0.1;
      this.pos[i * 3 + 2] = z + Math.sin(a) * r;
      const out = 0.6 + Math.random() * 1.8 * (0.4 + strength);
      this.vel[i * 3] = Math.cos(a) * out + baseVel.x * 0.3;
      this.vel[i * 3 + 1] = 1.2 + Math.random() * 4.5 * (0.3 + strength);
      this.vel[i * 3 + 2] = Math.sin(a) * out + baseVel.z * 0.3;
      this.maxLife[i] = this.life[i] = 0.6 + Math.random() * 0.9;
      this.size[i] = 0.05 + Math.random() * 0.12;
    }
  }

  update(dt, wind, waterY = 0) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const j = i * 3;
      // Gravita' + trascinamento del vento.
      this.vel[j + 1] -= 9.81 * dt;
      this.vel[j] += (wind.x - this.vel[j]) * 0.9 * dt;
      this.vel[j + 2] += (wind.z - this.vel[j + 2]) * 0.9 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.size[i] += dt * 0.25; // la nuvoletta si allarga
      this.alpha[i] = Math.min(1, t * 2.5) * 0.75;
      if (this.vel[j + 1] < 0 && this.pos[j + 1] < waterY - 0.6) {
        this.life[i] = 0;
      }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
  }

  setLight(color) {
    this.uniforms.uColor.value.copy(color);
  }
}

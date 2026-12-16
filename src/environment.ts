import * as THREE from 'three';
import { WeatherType } from './types';
import { RoadPuddleUniforms, upgradeRoadMaterialWithPuddles } from './systems/bikaner_renderer';

interface SkyKeyframe {
  hour: number;
  top: number;
  hor: number;
  sun: number;
  sunInt: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  fillInt: number;
  fogDens: number;
  stars: number;
}

const SKY_KEYFRAMES: SkyKeyframe[] = [
  { hour: 0.0, top: 0x090f22, hor: 0x1d233a, sun: 0x9eb8ed, sunInt: 0.92, hemiSky: 0x3b4d78, hemiGround: 0x261d17, hemiInt: 0.88, fillInt: 0.25, fogDens: 0.0012, stars: 1.0 },
  { hour: 5.0, top: 0x101833, hor: 0x302b47, sun: 0x9eb8ed, sunInt: 0.95, hemiSky: 0x525d88, hemiGround: 0x33241c, hemiInt: 0.92, fillInt: 0.28, fogDens: 0.0012, stars: 0.85 },
  { hour: 6.4, top: 0x4b689c, hor: 0xf4a46d, sun: 0xffb36e, sunInt: 2.05, hemiSky: 0xffd0a6, hemiGround: 0x7c5439, hemiInt: 1.25, fillInt: 0.45, fogDens: 0.00085, stars: 0.08 },
  { hour: 8.5, top: 0x2e75c4, hor: 0xf2cfa2, sun: 0xfff0cf, sunInt: 2.95, hemiSky: 0xffeacc, hemiGround: 0x946845, hemiInt: 1.45, fillInt: 0.55, fogDens: 0.00058, stars: 0.0 },
  { hour: 13.0, top: 0x246bc2, hor: 0xf4dab6, sun: 0xfff6e3, sunInt: 3.25, hemiSky: 0xfff2dc, hemiGround: 0x9e714c, hemiInt: 1.55, fillInt: 0.6, fogDens: 0.00048, stars: 0.0 },
  { hour: 16.5, top: 0x3770b8, hor: 0xf2c28c, sun: 0xffdda8, sunInt: 2.75, hemiSky: 0xffe2ba, hemiGround: 0x91613e, hemiInt: 1.4, fillInt: 0.52, fogDens: 0.00065, stars: 0.0 },
  { hour: 18.2, top: 0x3e3b70, hor: 0xe97b45, sun: 0xff934d, sunInt: 2.05, hemiSky: 0xffb37d, hemiGround: 0x6b432b, hemiInt: 1.18, fillInt: 0.42, fogDens: 0.00092, stars: 0.12 },
  { hour: 19.6, top: 0x161b38, hor: 0x4b2f3f, sun: 0xb99fd4, sunInt: 1.05, hemiSky: 0x565c8a, hemiGround: 0x2d2019, hemiInt: 0.94, fillInt: 0.3, fogDens: 0.0012, stars: 0.78 },
  { hour: 21.5, top: 0x0a1024, hor: 0x1f243d, sun: 0x9eb8ed, sunInt: 0.92, hemiSky: 0x3d4e7a, hemiGround: 0x261d17, hemiInt: 0.88, fillInt: 0.25, fogDens: 0.0012, stars: 1.0 },
  { hour: 24.0, top: 0x090f22, hor: 0x1d233a, sun: 0x9eb8ed, sunInt: 0.92, hemiSky: 0x3b4d78, hemiGround: 0x261d17, hemiInt: 0.88, fillInt: 0.25, fogDens: 0.0012, stars: 1.0 },
];

function createSoftParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.38, 'rgba(255,255,255,0.68)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CookingPuff {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  isBurnt: boolean;
}

export class EnvironmentSystem {
  public sunLight: THREE.DirectionalLight;
  public fillLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public skyMesh: THREE.Mesh;

  private skyMat: THREE.ShaderMaterial;
  private nightLights: Array<{ light: THREE.PointLight; maxIntensity: number }> = [];
  private lampBulbs: Array<{ mesh: THREE.Mesh; maxEmissive: number }> = [];
  private nightEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; maxEmissive: number }> = [];
  private roadMaterials: THREE.MeshStandardMaterial[] = [];

  private weatherParticles: THREE.Points;
  private weatherPositions: Float32Array;
  private weatherCount = 850;
  private particleTex: THREE.CanvasTexture;

  // Steam & frying sizzle smoke particle pool
  private cookingPoints: THREE.Points;
  private cookingPositions: Float32Array;
  private cookingColors: Float32Array;
  private cookingPuffs: CookingPuff[] = [];
  private maxCookingPuffs = 96;
  private cookingEmitAccum = 0;

  // Dynamic PMREM IBL
  private pmremGen: THREE.PMREMGenerator | null = null;
  private iblScene: THREE.Scene | null = null;
  private iblSkyMat: THREE.ShaderMaterial | null = null;
  private currentEnvRT: THREE.WebGLRenderTarget | null = null;
  private lastIblHour = -999;
  private lastIblWeather: WeatherType | null = null;

  private elapsed = 0;
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();
  private tmpSunOffset = new THREE.Vector3();
  private tmpTopCol = new THREE.Color();
  private tmpHorCol = new THREE.Color();
  private tmpSunCol = new THREE.Color();
  private tmpHemiSky = new THREE.Color();
  private tmpHemiGnd = new THREE.Color();
  private tmpWeatherTint = new THREE.Color();
  private tmpSunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
  private windStrength = 1.0;
  public lightningFlash = 0;
  public justStruckThunder = false;
  private nextLightningTimer = 14;
  public readonly roadPuddleUniforms: RoadPuddleUniforms = {
    uRainWetness: { value: 0 },
    uTime: { value: 0 },
  };
  private currentDrivingMode = false;

  public getWindStrength(): number {
    return this.windStrength;
  }

  public getSunDir(): THREE.Vector3 {
    return this.tmpSunDir;
  }
  public getSkyTopColor(): THREE.Color {
    return this.skyMat.uniforms.topColor.value;
  }
  public getSkyHorizonColor(): THREE.Color {
    return this.skyMat.uniforms.horizonColor.value;
  }
  public getSunColor(): THREE.Color {
    return this.skyMat.uniforms.sunColor.value;
  }
  public setDrivingMode(driving: boolean): void {
    this.currentDrivingMode = driving;
  }

  constructor(private scene: THREE.Scene) {
    this.particleTex = createSoftParticleTexture();

    // Procedural Atmospheric Sky Dome (Rayleigh/Mie sun disc, animated Thar clouds, twinkling night stars)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3479c4) },
        horizonColor: { value: new THREE.Color(0xf2cfa2) },
        sunColor: { value: new THREE.Color(0xfff1d6) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
        uTime: { value: 0 },
        uCloudDensity: { value: 0.38 },
        uStarAmount: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uCloudDensity;
        uniform float uStarAmount;
        varying vec3 vLocalDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise2(p);
            p = p * 2.07 + vec2(13.1, 7.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vLocalDir);
          float h = clamp(dir.y, -0.2, 1.0);
          float skyGrad = pow(max(h, 0.0), 0.52);
          vec3 col = mix(horizonColor, topColor, skyGrad);

          // Warm desert horizon haze band
          float horBand = exp(-abs(h) * 8.5);
          col = mix(col, horizonColor * 1.06, horBand * 0.45);

          // Sun Mie halo + solar disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float mieHalo = pow(sunDot, 10.0) * 0.28 + pow(sunDot, 72.0) * 0.45;
          float sunDisc = smoothstep(0.9986, 0.9995, sunDot) * 2.2;
          float dayMask = smoothstep(-0.08, 0.14, uSunDir.y);
          col += sunColor * (mieHalo + sunDisc) * dayMask * (1.0 - uCloudDensity * 0.55);

          // Drifting Rajasthan clouds above horizon
          if (h > 0.015) {
            vec2 cloudUv = dir.xz / (h + 0.18) * 1.15 + vec2(uTime * 0.0085, uTime * 0.003);
            float n = fbm(cloudUv);
            float thresh = mix(0.62, 0.34, clamp(uCloudDensity, 0.0, 1.0));
            float cloudMask = smoothstep(thresh, thresh + 0.24, n) * smoothstep(0.015, 0.18, h);
            vec3 cloudLit = mix(horizonColor * 1.08, vec3(1.0, 0.97, 0.92), 0.45);
            cloudLit = mix(cloudLit, sunColor * 1.15, pow(sunDot, 4.0) * 0.38 * dayMask);
            col = mix(col, cloudLit, cloudMask * (0.48 + uCloudDensity * 0.38));
          }

          // Twinkling desert night stars
          if (uStarAmount > 0.01 && h > 0.04) {
            vec2 starUv = floor(vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 150.0);
            float rnd = hash21(starUv);
            if (rnd > 0.992) {
              float twinkle = 0.6 + 0.4 * sin(uTime * 2.8 + rnd * 120.0);
              col += vec3(0.95, 0.93, 1.0) * uStarAmount * twinkle * smoothstep(0.04, 0.28, h) * 1.15;
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2350, 32, 20), this.skyMat);
    this.skyMesh.renderOrder = -1;
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);
    if (!scene.background) {
      scene.background = new THREE.Color(0x9bc0e0);
    }

    this.hemiLight = new THREE.HemisphereLight(0xffeacc, 0x946845, 1.45);
    scene.add(this.hemiLight);

    // Primary Sun Key Light (2048x2048 soft shadows)
    this.sunLight = new THREE.DirectionalLight(0xfff0cf, 2.95);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 165;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.radius = 2.4;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Opposite warm sandstone bounce fill light (gives rich shadow fill & architecture readability)
    this.fillLight = new THREE.DirectionalLight(0xf2be8f, 0.52);
    this.fillLight.position.set(-35, 18, -28);
    scene.add(this.fillLight);

    scene.fog = new THREE.FogExp2(0xebc99c, 0.0033);

    // Weather & Dust Mote Particle Buffer
    this.weatherPositions = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 68;
      this.weatherPositions[i * 3 + 1] = Math.random() * 22;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 68;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xf4d49c,
      map: this.particleTex,
      size: 0.24,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.weatherParticles = new THREE.Points(pGeo, pMat);
    scene.add(this.weatherParticles);

    // Kitchen Steam & Frying Smoke Pool
    this.cookingPositions = new Float32Array(this.maxCookingPuffs * 3);
    this.cookingColors = new Float32Array(this.maxCookingPuffs * 3);
    for (let i = 0; i < this.maxCookingPuffs; i++) {
      this.cookingPositions[i * 3 + 1] = -500;
    }
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.BufferAttribute(this.cookingPositions, 3));
    cGeo.setAttribute('color', new THREE.BufferAttribute(this.cookingColors, 3));
    const cMat = new THREE.PointsMaterial({
      size: 0.42,
      map: this.particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.cookingPoints = new THREE.Points(cGeo, cMat);
    this.cookingPoints.frustumCulled = false;
    scene.add(this.cookingPoints);
  }

  public initIBL(renderer: THREE.WebGLRenderer): void {
    this.pmremGen = new THREE.PMREMGenerator(renderer);
    this.pmremGen.compileEquirectangularShader();

    this.iblScene = new THREE.Scene();
    this.iblSkyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: new THREE.Color(0x3479c4) },
        horizonColor: { value: new THREE.Color(0xf2cfa2) },
        groundColor: { value: new THREE.Color(0x8d6341) },
        sunColor: { value: new THREE.Color(0xfff1d6) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunColor;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 col = y >= 0.0
            ? mix(horizonColor, topColor, pow(y, 0.55))
            : mix(horizonColor * 0.85, groundColor, pow(-y, 0.5));
          float s = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
          col += sunColor * (pow(s, 14.0) * 0.5 + pow(s, 64.0) * 1.4);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.iblScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), this.iblSkyMat));
    this.refreshIBL();
  }

  private refreshIBL(): void {
    if (!this.pmremGen || !this.iblScene || !this.iblSkyMat) return;
    this.iblSkyMat.uniforms.topColor.value.copy(this.skyMat.uniforms.topColor.value);
    this.iblSkyMat.uniforms.horizonColor.value.copy(this.skyMat.uniforms.horizonColor.value);
    this.iblSkyMat.uniforms.groundColor.value.copy(this.hemiLight.groundColor);
    this.iblSkyMat.uniforms.sunColor.value.copy(this.sunLight.color);
    this.iblSkyMat.uniforms.uSunDir.value.copy(this.tmpSunDir);

    const nextRT = this.pmremGen.fromScene(this.iblScene, 0.035);
    this.scene.environment = nextRT.texture;
    if (this.currentEnvRT) this.currentEnvRT.dispose();
    this.currentEnvRT = nextRT;
  }

  public registerNightLight(light: THREE.PointLight, bulb: THREE.Mesh, maxIntensity?: number): void {
    const baseInt = maxIntensity ?? (light.intensity > 0 ? light.intensity : 16);
    this.nightLights.push({ light, maxIntensity: baseInt });
    const mat = bulb.material;
    const baseEmissive = mat instanceof THREE.MeshStandardMaterial ? Math.max(1.8, mat.emissiveIntensity) : 2.2;
    this.lampBulbs.push({ mesh: bulb, maxEmissive: baseEmissive });
  }

  public registerNightEmissive(mat: THREE.MeshStandardMaterial, maxEmissive = 1.4): void {
    this.nightEmissiveMats.push({ mat, maxEmissive });
  }

  public registerRoadMaterial(mat: THREE.MeshStandardMaterial): void {
    this.roadMaterials.push(mat);
    upgradeRoadMaterialWithPuddles(mat, this.roadPuddleUniforms);
  }

  public emitCookingParticle(pos: THREE.Vector3, isBurnt: boolean): void {
    if (this.cookingPuffs.length >= this.maxCookingPuffs) {
      this.cookingPuffs.shift();
    }
    this.cookingPuffs.push({
      pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.24, 0.05, (Math.random() - 0.5) * 0.24)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.16, 0.55 + Math.random() * 0.45, (Math.random() - 0.5) * 0.16),
      age: 0,
      life: 1.1 + Math.random() * 0.6,
      isBurnt,
    });
  }

  public updateCookingEffects(
    dt: number,
    activeEmitters: Array<{ pos: THREE.Vector3; isBurnt: boolean }>
  ): void {
    this.cookingEmitAccum += dt;
    if (this.cookingEmitAccum >= 0.14 && activeEmitters.length > 0) {
      this.cookingEmitAccum = 0;
      for (const em of activeEmitters) {
        this.emitCookingParticle(em.pos, em.isBurnt);
      }
    }

    for (let i = this.cookingPuffs.length - 1; i >= 0; i--) {
      const p = this.cookingPuffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.cookingPuffs.splice(i, 1);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.x += (Math.random() - 0.5) * dt * 0.35;
      p.vel.z += (Math.random() - 0.5) * dt * 0.35;
    }

    for (let i = 0; i < this.maxCookingPuffs; i++) {
      const p = this.cookingPuffs[i];
      const ix = i * 3;
      if (!p) {
        this.cookingPositions[ix] = 0;
        this.cookingPositions[ix + 1] = -500;
        this.cookingPositions[ix + 2] = 0;
        this.cookingColors[ix] = 0;
        this.cookingColors[ix + 1] = 0;
        this.cookingColors[ix + 2] = 0;
      } else {
        const fade = 1 - p.age / p.life;
        this.cookingPositions[ix] = p.pos.x;
        this.cookingPositions[ix + 1] = p.pos.y;
        this.cookingPositions[ix + 2] = p.pos.z;
        const shade = p.isBurnt ? 0.18 * fade : 0.92 * fade;
        this.cookingColors[ix] = shade;
        this.cookingColors[ix + 1] = p.isBurnt ? 0.14 * fade : 0.88 * fade;
        this.cookingColors[ix + 2] = p.isBurnt ? 0.12 * fade : 0.8 * fade;
      }
    }
    (this.cookingPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.cookingPoints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  private sampleKeyframes(hour: number) {
    const h = ((hour % 24) + 24) % 24;
    let k0 = SKY_KEYFRAMES[0];
    let k1 = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];
    for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
      if (h >= SKY_KEYFRAMES[i].hour && h <= SKY_KEYFRAMES[i + 1].hour) {
        k0 = SKY_KEYFRAMES[i];
        k1 = SKY_KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, k1.hour - k0.hour);
    const t = THREE.MathUtils.smoothstep((h - k0.hour) / span, 0, 1);
    return { k0, k1, t };
  }

  public update(
    timeMinutes: number,
    weather: WeatherType,
    playerPos: THREE.Vector3,
    dt: number
  ): void {
    this.elapsed += dt;
    const hour = ((timeMinutes / 60) % 24 + 24) % 24;
    const dayPhase = ((hour - 6) / 13) * Math.PI;
    const isDay = hour >= 5.5 && hour <= 19.5;
    const sunElev = isDay ? Math.sin(Math.max(0.06, Math.min(Math.PI - 0.06, dayPhase))) : -0.25;
    const sunAz = (hour / 24) * Math.PI * 2 - Math.PI * 0.5;

    this.tmpSunOffset.set(
      Math.cos(sunAz) * 52,
      Math.max(9, sunElev * 62),
      Math.sin(sunAz) * 52
    );
    // Adaptive texel-snapped shadow cascade frustum (tight crisp foot shadows vs wide driving shadow reach)
    const desiredFrustum = this.currentDrivingMode ? 72 : 46;
    if (Math.abs(this.sunLight.shadow.camera.right - desiredFrustum) > 1) {
      this.sunLight.shadow.camera.left = -desiredFrustum;
      this.sunLight.shadow.camera.right = desiredFrustum;
      this.sunLight.shadow.camera.top = desiredFrustum;
      this.sunLight.shadow.camera.bottom = -desiredFrustum;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }
    const snapStep = (desiredFrustum * 2) / 1024;
    const snapX = Math.round(playerPos.x / snapStep) * snapStep;
    const snapZ = Math.round(playerPos.z / snapStep) * snapStep;
    this.sunLight.position.set(snapX + this.tmpSunOffset.x, this.tmpSunOffset.y, snapZ + this.tmpSunOffset.z);
    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.fillLight.position.set(playerPos.x - this.tmpSunOffset.x * 0.6, 22, playerPos.z - this.tmpSunOffset.z * 0.6);
    this.skyMesh.position.copy(playerPos);

    this.tmpSunDir.set(
      Math.cos(sunAz),
      isDay ? Math.max(0.03, sunElev) : -0.25,
      Math.sin(sunAz)
    ).normalize();

    const { k0, k1, t } = this.sampleKeyframes(hour);
    const topCol = this.tmpTopCol.setHex(k0.top).lerp(this.tmpColorB.setHex(k1.top), t);
    const horCol = this.tmpHorCol.setHex(k0.hor).lerp(this.tmpColorB.setHex(k1.hor), t);
    const sunCol = this.tmpSunCol.setHex(k0.sun).lerp(this.tmpColorB.setHex(k1.sun), t);
    const hemiSkyCol = this.tmpHemiSky.setHex(k0.hemiSky).lerp(this.tmpColorB.setHex(k1.hemiSky), t);
    const hemiGndCol = this.tmpHemiGnd.setHex(k0.hemiGround).lerp(this.tmpColorB.setHex(k1.hemiGround), t);

    let sunIntensity = THREE.MathUtils.lerp(k0.sunInt, k1.sunInt, t);
    const hemiIntensity = THREE.MathUtils.lerp(k0.hemiInt, k1.hemiInt, t);
    const fillIntensity = THREE.MathUtils.lerp(k0.fillInt, k1.fillInt, t);
    let fogDens = THREE.MathUtils.lerp(k0.fogDens, k1.fogDens, t);
    let starAmt = THREE.MathUtils.lerp(k0.stars, k1.stars, t);
    let cloudDensity = 0.34;

    this.justStruckThunder = false;
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);

    if (weather === 'cloudy') {
      topCol.lerp(this.tmpWeatherTint.setHex(0x7b8590), 0.56);
      horCol.lerp(this.tmpWeatherTint.setHex(0xb6bcc2), 0.56);
      sunIntensity *= 0.64;
      fogDens += 0.0018;
      cloudDensity = 0.78;
      starAmt *= 0.25;
      this.windStrength += (1.15 - this.windStrength) * Math.min(1, dt * 1.5);
    } else if (weather === 'dusty') {
      topCol.lerp(this.tmpWeatherTint.setHex(0xc89a64), 0.66);
      horCol.lerp(this.tmpWeatherTint.setHex(0xdfb37b), 0.72);
      sunIntensity *= 0.78;
      fogDens = 0.0098;
      cloudDensity = 0.52;
      starAmt *= 0.2;
      this.windStrength += (2.15 - this.windStrength) * Math.min(1, dt * 1.8);
    } else if (weather === 'rain') {
      topCol.lerp(this.tmpWeatherTint.setHex(0x465461), 0.72);
      horCol.lerp(this.tmpWeatherTint.setHex(0x7c8892), 0.72);
      sunIntensity *= 0.52;
      fogDens = 0.0076;
      cloudDensity = 0.94;
      starAmt = 0.0;
      this.windStrength += (1.65 - this.windStrength) * Math.min(1, dt * 1.8);
    } else if (weather === 'thunderstorm') {
      topCol.lerp(this.tmpWeatherTint.setHex(0x28323e), 0.84);
      horCol.lerp(this.tmpWeatherTint.setHex(0x525d69), 0.82);
      sunIntensity *= 0.34;
      fogDens = 0.0092;
      cloudDensity = 0.99;
      starAmt = 0.0;
      this.windStrength += (2.55 - this.windStrength) * Math.min(1, dt * 2.2);

      this.nextLightningTimer -= dt;
      if (this.nextLightningTimer <= 0) {
        this.nextLightningTimer = 6.5 + Math.random() * 11.5;
        this.lightningFlash = 0.95;
        this.justStruckThunder = true;
      }
      if (this.lightningFlash > 0.01) {
        sunIntensity += this.lightningFlash * 3.2;
        horCol.lerp(this.tmpWeatherTint.setHex(0xdbe8ff), this.lightningFlash * 0.55);
      }
    } else {
      this.windStrength += (0.85 - this.windStrength) * Math.min(1, dt * 1.2);
    }

    this.skyMat.uniforms.topColor.value.copy(topCol);
    this.skyMat.uniforms.horizonColor.value.copy(horCol);
    this.skyMat.uniforms.sunColor.value.copy(sunCol);
    this.skyMat.uniforms.uSunDir.value.copy(this.tmpSunDir);
    this.skyMat.uniforms.uTime.value = this.elapsed;
    this.skyMat.uniforms.uCloudDensity.value = cloudDensity;
    this.skyMat.uniforms.uStarAmount.value = starAmt;

    this.sunLight.color.copy(sunCol);
    this.sunLight.intensity = sunIntensity;
    this.hemiLight.color.copy(hemiSkyCol);
    this.hemiLight.groundColor.copy(hemiGndCol);
    this.hemiLight.intensity = hemiIntensity;
    this.fillLight.color.copy(horCol).lerp(hemiGndCol, 0.35);
    this.fillLight.intensity = fillIntensity;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(horCol);
      this.scene.fog.density = fogDens;
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(horCol).lerp(topCol, 0.25);
    }

    // Refresh PMREM environment map smoothly when time or weather shifts noticeably
    if (
      this.pmremGen &&
      (Math.abs(hour - this.lastIblHour) >= 0.45 || weather !== this.lastIblWeather)
    ) {
      this.lastIblHour = hour;
      this.lastIblWeather = weather;
      this.refreshIBL();
    }

    // Streetlights, shop lamps, and warm glowing haveli windows turn on smoothly in evening/night
    const lampFactor =
      hour >= 17.5
        ? Math.min(1, (hour - 17.5) / 1.1)
        : hour < 6.4
        ? Math.min(1, (6.4 - hour) / 1.1)
        : 0;

    for (const entry of this.nightLights) {
      const target = lampFactor * entry.maxIntensity;
      entry.light.intensity += (target - entry.light.intensity) * Math.min(1, dt * 3.5);
    }
    for (const b of this.lampBulbs) {
      const m = b.mesh.material;
      if (m instanceof THREE.MeshStandardMaterial) {
        m.emissiveIntensity = 0.08 + lampFactor * b.maxEmissive;
      }
    }
    for (const em of this.nightEmissiveMats) {
      em.mat.emissiveIntensity = 0.04 + lampFactor * em.maxEmissive;
    }

    // Road specular sheen & rain puddle GLSL uniform transitions
    const isWetWeather = weather === 'rain' || weather === 'thunderstorm';
    const targetWet = isWetWeather ? 1.0 : 0.0;
    this.roadPuddleUniforms.uRainWetness.value +=
      (targetWet - this.roadPuddleUniforms.uRainWetness.value) * Math.min(1, dt * 1.4);
    this.roadPuddleUniforms.uTime.value = this.elapsed;

    const targetRough = isWetWeather ? 0.16 : 0.82;
    const targetEnv = isWetWeather ? 1.45 : 0.75;
    for (const rm of this.roadMaterials) {
      rm.roughness += (targetRough - rm.roughness) * Math.min(1, dt * 2);
      rm.envMapIntensity += (targetEnv - rm.envMapIntensity) * Math.min(1, dt * 2);
    }

    // Weather particles & golden sunlit dust motes
    const pMat = this.weatherParticles.material as THREE.PointsMaterial;
    this.weatherParticles.position.set(playerPos.x, 0, playerPos.z);
    if (isWetWeather) {
      const stormMul = weather === 'thunderstorm' ? 1.38 : 1.0;
      pMat.opacity = weather === 'thunderstorm' ? 0.74 : 0.62;
      pMat.color.setHex(weather === 'thunderstorm' ? 0xb4cbe8 : 0xd2e4fa);
      pMat.size = 0.22;
      for (let i = 0; i < this.weatherCount; i++) {
        const ix = i * 3;
        this.weatherPositions[ix + 1] -= dt * 24 * stormMul;
        this.weatherPositions[ix] -= dt * 3.2 * stormMul;
        if (this.weatherPositions[ix + 1] < 0) this.weatherPositions[ix + 1] = 22;
        if (this.weatherPositions[ix] < -34) this.weatherPositions[ix] = 34;
      }
      (this.weatherParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else if (weather === 'dusty') {
      pMat.opacity = 0.54;
      pMat.color.setHex(0xddb378);
      pMat.size = 0.34;
      for (let i = 0; i < this.weatherCount; i++) {
        const ix = i * 3;
        this.weatherPositions[ix] += dt * 12;
        this.weatherPositions[ix + 1] -= dt * 1.1;
        this.weatherPositions[ix + 2] += Math.sin(this.elapsed + i) * dt * 1.2;
        if (this.weatherPositions[ix + 1] < 0) this.weatherPositions[ix + 1] = 22;
        if (this.weatherPositions[ix] > 34) this.weatherPositions[ix] = -34;
      }
      (this.weatherParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else {
      // Gentle golden dust motes floating in Bikaner sunlight
      pMat.opacity = isDay ? 0.24 : 0.08;
      pMat.color.setHex(isDay ? 0xf7d79c : 0x9bb2e0);
      pMat.size = 0.16;
      for (let i = 0; i < this.weatherCount; i++) {
        const ix = i * 3;
        this.weatherPositions[ix] += Math.sin(this.elapsed * 0.4 + i) * dt * 0.45;
        this.weatherPositions[ix + 1] += Math.cos(this.elapsed * 0.35 + i * 0.7) * dt * 0.22;
        if (this.weatherPositions[ix + 1] < 0.3) this.weatherPositions[ix + 1] = 18;
        if (this.weatherPositions[ix + 1] > 22) this.weatherPositions[ix + 1] = 0.5;
      }
      (this.weatherParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public syncFarPlane(farDist: number): void {
    const targetScale = Math.max(0.42, (farDist * 0.88) / 2350);
    this.skyMesh.scale.setScalar(targetScale);
  }
}

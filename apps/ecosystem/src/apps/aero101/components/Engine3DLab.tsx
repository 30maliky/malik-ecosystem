import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Compass,
  Eye,
  Flame,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Tag,
  Wind
} from "lucide-react";
import { Badge, Button, Modal, Progress, RangeSlider, SegmentedControl, Tooltip } from "@malik/ui";
import { ENGINE_3D_CATALOG, TURBOJET_STATIONS } from "../data/enginesUnit";
import type { EngineModel3DId, EngineStationId } from "../types";

export interface Engine3DLabProps {
  initialEngine?: EngineModel3DId;
  initialCutaway?: boolean;
  initialAfterburner?: boolean;
  initialReverser?: boolean;
  initialVtolAngle?: number;
  initialBypassRatio?: number;
  initialHighlightStation?: EngineStationId;
  allowEngineSwitch?: boolean;
  compact?: boolean;
  title?: string;
  caption?: string;
  experimentPrompt?: string;
}

interface PartMetadata {
  id: string;
  code: string;
  name: string;
  english: string;
  zone: "Soğuk Bölge" | "Sıcak Bölge" | "Yapısal / Kontrol";
  role: string;
  stationId?: EngineStationId;
}

const PART_CATALOG: Record<string, PartMetadata> = {
  intake: {
    id: "intake",
    code: "01",
    name: "Hava Girişi & Kaporta",
    english: "Air Intake & Nacelle",
    zone: "Soğuk Bölge",
    role: "Dış ortam havasını minimum kayıpla toplar, akışı düzgünleştirip fan ve kompresöre homojen basınçla iletir.",
    stationId: "intake"
  },
  fan: {
    id: "fan",
    code: "02",
    name: "Baypas Fanı",
    english: "Wide-Chord Bypass Fan",
    zone: "Soğuk Bölge",
    role: "Büyük hacimli soğuk havayı çekirdek dışından iterek modern turbofanlarda toplam itkinin %70–%85'ini sessizce üretir.",
    stationId: "fan"
  },
  compressor: {
    id: "compressor",
    code: "03",
    name: "Aksiyal Kompresör",
    english: "Multi-Stage Axial Compressor",
    zone: "Soğuk Bölge",
    role: "Dönen rotor ve sabit stator kademeleriyle havayı sıkıştırarak basıncı motorun en yüksek değerine (zirveye) çıkarır.",
    stationId: "compressor"
  },
  combustor: {
    id: "combustor",
    code: "04",
    name: "Yanma Odası",
    english: "Annular Combustion Chamber",
    zone: "Sıcak Bölge",
    role: "Sıkıştırılmış havaya yakıt püskürtüp sürekli yanma sağlar; sıcaklık ~2000 °C ile zirveye ulaşır ve seyreltme havasıyla dengelenir.",
    stationId: "combustor"
  },
  turbine: {
    id: "turbine",
    code: "05",
    name: "Yüksek / Alçak Basınç Türbini",
    english: "HP / LP Turbine Stages",
    zone: "Sıcak Bölge",
    role: "Sıcak gazdan mekanik iş çekerek ortak şaft üzerinden kompresörü ve ön fanı döndürür.",
    stationId: "turbine"
  },
  nozzle: {
    id: "nozzle",
    code: "06",
    name: "Egzoz Lülesi & Chevron",
    english: "Propelling Nozzle & Chevrons",
    zone: "Sıcak Bölge",
    role: "Kalan basıncı yüksek jet hızına çevirerek itki oluşturur; testere dişli chevron kenarlar karışımı hızlandırıp gürültüyü azaltır.",
    stationId: "nozzle"
  },
  reverser: {
    id: "reverser",
    code: "07",
    name: "İtki Tersleyici (Kaskad)",
    english: "Cold Stream Cascade Reverser",
    zone: "Yapısal / Kontrol",
    role: "İnişte kaporta geriye kayar; kaskad kanatçıkları soğuk baypas akışını öne fırlatarak uçağı frenler."
  },
  afterburner: {
    id: "afterburner",
    code: "06",
    name: "Art Yakıcı & Değişken Lüle",
    english: "Afterburner & Variable Iris Nozzle",
    zone: "Sıcak Bölge",
    role: "Türbin sonrası yanmamış oksijene ek yakıt püskürtür; değişken lüle yaprakları açılarak geçici aşırı itki ve şok elmasları üretir.",
    stationId: "nozzle"
  },
  propeller: {
    id: "propeller",
    code: "01",
    name: "Burulmuş Pervane (Airfoil)",
    english: "Twisted 4-Blade Propeller",
    zone: "Soğuk Bölge",
    role: "Kökten uca burulmuş kanat profiliyle düşük–orta hızlarda toplam itkinin %80–%90'ını yüksek verimle üretir."
  },
  gearbox: {
    id: "gearbox",
    code: "02",
    name: "Redüksiyon Dişli Kutusu",
    english: "Reduction Gearbox",
    zone: "Yapısal / Kontrol",
    role: "Türbinin çok yüksek devrini pervanenin aerodinamik olarak verimli dönebileceği devir aralığına düşürür."
  },
  spike: {
    id: "spike",
    code: "01",
    name: "Süpersonik Giriş Konisi",
    english: "Supersonic Inlet Diffuser Spike",
    zone: "Soğuk Bölge",
    role: "Döner kompresör olmadan, yüksek ileri hızın oluşturduğu şok dalgalarıyla havayı yavaşlatıp sıkıştırır (Ram etkisi)."
  },
  flameholder: {
    id: "flameholder",
    code: "02",
    name: "Alev Tutucu & Yanma Bölgesi",
    english: "V-Gutter Flameholders & Combustor",
    zone: "Sıcak Bölge",
    role: "Yüksek hızlı hava akışında alevin sönmeden kararlı kalmasını sağlayan düşük hızlı girdap bölgesi oluşturur."
  },
  cdNozzle: {
    id: "cdNozzle",
    code: "03",
    name: "Daralan–Genişleyen Lüle",
    english: "Convergent–Divergent Nozzle",
    zone: "Sıcak Bölge",
    role: "Sıcak gazı boğazda ses hızına (Mach 1), genişleyen kısımda ise süpersonik hıza ulaştırarak itki üretir."
  },
  loxTank: {
    id: "loxTank",
    code: "01",
    name: "Oksitleyici Tankı (LOX)",
    english: "Liquid Oxidizer Tank",
    zone: "Soğuk Bölge",
    role: "Roket atmosferden oksijen almadığı için yanma için gereken oksitleyiciyi gövdesinde taşır; bu sayede uzay vakumunda çalışır."
  },
  fuelTank: {
    id: "fuelTank",
    code: "02",
    name: "Yakıt Tankı & Turbopompa",
    english: "Fuel Tank & Feed Lines",
    zone: "Yapısal / Kontrol",
    role: "Sıvı yakıtı yüksek basınç altında yanma odası enjektör plakasına besler."
  },
  bellNozzle: {
    id: "bellNozzle",
    code: "04",
    name: "De Laval Çan Lüle",
    english: "Parabolic De Laval Bell Nozzle",
    zone: "Sıcak Bölge",
    role: "Boğaz (A*) sonrası parabolik genişlemeyle yüksek basınçlı yanma gazını vakumda dahi süpersonik egzoz jetine çevirir."
  },
  liftFan: {
    id: "liftFan",
    code: "01",
    name: "Şaft Tahrikli LiftFan",
    english: "Shaft-Driven Vertical LiftFan",
    zone: "Soğuk Bölge",
    role: "Dikey iniş/kalkışta (VTOL) ana motorun şaftından güç alarak gövde önünde dikey kaldırma üretir ve C.G. dengesini kurar."
  },
  driveShaft: {
    id: "driveShaft",
    code: "02",
    name: "Güç Aktarım Şaftı",
    english: "LiftFan Drive Shaft & Clutch",
    zone: "Yapısal / Kontrol",
    role: "Hover modunda ana türbinden çekilen mekanik gücü öndeki LiftFan'a aktarır."
  },
  swivelNozzle: {
    id: "swivelNozzle",
    code: "04",
    name: "3-Bearing Swivel Lüle",
    english: "3-Bearing Vectoring Swivel Nozzle",
    zone: "Sıcak Bölge",
    role: "0° yatay seyirden 90° dikey hover konumuna kesintisiz dönerek arka itki vektörünü aşağı yönlendirir."
  },
  cgMarker: {
    id: "cgMarker",
    code: "C.G.",
    name: "Ağırlık Merkezi & Denge Vektörü",
    english: "Center of Gravity Balance Vector",
    zone: "Yapısal / Kontrol",
    role: "Hover sırasında yunuslama (pitch) momenti oluşmaması için ön LiftFan + arka lüle bileşkesi tam bu noktadan geçmelidir."
  }
};

interface LabelAnchor {
  partId: string;
  obj: THREE.Object3D;
  localOffset: THREE.Vector3;
}

interface DynamicSceneRefs {
  fanGroup?: THREE.Object3D;
  compressorGroup?: THREE.Object3D;
  turbineGroup?: THREE.Object3D;
  propellerGroup?: THREE.Object3D;
  liftFanGroup?: THREE.Object3D;
  nacelleOuter?: THREE.Mesh[];
  reverserCowl?: THREE.Object3D;
  reverserVanes?: THREE.Object3D;
  afterburnerPlume?: THREE.Object3D;
  corePlume?: THREE.Object3D;
  nozzlePetals?: THREE.Object3D[];
  combustorGlowMats?: THREE.MeshStandardMaterial[];
  vtolNozzlePivot?: THREE.Object3D;
  vtolLiftPlume?: THREE.Object3D;
  vtolCgArrow?: THREE.Object3D;
  explodedParts?: Array<{ obj: THREE.Object3D; baseX: number; offset: number }>;
  highlightRing?: THREE.Mesh;
  particlesCold?: THREE.Points;
  particlesHot?: THREE.Points;
  coldSeeds?: Float32Array;
  hotSeeds?: Float32Array;
  partGroups: Map<string, THREE.Object3D>;
  labelAnchors: LabelAnchor[];
  partOrder: string[];
}

const STATION_X_POS: Record<EngineStationId, number> = {
  intake: -2.25,
  fan: -1.65,
  compressor: -0.65,
  combustor: 0.45,
  turbine: 1.35,
  nozzle: 2.3
};

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else {
        mat?.dispose();
      }
    }
  });
}

/** Builds a lightweight procedural studio HDR environment for realistic PBR metallic reflections. */
function createStudioEnvMap(renderer: THREE.WebGLRenderer, isDark: boolean): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isDark ? 0x16181d : 0xdbe0e8);

  const overhead = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  overhead.position.set(0, 7, 0);
  overhead.rotation.x = Math.PI / 2;
  envScene.add(overhead);

  const warmPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6),
    new THREE.MeshBasicMaterial({ color: 0xffb366, side: THREE.DoubleSide })
  );
  warmPanel.position.set(8, 2, 5);
  warmPanel.lookAt(0, 0, 0);
  envScene.add(warmPanel);

  const coolPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 6),
    new THREE.MeshBasicMaterial({ color: 0x7cb3ff, side: THREE.DoubleSide })
  );
  coolPanel.position.set(-8, 3, -5);
  coolPanel.lookAt(0, 0, 0);
  envScene.add(coolPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  disposeObject3D(envScene);
  pmrem.dispose();
  return rt.texture;
}

/** Tags every mesh in a subtree with partId so Raycaster identifies hovered/clicked parts accurately. */
function tagPart(obj: THREE.Object3D, partId: string) {
  obj.traverse((child) => {
    child.userData.partId = partId;
  });
}

/** Creates a LatheGeometry oriented along the X axis (engine centerline). */
function createAxialLathe(pointsXR: Array<[number, number]>, segments = 48): THREE.LatheGeometry {
  const vecs = pointsXR.map(([x, r]) => new THREE.Vector2(Math.max(0.001, r), x));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.rotateZ(-Math.PI / 2); // Lathe revolves around Y -> rotate so it revolves around X!
  geo.computeVertexNormals();
  return geo;
}

/** Swept airfoil-profiled blade ring for realistic fans, compressors and turbines. */
function createSweptBladeRing(
  count: number,
  innerR: number,
  outerR: number,
  chord: number,
  twistRad: number,
  sweepRad: number,
  material: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const span = Math.max(0.08, outerR - innerR);

  // Subtle airfoil cross-section extruded along blade span
  const shape = new THREE.Shape();
  const hw = chord * 0.5;
  const ht = Math.max(0.014, chord * 0.14);
  shape.moveTo(-hw, 0);
  shape.quadraticCurveTo(0, ht, hw, 0);
  shape.quadraticCurveTo(0, -ht * 0.55, -hw, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: false,
    steps: 1
  });
  geo.rotateX(-Math.PI / 2); // Extrude along +Y (radial outward)

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.x = angle;
    const blade = new THREE.Mesh(geo, material);
    blade.position.y = innerR;
    blade.rotation.y = twistRad;
    blade.rotation.z = sweepRad;
    pivot.add(blade);
    group.add(pivot);
  }
  return group;
}

function buildParticleCloud(
  count: number,
  color: number,
  size: number
): { points: THREE.Points; seeds: Float32Array } {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const t = Math.random();
    const r = 0.2 + Math.random() * 0.8;
    const a = Math.random() * Math.PI * 2;
    seeds[i * 3] = t;
    seeds[i * 3 + 1] = r;
    seeds[i * 3 + 2] = a;
    positions[i * 3] = -2.8 + t * 6.0;
    positions[i * 3 + 1] = Math.cos(a) * r;
    positions[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  return { points: new THREE.Points(geo, mat), seeds };
}

function buildEngineAssembly(
  engine: EngineModel3DId,
  bypassRatio: number,
  isDark: boolean
): { root: THREE.Group; refs: DynamicSceneRefs } {
  const root = new THREE.Group();
  const refs: DynamicSceneRefs = {
    nacelleOuter: [],
    combustorGlowMats: [],
    explodedParts: [],
    partGroups: new Map(),
    labelAnchors: [],
    partOrder: []
  };

  // Realistic PBR Aerospace Materials (clones per part group so hover highlight isolates cleanly)
  const makeMat = (opts: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ envMapIntensity: 1.25, ...opts });

  const matTitanium = makeMat({
    color: isDark ? 0xb4becb : 0x8691a0,
    metalness: 0.88,
    roughness: 0.22
  });
  const matSteelDark = makeMat({
    color: isDark ? 0x3f4754 : 0x525b68,
    metalness: 0.82,
    roughness: 0.3
  });
  const matInconel = makeMat({
    color: 0xc97b42,
    emissive: 0x551c00,
    emissiveIntensity: 0.38,
    metalness: 0.82,
    roughness: 0.26
  });
  const matNacelle = makeMat({
    color: isDark ? 0x2a2f38 : 0xdce1e8,
    metalness: 0.52,
    roughness: 0.28,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1
  });
  const matAccent = makeMat({
    color: 0xff9000,
    metalness: 0.45,
    roughness: 0.28
  });
  const matCombustor = makeMat({
    color: 0xff6e0a,
    emissive: 0xff5200,
    emissiveIntensity: 1.25,
    metalness: 0.25,
    roughness: 0.36,
    side: THREE.DoubleSide
  });
  refs.combustorGlowMats!.push(matCombustor);

  const matColdBlue = makeMat({
    color: 0x3b82f6,
    metalness: 0.65,
    roughness: 0.25
  });
  const matPlume = new THREE.MeshBasicMaterial({
    color: 0xff8c1a,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const matPlumeCore = new THREE.MeshBasicMaterial({
    color: 0xfff0c2,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });

  // Highlight station indicator ring
  const ringGeo = new THREE.TorusGeometry(1.58, 0.028, 12, 56);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff9000,
    transparent: true,
    opacity: 0
  });
  const highlightRing = new THREE.Mesh(ringGeo, ringMat);
  highlightRing.rotation.y = Math.PI / 2;
  root.add(highlightRing);
  refs.highlightRing = highlightRing;

  const registerPart = (
    partId: string,
    obj: THREE.Object3D,
    baseX: number,
    explodeOffset: number,
    labelOffset?: THREE.Vector3
  ) => {
    obj.position.x = baseX;
    tagPart(obj, partId);
    root.add(obj);
    refs.explodedParts!.push({ obj, baseX, offset: explodeOffset });
    refs.partGroups.set(partId, obj);
    if (!refs.partOrder.includes(partId)) refs.partOrder.push(partId);
    if (labelOffset) {
      refs.labelAnchors.push({ partId, obj, localOffset: labelOffset });
    }
  };

  if (engine === "turbofan") {
    const fanScale = 0.86 + ((bypassRatio - 5) / 7) * 0.3;
    const outerR = 1.3 * fanScale;

    // Central concentric LP/HP shafts
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 3.9, 24),
      matSteelDark.clone()
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.05;
    root.add(shaft);

    // 1. Contoured Aerodynamic Intake + Outer Nacelle (LatheGeometry)
    const intakeGroup = new THREE.Group();
    const intakeLipGeo = createAxialLathe([
      [-0.18, outerR * 0.94],
      [-0.22, outerR * 1.0],
      [-0.12, outerR * 1.06],
      [0.15, outerR * 1.08],
      [0.75, outerR * 1.09],
      [1.55, outerR * 1.06]
    ]);
    const frontNacelle = new THREE.Mesh(intakeLipGeo, matNacelle.clone());
    intakeGroup.add(frontNacelle);
    refs.nacelleOuter!.push(frontNacelle);

    // Polished metallic leading edge lip ring
    const lipChrome = new THREE.Mesh(
      new THREE.TorusGeometry(outerR * 0.99, 0.065, 18, 56),
      matTitanium.clone()
    );
    lipChrome.rotation.y = Math.PI / 2;
    lipChrome.position.x = -0.17;
    intakeGroup.add(lipChrome);

    // Outlet Guide Vanes (OGV struts inside bypass duct)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, outerR * 0.42, 0.028),
        matSteelDark.clone()
      );
      strut.position.set(0.88, Math.cos(a) * (outerR * 0.74), Math.sin(a) * (outerR * 0.74));
      strut.rotation.x = a;
      intakeGroup.add(strut);
    }
    registerPart("intake", intakeGroup, -2.0, -1.1, new THREE.Vector3(-0.1, outerR * 1.15, 0));

    // 2. Swept Wide-Chord Fan + Spiral Spinner
    const fanGroup = new THREE.Group();
    const spinnerGeo = createAxialLathe([
      [-0.78, 0.005],
      [-0.55, 0.14],
      [-0.25, 0.27],
      [0.08, 0.34]
    ]);
    const spinner = new THREE.Mesh(spinnerGeo, matSteelDark.clone());
    fanGroup.add(spinner);

    // Iconic white/amber spinner spiral marker
    const spiral = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.018, 10, 28, Math.PI * 1.3),
      matAccent.clone()
    );
    spiral.rotation.y = Math.PI / 2;
    spiral.position.x = -0.44;
    fanGroup.add(spiral);

    const fanBlades = createSweptBladeRing(
      20,
      0.32,
      outerR * 0.93,
      0.28,
      0.54,
      -0.12,
      matTitanium.clone()
    );
    fanGroup.add(fanBlades);
    registerPart("fan", fanGroup, -1.55, -0.65, new THREE.Vector3(0, -outerR * 1.05, 0));

    // 3. Multi-Stage Tapered Axial Compressor (LPC + HPC + inner splitter)
    const compGroup = new THREE.Group();
    const compRadii = [0.68, 0.62, 0.56, 0.51, 0.47];
    compRadii.forEach((r, idx) => {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.48, r * 0.48, 0.085, 24),
        matSteelDark.clone()
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.x = idx * 0.24;
      compGroup.add(disc);

      const blades = createSweptBladeRing(
        18,
        r * 0.46,
        r,
        0.1,
        0.42,
        0.04,
        matTitanium.clone()
      );
      blades.position.x = idx * 0.24;
      compGroup.add(blades);
    });
    registerPart("compressor", compGroup, -0.88, -0.2, new THREE.Vector3(0.45, 0.82, 0));

    // 4. Annular Combustion Chamber + Fuel Manifold + Injectors
    const combGroup = new THREE.Group();
    const flameTube = new THREE.Mesh(
      createAxialLathe([
        [-0.42, 0.48],
        [-0.25, 0.58],
        [0.25, 0.58],
        [0.42, 0.49]
      ]),
      matCombustor.clone()
    );
    refs.combustorGlowMats!.push(flameTube.material as THREE.MeshStandardMaterial);
    combGroup.add(flameTube);

    const manifold = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.026, 10, 36),
      matAccent.clone()
    );
    manifold.rotation.y = Math.PI / 2;
    manifold.position.x = -0.34;
    combGroup.add(manifold);

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const inj = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.026, 0.24, 10),
        matTitanium.clone()
      );
      inj.position.set(-0.34, Math.cos(a) * 0.44, Math.sin(a) * 0.44);
      inj.rotation.z = Math.PI / 2;
      combGroup.add(inj);
    }
    registerPart("combustor", combGroup, 0.55, 0.35, new THREE.Vector3(0, -0.82, 0));

    // 5. HPT + LPT Turbine Stages
    const turbGroup = new THREE.Group();
    [0.54, 0.62, 0.71].forEach((r, idx) => {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.09, 22),
        matInconel.clone()
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.x = idx * 0.27;
      turbGroup.add(disc);
      const blades = createSweptBladeRing(20, 0.26, r, 0.11, -0.46, -0.05, matInconel.clone());
      blades.position.x = idx * 0.27;
      turbGroup.add(blades);
    });
    registerPart("turbine", turbGroup, 1.22, 0.75, new THREE.Vector3(0.25, 0.88, 0));
    refs.turbineGroup = turbGroup;

    // 6. Core Exhaust Nozzle + Exhaust Plug + 14 Chevron Teeth
    const nozzleGroup = new THREE.Group();
    const nozzleShell = new THREE.Mesh(
      createAxialLathe([
        [-0.45, 0.72],
        [0.0, 0.62],
        [0.48, 0.49]
      ]),
      matSteelDark.clone()
    );
    nozzleGroup.add(nozzleShell);

    const plug = new THREE.Mesh(
      createAxialLathe([
        [-0.1, 0.31],
        [0.45, 0.2],
        [1.05, 0.008]
      ]),
      matTitanium.clone()
    );
    nozzleGroup.add(plug);

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 3), matTitanium.clone());
      tooth.position.set(0.54, Math.cos(a) * 0.49, Math.sin(a) * 0.49);
      tooth.rotation.z = -Math.PI / 2;
      tooth.rotation.x = a;
      nozzleGroup.add(tooth);
    }
    registerPart("nozzle", nozzleGroup, 2.28, 1.15, new THREE.Vector3(0.25, -0.78, 0));

    // 7. Reverser Sliding Rear Cowl + Cascade Vanes
    const revGroup = new THREE.Group();
    const rearCowl = new THREE.Mesh(
      createAxialLathe([
        [-0.65, outerR * 1.06],
        [0.15, outerR * 0.99],
        [0.72, outerR * 0.88]
      ]),
      matNacelle.clone()
    );
    revGroup.add(rearCowl);
    refs.nacelleOuter!.push(rearCowl);
    registerPart("reverser", revGroup, 0.22, 0.2, new THREE.Vector3(0.1, outerR * 1.12, 0));
    refs.reverserCowl = revGroup;

    const vanesGroup = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const vane = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.16), matAccent.clone());
      vane.position.set(0, Math.cos(a) * (outerR * 0.94), Math.sin(a) * (outerR * 0.94));
      vane.rotation.x = a;
      vane.rotation.z = 0.58;
      vanesGroup.add(vane);
    }
    vanesGroup.visible = false;
    vanesGroup.position.x = -0.25;
    root.add(vanesGroup);
    refs.reverserVanes = vanesGroup;

    // Subtle core exhaust plume
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.7, 24, 1, true), matPlume);
    plume.rotation.z = -Math.PI / 2;
    plume.position.x = 3.6;
    root.add(plume);
    refs.corePlume = plume;

    refs.fanGroup = fanGroup;
    refs.compressorGroup = compGroup;
  } else if (engine === "turbojet") {
    // 1. Contoured Supersonic Intake + Outer Casing
    const intakeGroup = new THREE.Group();
    const outerShell = new THREE.Mesh(
      createAxialLathe([
        [-1.9, 0.78],
        [-1.4, 0.82],
        [0.8, 0.8],
        [1.75, 0.74]
      ]),
      matNacelle.clone()
    );
    intakeGroup.add(outerShell);
    refs.nacelleOuter!.push(outerShell);

    const inletLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.055, 16, 48),
      matTitanium.clone()
    );
    inletLip.rotation.y = Math.PI / 2;
    inletLip.position.x = -1.9;
    intakeGroup.add(inletLip);

    const noseCone = new THREE.Mesh(
      createAxialLathe([
        [-2.55, 0.006],
        [-2.0, 0.22],
        [-1.6, 0.3]
      ]),
      matSteelDark.clone()
    );
    intakeGroup.add(noseCone);
    registerPart("intake", intakeGroup, -0.25, -0.55, new THREE.Vector3(-1.95, 1.0, 0));

    // Shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 3.3, 20),
      matSteelDark.clone()
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = -0.35;
    root.add(shaft);

    // 2. 6-Stage Axial Compressor
    const compGroup = new THREE.Group();
    [0.72, 0.67, 0.63, 0.59, 0.55, 0.52].forEach((r, idx) => {
      const blades = createSweptBladeRing(20, 0.22, r, 0.095, 0.44, 0.04, matTitanium.clone());
      blades.position.x = idx * 0.23;
      compGroup.add(blades);
    });
    registerPart("compressor", compGroup, -1.62, -0.4, new THREE.Vector3(0.55, -0.92, 0));
    refs.compressorGroup = compGroup;

    // 3. Combustor
    const combGroup = new THREE.Group();
    const comb = new THREE.Mesh(
      createAxialLathe([
        [-0.4, 0.52],
        [-0.2, 0.6],
        [0.2, 0.6],
        [0.4, 0.54]
      ]),
      matCombustor.clone()
    );
    refs.combustorGlowMats!.push(comb.material as THREE.MeshStandardMaterial);
    combGroup.add(comb);
    registerPart("combustor", combGroup, 0.18, 0.2, new THREE.Vector3(0, 0.88, 0));

    // 4. 2-Stage Turbine
    const turbGroup = new THREE.Group();
    [0.58, 0.65].forEach((r, idx) => {
      const blades = createSweptBladeRing(20, 0.22, r, 0.11, -0.46, -0.05, matInconel.clone());
      blades.position.x = idx * 0.28;
      turbGroup.add(blades);
    });
    registerPart("turbine", turbGroup, 0.96, 0.55, new THREE.Vector3(0.15, -0.92, 0));
    refs.turbineGroup = turbGroup;

    // 5. Afterburner Duct + Flameholders + 16-Petal Iris Variable Nozzle
    const abGroup = new THREE.Group();
    const abShell = new THREE.Mesh(
      createAxialLathe([
        [-0.55, 0.72],
        [0.55, 0.68]
      ]),
      matSteelDark.clone()
    );
    abGroup.add(abShell);

    [0.32, 0.5].forEach((r) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.032, 10, 32), matAccent.clone());
      ring.rotation.y = Math.PI / 2;
      ring.position.x = -0.3;
      abGroup.add(ring);
    });

    const petals: THREE.Object3D[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.position.set(0.55, Math.cos(a) * 0.67, Math.sin(a) * 0.67);
      pivot.rotation.x = a;
      const petal = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.18), matTitanium.clone());
      petal.position.x = 0.34;
      pivot.add(petal);
      abGroup.add(pivot);
      petals.push(pivot);
    }
    registerPart("afterburner", abGroup, 2.02, 1.0, new THREE.Vector3(0.45, 0.96, 0));
    refs.nozzlePetals = petals;

    // Multi-layer Shock-Diamond Afterburner Plume
    const abPlumeGroup = new THREE.Group();
    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2.8, 28, 1, true), matPlume);
    outerCone.rotation.z = -Math.PI / 2;
    outerCone.position.x = 1.4;
    abPlumeGroup.add(outerCone);
    for (let d = 0; d < 5; d++) {
      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24 - d * 0.032, 1),
        matPlumeCore
      );
      diamond.scale.set(1.75, 0.8, 0.8);
      diamond.position.x = 0.4 + d * 0.52;
      abPlumeGroup.add(diamond);
    }
    abPlumeGroup.position.x = 3.05;
    root.add(abPlumeGroup);
    refs.afterburnerPlume = abPlumeGroup;
  } else if (engine === "turboprop") {
    // 1. Twisted 4-Blade Airfoil Propeller + Spinner
    const propGroup = new THREE.Group();
    const spinner = new THREE.Mesh(
      createAxialLathe([
        [-0.78, 0.006],
        [-0.45, 0.2],
        [-0.1, 0.33],
        [0.12, 0.36]
      ]),
      matAccent.clone()
    );
    propGroup.add(spinner);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bladePivot = new THREE.Group();
      bladePivot.rotation.x = a;
      const segs = [
        { y: 0.55, len: 0.44, w: 0.22, twist: 0.68 },
        { y: 0.97, len: 0.46, w: 0.19, twist: 0.4 },
        { y: 1.4, len: 0.42, w: 0.14, twist: 0.16 }
      ];
      segs.forEach((s, idx) => {
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(s.w, s.len, 0.032),
          idx === 2 ? matAccent.clone() : matSteelDark.clone()
        );
        seg.position.y = s.y;
        seg.rotation.y = s.twist;
        bladePivot.add(seg);
      });
      propGroup.add(bladePivot);
    }
    registerPart("propeller", propGroup, -2.02, -0.95, new THREE.Vector3(-0.1, 1.75, 0));
    refs.propellerGroup = propGroup;

    // 2. Reduction Gearbox
    const gbGroup = new THREE.Group();
    const gb = new THREE.Mesh(
      createAxialLathe([
        [-0.38, 0.36],
        [0.0, 0.46],
        [0.38, 0.52]
      ]),
      matTitanium.clone()
    );
    gbGroup.add(gb);
    registerPart("gearbox", gbGroup, -1.25, -0.45, new THREE.Vector3(0, -0.82, 0));

    // Core cowling
    const cowl = new THREE.Mesh(
      createAxialLathe([
        [-1.4, 0.54],
        [-0.4, 0.68],
        [1.1, 0.64],
        [1.45, 0.46]
      ]),
      matNacelle.clone()
    );
    cowl.position.x = 0.4;
    root.add(cowl);
    refs.nacelleOuter!.push(cowl);

    // 3. Compressor
    const compGroup = new THREE.Group();
    [0.5, 0.45, 0.41].forEach((r, idx) => {
      const b = createSweptBladeRing(16, 0.18, r, 0.09, 0.42, 0.04, matTitanium.clone());
      b.position.x = idx * 0.24;
      compGroup.add(b);
    });
    registerPart("compressor", compGroup, -0.42, -0.1, new THREE.Vector3(0.2, 0.85, 0));
    refs.compressorGroup = compGroup;

    // 4. Combustor
    const combGroup = new THREE.Group();
    const comb = new THREE.Mesh(
      createAxialLathe([
        [-0.35, 0.44],
        [0.0, 0.5],
        [0.35, 0.44]
      ]),
      matCombustor.clone()
    );
    refs.combustorGlowMats!.push(comb.material as THREE.MeshStandardMaterial);
    combGroup.add(comb);
    registerPart("combustor", combGroup, 0.65, 0.3, new THREE.Vector3(0, -0.8, 0));

    // 5. Turbine + Exhaust Stack
    const turbGroup = new THREE.Group();
    [0.48, 0.55].forEach((r, idx) => {
      const b = createSweptBladeRing(18, 0.18, r, 0.1, -0.45, -0.05, matInconel.clone());
      b.position.x = idx * 0.26;
      turbGroup.add(b);
    });
    const pipe = new THREE.Mesh(
      createAxialLathe([
        [0.45, 0.42],
        [1.2, 0.28]
      ]),
      matSteelDark.clone()
    );
    turbGroup.add(pipe);
    registerPart("turbine", turbGroup, 1.32, 0.72, new THREE.Vector3(0.35, 0.85, 0));
    refs.turbineGroup = turbGroup;
  } else if (engine === "ramjet") {
    // 1. Axisymmetric Supersonic Inlet Spike + Diffuser
    const spikeGroup = new THREE.Group();
    const spike = new THREE.Mesh(
      createAxialLathe([
        [-1.05, 0.006],
        [-0.3, 0.36],
        [0.45, 0.44],
        [0.75, 0.24]
      ]),
      matAccent.clone()
    );
    spikeGroup.add(spike);

    const diffuser = new THREE.Mesh(
      createAxialLathe([
        [-0.35, 0.6],
        [0.2, 0.78],
        [1.1, 0.86]
      ]),
      matNacelle.clone()
    );
    spikeGroup.add(diffuser);
    refs.nacelleOuter!.push(diffuser);
    registerPart("spike", spikeGroup, -1.75, -0.8, new THREE.Vector3(-0.35, 1.0, 0));

    // 2. Flameholder + Combustor Duct
    const holderGroup = new THREE.Group();
    const combShell = new THREE.Mesh(
      createAxialLathe([
        [-0.85, 0.86],
        [0.85, 0.86]
      ]),
      matNacelle.clone()
    );
    holderGroup.add(combShell);
    refs.nacelleOuter!.push(combShell);

    [0.34, 0.56].forEach((r) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 10, 32), matTitanium.clone());
      ring.rotation.y = Math.PI / 2;
      ring.position.x = -0.35;
      holderGroup.add(ring);
    });

    const innerFlame = new THREE.Mesh(
      createAxialLathe([
        [-0.3, 0.46],
        [0.25, 0.6],
        [0.8, 0.54]
      ]),
      matCombustor.clone()
    );
    refs.combustorGlowMats!.push(innerFlame.material as THREE.MeshStandardMaterial);
    holderGroup.add(innerFlame);
    registerPart("flameholder", holderGroup, 0.22, 0.15, new THREE.Vector3(0.1, -1.05, 0));

    // 3. Parabolic Converging-Diverging Nozzle
    const cdGroup = new THREE.Group();
    const cdNozzle = new THREE.Mesh(
      createAxialLathe([
        [-0.65, 0.86],
        [-0.1, 0.48],
        [0.35, 0.64],
        [0.85, 0.78]
      ]),
      matSteelDark.clone()
    );
    cdGroup.add(cdNozzle);
    registerPart("cdNozzle", cdGroup, 1.72, 0.85, new THREE.Vector3(0.2, 1.02, 0));

    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.3, 28, 1, true), matPlume);
    plume.rotation.z = -Math.PI / 2;
    plume.position.x = 3.55;
    root.add(plume);
    refs.corePlume = plume;
  } else if (engine === "rocket") {
    // 1. Ribbed LOX Oxidizer Tank
    const loxGroup = new THREE.Group();
    const oxTank = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.54, 0.88, 14, 28),
      matColdBlue.clone()
    );
    oxTank.rotation.z = Math.PI / 2;
    loxGroup.add(oxTank);
    [-0.35, 0.35].forEach((x) => {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.024, 8, 32), matTitanium.clone());
      rib.rotation.y = Math.PI / 2;
      rib.position.x = x;
      loxGroup.add(rib);
    });
    registerPart("loxTank", loxGroup, -2.08, -0.95, new THREE.Vector3(0, 0.85, 0));

    // 2. Fuel Tank + Feed Lines
    const fuelGroup = new THREE.Group();
    const fuelTank = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.54, 0.8, 14, 28),
      matAccent.clone()
    );
    fuelTank.rotation.z = Math.PI / 2;
    fuelGroup.add(fuelTank);

    [-0.22, 0.22].forEach((z) => {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 1.05, 12),
        matTitanium.clone()
      );
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0.72, 0, z);
      fuelGroup.add(pipe);
    });
    registerPart("fuelTank", fuelGroup, -0.78, -0.35, new THREE.Vector3(0, -0.88, 0));

    // 3. High-Pressure Combustion Chamber
    const combGroup = new THREE.Group();
    const chamber = new THREE.Mesh(
      createAxialLathe([
        [-0.5, 0.56],
        [0.45, 0.56]
      ]),
      matCombustor.clone()
    );
    refs.combustorGlowMats!.push(chamber.material as THREE.MeshStandardMaterial);
    combGroup.add(chamber);
    registerPart("combustor", combGroup, 0.88, 0.32, new THREE.Vector3(0, 0.88, 0));

    // 4. Parabolic Regenerative-Cooled De Laval Bell Nozzle
    const bellGroup = new THREE.Group();
    const bell = new THREE.Mesh(
      createAxialLathe([
        [-0.45, 0.56],
        [-0.12, 0.28],
        [0.18, 0.52],
        [0.65, 0.82],
        [1.18, 0.98]
      ]),
      matTitanium.clone()
    );
    bellGroup.add(bell);

    // Regenerative cooling manifold rings around bell
    [0.25, 0.72, 1.12].forEach((x, i) => {
      const r = [0.58, 0.86, 0.99][i]!;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 36), matSteelDark.clone());
      ring.rotation.y = Math.PI / 2;
      ring.position.x = x;
      bellGroup.add(ring);
    });
    registerPart("bellNozzle", bellGroup, 1.78, 0.9, new THREE.Vector3(0.45, -1.12, 0));

    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.7, 28, 1, true), matPlume);
    plume.rotation.z = -Math.PI / 2;
    plume.position.x = 3.9;
    root.add(plume);
    refs.corePlume = plume;
  } else if (engine === "vtol") {
    // 1. Front Shaft-Driven LiftFan Duct + Counter-Rotating Fan
    const liftGroup = new THREE.Group();
    const duct = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.72, 0.64, 36, 1, true),
      matNacelle.clone()
    );
    liftGroup.add(duct);
    refs.nacelleOuter!.push(duct);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.055, 14, 36), matTitanium.clone());
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.32;
    liftGroup.add(rim);

    const liftFan = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.028, 0.14), matTitanium.clone());
      blade.position.x = 0.36;
      blade.rotation.x = 0.38;
      pivot.add(blade);
      liftFan.add(pivot);
    }
    liftGroup.add(liftFan);
    refs.liftFanGroup = liftFan;

    const liftPlume = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.9, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    liftPlume.position.y = -1.25;
    liftGroup.add(liftPlume);
    refs.vtolLiftPlume = liftPlume;
    registerPart("liftFan", liftGroup, -1.65, -0.75, new THREE.Vector3(0, 0.85, 0));

    // 2. Drive Shaft
    const shaftGroup = new THREE.Group();
    const driveShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 1.55, 18),
      matAccent.clone()
    );
    driveShaft.rotation.z = Math.PI / 2;
    shaftGroup.add(driveShaft);
    registerPart("driveShaft", shaftGroup, -0.65, -0.2, new THREE.Vector3(0, -0.58, 0));

    // 3. Main Core Engine
    const coreGroup = new THREE.Group();
    const coreCowl = new THREE.Mesh(
      createAxialLathe([
        [-0.95, 0.64],
        [0.95, 0.6]
      ]),
      matNacelle.clone()
    );
    coreGroup.add(coreCowl);
    refs.nacelleOuter!.push(coreCowl);

    const comb = new THREE.Mesh(
      createAxialLathe([
        [-0.35, 0.46],
        [0.35, 0.46]
      ]),
      matCombustor.clone()
    );
    refs.combustorGlowMats!.push(comb.material as THREE.MeshStandardMaterial);
    coreGroup.add(comb);

    const turb = createSweptBladeRing(18, 0.18, 0.5, 0.11, -0.45, -0.05, matInconel.clone());
    turb.position.x = 0.55;
    coreGroup.add(turb);
    refs.turbineGroup = turb;
    registerPart("combustor", coreGroup, 0.68, 0.18, new THREE.Vector3(0, 0.92, 0));

    // 4. 3-Bearing Swivel Vectoring Nozzle
    const swivelPivot = new THREE.Group();
    const seg1 = new THREE.Mesh(
      createAxialLathe([
        [0, 0.62],
        [0.46, 0.55]
      ]),
      matSteelDark.clone()
    );
    swivelPivot.add(seg1);

    const seg2 = new THREE.Mesh(
      createAxialLathe([
        [0.44, 0.55],
        [1.02, 0.45]
      ]),
      matTitanium.clone()
    );
    swivelPivot.add(seg2);

    const vecPlume = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.9, 24, 1, true), matPlume);
    vecPlume.rotation.z = -Math.PI / 2;
    vecPlume.position.x = 1.95;
    swivelPivot.add(vecPlume);
    refs.corePlume = vecPlume;
    registerPart("swivelNozzle", swivelPivot, 1.65, 0.82, new THREE.Vector3(0.6, 0.85, 0));
    refs.vtolNozzlePivot = swivelPivot;

    // 5. C.G. Balance Marker + Net Lift Vector Arrow
    const cgGroup = new THREE.Group();
    const cgSphere = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 20), matAccent.clone());
    cgGroup.add(cgSphere);
    const arrowShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 1.15, 12),
      matAccent.clone()
    );
    arrowShaft.position.y = 0.62;
    cgGroup.add(arrowShaft);
    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 16), matAccent.clone());
    arrowHead.position.y = 1.28;
    cgGroup.add(arrowHead);
    registerPart("cgMarker", cgGroup, -0.2, 0, new THREE.Vector3(0, 1.55, 0));
    refs.vtolCgArrow = cgGroup;
  }

  // Airflow particles (cold blue + hot orange)
  const cold = buildParticleCloud(140, isDark ? 0x60a5fa : 0x2563eb, 0.062);
  const hot = buildParticleCloud(130, 0xff8c1a, 0.072);
  root.add(cold.points);
  root.add(hot.points);
  refs.particlesCold = cold.points;
  refs.particlesHot = hot.points;
  refs.coldSeeds = cold.seeds;
  refs.hotSeeds = hot.seeds;

  return { root, refs };
}

export function Engine3DLab({
  initialEngine = "turbofan",
  initialCutaway = true,
  initialAfterburner = false,
  initialReverser = false,
  initialVtolAngle = 45,
  initialBypassRatio = 9,
  initialHighlightStation,
  allowEngineSwitch = true,
  compact = false,
  title,
  caption,
  experimentPrompt
}: Engine3DLabProps) {
  const [engine, setEngine] = useState<EngineModel3DId>(initialEngine);
  const [throttle, setThrottle] = useState(65);
  const [cutaway, setCutaway] = useState(initialCutaway);
  const [exploded, setExploded] = useState(0);
  const [showAirflow, setShowAirflow] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [afterburner, setAfterburner] = useState(initialAfterburner);
  const [reverser, setReverser] = useState(initialReverser);
  const [bypassRatio, setBypassRatio] = useState(initialBypassRatio);
  const [vtolAngle, setVtolAngle] = useState(initialVtolAngle);
  const [selectedStation, setSelectedStation] = useState<EngineStationId | null>(
    initialHighlightStation ?? null
  );
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hoveredPart, setHoveredPart] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [partOrder, setPartOrder] = useState<string[]>([]);
  const [cameraPreset, setCameraPreset] = useState<"iso" | "side" | "front">("iso");
  const [fullscreen, setFullscreen] = useState(false);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());

  const liveStateRef = useRef({
    throttle,
    cutaway,
    exploded,
    showAirflow,
    showLabels,
    afterburner,
    reverser,
    bypassRatio,
    vtolAngle,
    selectedStation,
    selectedPartId,
    hoveredPartId: hoveredPart?.id ?? null,
    engine
  });
  liveStateRef.current = {
    throttle,
    cutaway,
    exploded,
    showAirflow,
    showLabels,
    afterburner,
    reverser,
    bypassRatio,
    vtolAngle,
    selectedStation,
    selectedPartId,
    hoveredPartId: hoveredPart?.id ?? null,
    engine
  };

  const cameraCtrlRef = useRef({
    theta: 0.56,
    phi: 1.24,
    radius: 6.3,
    targetTheta: 0.56,
    targetPhi: 1.24,
    targetRadius: 6.3
  });

  useEffect(() => {
    const c = cameraCtrlRef.current;
    if (cameraPreset === "iso") {
      c.targetTheta = 0.56;
      c.targetPhi = 1.24;
      c.targetRadius = 6.3;
    } else if (cameraPreset === "side") {
      c.targetTheta = 0;
      c.targetPhi = Math.PI / 2;
      c.targetRadius = 6.5;
    } else {
      c.targetTheta = -Math.PI / 2 + 0.14;
      c.targetPhi = Math.PI / 2 - 0.08;
      c.targetRadius = 5.9;
    }
  }, [cameraPreset]);

  // Mount / rebuild Three.js WebGL scene
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const getIsDark = () => document.documentElement.dataset.theme !== "light";
    let isDark = getIsDark();

    const scene = new THREE.Scene();
    const bgHex = (dark: boolean) => (dark ? 0x111214 : 0xf4f5f7);
    scene.background = new THREE.Color(bgHex(isDark));

    const width = Math.max(host.clientWidth, 300);
    const height = Math.max(host.clientHeight, 260);
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    // Realistic PBR studio reflections
    let envTex = createStudioEnvMap(renderer, isDark);
    scene.environment = envTex;

    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    // 3-point aerospace studio lighting
    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.45 : 0.78);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.45);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8bb8ff, 0.9);
    rimLight.position.set(-6, 3, -5);
    scene.add(rimLight);

    const warmUnder = new THREE.PointLight(0xff8c1a, 0.65, 14);
    warmUnder.position.set(1.5, -2.5, 2.5);
    scene.add(warmUnder);

    let grid = new THREE.GridHelper(
      12,
      24,
      isDark ? 0x2e3239 : 0xcbd1da,
      isDark ? 0x1a1d22 : 0xe2e6ec
    );
    grid.position.y = -1.95;
    scene.add(grid);

    const built = buildEngineAssembly(engine, bypassRatio, isDark);
    scene.add(built.root);
    setPartOrder(built.refs.partOrder);

    const themeObs = new MutationObserver(() => {
      const nextDark = getIsDark();
      if (nextDark === isDark) return;
      isDark = nextDark;
      scene.background = new THREE.Color(bgHex(isDark));
      ambient.intensity = isDark ? 0.45 : 0.78;
      envTex.dispose();
      envTex = createStudioEnvMap(renderer, isDark);
      scene.environment = envTex;
      scene.remove(grid);
      grid.geometry.dispose();
      grid = new THREE.GridHelper(
        12,
        24,
        isDark ? 0x2e3239 : 0xcbd1da,
        isDark ? 0x1a1d22 : 0xe2e6ec
      );
      grid.position.y = -1.95;
      scene.add(grid);
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // Pointer orbit + pinch zoom + Raycaster hover & click inspection
    const dom = renderer.domElement;
    dom.style.width = "100%";
    dom.style.height = "100%";
    dom.style.display = "block";
    dom.style.touchAction = "none";

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let dragging = false;
    let pointerDownPos = { x: 0, y: 0 };
    let lastX = 0;
    let lastY = 0;
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;

    const pickPartAt = (clientX: number, clientY: number): string | null => {
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(built.root.children, true);
      for (const h of hits) {
        if (h.object instanceof THREE.Points) continue;
        if (!h.object.visible) continue;
        const pid = h.object.userData?.partId as string | undefined;
        if (pid && PART_CATALOG[pid]) return pid;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dom.setPointerCapture(e.pointerId);
      if (activePointers.size === 1) {
        dragging = true;
        pointerDownPos = { x: e.clientX, y: e.clientY };
        lastX = e.clientX;
        lastY = e.clientY;
      } else if (activePointers.size === 2) {
        dragging = false;
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        if (lastPinchDist > 0) {
          const delta = (lastPinchDist - dist) * 0.015;
          const c = cameraCtrlRef.current;
          c.targetRadius = Math.max(3.4, Math.min(10.5, c.targetRadius + delta));
        }
        lastPinchDist = dist;
        return;
      }

      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        const c = cameraCtrlRef.current;
        c.targetTheta -= dx * 0.008;
        c.targetPhi = Math.max(0.28, Math.min(Math.PI - 0.28, c.targetPhi - dy * 0.007));
        setHoveredPart(null);
        return;
      }

      // Hover raycast (mouse)
      if (e.pointerType === "mouse") {
        const pid = pickPartAt(e.clientX, e.clientY);
        const rect = dom.getBoundingClientRect();
        if (pid) {
          dom.style.cursor = "pointer";
          setHoveredPart({
            id: pid,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
          });
        } else {
          dom.style.cursor = "grab";
          setHoveredPart(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = 0;
      if (activePointers.size === 0) dragging = false;

      // Click (not drag) selects hovered 3D part
      if (moved < 6) {
        const pid = pickPartAt(e.clientX, e.clientY);
        if (pid) {
          setSelectedPartId((prev) => (prev === pid ? null : pid));
          const meta = PART_CATALOG[pid];
          if (meta?.stationId) setSelectedStation(meta.stationId);
        }
      }
    };

    const onPointerLeave = () => {
      setHoveredPart(null);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = cameraCtrlRef.current;
      c.targetRadius = Math.max(3.4, Math.min(10.5, c.targetRadius + e.deltaY * 0.004));
    };

    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerUp);
    dom.addEventListener("pointerleave", onPointerLeave);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const w = Math.max(host.clientWidth, 240);
      const h = Math.max(host.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    const projVec = new THREE.Vector3();
    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = liveStateRef.current;
      const thr = s.throttle / 100;
      const spinSpeed = (1.2 + thr * 11.5) * dt;
      const refs = built.refs;

      // Rotate spools
      if (refs.fanGroup) refs.fanGroup.rotation.x += spinSpeed * 0.62;
      if (refs.compressorGroup) refs.compressorGroup.rotation.x += spinSpeed * 1.15;
      if (refs.turbineGroup) refs.turbineGroup.rotation.x += spinSpeed * 1.15;
      if (refs.propellerGroup) refs.propellerGroup.rotation.x += spinSpeed * 0.55;
      if (refs.liftFanGroup) {
        refs.liftFanGroup.rotation.y += spinSpeed * 0.9 * (s.vtolAngle / 90);
      }

      // Cutaway nacelle opacity
      if (refs.nacelleOuter) {
        const targetOp = s.cutaway ? 0.2 : 0.95;
        for (const m of refs.nacelleOuter) {
          const mat = m.material as THREE.MeshStandardMaterial;
          mat.opacity += (targetOp - mat.opacity) * 0.14;
          mat.depthWrite = !s.cutaway;
        }
      }

      // Exploded view interpolation
      if (refs.explodedParts) {
        const exp = s.exploded / 100;
        for (const item of refs.explodedParts) {
          const extra =
            s.engine === "turbofan" && refs.reverserCowl === item.obj && s.reverser ? 0.58 : 0;
          const targetX = item.baseX + item.offset * exp + extra;
          item.obj.position.x += (targetX - item.obj.position.x) * 0.14;
        }
      }

      // Hover / Selected emissive highlight feedback
      const focusPart = s.hoveredPartId || s.selectedPartId;
      for (const [pid, grp] of refs.partGroups.entries()) {
        const isHighlighted = pid === focusPart;
        grp.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const mat = child.material;
          if (!(mat instanceof THREE.MeshStandardMaterial)) return;
          if (refs.combustorGlowMats?.includes(mat)) return;
          if (isHighlighted) {
            mat.emissive.setHex(0xff9000);
            mat.emissiveIntensity = 0.28 + Math.sin(now * 0.008) * 0.08;
          } else {
            mat.emissive.setHex(pid === "turbine" ? 0x551c00 : 0x000000);
            mat.emissiveIntensity = pid === "turbine" ? 0.38 : 0;
          }
        });
      }

      if (refs.reverserVanes) refs.reverserVanes.visible = s.reverser;

      if (refs.combustorGlowMats) {
        const glow = 0.25 + thr * 1.7 + (s.afterburner ? 0.9 : 0);
        for (const mat of refs.combustorGlowMats) mat.emissiveIntensity = glow;
      }

      if (refs.nozzlePetals) {
        const targetPetalTilt = s.afterburner ? 0.2 : -0.14;
        for (const p of refs.nozzlePetals) {
          p.rotation.z += (targetPetalTilt - p.rotation.z) * 0.14;
        }
      }
      if (refs.afterburnerPlume) {
        const active = s.afterburner && thr > 0.08;
        refs.afterburnerPlume.visible = active;
        if (active) {
          const flicker = 0.94 + Math.sin(now * 0.045) * 0.06;
          refs.afterburnerPlume.scale.set((0.55 + thr * 0.65) * flicker, 1, 1);
        }
      }

      if (refs.corePlume) {
        const show = thr > 0.05;
        refs.corePlume.visible = show;
        if (show) {
          const flicker = 0.95 + Math.sin(now * 0.038) * 0.05;
          refs.corePlume.scale.set(0.35 + thr * 0.85 * flicker, 0.75 + thr * 0.3, 0.75 + thr * 0.3);
        }
      }

      if (refs.vtolNozzlePivot) {
        const targetRad = -(s.vtolAngle * Math.PI) / 180;
        refs.vtolNozzlePivot.rotation.z += (targetRad - refs.vtolNozzlePivot.rotation.z) * 0.14;
      }
      if (refs.vtolLiftPlume) {
        const lf = (s.vtolAngle / 90) * thr;
        refs.vtolLiftPlume.visible = lf > 0.08;
        refs.vtolLiftPlume.scale.set(1, 0.3 + lf * 0.9, 1);
      }
      if (refs.vtolCgArrow) {
        refs.vtolCgArrow.scale.setScalar(0.55 + (s.vtolAngle / 90) * 0.55);
      }

      if (refs.highlightRing) {
        const ringMat = refs.highlightRing.material as THREE.MeshBasicMaterial;
        if (s.selectedStation && (s.engine === "turbofan" || s.engine === "turbojet")) {
          const tx = STATION_X_POS[s.selectedStation];
          refs.highlightRing.position.x += (tx - refs.highlightRing.position.x) * 0.16;
          ringMat.opacity = 0.52 + Math.sin(now * 0.006) * 0.22;
        } else {
          ringMat.opacity = 0;
        }
      }

      // Airflow particles
      if (refs.particlesCold && refs.coldSeeds) {
        refs.particlesCold.visible = s.showAirflow && thr > 0.02;
        if (refs.particlesCold.visible) {
          const pos = refs.particlesCold.geometry.attributes.position as THREE.BufferAttribute;
          const arr = pos.array as Float32Array;
          const speed = (0.35 + thr * 1.15) * dt;
          for (let i = 0; i < refs.coldSeeds.length / 3; i++) {
            let t = refs.coldSeeds[i * 3]! + speed;
            if (t > 1) t -= 1;
            refs.coldSeeds[i * 3] = t;
            const rFrac = refs.coldSeeds[i * 3 + 1]!;
            const angle = refs.coldSeeds[i * 3 + 2]!;

            if (s.engine === "turbofan" && s.reverser && t > 0.46) {
              const rt = (t - 0.46) / 0.54;
              arr[i * 3] = -0.25 - rt * 2.1;
              const rad = 1.1 + rt * 1.15;
              arr[i * 3 + 1] = Math.cos(angle) * rad;
              arr[i * 3 + 2] = Math.sin(angle) * rad;
            } else if (s.engine === "vtol" && s.vtolAngle > 25 && t > 0.35) {
              const dt2 = (t - 0.35) / 0.65;
              arr[i * 3] = -1.65 + Math.cos(angle) * 0.48 * rFrac;
              arr[i * 3 + 1] = 0.2 - dt2 * 2.4;
              arr[i * 3 + 2] = Math.sin(angle) * 0.48 * rFrac;
            } else {
              const x = -2.9 + t * 5.2;
              const rad = s.engine === "turbofan" ? 0.65 + rFrac * 0.65 : 0.25 + rFrac * 0.45;
              arr[i * 3] = x;
              arr[i * 3 + 1] = Math.cos(angle) * rad;
              arr[i * 3 + 2] = Math.sin(angle) * rad;
            }
          }
          pos.needsUpdate = true;
        }
      }

      if (refs.particlesHot && refs.hotSeeds) {
        refs.particlesHot.visible = s.showAirflow && thr > 0.02;
        if (refs.particlesHot.visible) {
          const pos = refs.particlesHot.geometry.attributes.position as THREE.BufferAttribute;
          const arr = pos.array as Float32Array;
          const speed = (0.55 + thr * 1.85 + (s.afterburner ? 0.85 : 0)) * dt;
          const vRad = (s.vtolAngle * Math.PI) / 180;
          for (let i = 0; i < refs.hotSeeds.length / 3; i++) {
            let t = refs.hotSeeds[i * 3]! + speed;
            if (t > 1) t -= 1;
            refs.hotSeeds[i * 3] = t;
            const rFrac = refs.hotSeeds[i * 3 + 1]!;
            const angle = refs.hotSeeds[i * 3 + 2]!;
            const rad = 0.12 + rFrac * 0.32;

            if (s.engine === "vtol") {
              const dist = t * 2.5;
              arr[i * 3] = 1.65 + Math.cos(vRad) * dist;
              arr[i * 3 + 1] = -Math.sin(vRad) * dist + Math.cos(angle) * rad * 0.6;
              arr[i * 3 + 2] = Math.sin(angle) * rad;
            } else {
              arr[i * 3] = 0.65 + t * (s.afterburner ? 4.4 : 3.4);
              arr[i * 3 + 1] = Math.cos(angle) * rad;
              arr[i * 3 + 2] = Math.sin(angle) * rad;
            }
          }
          pos.needsUpdate = true;
        }
      }

      // Smooth damped camera orbit
      const c = cameraCtrlRef.current;
      c.theta += (c.targetTheta - c.theta) * 0.1;
      c.phi += (c.targetPhi - c.phi) * 0.1;
      c.radius += (c.targetRadius - c.radius) * 0.1;

      camera.position.set(
        c.radius * Math.sin(c.phi) * Math.sin(c.theta),
        c.radius * Math.cos(c.phi),
        c.radius * Math.sin(c.phi) * Math.cos(c.theta)
      );
      camera.lookAt(0, -0.05, 0);
      renderer.render(scene, camera);

      // Project live 3D-tracked engineering labels onto viewport
      if (s.showLabels) {
        const w = host.clientWidth;
        const h = host.clientHeight;
        for (const anchor of refs.labelAnchors) {
          const el = labelElsRef.current.get(anchor.partId);
          if (!el) continue;
          projVec.copy(anchor.localOffset);
          anchor.obj.localToWorld(projVec);
          projVec.project(camera);
          const visible = projVec.z < 1 && projVec.x > -1.05 && projVec.x < 1.05 && projVec.y > -1.05 && projVec.y < 1.05;
          if (!visible) {
            el.style.opacity = "0";
            el.style.pointerEvents = "none";
          } else {
            const sx = (projVec.x * 0.5 + 0.5) * w;
            const sy = (-projVec.y * 0.5 + 0.5) * h;
            el.style.transform = `translate(-50%, -50%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
            el.style.opacity = "1";
            el.style.pointerEvents = "auto";
          }
        }
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      themeObs.disconnect();
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerUp);
      dom.removeEventListener("pointerleave", onPointerLeave);
      dom.removeEventListener("wheel", onWheel);
      envTex.dispose();
      disposeObject3D(built.root);
      grid.geometry.dispose();
      renderer.dispose();
    };
  }, [engine, bypassRatio, fullscreen]);

  const activeCatalog = useMemo(
    () => ENGINE_3D_CATALOG.find((e) => e.id === engine) ?? ENGINE_3D_CATALOG[0]!,
    [engine]
  );

  const activeStationInfo = useMemo(
    () => TURBOJET_STATIONS.find((s) => s.id === selectedStation) ?? null,
    [selectedStation]
  );

  const hoveredMeta = hoveredPart ? PART_CATALOG[hoveredPart.id] ?? null : null;
  const inspectedMeta =
    (selectedPartId ? PART_CATALOG[selectedPartId] : null) ??
    hoveredMeta ??
    (partOrder[0] ? PART_CATALOG[partOrder[0]] : null);

  const telemetry = useMemo(() => {
    const thr = throttle / 100;
    const rpm =
      engine === "ramjet" || engine === "rocket"
        ? "0 RPM"
        : `${Math.round(1800 + thr * (engine === "turboprop" ? 1600 : 12400)).toLocaleString("tr-TR")} RPM`;
    const egt =
      engine === "rocket"
        ? `${Math.round(1400 + thr * 1900)} °C`
        : `${Math.round(280 + thr * 680 + (afterburner && engine === "turbojet" ? 640 : 0))} °C`;
    const bypassThrust =
      engine === "turbofan"
        ? `%${Math.round(68 + ((bypassRatio - 5) / 7) * 17)} Fan`
        : engine === "turboprop"
          ? "%85 Pervane"
          : engine === "vtol"
            ? `${vtolAngle}° Vektör`
            : "%100 Çekirdek";
    const noiseLabel =
      engine === "turbofan"
        ? bypassRatio >= 9
          ? "Düşük (Yüksek BPR)"
          : "Orta"
        : engine === "turbojet" && afterburner
          ? "Çok Yüksek (AB)"
          : engine === "rocket"
            ? "Ekstrem"
            : "Yüksek";
    return { rpm, egt, bypassThrust, noiseLabel };
  }, [engine, throttle, afterburner, bypassRatio, vtolAngle]);

  const stageContent = (
    <div className={`aero-lab ${compact && !fullscreen ? "is-compact" : ""}`}>
      {/* Slim Header Bar */}
      <div className="aero-lab-head">
        <div className="aero-lab-head-copy">
          <div className="aero-lab-title-row">
            <span className="aero-lab-title">{title || activeCatalog.name}</span>
            <Badge variant="accent">Three.js 3D</Badge>
            <Badge variant="neutral">{activeCatalog.speedRegime}</Badge>
          </div>
          {caption && <p className="aero-lab-caption">{caption}</p>}
        </div>

        <div className="aero-lab-head-actions">
          <SegmentedControl
            value={cameraPreset}
            onChange={(val) => setCameraPreset(val as "iso" | "side" | "front")}
            options={[
              { value: "iso", label: "3/4" },
              { value: "side", label: "Kesit" },
              { value: "front", label: "Ön" }
            ]}
          />
          <Tooltip content="Kamerayı sıfırla">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label="Kamerayı sıfırla"
              onClick={() => {
                setCameraPreset("iso");
                cameraCtrlRef.current.targetTheta = 0.56;
                cameraCtrlRef.current.targetPhi = 1.24;
                cameraCtrlRef.current.targetRadius = 6.3;
              }}
            >
              <RotateCcw size={15} strokeWidth={1.75} />
            </Button>
          </Tooltip>
          <Tooltip content={fullscreen ? "Küçült" : "Tam Ekran 3D"}>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={fullscreen ? "Küçült" : "Tam Ekran 3D"}
              onClick={() => setFullscreen((v) => !v)}
            >
              {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Engine selector via @malik/ui SegmentedControl */}
      {allowEngineSwitch && (
        <div className="aero-lab-switcher">
          <SegmentedControl
            value={engine}
            onChange={(val) => {
              setEngine(val as EngineModel3DId);
              setSelectedStation(null);
              setSelectedPartId(null);
            }}
            options={ENGINE_3D_CATALOG.map((item) => ({
              value: item.id,
              label: item.shortLabel
            }))}
          />
        </div>
      )}

      {/* Optional Predict-Observe-Explain (POE) Prompt */}
      {experimentPrompt && (
        <div className="aero-poe-bar">
          <Compass size={14} strokeWidth={1.85} className="aero-poe-icon" />
          <span>{experimentPrompt}</span>
        </div>
      )}

      {/* Split Studio Body: Left 3D WebGL Canvas + Right Control & Telemetry Rail */}
      <div className="aero-lab-split">
        <div className="aero-viewport-wrap">
          <div ref={canvasHostRef} className="aero-viewport-canvas" />

          {/* Live 3D-Projected Engineering Labels */}
          {showLabels && (
            <div className="aero-3d-labels-layer">
              {partOrder.map((pid) => {
                const meta = PART_CATALOG[pid];
                if (!meta) return null;
                const active = selectedPartId === pid || hoveredPart?.id === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    ref={(el) => {
                      if (el) labelElsRef.current.set(pid, el);
                      else labelElsRef.current.delete(pid);
                    }}
                    className={`aero-3d-pin ${active ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedPartId((prev) => (prev === pid ? null : pid));
                      if (meta.stationId) setSelectedStation(meta.stationId);
                    }}
                  >
                    <span className="aero-3d-pin-code">{meta.code}</span>
                    <span className="aero-3d-pin-name">{meta.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Floating Raycast Hover Tooltip */}
          {hoveredPart && hoveredMeta && (
            <div
              className="aero-3d-hover-card"
              style={{
                left: `${Math.min(Math.max(hoveredPart.x + 14, 12), 280)}px`,
                top: `${Math.max(hoveredPart.y - 12, 12)}px`
              }}
            >
              <div className="aero-3d-hover-top">
                <span className="aero-3d-hover-code">{hoveredMeta.code}</span>
                <strong>{hoveredMeta.name}</strong>
              </div>
              <div className="aero-3d-hover-en">{hoveredMeta.english}</div>
              <p className="aero-3d-hover-role">{hoveredMeta.role}</p>
            </div>
          )}

          <div className="aero-viewport-hint">
            Parçaların üstüne gel veya tıkla · Sürükle: Döndür
          </div>
          <div className="aero-viewport-hud">
            <span>{telemetry.rpm}</span>
            <span>EGT {telemetry.egt}</span>
            <span>{telemetry.bypassThrust}</span>
          </div>
        </div>

        <div className="aero-lab-rail">
          <div className="aero-rail-section">
            <div className="aero-slider-item">
              <span className="aero-slider-label">Gaz / İtki (Throttle)</span>
              <RangeSlider
                value={throttle}
                min={0}
                max={100}
                step={1}
                unit="%"
                onChange={(v) => setThrottle(v)}
              />
            </div>

            <div className="aero-slider-item">
              <span className="aero-slider-label">Patlatılmış (Exploded)</span>
              <RangeSlider
                value={exploded}
                min={0}
                max={100}
                step={1}
                unit="%"
                onChange={(v) => setExploded(v)}
              />
            </div>

            {engine === "turbofan" && (
              <div className="aero-slider-item">
                <span className="aero-slider-label">Baypas Oranı (BPR)</span>
                <RangeSlider
                  value={bypassRatio}
                  min={5}
                  max={12}
                  step={1}
                  unit=":1"
                  onChange={(v) => setBypassRatio(v)}
                />
              </div>
            )}

            {engine === "vtol" && (
              <div className="aero-slider-item">
                <span className="aero-slider-label">Vektör Açısı (0°–90°)</span>
                <RangeSlider
                  value={vtolAngle}
                  min={0}
                  max={90}
                  step={1}
                  unit="°"
                  onChange={(v) => setVtolAngle(v)}
                />
              </div>
            )}
          </div>

          <div className="aero-rail-section">
            <div className="aero-toggles-row">
              <Button
                size="sm"
                variant={cutaway ? "primary" : "secondary"}
                onClick={() => setCutaway((v) => !v)}
              >
                <Eye size={13} strokeWidth={1.75} />
                Kesit
              </Button>
              <Button
                size="sm"
                variant={showAirflow ? "primary" : "secondary"}
                onClick={() => setShowAirflow((v) => !v)}
              >
                <Wind size={13} strokeWidth={1.75} />
                Akış
              </Button>
              <Button
                size="sm"
                variant={showLabels ? "primary" : "secondary"}
                onClick={() => setShowLabels((v) => !v)}
              >
                <Tag size={13} strokeWidth={1.75} />
                Etiketler
              </Button>
              {engine === "turbofan" && (
                <Button
                  size="sm"
                  variant={reverser ? "primary" : "secondary"}
                  onClick={() => setReverser((v) => !v)}
                >
                  <Layers size={13} strokeWidth={1.75} />
                  Reverser
                </Button>
              )}
              {engine === "turbojet" && (
                <Button
                  size="sm"
                  variant={afterburner ? "primary" : "secondary"}
                  onClick={() => setAfterburner((v) => !v)}
                >
                  <Flame size={13} strokeWidth={1.75} />
                  Afterburner
                </Button>
              )}
            </div>
          </div>

          {/* Active Part Inspector Card */}
          {inspectedMeta && (
            <div className="aero-rail-section">
              <span className="aero-slider-label">Seçili Parça Görevi</span>
              <div className="aero-station-detail">
                <div className="aero-station-detail-top">
                  <strong>
                    {inspectedMeta.code} · {inspectedMeta.name}
                  </strong>
                  <Badge variant={inspectedMeta.zone === "Sıcak Bölge" ? "accent" : "neutral"}>
                    {inspectedMeta.zone}
                  </Badge>
                </div>
                <p className="aero-station-desc">{inspectedMeta.role}</p>
              </div>
            </div>
          )}

          {/* Station Profile (P, T, V) */}
          {(engine === "turbofan" || engine === "turbojet") && activeStationInfo && (
            <div className="aero-rail-section">
              <span className="aero-slider-label">
                İstasyon Profili · {activeStationInfo.label}
              </span>
              <div className="aero-station-bars">
                <div className="aero-bar-item">
                  <div className="aero-bar-head">
                    <span>Basınç</span>
                    <span>{activeStationInfo.pressureTrend}</span>
                  </div>
                  <Progress value={activeStationInfo.pressureLevel} />
                </div>
                <div className="aero-bar-item">
                  <div className="aero-bar-head">
                    <span>Sıcaklık</span>
                    <span>{activeStationInfo.temperatureTrend}</span>
                  </div>
                  <Progress value={activeStationInfo.temperatureLevel} variant="warning" />
                </div>
                <div className="aero-bar-item">
                  <div className="aero-bar-head">
                    <span>Eksenel Hız</span>
                    <span>{activeStationInfo.velocityTrend}</span>
                  </div>
                  <Progress value={activeStationInfo.velocityLevel} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Labeled Part Legend Below 3D Stage */}
      {partOrder.length > 0 && (
        <div className="aero-part-legend">
          {partOrder.map((pid) => {
            const meta = PART_CATALOG[pid];
            if (!meta) return null;
            const active = selectedPartId === pid || hoveredPart?.id === pid;
            return (
              <button
                key={pid}
                type="button"
                className={`aero-part-chip ${active ? "is-active" : ""}`}
                onMouseEnter={() => setSelectedPartId(pid)}
                onClick={() => {
                  setSelectedPartId((prev) => (prev === pid ? null : pid));
                  if (meta.stationId) setSelectedStation(meta.stationId);
                }}
              >
                <span className="aero-part-chip-code">{meta.code}</span>
                <span className="aero-part-chip-copy">
                  <strong>{meta.name}</strong>
                  <span>{meta.english}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  if (fullscreen) {
    return (
      <Modal
        open={fullscreen}
        onClose={() => setFullscreen(false)}
        title={title || activeCatalog.name}
        maxWidth={1040}
      >
        {stageContent}
      </Modal>
    );
  }

  return stageContent;
}

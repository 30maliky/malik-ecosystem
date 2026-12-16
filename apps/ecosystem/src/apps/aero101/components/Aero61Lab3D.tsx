import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Compass,
  Eye,
  Gauge,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Tag,
  Wind
} from "lucide-react";
import { Badge, Button, Modal, Progress, RangeSlider, Tooltip } from "@malik/ui";
import type { Aero61SceneId } from "../types";

export interface Aero61Lab3DProps {
  scene: Aero61SceneId;
  title: string;
  caption: string;
  experimentPrompt?: string;
}

interface Aero61PartMeta {
  id: string;
  code: string;
  name: string;
  english: string;
  zone: "Akış / Basınç" | "Atmosfer / Yapı" | "Ölçüm / Kuvvet";
  role: string;
}

const SCENE_PARTS: Record<Aero61SceneId, Aero61PartMeta[]> = {
  atmosphere: [
    {
      id: "earth",
      code: "01",
      name: "Deniz Seviyesi Referansı (0 km)",
      english: "ISA Sea Level Reference",
      zone: "Atmosfer / Yapı",
      role: "Standart deniz seviyesi: p₀ = 1013.25 mbar (≈ 10⁵ Pa), T₀ = 288.15 K (≈ 300 K), ρ₀ = 1.225 kg/m³, ses hızı a₀ ≈ 340 m/s."
    },
    {
      id: "troposphere",
      code: "02",
      name: "Troposfer & Bulut Katmanı (0–11 km)",
      english: "Troposphere (−6.5 K/km)",
      zone: "Atmosfer / Yapı",
      role: "Hava olaylarının gerçekleştiği alt katman. İrtifa arttıkça sıcaklık her km'de 6.5 K düşer, buna bağlı olarak ses hızı a = √(γRT) de azalır."
    },
    {
      id: "cabin",
      code: "03",
      name: "Yolcu Uçağı & Basınçlı Kabin",
      english: "Cruising Airliner & Pressurized Cabin",
      zone: "Ölçüm / Kuvvet",
      role: "10–13 km seyir irtifasında dış basınç 200 mbar'ın altına düşer. Kabin içi ~800 mbar'da tutularak yolcuların güvenliği sağlanır."
    },
    {
      id: "tropopause",
      code: "04",
      name: "Tropopoz & Stratosfer (11–20 km)",
      english: "Isothermal Tropopause (216.65 K)",
      zone: "Atmosfer / Yapı",
      role: "11–20 km arasında sıcaklık ~216.65 K (−56.5 °C) sabit kalır; yoğunluk ve basınç üstel olarak düşmeye devam eder."
    },
    {
      id: "molecules",
      code: "05",
      name: "Hava Molekülleri (%78 N₂ · %21 O₂ · %1 Ar)",
      english: "Air Gas Composition",
      zone: "Akış / Basınç",
      role: "Basınç moleküllerin yüzeye çarpmasıyla oluşur. İrtifa arttıkça birim hacimdeki molekül sayısı (yoğunluk ρ) belirgin biçimde seyrelir."
    }
  ],
  pitot: [
    {
      id: "stagnation",
      code: "01",
      name: "Durma Noktası (Stagnation Point)",
      english: "Nose Stagnation Orifice (V = 0)",
      zone: "Akış / Basınç",
      role: "Tüpün ucuna dik çarpan akış sıfır hıza yavaşlar; tüm kinetik enerji basınç enerjisine dönüşerek p₀ (Stagnation Pressure) ölçülür."
    },
    {
      id: "static-taps",
      code: "02",
      name: "Statik Basınç Delikleri (Static Taps)",
      english: "Circumferential Static Ports",
      zone: "Ölçüm / Kuvvet",
      role: "Akışa paralel yan yüzeyde yer alır; akışı durdurmadan yalnızca moleküllerin rastgele hareketinin oluşturduğu statik basıncı (p) ölçer."
    },
    {
      id: "inner-tube",
      code: "03",
      name: "İç Durma Kanalı & Dış Statik Kılıf",
      english: "Concentric Pitot–Static Chambers",
      zone: "Atmosfer / Yapı",
      role: "İki eş merkezli oda p₀ ve p basınçlarını birbirine karıştırmadan diferansiyel basınç sensörüne (manometreye) iletir."
    },
    {
      id: "manometer",
      code: "04",
      name: "Diferansiyel Basınç Ölçer (q = p₀ − p)",
      english: "Dynamic Pressure Transducer",
      zone: "Ölçüm / Kuvvet",
      role: "q = p₀ − p = ½ρV² farkını ölçer. Buradan uçağın hava hızı V = √(2(p₀ − p)/ρ) formülüyle anlık hesaplanır."
    }
  ],
  venturi: [
    {
      id: "station-1",
      code: "01",
      name: "İstasyon 1 — Giriş (A₁, v₁, p₁)",
      english: "Inlet Reference Section",
      zone: "Atmosfer / Yapı",
      role: "Akışın referans kesit alanı A₁ ile tünele girdiği bölge. Kütlesel debi ṁ = ρ·v₁·A₁ burada belirlenir."
    },
    {
      id: "station-2",
      code: "02",
      name: "İstasyon 2 — Dar Boğaz (A₂ < A₁)",
      english: "Converging Throat (v₂↑ ⇒ p₂↓)",
      zone: "Akış / Basınç",
      role: "Süreklilik gereği kesit daralınca akış hızlanır (v₂ > v₁). Bernoulli gereği kinetik enerji arttığı için statik basınç p₂ düşer — sıvı sütunu alçalır!"
    },
    {
      id: "station-3",
      code: "03",
      name: "İstasyon 3 — Genişleyen Çıkış (A₃ > A₁)",
      english: "Diverging Diffuser (v₃↓ ⇒ p₃↑)",
      zone: "Akış / Basınç",
      role: "Kesit genişledikçe hız düşer (v₃ < v₁ < v₂) ve kinetik enerji tekrar statik basınca dönüşerek p₃ yükselir — sıvı sütunu en yüksek seviyeye çıkar!"
    },
    {
      id: "piezometers",
      code: "04",
      name: "Piezometre Basınç Sütunları",
      english: "Static Pressure Columns",
      zone: "Ölçüm / Kuvvet",
      role: "Her istasyondaki statik basıncı görsel olarak kıyaslar: hızın en yüksek olduğu dar boğazda basınç sütunu en alçaktır."
    }
  ],
  magnus: [
    {
      id: "ball",
      code: "01",
      name: "Dönen Küre / Top (Spin ω)",
      english: "Spinning Sphere",
      zone: "Atmosfer / Yapı",
      role: "Top kendi ekseni etrafında dönerken yüzeyindeki sınır tabaka havayı dönüş yönünde sürükler ve akışı asimetrik hale getirir."
    },
    {
      id: "low-p",
      code: "02",
      name: "Hızlı Akış · Alçak Basınç Bölgesi",
      english: "Accelerated Side (V↑ ⇒ p↓)",
      zone: "Akış / Basınç",
      role: "Topun dönüş yönüyle gelen havanın aynı yönde olduğu tarafta akış hızlanır; Bernoulli gereği statik basınç düşer."
    },
    {
      id: "high-p",
      code: "03",
      name: "Yavaş Akış · Yüksek Basınç Bölgesi",
      english: "Decelerated Side (V↓ ⇒ p↑)",
      zone: "Akış / Basınç",
      role: "Topun yüzeyi gelen havaya ters yönde hareket ettiği için akış yavaşlar; Bernoulli gereği statik basınç artar."
    },
    {
      id: "force",
      code: "04",
      name: "Magnus Sapma Kuvveti & Yörünge",
      english: "Magnus Deflection Force",
      zone: "Ölçüm / Kuvvet",
      role: "Yüksek basınçtan alçak basınca doğru net bir yan/dik kuvvet doğar ve top düz çizgiden saparak kavis (falso) çizer."
    }
  ]
};

/** Exact International Standard Atmosphere (ISA) model up to 20 km */
function computeISA(altKm: number) {
  const h = Math.max(0, Math.min(20, altKm));
  const R = 287.05;
  const gamma = 1.4;
  let T: number;
  let pPa: number;
  if (h <= 11) {
    T = 288.15 - 6.5 * h;
    pPa = 101325 * Math.pow(T / 288.15, 5.25588);
  } else {
    T = 216.65;
    pPa = 22632.1 * Math.exp(-0.157688 * (h - 11));
  }
  const rho = pPa / (R * T);
  const a = Math.sqrt(gamma * R * T);
  return {
    altKm: h,
    T,
    TC: T - 273.15,
    pPa,
    pMbar: pPa / 100,
    rho,
    a
  };
}

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0d12);

  const mkPanel = (
    w: number,
    h: number,
    color: number,
    pos: [number, number, number],
    look: [number, number, number]
  ) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    envScene.add(m);
  };

  mkPanel(14, 7, 0xfff0dd, [0, 8, 5], [0, 0, 0]);
  mkPanel(10, 5, 0x7cb8ff, [-8, 3, -5], [0, 0, 0]);
  mkPanel(8, 4, 0xff9b33, [8, 2, 4], [0, 0, 0]);
  mkPanel(14, 14, 0x191d26, [0, -7, 0], [0, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function tagPart<T extends THREE.Object3D>(obj: T, partId: string): T {
  obj.userData.partId = partId;
  obj.traverse((child) => {
    if (!child.userData.partId) child.userData.partId = partId;
  });
  return obj;
}

function findPartId(obj: THREE.Object3D | null): string | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (typeof cur.userData?.partId === "string") return cur.userData.partId;
    cur = cur.parent;
  }
  return null;
}

function getHeroCamera(scene: Aero61SceneId): {
  theta: number;
  phi: number;
  radius: number;
  target: [number, number, number];
} {
  switch (scene) {
    case "atmosphere":
      return { theta: 0.55, phi: 1.28, radius: 10.5, target: [0, 0.8, 0] };
    case "pitot":
      return { theta: 0.45, phi: 1.32, radius: 9.2, target: [0, -0.35, 0] };
    case "venturi":
      return { theta: 0.34, phi: 1.34, radius: 10.8, target: [0, 0.7, 0] };
    case "magnus":
      return { theta: 0.42, phi: 1.32, radius: 9.0, target: [0, 0.1, 0] };
  }
}

export function Aero61Lab3D({
  scene: sceneId,
  title,
  caption,
  experimentPrompt
}: Aero61Lab3DProps) {
  const parts = SCENE_PARTS[sceneId];

  // Interactive physics parameters
  const [altitudeKm, setAltitudeKm] = useState(sceneId === "atmosphere" ? 11 : 0);
  const [airspeed, setAirspeed] = useState(sceneId === "pitot" ? 160 : 50);
  const [throatRatio, setThroatRatio] = useState(0.5); // A2 / A1 for Venturi (0.35..0.85)
  const [spinRate, setSpinRate] = useState(75); // -100..+100 for Magnus
  const [cutaway, setCutaway] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string>(parts[0]?.id ?? "");
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [projectedLabels, setProjectedLabels] = useState<
    Array<{ id: string; code: string; name: string; x: number; y: number }>
  >([]);

  const inlineStageRef = useRef<HTMLDivElement | null>(null);
  const modalStageRef = useRef<HTMLDivElement | null>(null);
  const resetCamRef = useRef<(() => void) | null>(null);

  // Live physics ref read smoothly inside animation loop
  const paramsRef = useRef({
    altitudeKm,
    airspeed,
    throatRatio,
    spinRate,
    cutaway,
    showLabels
  });
  paramsRef.current = {
    altitudeKm,
    airspeed,
    throatRatio,
    spinRate,
    cutaway,
    showLabels
  };

  // Derived real-time physics numbers for telemetry panel
  const telemetry = useMemo(() => {
    const isa = computeISA(altitudeKm);
    const q = 0.5 * isa.rho * airspeed * airspeed; // Pa
    const pStag = isa.pPa + q;
    const mach = airspeed / isa.a;

    // Venturi station physics (incompressible, A1 = 1.0, A2 = throatRatio, A3 = 1.35)
    const A1 = 1.0;
    const A2 = throatRatio;
    const A3 = 1.35;
    const v1 = airspeed;
    const v2 = v1 * (A1 / A2);
    const v3 = v1 * (A1 / A3);
    const rho0 = 1.225;
    const p1 = 101325;
    const p2 = p1 + 0.5 * rho0 * (v1 * v1 - v2 * v2);
    const p3 = p1 + 0.5 * rho0 * (v1 * v1 - v3 * v3);
    const mdot = rho0 * v1 * A1;

    // Magnus relative force
    const magnusDir = spinRate > 4 ? "Yukarı (Backspin)" : spinRate < -4 ? "Aşağı (Topspin)" : "Sıfır (Düz)";
    const magnusMag = Math.abs(spinRate / 100) * (airspeed / 50);

    return {
      isa,
      q,
      pStag,
      mach,
      v1,
      v2,
      v3,
      p1,
      p2,
      p3,
      A1,
      A2,
      A3,
      mdot,
      magnusDir,
      magnusMag
    };
  }, [altitudeKm, airspeed, throatRatio, spinRate]);

  // ===== THREE.JS SCENE LIFECYCLE =====
  useEffect(() => {
    const host = fullscreen ? modalStageRef.current : inlineStageRef.current;
    if (!host) return;

    const width = Math.max(280, host.clientWidth || 640);
    const height = Math.max(240, host.clientHeight || 380);

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(0x0c0e13);
    threeScene.fog = new THREE.FogExp2(0x0c0e13, 0.022);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    const envTex = createStudioEnvironment(renderer);
    threeScene.environment = envTex;

    // Studio lighting rig
    threeScene.add(new THREE.AmbientLight(0xdbe6ff, 0.42));
    const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.1);
    keyLight.position.set(7, 9, 8);
    threeScene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x5ea9ff, 1.35);
    rimLight.position.set(-8, 4, -6);
    threeScene.add(rimLight);
    const accentLight = new THREE.PointLight(0xff9000, 1.4, 18);
    accentLight.position.set(2, 2.5, 4);
    threeScene.add(accentLight);

    // Subtle engineering grid floor (for pitot / venturi / magnus)
    if (sceneId !== "atmosphere") {
      const grid = new THREE.GridHelper(18, 22, 0x262c38, 0x171b24);
      grid.position.y = -2.35;
      threeScene.add(grid);
    }

    // Orbit camera controller
    const hero = getHeroCamera(sceneId);
    const camState = {
      theta: hero.theta,
      phi: hero.phi,
      radius: hero.radius,
      targetTheta: hero.theta,
      targetPhi: hero.phi,
      targetRadius: hero.radius,
      target: new THREE.Vector3(...hero.target)
    };
    resetCamRef.current = () => {
      camState.targetTheta = hero.theta;
      camState.targetPhi = hero.phi;
      camState.targetRadius = hero.radius;
    };

    const root = new THREE.Group();
    threeScene.add(root);

    // Shared PBR materials
    const metalSteel = new THREE.MeshStandardMaterial({
      color: 0xd0d7e2,
      metalness: 0.88,
      roughness: 0.22
    });
    const metalDark = new THREE.MeshStandardMaterial({
      color: 0x384152,
      metalness: 0.78,
      roughness: 0.34
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xff9000,
      emissive: 0xff6a00,
      emissiveIntensity: 0.45,
      metalness: 0.35,
      roughness: 0.32
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x9ecbff,
      transparent: true,
      opacity: 0.2,
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.25,
      depthWrite: false
    });

    // Anchors for projected 3D labels
    const labelAnchors = new Map<string, THREE.Vector3>();
    const dynamicUpdates: Array<(t: number, dt: number) => void> = [];

    // =========================================================================
    // SCENE 1: ATMOSPHERE & PRESSURIZED CABIN
    // =========================================================================
    if (sceneId === "atmosphere") {
      // Curved Earth surface
      const earthGeo = new THREE.SphereGeometry(18, 64, 40, 0, Math.PI * 2, 0, 0.52);
      const earthMat = new THREE.MeshStandardMaterial({
        color: 0x17395c,
        metalness: 0.25,
        roughness: 0.65
      });
      const earth = tagPart(new THREE.Mesh(earthGeo, earthMat), "earth");
      earth.position.y = -18.8;
      root.add(earth);

      // Subtle glowing horizon ring
      const horizonRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.8, 0.03, 12, 72),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.45 })
      );
      horizonRing.rotation.x = Math.PI / 2;
      horizonRing.position.y = -0.8;
      root.add(horizonRing);

      // Altitude ruler pole on the left
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 5.2, 12),
        metalDark
      );
      pole.position.set(-3.6, 1.8, 0);
      root.add(pole);

      // Strata translucent rings (Troposphere 0-11km, Tropopause 11-13km, Stratosphere 13-20km)
      const tropoBand = tagPart(
        new THREE.Mesh(
          new THREE.CylinderGeometry(3.7, 4.1, 2.5, 48, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.08,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        ),
        "troposphere"
      );
      tropoBand.position.y = 0.55;
      root.add(tropoBand);

      const tropopauseRing = tagPart(
        new THREE.Mesh(
          new THREE.TorusGeometry(3.65, 0.035, 12, 64),
          new THREE.MeshBasicMaterial({ color: 0xff9000, transparent: true, opacity: 0.72 })
        ),
        "tropopause"
      );
      tropopauseRing.rotation.x = Math.PI / 2;
      tropopauseRing.position.y = 1.95; // ~11 km
      root.add(tropopauseRing);

      const stratoBand = tagPart(
        new THREE.Mesh(
          new THREE.CylinderGeometry(3.4, 3.7, 2.1, 48, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0x6366f1,
            transparent: true,
            opacity: 0.08,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        ),
        "tropopause"
      );
      stratoBand.position.y = 3.05;
      root.add(stratoBand);

      // Soft cumulus clouds in troposphere (~2 km)
      const cloudGroup = tagPart(new THREE.Group(), "troposphere");
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xdde7f5,
        roughness: 0.9,
        metalness: 0.0,
        transparent: true,
        opacity: 0.7
      });
      const cloudCoords: Array<[number, number, number, number]> = [
        [-2.1, 0.0, -1.2, 0.36],
        [-1.7, 0.08, -1.1, 0.28],
        [-2.4, -0.05, -1.0, 0.26],
        [1.9, 0.15, 1.3, 0.34],
        [2.3, 0.22, 1.15, 0.28],
        [0.4, 0.05, -2.1, 0.32]
      ];
      for (const [cx, cy, cz, cr] of cloudCoords) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 14, 12), cloudMat);
        puff.scale.set(1.4, 0.65, 1.0);
        puff.position.set(cx, cy, cz);
        cloudGroup.add(puff);
      }
      root.add(cloudGroup);

      // 3D Commercial Airliner with glowing pressurized cabin
      const plane = tagPart(new THREE.Group(), "cabin");
      const fuselage = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.24, 1.85, 12, 24),
        new THREE.MeshStandardMaterial({ color: 0xe6ecf5, metalness: 0.45, roughness: 0.25 })
      );
      fuselage.rotation.z = Math.PI / 2;
      plane.add(fuselage);

      // Glowing pressurized cabin window strip & interior aura
      const cabinGlowMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 0.9,
        roughness: 0.2
      });
      const cabinCore = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.17, 1.35, 8, 16),
        cabinGlowMat
      );
      cabinCore.rotation.z = Math.PI / 2;
      cabinCore.position.y = 0.09;
      plane.add(cabinCore);

      // Swept wings
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0.36);
      wingShape.lineTo(1.75, -0.35);
      wingShape.lineTo(1.75, -0.58);
      wingShape.lineTo(0, -0.22);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.05, bevelEnabled: false });
      const rightWing = new THREE.Mesh(wingGeo, metalSteel);
      rightWing.rotation.x = Math.PI / 2;
      rightWing.position.set(-0.1, -0.02, 0.12);
      plane.add(rightWing);

      const leftWing = rightWing.clone();
      leftWing.scale.y = -1;
      leftWing.rotation.x = -Math.PI / 2;
      leftWing.position.set(-0.1, 0.03, -0.12);
      plane.add(leftWing);

      // Vertical & horizontal tail
      const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, 0.05), accentMat);
      vTail.position.set(-0.98, 0.34, 0);
      vTail.rotation.z = 0.32;
      plane.add(vTail);

      const hTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.96), metalSteel);
      hTail.position.set(-1.02, 0.08, 0);
      plane.add(hTail);

      // Twin underwing engines
      for (const zSign of [-1, 1]) {
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.38, 16), metalDark);
        eng.rotation.z = Math.PI / 2;
        eng.position.set(0.12, -0.14, zSign * 0.62);
        plane.add(eng);
      }

      root.add(plane);

      // 300 Gas Molecules (78% N2 blue, 21% O2 amber, 1% Ar/CO2 violet)
      const molCount = 300;
      const molGeo = new THREE.SphereGeometry(0.048, 8, 8);
      const molMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.25,
        metalness: 0.15
      });
      const molMesh = tagPart(new THREE.InstancedMesh(molGeo, molMat, molCount), "molecules");
      const molData: Array<{
        angle: number;
        rad: number;
        baseY: number;
        speed: number;
        phase: number;
        minDensity: number;
      }> = [];
      const tmpColor = new THREE.Color();
      for (let i = 0; i < molCount; i++) {
        // Composition coloring: 78% N2, 21% O2, 1% Ar/CO2
        const frac = i / molCount;
        if (frac < 0.78) tmpColor.setHex(0x60a5fa);
        else if (frac < 0.99) tmpColor.setHex(0xff9000);
        else tmpColor.setHex(0xc084fc);
        molMesh.setColorAt(i, tmpColor);

        // Concentrate molecules exponentially toward lower altitudes
        const u = Math.random();
        const y = -0.6 + Math.pow(u, 1.55) * 4.7;
        molData.push({
          angle: Math.random() * Math.PI * 2,
          rad: 1.05 + Math.random() * 2.55,
          baseY: y,
          speed: 0.35 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          minDensity: Math.random()
        });
      }
      if (molMesh.instanceColor) molMesh.instanceColor.needsUpdate = true;
      root.add(molMesh);

      const dummy = new THREE.Object3D();
      labelAnchors.set("earth", new THREE.Vector3(-2.6, -0.75, 1.4));
      labelAnchors.set("troposphere", new THREE.Vector3(-2.8, 0.7, 0.5));
      labelAnchors.set("cabin", new THREE.Vector3(0, 1.95, 0));
      labelAnchors.set("tropopause", new THREE.Vector3(2.9, 2.0, 0.5));
      labelAnchors.set("molecules", new THREE.Vector3(2.2, 0.2, 1.8));

      dynamicUpdates.push((t) => {
        const { altitudeKm: alt } = paramsRef.current;
        const isa = computeISA(alt);
        const planeY = -0.55 + (alt / 20) * 4.55;
        plane.position.y = THREE.MathUtils.lerp(plane.position.y, planeY, 0.12);
        plane.position.z = Math.sin(t * 0.9) * 0.08;
        plane.rotation.z = Math.sin(t * 0.7) * 0.02;
        labelAnchors.set("cabin", new THREE.Vector3(0.2, plane.position.y + 0.55, 0));

        // Cabin pressurization color cue: green below 10 km, glowing amber warning above 10 km (<200 mbar)
        const needPress = isa.pMbar < 265;
        cabinGlowMat.color.setHex(needPress ? 0xff9000 : 0x22c55e);
        cabinGlowMat.emissive.setHex(needPress ? 0xff6a00 : 0x16a34a);
        cabinGlowMat.emissiveIntensity = needPress ? 0.95 + Math.sin(t * 5) * 0.25 : 0.7;

        // Update gas molecules: vibrate & subtly drift; highlight local density around plane
        for (let i = 0; i < molCount; i++) {
          const m = molData[i]!;
          const ang = m.angle + t * 0.18 * m.speed;
          const x = Math.cos(ang) * m.rad;
          const z = Math.sin(ang) * m.rad;
          const y = m.baseY + Math.sin(t * 2.2 * m.speed + m.phase) * 0.09;
          const distFromPlane = Math.abs(y - plane.position.y);
          const scale = distFromPlane < 0.7 ? 1.25 : 0.85;
          dummy.position.set(x, y, z);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          molMesh.setMatrixAt(i, dummy.matrix);
        }
        molMesh.instanceMatrix.needsUpdate = true;
      });
    }

    // =========================================================================
    // SCENE 2: PITOT-STATIC TUBE & MANOMETER
    // =========================================================================
    if (sceneId === "pitot") {
      // Outer concentric static sleeve (cutaway half-cylinder when cutaway=true)
      const outerLen = 4.2;
      const outerFull = tagPart(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.46, 0.46, outerLen, 36, 1, true, 0, Math.PI * 2),
          metalSteel
        ),
        "inner-tube"
      );
      outerFull.rotation.z = Math.PI / 2;
      outerFull.position.x = 0.65;
      root.add(outerFull);

      const outerCut = tagPart(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.46, 0.46, outerLen, 36, 1, true, Math.PI * 0.35, Math.PI * 1.3),
          metalSteel.clone()
        ),
        "inner-tube"
      );
      (outerCut.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      outerCut.rotation.z = Math.PI / 2;
      outerCut.position.x = 0.65;
      root.add(outerCut);

      // Hemispherical aerodynamic nose cone with open stagnation orifice
      const nosePts = [
        new THREE.Vector2(0.14, 0),
        new THREE.Vector2(0.24, 0.08),
        new THREE.Vector2(0.38, 0.3),
        new THREE.Vector2(0.46, 0.65)
      ];
      const noseMesh = tagPart(
        new THREE.Mesh(new THREE.LatheGeometry(nosePts, 36), metalSteel),
        "stagnation"
      );
      noseMesh.rotation.z = -Math.PI / 2;
      noseMesh.position.x = -2.1;
      root.add(noseMesh);

      // Inner stagnation tube (visible in cutaway)
      const innerTube = tagPart(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.15, 4.75, 24),
          new THREE.MeshStandardMaterial({
            color: 0xff9000,
            emissive: 0xd95f00,
            emissiveIntensity: 0.35,
            metalness: 0.55,
            roughness: 0.25
          })
        ),
        "inner-tube"
      );
      innerTube.rotation.z = Math.PI / 2;
      innerTube.position.x = 0.32;
      root.add(innerTube);

      // Glowing Stagnation Point sphere right at the nose orifice (V = 0!)
      const stagGlowMat = new THREE.MeshStandardMaterial({
        color: 0xff9000,
        emissive: 0xff6b00,
        emissiveIntensity: 1.4,
        roughness: 0.15
      });
      const stagPoint = tagPart(new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 20), stagGlowMat), "stagnation");
      stagPoint.position.set(-2.12, 0, 0);
      root.add(stagPoint);

      // Static pressure ports (taps) around outer sleeve
      const staticTapsGroup = tagPart(new THREE.Group(), "static-taps");
      for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const tap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.065, 0.12, 16),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.8
          })
        );
        tap.position.set(-0.25, Math.cos(ang) * 0.45, Math.sin(ang) * 0.45);
        tap.rotation.x = ang;
        staticTapsGroup.add(tap);
      }
      root.add(staticTapsGroup);

      // Vertical mounting strut & Differential U-Tube Manometer below
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.5, 24), metalDark);
      strut.position.set(2.4, -0.95, 0);
      root.add(strut);

      const manometerGroup = tagPart(new THREE.Group(), "manometer");
      const baseBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 0.8), metalDark);
      baseBox.position.set(0.3, -2.05, 0);
      manometerGroup.add(baseBox);

      // Left column (Stagnation p0) & Right column (Static p) glass cylinders
      const colLeftGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 20), glassMat);
      colLeftGlass.position.set(-0.35, -1.2, 0.25);
      manometerGroup.add(colLeftGlass);

      const colRightGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 20), glassMat);
      colRightGlass.position.set(0.95, -1.2, 0.25);
      manometerGroup.add(colRightGlass);

      const colLeftFluid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 1.0, 18),
        new THREE.MeshStandardMaterial({ color: 0xff9000, emissive: 0xff6a00, emissiveIntensity: 0.7 })
      );
      colLeftFluid.position.set(-0.35, -1.4, 0.25);
      manometerGroup.add(colLeftFluid);

      const colRightFluid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 1.0, 18),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
      );
      colRightFluid.position.set(0.95, -1.4, 0.25);
      manometerGroup.add(colRightFluid);
      root.add(manometerGroup);

      // 220 Live Airflow Particles approaching Pitot nose
      const pCount = 220;
      const pGeo = new THREE.SphereGeometry(0.042, 8, 8);
      const pMesh = new THREE.InstancedMesh(
        pGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
        pCount
      );
      const pData: Array<{ x: number; y: number; z: number; isCenter: boolean }> = [];
      for (let i = 0; i < pCount; i++) {
        const isCenter = i < 28;
        const y = isCenter ? (Math.random() - 0.5) * 0.22 : (Math.random() > 0.5 ? 1 : -1) * (0.62 + Math.random() * 1.1);
        const z = (Math.random() - 0.5) * (isCenter ? 0.22 : 1.6);
        pData.push({ x: -4.8 + Math.random() * 8.4, y, z, isCenter });
      }
      root.add(pMesh);

      const dummy = new THREE.Object3D();
      const colFast = new THREE.Color(0x38bdf8);
      const colStag = new THREE.Color(0xff9000);
      const tmpC = new THREE.Color();

      labelAnchors.set("stagnation", new THREE.Vector3(-2.15, 0.55, 0));
      labelAnchors.set("static-taps", new THREE.Vector3(-0.25, 0.85, 0));
      labelAnchors.set("inner-tube", new THREE.Vector3(1.15, 0.72, 0));
      labelAnchors.set("manometer", new THREE.Vector3(0.3, -1.5, 0.6));

      dynamicUpdates.push((t, dt) => {
        const { airspeed: v, altitudeKm: alt, cutaway: isCut } = paramsRef.current;
        outerFull.visible = !isCut;
        outerCut.visible = isCut;

        const isa = computeISA(alt);
        const qNorm = Math.min(1, (0.5 * isa.rho * v * v) / 38000);

        // Animate differential manometer columns (p0 rises, static stays reference)
        const hStag = 0.35 + qNorm * 0.95;
        const hStat = 0.35;
        colLeftFluid.scale.y = hStag;
        colLeftFluid.position.y = -1.9 + hStag * 0.5;
        colRightFluid.scale.y = hStat;
        colRightFluid.position.y = -1.9 + hStat * 0.5;

        stagGlowMat.emissiveIntensity = 1.0 + qNorm * 1.2 + Math.sin(t * 5) * 0.2;

        const speedScale = 1.6 + (v / 260) * 5.2;
        for (let i = 0; i < pCount; i++) {
          const p = pData[i]!;
          if (p.isCenter) {
            // Decelerates smoothly toward x = -2.18 (Stagnation point!)
            const distToNose = Math.max(0.05, -2.16 - p.x);
            const slowFactor = Math.min(1, distToNose / 1.4);
            p.x += dt * speedScale * (0.12 + 0.88 * slowFactor);
            if (p.x > -2.16) p.x = -4.8;
            tmpC.copy(colStag).lerp(colFast, slowFactor);
          } else {
            p.x += dt * speedScale;
            if (p.x > 3.6) p.x = -4.8;
            tmpC.copy(colFast);
          }
          dummy.position.set(p.x, p.y, p.z);
          dummy.scale.set(p.isCenter ? 1.15 : 1.7, 0.75, 0.75);
          dummy.updateMatrix();
          pMesh.setMatrixAt(i, dummy.matrix);
          pMesh.setColorAt(i, tmpC);
        }
        pMesh.instanceMatrix.needsUpdate = true;
        if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
      });
    }

    // =========================================================================
    // SCENE 3: VENTURI / CONTINUITY & BERNOULLI FLOW TUNNEL
    // =========================================================================
    if (sceneId === "venturi") {
      // Helper: radius along duct x in [-3.4, +3.4]
      const ductRadius = (x: number, ratio: number) => {
        const r1 = 1.05; // Station 1 (x = -2.4)
        const r2 = r1 * Math.sqrt(ratio); // Station 2 throat (x = 0)
        const r3 = r1 * Math.sqrt(1.35); // Station 3 diffuser (x = +2.4)
        if (x < 0) {
          const s = Math.max(0, Math.min(1, (x + 2.4) / 2.4));
          const ease = 0.5 - 0.5 * Math.cos(s * Math.PI);
          return THREE.MathUtils.lerp(r1, r2, ease);
        } else {
          const s = Math.max(0, Math.min(1, x / 2.4));
          const ease = 0.5 - 0.5 * Math.cos(s * Math.PI);
          return THREE.MathUtils.lerp(r2, r3, ease);
        }
      };

      const buildDuctGeo = (ratio: number) => {
        const pts: THREE.Vector2[] = [];
        for (let i = 0; i <= 40; i++) {
          const x = -3.2 + (i / 40) * 6.4;
          pts.push(new THREE.Vector2(ductRadius(x, ratio), x));
        }
        const geo = new THREE.LatheGeometry(pts, 40);
        geo.rotateZ(-Math.PI / 2);
        return geo;
      };

      const ductMesh = new THREE.Mesh(buildDuctGeo(paramsRef.current.throatRatio), glassMat);
      root.add(ductMesh);

      // Glowing measurement station rings A1, A2, A3
      const mkRing = (partId: string, color: number) =>
        tagPart(
          new THREE.Mesh(
            new THREE.TorusGeometry(1.0, 0.045, 14, 48),
            new THREE.MeshStandardMaterial({
              color,
              emissive: color,
              emissiveIntensity: 0.75,
              roughness: 0.25
            })
          ),
          partId
        );

      const ring1 = mkRing("station-1", 0x38bdf8);
      ring1.rotation.y = Math.PI / 2;
      ring1.position.x = -2.4;
      root.add(ring1);

      const ring2 = mkRing("station-2", 0xff9000);
      ring2.rotation.y = Math.PI / 2;
      ring2.position.x = 0;
      root.add(ring2);

      const ring3 = mkRing("station-3", 0x22c55e);
      ring3.rotation.y = Math.PI / 2;
      ring3.position.x = 2.4;
      root.add(ring3);

      // 3 Vertical Piezometer Pressure Columns above A1, A2, A3
      const piezoGroup = tagPart(new THREE.Group(), "piezometers");
      const mkPiezo = (x: number, color: number) => {
        const g = new THREE.Group();
        g.position.set(x, 1.0, 0);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 20), glassMat);
        tube.position.y = 1.1;
        g.add(tube);
        const liquid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.105, 0.105, 1.0, 18),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55 })
        );
        liquid.position.y = 0.5;
        g.add(liquid);
        piezoGroup.add(g);
        return { g, liquid };
      };
      const pz1 = mkPiezo(-2.4, 0x38bdf8);
      const pz2 = mkPiezo(0, 0xff9000);
      const pz3 = mkPiezo(2.4, 0x22c55e);
      root.add(piezoGroup);

      // 340 Continuity-obeying 3D particles
      const pCount = 340;
      const pMesh = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.048, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
        pCount
      );
      const pData: Array<{ x: number; rFrac: number; ang: number }> = [];
      for (let i = 0; i < pCount; i++) {
        pData.push({
          x: -3.2 + Math.random() * 6.4,
          rFrac: 0.1 + Math.random() * 0.78,
          ang: Math.random() * Math.PI * 2
        });
      }
      root.add(pMesh);

      const dummy = new THREE.Object3D();
      const colSlow = new THREE.Color(0x22c55e);
      const colMid = new THREE.Color(0x38bdf8);
      const colFast = new THREE.Color(0xff9000);
      const tmpC = new THREE.Color();
      let lastRatio = paramsRef.current.throatRatio;

      labelAnchors.set("station-1", new THREE.Vector3(-2.4, -1.35, 0));
      labelAnchors.set("station-2", new THREE.Vector3(0, -1.25, 0));
      labelAnchors.set("station-3", new THREE.Vector3(2.4, -1.5, 0));
      labelAnchors.set("piezometers", new THREE.Vector3(0, 3.0, 0));

      dynamicUpdates.push((_, dt) => {
        const { throatRatio: ratio, airspeed: vIn } = paramsRef.current;
        if (Math.abs(ratio - lastRatio) > 0.005) {
          ductMesh.geometry.dispose();
          ductMesh.geometry = buildDuctGeo(ratio);
          lastRatio = ratio;
        }

        const r1 = ductRadius(-2.4, ratio);
        const r2 = ductRadius(0, ratio);
        const r3 = ductRadius(2.4, ratio);
        ring1.scale.setScalar(r1);
        ring2.scale.setScalar(r2);
        ring3.scale.setScalar(r3);

        pz1.g.position.y = r1;
        pz2.g.position.y = r2;
        pz3.g.position.y = r3;

        // Pressure heights visually illustrate V↑ ⇒ p↓
        const vFactor = Math.min(1, vIn / 120);
        const h1 = 1.15;
        const drop2 = Math.min(0.95, ((1 / (ratio * ratio) - 1) * 0.22 + 0.15) * (0.4 + 0.6 * vFactor));
        const h2 = Math.max(0.18, h1 - drop2);
        const h3 = Math.min(2.0, h1 + 0.32 * (0.4 + 0.6 * vFactor));

        pz1.liquid.scale.y = h1;
        pz1.liquid.position.y = h1 * 0.5;
        pz2.liquid.scale.y = h2;
        pz2.liquid.position.y = h2 * 0.5;
        pz3.liquid.scale.y = h3;
        pz3.liquid.position.y = h3 * 0.5;

        const baseSpeed = 1.2 + (vIn / 120) * 2.6;
        for (let i = 0; i < pCount; i++) {
          const p = pData[i]!;
          const rad = ductRadius(p.x, ratio);
          const areaRatio = (r1 * r1) / (rad * rad); // Continuity: v(x) = v1 * (A1/A(x))
          p.x += dt * baseSpeed * areaRatio;
          if (p.x > 3.2) p.x = -3.2;

          const rr = rad * p.rFrac;
          dummy.position.set(p.x, Math.cos(p.ang) * rr, Math.sin(p.ang) * rr);
          dummy.scale.set(0.9 + areaRatio * 0.7, 0.75, 0.75);
          dummy.updateMatrix();
          pMesh.setMatrixAt(i, dummy.matrix);

          if (areaRatio >= 1) {
            tmpC.copy(colMid).lerp(colFast, Math.min(1, (areaRatio - 1) / 1.4));
          } else {
            tmpC.copy(colSlow).lerp(colMid, Math.max(0, (areaRatio - 0.65) / 0.35));
          }
          pMesh.setColorAt(i, tmpC);
        }
        pMesh.instanceMatrix.needsUpdate = true;
        if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
      });
    }

    // =========================================================================
    // SCENE 4: BERNOULLI & MAGNUS EFFECT (SPINNING BALL)
    // =========================================================================
    if (sceneId === "magnus") {
      const ballGroup = tagPart(new THREE.Group(), "ball");
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 36, 36),
        new THREE.MeshStandardMaterial({ color: 0xe9edf5, roughness: 0.42, metalness: 0.1 })
      );
      ballGroup.add(sphere);

      // Stitched red seam rings so rotation direction is super clear
      const seamMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.35,
        roughness: 0.4
      });
      const seam1 = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.032, 10, 48), seamMat);
      seam1.rotation.y = Math.PI / 4;
      ballGroup.add(seam1);
      const seam2 = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.032, 10, 48), seamMat);
      seam2.rotation.y = -Math.PI / 4;
      ballGroup.add(seam2);
      root.add(ballGroup);

      // Pressure zone halos above & below ball
      const lowPZone = tagPart(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.65, 24, 18),
          new THREE.MeshBasicMaterial({
            color: 0xff9000,
            transparent: true,
            opacity: 0.22,
            depthWrite: false
          })
        ),
        "low-p"
      );
      lowPZone.scale.set(1.5, 0.55, 1.0);
      lowPZone.position.set(0, 1.35, 0);
      root.add(lowPZone);

      const highPZone = tagPart(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.65, 24, 18),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.22,
            depthWrite: false
          })
        ),
        "high-p"
      );
      highPZone.scale.set(1.5, 0.55, 1.0);
      highPZone.position.set(0, -1.35, 0);
      root.add(highPZone);

      // Dynamic 3D Magnus Deflection Force Arrow
      const forceGroup = tagPart(new THREE.Group(), "force");
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.4, 16), accentMat);
      shaft.position.y = 0.7;
      forceGroup.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 20), accentMat);
      tip.position.y = 1.55;
      forceGroup.add(tip);
      root.add(forceGroup);

      // 240 deflected streamline particles around the spinning sphere
      const pCount = 240;
      const pMesh = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.042, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
        pCount
      );
      const pData: Array<{ x: number; y0: number; z0: number }> = [];
      for (let i = 0; i < pCount; i++) {
        const layer = (i % 12) - 5.5;
        pData.push({
          x: -4.2 + Math.random() * 8.4,
          y0: layer * 0.42,
          z0: ((Math.floor(i / 12) % 4) - 1.5) * 0.48
        });
      }
      root.add(pMesh);

      const dummy = new THREE.Object3D();
      const cFast = new THREE.Color(0xff9000);
      const cSlow = new THREE.Color(0x38bdf8);
      const tmpC = new THREE.Color();

      labelAnchors.set("ball", new THREE.Vector3(0, 0, 1.05));
      labelAnchors.set("low-p", new THREE.Vector3(0, 1.5, 0));
      labelAnchors.set("high-p", new THREE.Vector3(0, -1.5, 0));
      labelAnchors.set("force", new THREE.Vector3(0.75, 2.0, 0));

      dynamicUpdates.push((_, dt) => {
        const { spinRate: spin, airspeed: v } = paramsRef.current;
        const spinNorm = spin / 100; // +1 backspin (upward lift), -1 topspin (downward)
        ballGroup.rotation.z += dt * spinNorm * 7.5;

        // Position low/high pressure zones according to spin sign
        const sign = spinNorm >= 0 ? 1 : -1;
        lowPZone.position.y = sign * 1.32;
        highPZone.position.y = -sign * 1.32;
        const absSpin = Math.abs(spinNorm);
        (lowPZone.material as THREE.MeshBasicMaterial).opacity = 0.06 + absSpin * 0.24;
        (highPZone.material as THREE.MeshBasicMaterial).opacity = 0.06 + absSpin * 0.24;

        labelAnchors.set("low-p", new THREE.Vector3(-1.3, sign * 1.45, 0));
        labelAnchors.set("high-p", new THREE.Vector3(-1.3, -sign * 1.45, 0));

        // Scale & orient Magnus force arrow
        forceGroup.visible = absSpin > 0.04;
        forceGroup.rotation.z = spinNorm >= 0 ? 0 : Math.PI;
        forceGroup.position.y = sign * 0.98;
        const arrowScale = 0.35 + absSpin * 0.85 * (0.5 + (v / 100) * 0.7);
        forceGroup.scale.set(1, arrowScale, 1);
        labelAnchors.set("force", new THREE.Vector3(0.55, sign * (1.2 + arrowScale * 1.3), 0));

        const baseSpeed = 1.8 + (v / 100) * 3.8;
        for (let i = 0; i < pCount; i++) {
          const p = pData[i]!;
          const dist2 = p.x * p.x + p.y0 * p.y0;
          const near = Math.exp(-dist2 / 2.2);
          // Side moving with spin accelerates; opposing side slows
          const sameSide = p.y0 * spinNorm > 0 ? 1 : -1;
          const localSpeed = baseSpeed * (1 + sameSide * absSpin * near * 0.65);

          p.x += dt * localSpeed;
          if (p.x > 4.2) p.x = -4.2;

          // Potential-flow bump around sphere + wake deflection opposite to Magnus force
          const bumpY = (p.y0 >= 0 ? 1 : -1) * Math.exp(-(p.x * p.x) / 1.2) * Math.exp(-(p.y0 * p.y0) / 1.5) * 0.68;
          const wakeDeflect = p.x > 0 ? -spinNorm * Math.min(1, p.x / 3.2) * 0.75 * Math.exp(-(p.y0 * p.y0) / 4.5) : 0;

          dummy.position.set(p.x, p.y0 + bumpY + wakeDeflect, p.z0);
          dummy.scale.set(1.2 + (localSpeed / baseSpeed) * 0.5, 0.7, 0.7);
          dummy.updateMatrix();
          pMesh.setMatrixAt(i, dummy.matrix);

          const tCol = THREE.MathUtils.clamp(0.5 + sameSide * absSpin * near * 0.75, 0, 1);
          tmpC.copy(cSlow).lerp(cFast, tCol);
          pMesh.setColorAt(i, tmpC);
        }
        pMesh.instanceMatrix.needsUpdate = true;
        if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
      });
    }

    // ===== POINTER ORBIT + RAYCASTING =====
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragging = false;
    let movedDist = 0;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      movedDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        movedDist += Math.hypot(dx, dy);
        lastX = e.clientX;
        lastY = e.clientY;
        camState.targetTheta -= dx * 0.008;
        camState.targetPhi = THREE.MathUtils.clamp(camState.targetPhi - dy * 0.007, 0.35, 2.35);
        return;
      }

      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(root.children, true);
      const hitId = hits.length > 0 ? findPartId(hits[0]!.object) : null;
      setHoveredPartId(hitId);
      if (hitId) {
        setHoverPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        renderer.domElement.style.cursor = "pointer";
      } else {
        renderer.domElement.style.cursor = "grab";
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragging && movedDist < 6) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(root.children, true);
        const hitId = hits.length > 0 ? findPartId(hits[0]!.object) : null;
        if (hitId) setSelectedPartId(hitId);
      }
      dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camState.targetRadius = THREE.MathUtils.clamp(
        camState.targetRadius + e.deltaY * 0.006,
        5.0,
        17.5
      );
    };

    const onLeave = () => setHoveredPartId(null);

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointerleave", onLeave);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const w = Math.max(240, host.clientWidth);
      const h = Math.max(220, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    // Animation loop + 3D projected label sync
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    let frameId = 0;
    let labelTick = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;

      camState.theta = THREE.MathUtils.lerp(camState.theta, camState.targetTheta, 0.1);
      camState.phi = THREE.MathUtils.lerp(camState.phi, camState.targetPhi, 0.1);
      camState.radius = THREE.MathUtils.lerp(camState.radius, camState.targetRadius, 0.1);

      camera.position.set(
        camState.target.x + camState.radius * Math.sin(camState.phi) * Math.sin(camState.theta),
        camState.target.y + camState.radius * Math.cos(camState.phi),
        camState.target.z + camState.radius * Math.sin(camState.phi) * Math.cos(camState.theta)
      );
      camera.lookAt(camState.target);

      for (const fn of dynamicUpdates) fn(t, dt);
      renderer.render(threeScene, camera);

      if (paramsRef.current.showLabels && ++labelTick % 3 === 0) {
        const w = host.clientWidth || 640;
        const h = host.clientHeight || 380;
        const next: Array<{ id: string; code: string; name: string; x: number; y: number }> = [];
        for (const p of parts) {
          const anchor = labelAnchors.get(p.id);
          if (!anchor) continue;
          projVec.copy(anchor).project(camera);
          if (projVec.z > 1) continue;
          const x = (projVec.x * 0.5 + 0.5) * w;
          const y = (-projVec.y * 0.5 + 0.5) * h;
          if (x > 24 && x < w - 24 && y > 20 && y < h - 20) {
            next.push({ id: p.id, code: p.code, name: p.name.split(" (")[0]!, x, y });
          }
        }
        setProjectedLabels(next);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      renderer.domElement.removeEventListener("wheel", onWheel);
      envTex.dispose();
      renderer.dispose();
      host.innerHTML = "";
    };
  }, [sceneId, fullscreen, parts]);

  const activePart = parts.find((p) => p.id === selectedPartId) ?? parts[0]!;
  const hoveredPart = hoveredPartId ? parts.find((p) => p.id === hoveredPartId) : null;

  const renderControls = () => {
    switch (sceneId) {
      case "atmosphere":
        return (
          <>
            <div className="aero-slider-item">
              <span className="aero-slider-label">Uçuş İrtifası (h)</span>
              <RangeSlider
                value={altitudeKm}
                min={0}
                max={20}
                step={0.5}
                unit=" km"
                onChange={setAltitudeKm}
              />
            </div>
            <div className="aero-telemetry-grid">
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Dış Basınç (p)</span>
                <span className="aero-tele-val is-accent">
                  {telemetry.isa.pMbar.toFixed(0)} mbar
                </span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Sıcaklık (T)</span>
                <span className="aero-tele-val">
                  {telemetry.isa.T.toFixed(1)} K ({telemetry.isa.TC.toFixed(0)} °C)
                </span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Yoğunluk (ρ)</span>
                <span className="aero-tele-val">{telemetry.isa.rho.toFixed(3)} kg/m³</span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Ses Hızı (a)</span>
                <span className="aero-tele-val">{telemetry.isa.a.toFixed(1)} m/s</span>
              </div>
            </div>
            <div className="aero-station-bar-group">
              <div className="aero-station-bar-head">
                <span>Kabin Basınçlandırma Durumu</span>
                <Badge variant={telemetry.isa.pMbar < 265 ? "accent" : "success"} dot>
                  {telemetry.isa.pMbar < 265 ? "Zorunlu (<265 mbar)" : "Normal Aralık"}
                </Badge>
              </div>
              <Progress
                value={Math.round((telemetry.isa.pMbar / 1013.25) * 100)}
                size="sm"
                variant="accent"
                showValue={false}
              />
            </div>
          </>
        );

      case "pitot":
        return (
          <>
            <div className="aero-slider-item">
              <span className="aero-slider-label">Hava Hızı (V∞)</span>
              <RangeSlider
                value={airspeed}
                min={20}
                max={260}
                step={5}
                unit=" m/s"
                onChange={setAirspeed}
              />
            </div>
            <div className="aero-slider-item">
              <span className="aero-slider-label">Uçuş İrtifası (h)</span>
              <RangeSlider
                value={altitudeKm}
                min={0}
                max={12}
                step={1}
                unit=" km"
                onChange={setAltitudeKm}
              />
            </div>
            <div className="aero-telemetry-grid">
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Statik (p)</span>
                <span className="aero-tele-val">{(telemetry.isa.pPa / 1000).toFixed(2)} kPa</span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Dinamik (q)</span>
                <span className="aero-tele-val is-accent">
                  {(telemetry.q / 1000).toFixed(2)} kPa
                </span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Durma (p₀)</span>
                <span className="aero-tele-val">{(telemetry.pStag / 1000).toFixed(2)} kPa</span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Mach (M = V/a)</span>
                <span className="aero-tele-val">M {telemetry.mach.toFixed(2)}</span>
              </div>
            </div>
            <div className="aero-station-bar-head">
              <span>Sıkıştırılabilirlik Notu</span>
              <Badge variant={telemetry.mach >= 0.3 ? "accent" : "success"} dot>
                {telemetry.mach >= 0.3 ? "M ≥ 0.3 (Sıkıştırılabilir)" : "M < 0.3 (Bernoulli Geçerli)"}
              </Badge>
            </div>
          </>
        );

      case "venturi":
        return (
          <>
            <div className="aero-slider-item">
              <span className="aero-slider-label">Boğaz Kesit Oranı (A₂ / A₁)</span>
              <RangeSlider
                value={Math.round(throatRatio * 100)}
                min={35}
                max={85}
                step={5}
                unit="%"
                onChange={(pct) => setThroatRatio(pct / 100)}
              />
            </div>
            <div className="aero-slider-item">
              <span className="aero-slider-label">Giriş Hızı (v₁)</span>
              <RangeSlider
                value={airspeed}
                min={15}
                max={100}
                step={5}
                unit=" m/s"
                onChange={setAirspeed}
              />
            </div>
            <div className="aero-telemetry-grid">
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Boğaz Hızı (v₂)</span>
                <span className="aero-tele-val is-accent">{telemetry.v2.toFixed(1)} m/s</span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Çıkış Hızı (v₃)</span>
                <span className="aero-tele-val">{telemetry.v3.toFixed(1)} m/s</span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Boğaz Basıncı (p₂)</span>
                <span className="aero-tele-val is-accent">{(telemetry.p2 / 1000).toFixed(2)} kPa</span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Çıkış Basıncı (p₃)</span>
                <span className="aero-tele-val">{(telemetry.p3 / 1000).toFixed(2)} kPa</span>
              </div>
            </div>
          </>
        );

      case "magnus":
        return (
          <>
            <div className="aero-slider-item">
              <span className="aero-slider-label">
                Dönüş Hızı & Yönü ({spinRate > 0 ? "Backspin" : spinRate < 0 ? "Topspin" : "Düz"})
              </span>
              <RangeSlider
                value={spinRate}
                min={-100}
                max={100}
                step={5}
                unit="%"
                onChange={setSpinRate}
              />
            </div>
            <div className="aero-slider-item">
              <span className="aero-slider-label">Hava Akışı Hızı (V)</span>
              <RangeSlider
                value={airspeed}
                min={20}
                max={120}
                step={5}
                unit=" m/s"
                onChange={setAirspeed}
              />
            </div>
            <div className="aero-telemetry-grid">
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Sapma Yönü</span>
                <span className="aero-tele-val is-accent">{telemetry.magnusDir}</span>
              </div>
              <div className="aero-tele-cell">
                <span className="aero-tele-lbl">Bağıl Magnus Kuvveti</span>
                <span className="aero-tele-val">{telemetry.magnusMag.toFixed(2)}×</span>
              </div>
            </div>
          </>
        );
    }
  };

  const renderLabContent = (isModal: boolean) => (
    <div className={`aero-lab ${isModal ? "is-modal" : "is-compact"}`}>
      <header className="aero-lab-head">
        <div className="aero-lab-head-copy">
          <div className="aero-lab-title-row">
            <Badge variant="accent">3D İnteraktif</Badge>
            <h3 className="aero-lab-title">{title}</h3>
          </div>
          <p className="aero-lab-caption">{caption}</p>
        </div>

        <div className="aero-lab-toolbar">
          {sceneId === "pitot" && (
            <Tooltip content="İç durma kanalını görmek için dış kılıfı kes">
              <Button
                size="sm"
                variant={cutaway ? "primary" : "secondary"}
                onClick={() => setCutaway((v) => !v)}
              >
                <Layers size={13} strokeWidth={1.8} />
                Kesit
              </Button>
            </Tooltip>
          )}
          <Tooltip content="3D sahne üzerinde parça etiketlerini aç/kapat">
            <Button
              size="sm"
              variant={showLabels ? "primary" : "secondary"}
              onClick={() => setShowLabels((v) => !v)}
            >
              <Tag size={13} strokeWidth={1.8} />
              Etiketler
            </Button>
          </Tooltip>
          <Tooltip content="Kamerayı sıfırla">
            <Button size="sm" variant="ghost" onClick={() => resetCamRef.current?.()}>
              <RotateCcw size={13} strokeWidth={1.8} />
            </Button>
          </Tooltip>
          <Tooltip content={isModal ? "Tam ekrandan çık" : "Tam ekran incele"}>
            <Button size="sm" variant="ghost" onClick={() => setFullscreen((v) => !v)}>
              {isModal ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </Button>
          </Tooltip>
        </div>
      </header>

      <div className="aero-lab-body">
        {/* 3D Canvas Stage */}
        <div className="aero-lab-stage">
          <div
            ref={isModal ? modalStageRef : inlineStageRef}
            className="aero-lab-canvas-host"
          />

          {/* Live 3D Projected Engineering Labels */}
          {showLabels &&
            projectedLabels.map((lbl) => (
              <button
                key={lbl.id}
                type="button"
                className={`aero-3d-tag ${selectedPartId === lbl.id ? "is-selected" : ""}`}
                style={{ left: `${lbl.x}px`, top: `${lbl.y}px` }}
                onClick={() => setSelectedPartId(lbl.id)}
              >
                <span className="aero-3d-tag-code">{lbl.code}</span>
                <span>{lbl.name}</span>
              </button>
            ))}

          {/* Raycaster Hover Tooltip */}
          {hoveredPart && (
            <div
              className="aero-hover-tooltip"
              style={{ left: `${hoverPos.x + 14}px`, top: `${Math.max(12, hoverPos.y - 12)}px` }}
            >
              <div className="aero-hover-head">
                <span className="aero-hover-code">{hoveredPart.code}</span>
                <strong>{hoveredPart.name}</strong>
              </div>
              <p className="aero-hover-role">{hoveredPart.role}</p>
            </div>
          )}

          <div className="aero-stage-hint">
            <Compass size={12} />
            <span>Sürükle: Döndür · Tekerlek: Yakınlaştır · Parçaya Tıkla: İncele</span>
          </div>
        </div>

        {/* Right Controls & Live Physics Telemetry */}
        <aside className="aero-lab-controls">
          <div className="aero-ctrl-section-head">
            <Gauge size={13} strokeWidth={1.9} />
            <span>Canlı Fizik Kontrolü</span>
          </div>
          {renderControls()}

          {experimentPrompt && (
            <div className="aero-experiment-box">
              <div className="aero-experiment-lbl">
                <Wind size={12} strokeWidth={2} />
                <span>3D Deney Görevi</span>
              </div>
              <p className="aero-experiment-text">{experimentPrompt}</p>
            </div>
          )}
        </aside>
      </div>

      {/* Interactive Numbered Part Legend Below 3D Stage */}
      <footer className="aero-part-legend">
        <div className="aero-legend-pills">
          {parts.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`aero-legend-pill ${selectedPartId === p.id ? "is-active" : ""}`}
              onClick={() => setSelectedPartId(p.id)}
            >
              <span className="aero-legend-code">{p.code}</span>
              <span>{p.name.split(" (")[0]}</span>
            </button>
          ))}
        </div>
        {activePart && (
          <div className="aero-legend-detail">
            <div className="aero-legend-detail-head">
              <Eye size={13} strokeWidth={1.85} />
              <strong>
                {activePart.code} · {activePart.name}
              </strong>
              <span className="aero-legend-en">({activePart.english})</span>
              <Badge variant="neutral">{activePart.zone}</Badge>
            </div>
            <p className="aero-legend-detail-body">{activePart.role}</p>
          </div>
        )}
      </footer>
    </div>
  );

  return (
    <>
      {!fullscreen && renderLabContent(false)}
      <Modal
        open={fullscreen}
        onClose={() => setFullscreen(false)}
        title={title}
        maxWidth={1120}
      >
        {fullscreen && renderLabContent(true)}
      </Modal>
    </>
  );
}

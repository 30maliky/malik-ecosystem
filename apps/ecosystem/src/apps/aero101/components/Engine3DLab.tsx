import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Eye,
  Flame,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Wind
} from "lucide-react";
import { Badge, Button, Modal, RangeSlider, SegmentedControl, Tooltip } from "@malik/ui";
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

function createBladeRing(
  count: number,
  innerR: number,
  outerR: number,
  bladeLength: number,
  twistRad: number,
  material: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const bladeH = Math.max(0.08, outerR - innerR);
  const geo = new THREE.BoxGeometry(bladeLength, bladeH, 0.032);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.x = angle;
    const blade = new THREE.Mesh(geo, material);
    blade.position.y = innerR + bladeH * 0.5;
    blade.rotation.y = twistRad;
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
  const seeds = new Float32Array(count * 3); // [t, radialFrac, angle]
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
    opacity: 0.82,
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
    explodedParts: []
  };

  // Shared PBR engineering materials
  const matTitanium = new THREE.MeshStandardMaterial({
    color: isDark ? 0x9aa4b2 : 0x737d8c,
    metalness: 0.78,
    roughness: 0.28
  });
  const matDarkAlloy = new THREE.MeshStandardMaterial({
    color: isDark ? 0x3a414c : 0x4b5360,
    metalness: 0.72,
    roughness: 0.36
  });
  const matNacelle = new THREE.MeshStandardMaterial({
    color: isDark ? 0x262a30 : 0xd4d8de,
    metalness: 0.45,
    roughness: 0.35,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: 0xff9000,
    metalness: 0.35,
    roughness: 0.32
  });
  const matCombustor = new THREE.MeshStandardMaterial({
    color: 0xff6a00,
    emissive: 0xff5500,
    emissiveIntensity: 1.1,
    metalness: 0.2,
    roughness: 0.4,
    side: THREE.DoubleSide
  });
  refs.combustorGlowMats!.push(matCombustor);

  const matTurbineHot = new THREE.MeshStandardMaterial({
    color: 0xd97a38,
    emissive: 0x6b2800,
    emissiveIntensity: 0.45,
    metalness: 0.7,
    roughness: 0.3
  });
  const matPlume = new THREE.MeshBasicMaterial({
    color: 0xff8c1a,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const matPlumeCore = new THREE.MeshBasicMaterial({
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const matColdBlue = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    metalness: 0.5,
    roughness: 0.3
  });

  // Highlight station indicator ring
  const ringGeo = new THREE.TorusGeometry(1.55, 0.032, 12, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff9000,
    transparent: true,
    opacity: 0.0
  });
  const highlightRing = new THREE.Mesh(ringGeo, ringMat);
  highlightRing.rotation.y = Math.PI / 2;
  root.add(highlightRing);
  refs.highlightRing = highlightRing;

  // Helper to register exploded part
  const addPart = (obj: THREE.Object3D, baseX: number, explodeOffset: number) => {
    obj.position.x = baseX;
    root.add(obj);
    refs.explodedParts!.push({ obj, baseX, offset: explodeOffset });
  };

  if (engine === "turbofan") {
    const fanScale = 0.85 + ((bypassRatio - 5) / 7) * 0.32; // 5..12 -> 0.85..1.17
    const outerR = 1.28 * fanScale;

    // 1. Central LP/HP Shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 3.8, 20),
      matDarkAlloy
    );
    shaft.rotation.z = Math.PI / 2;
    addPart(shaft, 0.05, 0);

    // 2. Intake Lip & Outer Nacelle (cutaway-capable)
    const intakeGroup = new THREE.Group();
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(outerR, 0.095, 16, 48),
      matTitanium
    );
    lip.rotation.y = Math.PI / 2;
    intakeGroup.add(lip);

    const frontCowl = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR * 1.01, outerR, 1.85, 42, 1, true),
      matNacelle
    );
    frontCowl.rotation.z = Math.PI / 2;
    frontCowl.position.x = 0.92;
    intakeGroup.add(frontCowl);
    refs.nacelleOuter!.push(frontCowl);
    addPart(intakeGroup, -2.15, -1.05);

    // Reverser sliding cowl + cascade vanes
    const revCowlGroup = new THREE.Group();
    const rearCowl = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR * 0.94, outerR * 1.01, 1.35, 42, 1, true),
      matNacelle
    );
    rearCowl.rotation.z = Math.PI / 2;
    revCowlGroup.add(rearCowl);
    refs.nacelleOuter!.push(rearCowl);
    addPart(revCowlGroup, 0.35, 0.2);
    refs.reverserCowl = revCowlGroup;

    const vanesGroup = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const vane = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.16), matAccent);
      vane.position.set(0, Math.cos(a) * (outerR * 0.93), Math.sin(a) * (outerR * 0.93));
      vane.rotation.x = a;
      vane.rotation.z = 0.55;
      vanesGroup.add(vane);
    }
    vanesGroup.visible = false;
    vanesGroup.position.x = -0.3;
    root.add(vanesGroup);
    refs.reverserVanes = vanesGroup;

    // 3. Wide-Chord Fan + Spinner
    const fanGroup = new THREE.Group();
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 24), matDarkAlloy);
    spinner.rotation.z = Math.PI / 2;
    spinner.position.x = -0.34;
    fanGroup.add(spinner);

    const spinnerTip = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 24), matAccent);
    spinnerTip.rotation.y = Math.PI / 2;
    spinnerTip.position.x = -0.4;
    fanGroup.add(spinnerTip);

    const fanBlades = createBladeRing(18, 0.3, outerR * 0.92, 0.24, 0.52, matTitanium);
    fanGroup.add(fanBlades);
    addPart(fanGroup, -1.6, -0.65);
    refs.fanGroup = fanGroup;

    // 4. Multi-stage Axial Compressor (LPC + HPC)
    const compGroup = new THREE.Group();
    const compRadii = [0.64, 0.58, 0.52, 0.46];
    compRadii.forEach((r, idx) => {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.48, r * 0.48, 0.09, 20),
        matDarkAlloy
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.x = idx * 0.28;
      compGroup.add(disc);
      const blades = createBladeRing(16, r * 0.46, r, 0.11, 0.42, matTitanium);
      blades.position.x = idx * 0.28;
      compGroup.add(blades);
    });
    addPart(compGroup, -0.9, -0.2);
    refs.compressorGroup = compGroup;

    // 5. Annular Combustion Chamber
    const combGroup = new THREE.Group();
    const combOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.54, 0.85, 28, 1, true),
      matCombustor
    );
    combOuter.rotation.z = Math.PI / 2;
    combGroup.add(combOuter);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const injector = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), matAccent);
      injector.position.set(-0.38, Math.cos(a) * 0.36, Math.sin(a) * 0.36);
      injector.rotation.z = Math.PI / 2;
      combGroup.add(injector);
    }
    addPart(combGroup, 0.45, 0.35);

    // 6. HPT + LPT Turbine Stages
    const turbGroup = new THREE.Group();
    [0.54, 0.62, 0.7].forEach((r, idx) => {
      const blades = createBladeRing(18, 0.24, r, 0.11, -0.45, matTurbineHot);
      blades.position.x = idx * 0.28;
      turbGroup.add(blades);
    });
    addPart(turbGroup, 1.15, 0.75);
    refs.turbineGroup = turbGroup;

    // 7. Exhaust Nozzle + Core Plug + Chevrons
    const nozzleGroup = new THREE.Group();
    const nozzleShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.72, 0.95, 28, 1, true),
      matDarkAlloy
    );
    nozzleShell.rotation.z = Math.PI / 2;
    nozzleGroup.add(nozzleShell);

    const exhaustCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 24), matTitanium);
    exhaustCone.rotation.z = -Math.PI / 2;
    exhaustCone.position.x = 0.45;
    nozzleGroup.add(exhaustCone);

    // Chevron teeth around nozzle lip (Slide 49)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 3), matTitanium);
      tooth.position.set(0.55, Math.cos(a) * 0.48, Math.sin(a) * 0.48);
      tooth.rotation.z = -Math.PI / 2;
      tooth.rotation.x = a;
      nozzleGroup.add(tooth);
    }
    addPart(nozzleGroup, 2.25, 1.15);

    // Subtle core exhaust plume
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.65, 20, 1, true), matPlume);
    plume.rotation.z = -Math.PI / 2;
    plume.position.x = 3.55;
    root.add(plume);
    refs.corePlume = plume;
  } else if (engine === "turbojet") {
    // Slim supersonic turbojet with variable nozzle + afterburner
    const casing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.78, 3.8, 36, 1, true),
      matNacelle
    );
    casing.rotation.z = Math.PI / 2;
    addPart(casing, -0.25, -0.3);
    refs.nacelleOuter!.push(casing);

    const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.06, 14, 36), matTitanium);
    intakeRing.rotation.y = Math.PI / 2;
    addPart(intakeRing, -2.15, -0.95);

    // Nose cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.78, 24), matDarkAlloy);
    cone.rotation.z = Math.PI / 2;
    addPart(cone, -2.05, -0.8);

    // Shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 3.4, 18),
      matDarkAlloy
    );
    shaft.rotation.z = Math.PI / 2;
    addPart(shaft, -0.35, 0);

    // 5-stage axial compressor
    const compGroup = new THREE.Group();
    [0.7, 0.65, 0.6, 0.56, 0.52].forEach((r, idx) => {
      const blades = createBladeRing(18, 0.22, r, 0.1, 0.44, matTitanium);
      blades.position.x = idx * 0.26;
      compGroup.add(blades);
    });
    addPart(compGroup, -1.55, -0.45);
    refs.compressorGroup = compGroup;

    // Combustor
    const comb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.85, 28, 1, true),
      matCombustor
    );
    comb.rotation.z = Math.PI / 2;
    addPart(comb, 0.15, 0.2);

    // 2-stage Turbine
    const turbGroup = new THREE.Group();
    [0.58, 0.64].forEach((r, idx) => {
      const blades = createBladeRing(18, 0.22, r, 0.11, -0.46, matTurbineHot);
      blades.position.x = idx * 0.3;
      turbGroup.add(blades);
    });
    addPart(turbGroup, 0.95, 0.55);
    refs.turbineGroup = turbGroup;

    // Afterburner duct + flameholder rings
    const abGroup = new THREE.Group();
    const abShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.72, 1.15, 32, 1, true),
      matDarkAlloy
    );
    abShell.rotation.z = Math.PI / 2;
    abGroup.add(abShell);
    const flameRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 10, 24), matAccent);
    flameRing.rotation.y = Math.PI / 2;
    flameRing.position.x = -0.35;
    abGroup.add(flameRing);
    addPart(abGroup, 2.0, 0.95);

    // Variable Nozzle Petals (12 articulating petals)
    const petalsGroup = new THREE.Group();
    const petals: THREE.Object3D[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.position.set(0, Math.cos(a) * 0.66, Math.sin(a) * 0.66);
      pivot.rotation.x = a;
      const petal = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.22), matTitanium);
      petal.position.x = 0.32;
      pivot.add(petal);
      petalsGroup.add(pivot);
      petals.push(pivot);
    }
    addPart(petalsGroup, 2.55, 1.2);
    refs.nozzlePetals = petals;

    // Afterburner shock-diamond plume
    const abPlumeGroup = new THREE.Group();
    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.58, 2.7, 24, 1, true), matPlume);
    outerCone.rotation.z = -Math.PI / 2;
    outerCone.position.x = 1.35;
    abPlumeGroup.add(outerCone);
    for (let d = 0; d < 4; d++) {
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 - d * 0.035, 0), matPlumeCore);
      diamond.scale.set(1.8, 0.85, 0.85);
      diamond.position.x = 0.45 + d * 0.56;
      abPlumeGroup.add(diamond);
    }
    abPlumeGroup.position.x = 2.95;
    root.add(abPlumeGroup);
    refs.afterburnerPlume = abPlumeGroup;
  } else if (engine === "turboprop") {
    // 4-blade twisted airfoil propeller + gearbox + gas generator
    const propGroup = new THREE.Group();
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.78, 24), matAccent);
    spinner.rotation.z = Math.PI / 2;
    spinner.position.x = -0.35;
    propGroup.add(spinner);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bladePivot = new THREE.Group();
      bladePivot.rotation.x = a;
      // 3 twisted segments to visibly demonstrate blade twist (root high pitch -> tip low pitch)
      const segs = [
        { y: 0.55, len: 0.46, w: 0.22, twist: 0.65 },
        { y: 1.0, len: 0.48, w: 0.19, twist: 0.38 },
        { y: 1.44, len: 0.44, w: 0.14, twist: 0.16 }
      ];
      segs.forEach((s, idx) => {
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(s.w, s.len, 0.035),
          idx === 2 ? matAccent : matDarkAlloy
        );
        seg.position.y = s.y;
        seg.rotation.y = s.twist;
        bladePivot.add(seg);
      });
      propGroup.add(bladePivot);
    }
    addPart(propGroup, -2.05, -0.9);
    refs.propellerGroup = propGroup;

    // Reduction gearbox
    const gearbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.36, 0.75, 24),
      matTitanium
    );
    gearbox.rotation.z = Math.PI / 2;
    addPart(gearbox, -1.25, -0.45);

    // Core cowling
    const cowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.58, 2.8, 32, 1, true),
      matNacelle
    );
    cowl.rotation.z = Math.PI / 2;
    addPart(cowl, 0.35, 0);
    refs.nacelleOuter!.push(cowl);

    // Compressor + Combustor + Turbine
    const compGroup = new THREE.Group();
    [0.48, 0.44, 0.4].forEach((r, idx) => {
      const b = createBladeRing(14, 0.18, r, 0.09, 0.42, matTitanium);
      b.position.x = idx * 0.24;
      compGroup.add(b);
    });
    addPart(compGroup, -0.45, -0.1);
    refs.compressorGroup = compGroup;

    const comb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.72, 24, 1, true),
      matCombustor
    );
    comb.rotation.z = Math.PI / 2;
    addPart(comb, 0.65, 0.3);

    const turbGroup = new THREE.Group();
    [0.48, 0.54].forEach((r, idx) => {
      const b = createBladeRing(16, 0.18, r, 0.1, -0.45, matTurbineHot);
      b.position.x = idx * 0.26;
      turbGroup.add(b);
    });
    addPart(turbGroup, 1.35, 0.65);
    refs.turbineGroup = turbGroup;

    // Exhaust pipe
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 0.85, 20, 1, true),
      matDarkAlloy
    );
    pipe.rotation.z = Math.PI / 2;
    addPart(pipe, 2.2, 1.0);
  } else if (engine === "ramjet") {
    // Zero rotating parts! Supersonic inlet spike + diffuser + flame holders + CD nozzle
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.55, 28), matAccent);
    spike.rotation.z = Math.PI / 2;
    addPart(spike, -2.0, -0.9);

    const diffuser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.62, 1.5, 36, 1, true),
      matNacelle
    );
    diffuser.rotation.z = Math.PI / 2;
    addPart(diffuser, -1.2, -0.45);
    refs.nacelleOuter!.push(diffuser);

    const combShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.84, 1.65, 36, 1, true),
      matNacelle
    );
    combShell.rotation.z = Math.PI / 2;
    addPart(combShell, 0.35, 0.15);
    refs.nacelleOuter!.push(combShell);

    // Flame holder rings inside combustor
    const holderGroup = new THREE.Group();
    [0.34, 0.56].forEach((r) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 10, 28), matTitanium);
      ring.rotation.y = Math.PI / 2;
      holderGroup.add(ring);
    });
    const innerFlame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.44, 1.25, 24, 1, true),
      matCombustor
    );
    innerFlame.rotation.z = Math.PI / 2;
    innerFlame.position.x = 0.55;
    holderGroup.add(innerFlame);
    addPart(holderGroup, 0.1, 0.25);

    // Converging-diverging nozzle
    const cdNozzle = new THREE.Group();
    const conv = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.84, 0.72, 32, 1, true),
      matDarkAlloy
    );
    conv.rotation.z = Math.PI / 2;
    conv.position.x = -0.36;
    cdNozzle.add(conv);
    const div = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.48, 0.85, 32, 1, true),
      matTitanium
    );
    div.rotation.z = Math.PI / 2;
    div.position.x = 0.42;
    cdNozzle.add(div);
    addPart(cdNozzle, 1.85, 0.9);

    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.3, 24, 1, true), matPlume);
    plume.rotation.z = -Math.PI / 2;
    plume.position.x = 3.45;
    root.add(plume);
    refs.corePlume = plume;
  } else if (engine === "rocket") {
    // Liquid/Hybrid rocket: Oxidizer tank + Fuel tank + Chamber + Throat A* + Bell Nozzle Ae
    const oxTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 0.85, 12, 24), matColdBlue);
    oxTank.rotation.z = Math.PI / 2;
    addPart(oxTank, -2.05, -0.95);

    const fuelTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 0.8, 12, 24), matAccent);
    fuelTank.rotation.z = Math.PI / 2;
    addPart(fuelTank, -0.75, -0.35);

    // Feed pipes
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 12), matTitanium);
    pipe.rotation.z = Math.PI / 2;
    addPart(pipe, 0.15, 0.05);

    // High-pressure combustion chamber
    const chamber = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 1.05, 32, 1, false),
      matCombustor
    );
    chamber.rotation.z = Math.PI / 2;
    addPart(chamber, 0.9, 0.35);

    // De Laval Bell Nozzle (throat -> diverging bell)
    const bellGroup = new THREE.Group();
    const throat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.58, 0.48, 32, 1, true),
      matDarkAlloy
    );
    throat.rotation.z = Math.PI / 2;
    throat.position.x = -0.24;
    bellGroup.add(throat);

    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.3, 1.35, 36, 1, true),
      matTitanium
    );
    bell.rotation.z = Math.PI / 2;
    bell.position.x = 0.67;
    bellGroup.add(bell);
    addPart(bellGroup, 1.75, 0.9);

    // Vacuum-capable supersonic rocket plume
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.88, 2.6, 28, 1, true), matPlume);
    plume.rotation.z = -Math.PI / 2;
    plume.position.x = 3.7;
    root.add(plume);
    refs.corePlume = plume;
  } else if (engine === "vtol") {
    // F-35B inspired STOVL: Front LiftFan + Shaft + Core Engine + 3-Bearing Swivel Nozzle + C.G. Vector
    // Front LiftFan housing
    const liftHousing = new THREE.Group();
    const duct = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.72, 0.62, 32, 1, true),
      matNacelle
    );
    liftHousing.add(duct);
    refs.nacelleOuter!.push(duct);
    const liftRim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 12, 32), matTitanium);
    liftRim.rotation.x = Math.PI / 2;
    liftRim.position.y = 0.31;
    liftHousing.add(liftRim);

    const liftFan = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.14), matTitanium);
      blade.position.x = 0.35;
      blade.rotation.x = 0.35;
      pivot.add(blade);
      liftFan.add(pivot);
    }
    liftHousing.add(liftFan);
    refs.liftFanGroup = liftFan;

    const liftPlume = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.85, 22, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    liftPlume.position.y = -1.25;
    liftHousing.add(liftPlume);
    refs.vtolLiftPlume = liftPlume;
    addPart(liftHousing, -1.65, -0.75);

    // Connecting Drive Shaft (Core -> LiftFan)
    const driveShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 1.55, 16),
      matAccent
    );
    driveShaft.rotation.z = Math.PI / 2;
    addPart(driveShaft, -0.65, -0.2);

    // Main Core Engine
    const coreCowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.64, 1.9, 32, 1, true),
      matNacelle
    );
    coreCowl.rotation.z = Math.PI / 2;
    addPart(coreCowl, 0.65, 0.15);
    refs.nacelleOuter!.push(coreCowl);

    const comb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.72, 24, 1, true),
      matCombustor
    );
    comb.rotation.z = Math.PI / 2;
    addPart(comb, 0.75, 0.25);

    const turbGroup = new THREE.Group();
    const blades = createBladeRing(16, 0.18, 0.5, 0.11, -0.45, matTurbineHot);
    turbGroup.add(blades);
    addPart(turbGroup, 1.25, 0.45);
    refs.turbineGroup = turbGroup;

    // 3-Bearing Swivel Vectoring Nozzle (rotates around Z from 0° horizontal to -90° downward!)
    const swivelPivot = new THREE.Group();
    const seg1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.46, 28),
      matDarkAlloy
    );
    seg1.rotation.z = Math.PI / 2;
    seg1.position.x = 0.23;
    swivelPivot.add(seg1);

    const seg2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.56, 0.58, 28),
      matTitanium
    );
    seg2.rotation.z = Math.PI / 2;
    seg2.position.x = 0.72;
    swivelPivot.add(seg2);

    const vecPlume = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.85, 22, 1, true), matPlume);
    vecPlume.rotation.z = -Math.PI / 2;
    vecPlume.position.x = 1.9;
    swivelPivot.add(vecPlume);
    refs.corePlume = vecPlume;

    addPart(swivelPivot, 1.65, 0.85);
    refs.vtolNozzlePivot = swivelPivot;

    // C.G. (Center of Gravity) Balance Marker + Upward Net Lift Vector
    const cgGroup = new THREE.Group();
    const cgSphere = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), matAccent);
    cgGroup.add(cgSphere);
    const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 12), matAccent);
    arrowShaft.position.y = 0.65;
    cgGroup.add(arrowShaft);
    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 14), matAccent);
    arrowHead.position.y = 1.32;
    cgGroup.add(arrowHead);
    cgGroup.position.set(-0.2, 0.0, 0);
    root.add(cgGroup);
    refs.vtolCgArrow = cgGroup;
  }

  // Airflow particles (cold blue + hot orange)
  const cold = buildParticleCloud(140, isDark ? 0x60a5fa : 0x2563eb, 0.065);
  const hot = buildParticleCloud(130, 0xff8c1a, 0.075);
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
  caption
}: Engine3DLabProps) {
  const [engine, setEngine] = useState<EngineModel3DId>(initialEngine);
  const [throttle, setThrottle] = useState(65);
  const [cutaway, setCutaway] = useState(initialCutaway);
  const [exploded, setExploded] = useState(0);
  const [showAirflow, setShowAirflow] = useState(true);
  const [afterburner, setAfterburner] = useState(initialAfterburner);
  const [reverser, setReverser] = useState(initialReverser);
  const [bypassRatio, setBypassRatio] = useState(initialBypassRatio);
  const [vtolAngle, setVtolAngle] = useState(initialVtolAngle);
  const [selectedStation, setSelectedStation] = useState<EngineStationId | null>(
    initialHighlightStation ?? null
  );
  const [cameraPreset, setCameraPreset] = useState<"iso" | "side" | "front">("iso");
  const [fullscreen, setFullscreen] = useState(false);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const liveStateRef = useRef({
    throttle,
    cutaway,
    exploded,
    showAirflow,
    afterburner,
    reverser,
    bypassRatio,
    vtolAngle,
    selectedStation,
    engine
  });
  liveStateRef.current = {
    throttle,
    cutaway,
    exploded,
    showAirflow,
    afterburner,
    reverser,
    bypassRatio,
    vtolAngle,
    selectedStation,
    engine
  };

  const cameraCtrlRef = useRef({
    theta: 0.58,
    phi: 1.24,
    radius: 6.4,
    targetTheta: 0.58,
    targetPhi: 1.24,
    targetRadius: 6.4
  });

  // Apply camera preset
  useEffect(() => {
    const c = cameraCtrlRef.current;
    if (cameraPreset === "iso") {
      c.targetTheta = 0.58;
      c.targetPhi = 1.24;
      c.targetRadius = 6.4;
    } else if (cameraPreset === "side") {
      c.targetTheta = 0;
      c.targetPhi = Math.PI / 2;
      c.targetRadius = 6.6;
    } else {
      c.targetTheta = -Math.PI / 2 + 0.14;
      c.targetPhi = Math.PI / 2 - 0.08;
      c.targetRadius = 6.0;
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
    renderer.toneMappingExposure = 1.08;

    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    // Studio 3-point lighting rig
    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.65 : 0.95);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.5);
    keyLight.position.set(5, 7, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8bb8ff, 0.85);
    rimLight.position.set(-6, 3, -5);
    scene.add(rimLight);

    const warmUnder = new THREE.PointLight(0xff8c1a, 0.7, 14);
    warmUnder.position.set(1.5, -2.5, 2.5);
    scene.add(warmUnder);

    // Subtle engineering ground grid
    let grid = new THREE.GridHelper(12, 24, isDark ? 0x2e3239 : 0xcbd1da, isDark ? 0x1c1f24 : 0xe2e6ec);
    grid.position.y = -1.95;
    scene.add(grid);

    // Build selected 3D engine
    let built = buildEngineAssembly(engine, bypassRatio, isDark);
    scene.add(built.root);

    // Theme observer
    const themeObs = new MutationObserver(() => {
      const nextDark = getIsDark();
      if (nextDark === isDark) return;
      isDark = nextDark;
      scene.background = new THREE.Color(bgHex(isDark));
      ambient.intensity = isDark ? 0.65 : 0.95;
      scene.remove(grid);
      grid.geometry.dispose();
      grid = new THREE.GridHelper(12, 24, isDark ? 0x2e3239 : 0xcbd1da, isDark ? 0x1c1f24 : 0xe2e6ec);
      grid.position.y = -1.95;
      scene.add(grid);
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // Pointer & touch orbit + wheel/pinch zoom
    const dom = renderer.domElement;
    dom.style.width = "100%";
    dom.style.height = "100%";
    dom.style.display = "block";
    dom.style.touchAction = "none";

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dom.setPointerCapture(e.pointerId);
      if (activePointers.size === 1) {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
      } else if (activePointers.size === 2) {
        dragging = false;
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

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

      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const c = cameraCtrlRef.current;
      c.targetTheta -= dx * 0.008;
      c.targetPhi = Math.max(0.28, Math.min(Math.PI - 0.28, c.targetPhi - dy * 0.007));
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = 0;
      if (activePointers.size === 0) dragging = false;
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
    dom.addEventListener("wheel", onWheel, { passive: false });

    // ResizeObserver
    const ro = new ResizeObserver(() => {
      const w = Math.max(host.clientWidth, 240);
      const h = Math.max(host.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    // Animation loop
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
      if (refs.fanGroup) refs.fanGroup.rotation.x += spinSpeed * 0.65;
      if (refs.compressorGroup) refs.compressorGroup.rotation.x += spinSpeed * 1.15;
      if (refs.turbineGroup) refs.turbineGroup.rotation.x += spinSpeed * 1.15;
      if (refs.propellerGroup) refs.propellerGroup.rotation.x += spinSpeed * 0.55;
      if (refs.liftFanGroup) {
        const liftFactor = s.vtolAngle / 90;
        refs.liftFanGroup.rotation.y += spinSpeed * 0.9 * liftFactor;
      }

      // Cutaway nacelle opacity
      if (refs.nacelleOuter) {
        const targetOp = s.cutaway ? 0.22 : 0.94;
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

      // Thrust Reverser cascade vanes
      if (refs.reverserVanes) {
        refs.reverserVanes.visible = s.reverser;
      }

      // Combustor glow intensity
      if (refs.combustorGlowMats) {
        const glow = 0.25 + thr * 1.7 + (s.afterburner ? 0.9 : 0);
        for (const mat of refs.combustorGlowMats) {
          mat.emissiveIntensity = glow;
        }
      }

      // Turbojet Afterburner & variable nozzle petals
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

      // Core / Rocket / VTOL plume scaling
      if (refs.corePlume) {
        const show = thr > 0.05;
        refs.corePlume.visible = show;
        if (show) {
          const flicker = 0.95 + Math.sin(now * 0.038) * 0.05;
          refs.corePlume.scale.set(0.35 + thr * 0.85 * flicker, 0.75 + thr * 0.3, 0.75 + thr * 0.3);
        }
      }

      // VTOL swivel angle + lift plume + C.G. arrow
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
        const lf = s.vtolAngle / 90;
        refs.vtolCgArrow.scale.setScalar(0.55 + lf * 0.55);
      }

      // Highlight station ring
      if (refs.highlightRing) {
        const ringMat = refs.highlightRing.material as THREE.MeshBasicMaterial;
        if (s.selectedStation && (s.engine === "turbofan" || s.engine === "turbojet")) {
          const tx = STATION_X_POS[s.selectedStation];
          refs.highlightRing.position.x += (tx - refs.highlightRing.position.x) * 0.16;
          ringMat.opacity = 0.55 + Math.sin(now * 0.006) * 0.25;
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
              // Deflect bypass flow forward & outward!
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
      dom.removeEventListener("wheel", onWheel);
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

  // Live telemetry computed from controls
  const telemetry = useMemo(() => {
    const thr = throttle / 100;
    const rpm =
      engine === "ramjet" || engine === "rocket"
        ? "0 (Döner parça yok)"
        : `${Math.round(1800 + thr * (engine === "turboprop" ? 1600 : 12400)).toLocaleString("tr-TR")} RPM`;
    const egt =
      engine === "rocket"
        ? `${Math.round(1400 + thr * 1900)} °C`
        : `${Math.round(280 + thr * 680 + (afterburner && engine === "turbojet" ? 640 : 0))} °C`;
    const bypassThrust =
      engine === "turbofan"
        ? `%${Math.round(68 + ((bypassRatio - 5) / 7) * 17)}`
        : engine === "turboprop"
          ? "%85 Pervane"
          : engine === "vtol"
            ? `${vtolAngle}° Vektör`
            : "%0 (Saf Çekirdek)";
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
      {/* Header strip */}
      <div className="aero-lab-head">
        <div className="aero-lab-head-copy">
          <div className="aero-lab-title-row">
            <span className="aero-lab-title">{title || activeCatalog.name}</span>
            <Badge variant="accent">Three.js 3D</Badge>
            <Badge variant="neutral">{activeCatalog.speedRegime}</Badge>
          </div>
          <p className="aero-lab-caption">{caption || activeCatalog.summary}</p>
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
                cameraCtrlRef.current.targetTheta = 0.58;
                cameraCtrlRef.current.targetPhi = 1.24;
                cameraCtrlRef.current.targetRadius = 6.4;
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

      {/* Engine selector strip (when enabled) */}
      {allowEngineSwitch && (
        <div className="aero-engine-tabs" role="tablist" aria-label="Motor Mimarisi Seçimi">
          {ENGINE_3D_CATALOG.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={engine === item.id}
              className={`aero-engine-tab ${engine === item.id ? "is-active" : ""}`}
              onClick={() => {
                setEngine(item.id);
                setSelectedStation(null);
              }}
            >
              <span className="aero-engine-tab-name">{item.shortLabel}</span>
              <span className="aero-engine-tab-sub">{item.category}</span>
            </button>
          ))}
        </div>
      )}

      {/* 3D WebGL Viewport */}
      <div className="aero-viewport-wrap">
        <div ref={canvasHostRef} className="aero-viewport-canvas" />
        <div className="aero-viewport-hint">Sürükle: Döndür · Tekerlek / İki Parmak: Yakınlaştır</div>
      </div>

      {/* Telemetry Strip */}
      <div className="aero-telemetry-grid">
        <div className="aero-telemetry-cell">
          <span className="aero-telemetry-label">Şaft Devri</span>
          <span className="aero-telemetry-value">{telemetry.rpm}</span>
        </div>
        <div className="aero-telemetry-cell">
          <span className="aero-telemetry-label">Egzoz Sıcaklığı</span>
          <span className="aero-telemetry-value">{telemetry.egt}</span>
        </div>
        <div className="aero-telemetry-cell">
          <span className="aero-telemetry-label">İtki Dağılımı</span>
          <span className="aero-telemetry-value">{telemetry.bypassThrust}</span>
        </div>
        <div className="aero-telemetry-cell">
          <span className="aero-telemetry-label">Akustik Profil</span>
          <span className="aero-telemetry-value">{telemetry.noiseLabel}</span>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="aero-controls-panel">
        <div className="aero-sliders-row">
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
            <span className="aero-slider-label">Patlatılmış Görünüm (Exploded)</span>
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
              <span className="aero-slider-label">Vektör Açısı (Seyir → Hover)</span>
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

        <div className="aero-toggles-row">
          <Button
            size="sm"
            variant={cutaway ? "primary" : "secondary"}
            onClick={() => setCutaway((v) => !v)}
          >
            <Eye size={14} strokeWidth={1.75} />
            Kesit (Cutaway)
          </Button>
          <Button
            size="sm"
            variant={showAirflow ? "primary" : "secondary"}
            onClick={() => setShowAirflow((v) => !v)}
          >
            <Wind size={14} strokeWidth={1.75} />
            Hava Akışı
          </Button>
          {engine === "turbofan" && (
            <Button
              size="sm"
              variant={reverser ? "primary" : "secondary"}
              onClick={() => setReverser((v) => !v)}
            >
              <Layers size={14} strokeWidth={1.75} />
              Thrust Reverser
            </Button>
          )}
          {engine === "turbojet" && (
            <Button
              size="sm"
              variant={afterburner ? "primary" : "secondary"}
              onClick={() => setAfterburner((v) => !v)}
            >
              <Flame size={14} strokeWidth={1.75} />
              Afterburner (Art Yakıcı)
            </Button>
          )}
        </div>
      </div>

      {/* Interactive Station Profile (Slide 14) for Turbofan & Turbojet */}
      {(engine === "turbofan" || engine === "turbojet") && (
        <div className="aero-stations-box">
          <div className="aero-stations-head">
            <span className="aero-stations-title">İstasyon Profili (Slayt 14) — İncelemek için seç:</span>
          </div>
          <div className="aero-station-pills">
            {TURBOJET_STATIONS.filter((st) => engine === "turbofan" || st.id !== "fan").map((st) => (
              <button
                key={st.id}
                type="button"
                className={`aero-station-pill ${selectedStation === st.id ? "is-active" : ""}`}
                onClick={() =>
                  setSelectedStation((prev) => (prev === st.id ? null : st.id))
                }
              >
                {st.label}
              </button>
            ))}
          </div>

          {activeStationInfo && (
            <div className="aero-station-detail">
              <div className="aero-station-detail-top">
                <div>
                  <strong>{activeStationInfo.label}</strong>{" "}
                  <span className="aero-muted">· {activeStationInfo.english}</span>
                </div>
                <Badge variant={activeStationInfo.zone === "Sıcak Bölge" ? "accent" : "neutral"}>
                  {activeStationInfo.zone}
                </Badge>
              </div>
              <p className="aero-station-desc">{activeStationInfo.description}</p>
              <div className="aero-station-bars">
                <div className="aero-bar-row">
                  <span className="aero-bar-label">Toplam Basınç</span>
                  <div className="aero-bar-track">
                    <div className="aero-bar-fill" style={{ width: `${activeStationInfo.pressureLevel}%` }} />
                  </div>
                  <span className="aero-bar-note">{activeStationInfo.pressureTrend}</span>
                </div>
                <div className="aero-bar-row">
                  <span className="aero-bar-label">Sıcaklık</span>
                  <div className="aero-bar-track">
                    <div className="aero-bar-fill is-accent" style={{ width: `${activeStationInfo.temperatureLevel}%` }} />
                  </div>
                  <span className="aero-bar-note">{activeStationInfo.temperatureTrend}</span>
                </div>
                <div className="aero-bar-row">
                  <span className="aero-bar-label">Eksenel Hız</span>
                  <div className="aero-bar-track">
                    <div className="aero-bar-fill" style={{ width: `${activeStationInfo.velocityLevel}%` }} />
                  </div>
                  <span className="aero-bar-note">{activeStationInfo.velocityTrend}</span>
                </div>
              </div>
            </div>
          )}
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
        maxWidth={980}
      >
        {stageContent}
      </Modal>
    );
  }

  return stageContent;
}

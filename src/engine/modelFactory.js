// QUARTZ LAB — Procedural Realistic 3D Electronics Component Models (Three.js)
import * as THREE from 'three';
import { CATALOG_BY_ID, PITCH, getResistorBands } from '../data/componentCatalog.js';

// Shared reusable materials cache
const matMetal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.22 });
const matGold = new THREE.MeshStandardMaterial({ color: 0xe6b84d, metalness: 0.92, roughness: 0.2 });
const matDarkPlastic = new THREE.MeshStandardMaterial({ color: 0x161b24, metalness: 0.1, roughness: 0.65 });
const matWhitePlastic = new THREE.MeshStandardMaterial({ color: 0xeef2f6, metalness: 0.05, roughness: 0.5 });

function makeTextCanvas(w, h, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas, ctx, tex };
}

function makeBreadboardTexture(cols, isMini) {
  const W = 512, H = 256;
  return makeTextCanvas(W, H, (ctx) => {
    ctx.fillStyle = '#eef2f5';
    ctx.fillRect(0, 0, W, H);
    // Subtle bevel border
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Center trench
    ctx.fillStyle = '#d3dbe3';
    ctx.fillRect(0, H * 0.46, W, H * 0.08);
    ctx.fillStyle = '#b9c4cf';
    ctx.fillRect(0, H * 0.495, W, 2);

    if (!isMini) {
      // Power rail stripes
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(18, 12, W - 36, 3);
      ctx.fillRect(18, H - 36, W - 36, 3);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(18, 36, W - 36, 3);
      ctx.fillRect(18, H - 14, W - 36, 3);
    }

    // Draw hole grid
    const padX = 22;
    const stepX = (W - padX * 2) / Math.max(1, cols - 1);
    const drawHole = (x, y) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    };
    for (let c = 0; c < cols; c++) {
      const x = padX + c * stepX;
      // Top A-E
      for (let r = 0; r < 5; r++) drawHole(x, H * 0.21 + r * 12);
      // Bottom F-J
      for (let r = 0; r < 5; r++) drawHole(x, H * 0.59 + r * 12);
      if (!isMini && c % 6 !== 5) {
        drawHole(x, 22);
        drawHole(x, 30);
        drawHole(x, H - 29);
        drawHole(x, H - 21);
      }
    }
  }).tex;
}

function makeBoardSilkscreen(label, bgHex, accentHex = '#5eead4', subtitle = 'QUARTZ LAB') {
  return makeTextCanvas(512, 384, (ctx, w, h) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);
    // Subtle copper trace aesthetic
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(40 + i * 50, 30);
      ctx.lineTo(60 + i * 50, h - 30);
      ctx.stroke();
    }
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, w / 2, h / 2 - 8);
    ctx.fillStyle = accentHex;
    ctx.font = '600 20px monospace';
    ctx.fillText(subtitle, w / 2, h / 2 + 28);
  }).tex;
}

function addBox(parent, w, h, d, x, y, z, mat, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(parent, rt, rb, h, segs, x, y, z, mat, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildComponentMesh(comp, lowPoly = false) {
  const def = CATALOG_BY_ID[comp.type];
  if (!def) return new THREE.Group();

  const root = new THREE.Group();
  root.userData = { compId: comp.id, compType: comp.type };
  const seg = lowPoly ? 10 : 20;
  const dynamic = {}; // refs for live simulation updates
  const props = comp.props || {};

  // =================== MICROCONTROLLERS ===================
  if (comp.type === 'arduino_uno') {
    const tex = makeBoardSilkscreen('UNO R3', '#005c6b', '#5eead4', 'ATmega328P · 5V');
    addBox(root, 6.86, 0.2, 5.33, 0, 0.1, 0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.15 }));
    // USB-B connector
    addBox(root, 1.6, 1.1, 1.2, -3.15, 0.72, -1.1, matMetal);
    // DC Barrel jack
    addBox(root, 1.4, 1.1, 0.9, -3.05, 0.7, 1.5, matDarkPlastic);
    // ATmega328P DIP-28 chip
    addBox(root, 3.3, 0.35, 0.8, 0.5, 0.35, 0.8, matDarkPlastic);
    // Crystal
    addBox(root, 0.8, 0.22, 0.4, -0.8, 0.28, -0.4, matMetal);
    // Reset button
    addBox(root, 0.55, 0.25, 0.55, -2.6, 0.32, -2.15, matWhitePlastic);
    addCyl(root, 0.16, 0.16, 0.2, seg, -2.6, 0.48, -2.15, new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    // Pin headers (black strips)
    addBox(root, 4.9, 0.5, 0.32, -0.25, 0.45, -2.35, matDarkPlastic);
    addBox(root, 3.6, 0.5, 0.32, 0.38, 0.45, 2.35, matDarkPlastic);
    // Power LED
    const pwrLed = addBox(root, 0.22, 0.1, 0.14, 1.8, 0.25, -1.1,
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.9 }), false);
    dynamic.pwrLed = pwrLed;
  } else if (comp.type === 'arduino_nano') {
    const tex = makeBoardSilkscreen('NANO', '#005c6b', '#5eead4', 'ATmega328P');
    addBox(root, 4.5, 0.18, 1.8, 0, 0.15, 0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
    addBox(root, 0.9, 0.45, 0.75, -2.1, 0.42, 0, matMetal);
    const chip = addBox(root, 0.7, 0.14, 0.7, 0.1, 0.3, 0, matDarkPlastic);
    chip.rotation.y = Math.PI / 4;
    addBox(root, 3.8, 0.18, 0.22, 0, 0.08, -0.76, matGold);
    addBox(root, 3.8, 0.18, 0.22, 0, 0.08, 0.76, matGold);
  } else if (comp.type === 'esp32') {
    const tex = makeBoardSilkscreen('ESP32', '#171c26', '#38bdf8', 'Wi-Fi + BLE · 3.3V');
    addBox(root, 5.5, 0.18, 2.8, 0, 0.15, 0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    // RF Shield can
    addBox(root, 1.8, 0.35, 1.65, 1.0, 0.4, 0, matMetal);
    // PCB Antenna end
    addBox(root, 0.85, 0.2, 1.65, 2.3, 0.24, 0, matDarkPlastic);
    // Micro USB
    addBox(root, 0.65, 0.28, 0.8, -2.55, 0.36, 0, matMetal);
    addBox(root, 4.0, 0.25, 0.25, -0.1, 0.28, -1.15, matDarkPlastic);
    addBox(root, 4.0, 0.25, 0.25, -0.1, 0.28, 1.15, matDarkPlastic);
  } else if (comp.type === 'esp8266') {
    const tex = makeBoardSilkscreen('NodeMCU', '#1e293b', '#f59e0b', 'ESP8266 · Wi-Fi');
    addBox(root, 4.9, 0.18, 2.54, 0, 0.15, 0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    addBox(root, 1.6, 0.32, 1.5, 0.9, 0.38, 0, matMetal);
    addBox(root, 0.6, 0.26, 0.75, -2.25, 0.34, 0, matMetal);
    addBox(root, 3.8, 0.22, 0.22, 0, 0.25, -1.05, matDarkPlastic);
    addBox(root, 3.8, 0.22, 0.22, 0, 0.25, 1.05, matDarkPlastic);
  } else if (comp.type === 'rpi_pico') {
    const tex = makeBoardSilkscreen('PICO', '#0d5e3a', '#a7f3d0', 'RP2040 · 133MHz');
    addBox(root, 5.1, 0.16, 2.1, 0, 0.14, 0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
    addBox(root, 0.72, 0.12, 0.72, 0.2, 0.28, 0, matDarkPlastic);
    addBox(root, 0.62, 0.24, 0.76, -2.35, 0.32, 0, matMetal);
    addBox(root, 0.42, 0.16, 0.3, -1.1, 0.28, -0.35, matWhitePlastic);
    addBox(root, 4.9, 0.16, 0.18, 0, 0.14, -0.96, matGold);
    addBox(root, 4.9, 0.16, 0.18, 0, 0.14, 0.96, matGold);
  } else if (comp.type === 'attiny85') {
    addBox(root, 0.95, 0.36, 0.65, 0, 0.28, 0, matDarkPlastic);
    for (let i = 0; i < 4; i++) {
      const lx = -0.381 + i * PITCH;
      addBox(root, 0.06, 0.22, 0.1, lx, 0.12, -0.36, matMetal);
      addBox(root, 0.06, 0.22, 0.1, lx, 0.12, 0.36, matMetal);
    }
  }

  // =================== BOARDS ===================
  else if (comp.type === 'breadboard' || comp.type === 'breadboard_mini') {
    const isMini = comp.type === 'breadboard_mini';
    const w = def.size[0], d = def.size[2];
    const tex = makeBreadboardTexture(isMini ? 17 : 30, isMini);
    const mats = [
      matWhitePlastic, matWhitePlastic,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
      matWhitePlastic, matWhitePlastic, matWhitePlastic
    ];
    addBox(root, w, 0.42, d, 0, 0.21, 0, mats);
  } else if (comp.type === 'arduino_pcb' || comp.type === 'custom_pcb' || comp.type === 'perfboard') {
    const w = def.size[0], d = def.size[2];
    const bg = comp.type === 'perfboard' ? '#4f3d23' : (props.solderMask || '#0b4f4a');
    const title = comp.type === 'perfboard' ? 'PERFBOARD' : (props.label || 'CUSTOM PCB');
    const tex = makeBoardSilkscreen(title, bg, '#5eead4', `${Math.round(w * 10)}×${Math.round(d * 10)} mm FR-4`);
    addBox(root, w, 0.18, d, 0, 0.1, 0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.2 }));
    // Corner mounting holes
    const mx = w / 2 - 0.35, mz = d / 2 - 0.35;
    for (const [hx, hz] of [[-mx, -mz], [mx, -mz], [-mx, mz], [mx, mz]]) {
      addCyl(root, 0.18, 0.18, 0.2, 12, hx, 0.1, hz, matGold, false);
    }
  }

  // =================== DIODES & LEDS ===================
  else if (comp.type.startsWith('led_') && comp.type !== 'led_rgb') {
    const baseColor = new THREE.Color(props.color || def.colorHex || '#ff2b2b');
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 0.05,
      roughness: 0.18,
      transmission: lowPoly ? 0 : 0.45,
      transparent: true,
      opacity: 0.88
    });
    // Flange + cylinder + dome
    addCyl(root, 0.28, 0.28, 0.12, seg, 0, 0.42, 0, lensMat);
    addCyl(root, 0.24, 0.24, 0.4, seg, 0, 0.65, 0, lensMat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, seg, seg, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
    dome.position.set(0, 0.85, 0);
    root.add(dome);
    // Metal legs
    addCyl(root, 0.028, 0.028, 0.4, 8, -0.127, 0.2, 0, matMetal);
    addCyl(root, 0.028, 0.028, 0.36, 8, 0.127, 0.18, 0, matMetal);
    // Subtle glow halo sprite
    const haloMat = new THREE.MeshBasicMaterial({
      color: baseColor, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 12), haloMat);
    halo.position.set(0, 0.72, 0);
    root.add(halo);
    dynamic.ledMat = lensMat;
    dynamic.haloMat = haloMat;
    dynamic.baseColor = baseColor;
  } else if (comp.type === 'led_rgb') {
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.86
    });
    addCyl(root, 0.3, 0.3, 0.12, seg, 0, 0.42, 0, lensMat);
    addCyl(root, 0.26, 0.26, 0.42, seg, 0, 0.66, 0, lensMat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.26, seg, seg, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
    dome.position.set(0, 0.87, 0);
    root.add(dome);
    for (const lx of [-0.381, -0.127, 0.127, 0.381]) {
      addCyl(root, 0.025, 0.025, 0.4, 8, lx, 0.2, 0, matMetal);
    }
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 12), haloMat);
    halo.position.set(0, 0.75, 0);
    root.add(halo);
    dynamic.rgbMat = lensMat;
    dynamic.haloMat = haloMat;
  } else if (comp.type.startsWith('diode_')) {
    const isGlass = comp.type === 'diode_1n4148' || comp.type === 'diode_zener';
    const bodyColor = isGlass ? 0xea580c : 0x1e242e;
    const bandColor = isGlass ? 0x111827 : 0xe2e8f0;
    const body = addCyl(root, 0.16, 0.16, 0.56, seg, 0, 0.28, 0,
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: isGlass ? 0.2 : 0.6, metalness: 0.1 }));
    body.rotation.z = Math.PI / 2;
    const band = addCyl(root, 0.165, 0.165, 0.08, seg, 0.18, 0.28, 0,
      new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.4 }));
    band.rotation.z = Math.PI / 2;
    // Axial leads
    const lead = addCyl(root, 0.03, 0.03, 1.04, 8, 0, 0.28, 0, matMetal);
    lead.rotation.z = Math.PI / 2;
    addCyl(root, 0.03, 0.03, 0.22, 8, -0.508, 0.16, 0, matMetal);
    addCyl(root, 0.03, 0.03, 0.22, 8, 0.508, 0.16, 0, matMetal);
  } else if (comp.type === 'photodiode') {
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.9 });
    addCyl(root, 0.22, 0.22, 0.45, seg, 0, 0.55, 0, lensMat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, seg, seg, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
    dome.position.set(0, 0.77, 0);
    root.add(dome);
    addCyl(root, 0.028, 0.028, 0.35, 8, -0.127, 0.18, 0, matMetal);
    addCyl(root, 0.028, 0.028, 0.35, 8, 0.127, 0.18, 0, matMetal);
  }

  // =================== PASSIVE & ACTIVE ===================
  else if (comp.type === 'resistor') {
    const body = addCyl(root, 0.16, 0.16, 0.62, seg, 0, 0.28, 0,
      new THREE.MeshStandardMaterial({ color: 0xd6be94, roughness: 0.55 }));
    body.rotation.z = Math.PI / 2;
    const bands = getResistorBands(props.resistance ?? 220);
    const xs = [-0.19, -0.07, 0.05, 0.19];
    dynamic.resistorBands = [];
    for (let i = 0; i < 4; i++) {
      const bm = new THREE.MeshStandardMaterial({ color: bands[i], roughness: 0.35 });
      const ring = addCyl(root, 0.166, 0.166, 0.055, seg, xs[i], 0.28, 0, bm);
      ring.rotation.z = Math.PI / 2;
      dynamic.resistorBands.push(bm);
    }
    const lead = addCyl(root, 0.028, 0.028, 1.04, 8, 0, 0.28, 0, matMetal);
    lead.rotation.z = Math.PI / 2;
    addCyl(root, 0.028, 0.028, 0.22, 8, -0.508, 0.16, 0, matMetal);
    addCyl(root, 0.028, 0.028, 0.22, 8, 0.508, 0.16, 0, matMetal);
  } else if (comp.type === 'capacitor') {
    addBox(root, 0.6, 0.55, 0.32, 0, 0.45, 0, new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.35 }));
    addCyl(root, 0.025, 0.025, 0.25, 8, -0.254, 0.12, 0, matMetal);
    addCyl(root, 0.025, 0.025, 0.25, 8, 0.254, 0.12, 0, matMetal);
  } else if (comp.type === 'capacitor_ceramic') {
    const disc = addCyl(root, 0.24, 0.24, 0.12, seg, 0, 0.42, 0, new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 }));
    disc.rotation.x = Math.PI / 2;
    addCyl(root, 0.025, 0.025, 0.26, 8, -0.127, 0.13, 0, matMetal);
    addCyl(root, 0.025, 0.025, 0.26, 8, 0.127, 0.13, 0, matMetal);
  } else if (comp.type === 'capacitor_electrolytic') {
    addCyl(root, 0.38, 0.38, 1.0, seg, 0, 0.68, 0, new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.35, metalness: 0.25 }));
    addCyl(root, 0.34, 0.34, 0.04, seg, 0, 1.19, 0, matMetal);
    // Negative polarity stripe
    addBox(root, 0.14, 0.96, 0.12, 0.31, 0.68, 0, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
    addCyl(root, 0.028, 0.028, 0.22, 8, -0.127, 0.11, 0, matMetal);
    addCyl(root, 0.028, 0.028, 0.22, 8, 0.127, 0.11, 0, matMetal);
  } else if (comp.type === 'potentiometer') {
    addBox(root, 1.4, 0.65, 1.35, 0, 0.35, 0, new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 }));
    const knobGroup = new THREE.Group();
    knobGroup.position.set(0, 0.68, 0);
    addCyl(knobGroup, 0.48, 0.52, 0.62, seg, 0, 0.31, 0, matDarkPlastic);
    addBox(knobGroup, 0.08, 0.08, 0.34, 0, 0.64, -0.15, new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x14b8a6, emissiveIntensity: 0.5 }));
    root.add(knobGroup);
    dynamic.knob = knobGroup;
    for (const lx of [-0.254, 0, 0.254]) addBox(root, 0.08, 0.16, 0.2, lx, 0.1, 0.72, matMetal);
  } else if (comp.type === 'inductor') {
    const core = addCyl(root, 0.24, 0.24, 0.56, seg, 0, 0.32, 0, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }));
    core.rotation.z = Math.PI / 2;
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.85, roughness: 0.28 });
    for (let i = -2; i <= 2; i++) {
      const turn = addCyl(root, 0.27, 0.27, 0.07, seg, i * 0.1, 0.32, 0, copperMat);
      turn.rotation.z = Math.PI / 2;
    }
    const lead = addCyl(root, 0.03, 0.03, 1.04, 8, 0, 0.32, 0, matMetal);
    lead.rotation.z = Math.PI / 2;
    addCyl(root, 0.03, 0.03, 0.24, 8, -0.508, 0.18, 0, matMetal);
    addCyl(root, 0.03, 0.03, 0.24, 8, 0.508, 0.18, 0, matMetal);
  } else if (comp.type === 'transistor_npn') {
    addCyl(root, 0.26, 0.26, 0.5, seg, 0, 0.52, -0.04, matDarkPlastic);
    addBox(root, 0.52, 0.5, 0.18, 0, 0.52, 0.1, matDarkPlastic);
    for (const lx of [-0.254, 0, 0.254]) addCyl(root, 0.025, 0.025, 0.32, 8, lx, 0.16, 0, matMetal);
  } else if (comp.type === 'mosfet_n') {
    addBox(root, 0.96, 0.92, 0.42, 0, 0.72, 0, matDarkPlastic);
    addBox(root, 0.96, 0.55, 0.1, 0, 1.32, -0.16, matMetal);
    for (const lx of [-0.254, 0, 0.254]) addCyl(root, 0.035, 0.035, 0.35, 8, lx, 0.17, 0, matMetal);
  }

  // =================== INPUTS & SENSORS ===================
  else if (comp.type === 'push_button') {
    addBox(root, 0.68, 0.28, 0.68, 0, 0.16, 0, matDarkPlastic);
    addBox(root, 0.72, 0.06, 0.72, 0, 0.31, 0, matMetal);
    const cap = addCyl(root, 0.2, 0.22, 0.28, seg, 0, 0.44, 0,
      new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.3 }));
    dynamic.btnCap = cap;
    for (const [lx, lz] of [[-0.32, -0.254], [0.32, -0.254], [-0.32, 0.254], [0.32, 0.254]]) {
      addBox(root, 0.06, 0.18, 0.08, lx, 0.09, lz, matMetal);
    }
  } else if (comp.type === 'slide_switch') {
    addBox(root, 1.05, 0.32, 0.5, 0, 0.18, 0, matMetal);
    addBox(root, 0.95, 0.08, 0.42, 0, 0.35, 0, matDarkPlastic);
    const slider = addBox(root, 0.26, 0.36, 0.22, -0.22, 0.48, 0,
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 }));
    dynamic.slider = slider;
  } else if (comp.type === 'ldr') {
    addCyl(root, 0.3, 0.3, 0.16, seg, 0, 0.45, 0, new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35 }));
    addCyl(root, 0.25, 0.25, 0.03, seg, 0, 0.54, 0, new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
    addCyl(root, 0.025, 0.025, 0.4, 8, -0.15, 0.2, 0, matMetal);
    addCyl(root, 0.025, 0.025, 0.4, 8, 0.15, 0.2, 0, matMetal);
  } else if (comp.type === 'hcsr04') {
    const tex = makeBoardSilkscreen('HC-SR04', '#0e4a8a', '#bae6fd', 'ULTRASONIC');
    addBox(root, 4.5, 0.16, 2.0, 0, 0.85, 0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
    // Twin ultrasonic transducers facing forward (+Z)
    for (const tx of [-1.15, 1.15]) {
      const can = addCyl(root, 0.78, 0.78, 1.15, seg, tx, 0.85, 0.55, matMetal);
      can.rotation.x = Math.PI / 2;
      const grille = addCyl(root, 0.68, 0.68, 0.05, seg, tx, 0.85, 1.13,
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }));
      grille.rotation.x = Math.PI / 2;
    }
    addBox(root, 4.5, 0.2, 0.22, 0, 0.1, 0.68, matDarkPlastic);
    for (const lx of [-0.381, -0.127, 0.127, 0.381]) addCyl(root, 0.03, 0.03, 0.3, 8, lx, 0.18, 0.68, matGold);
  } else if (comp.type === 'dht11') {
    addBox(root, 1.5, 1.75, 0.72, 0, 1.0, 0, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }));
    // Vents
    for (let i = 0; i < 4; i++) addBox(root, 1.1, 0.12, 0.08, 0, 0.6 + i * 0.28, 0.34, matDarkPlastic);
    for (const lx of [-0.254, 0, 0.254]) addCyl(root, 0.03, 0.03, 0.25, 8, lx, 0.1, 0.2, matMetal);
  } else if (comp.type === 'ir_sensor') {
    addBox(root, 3.1, 0.16, 1.35, 0, 0.15, 0, new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 }));
    addBox(root, 0.65, 0.45, 0.65, -0.2, 0.45, 0, new THREE.MeshStandardMaterial({ color: 0x2563eb }));
    // IR TX/RX diodes
    const rx = addCyl(root, 0.2, 0.2, 0.6, seg, 1.7, 0.28, -0.28, matDarkPlastic);
    rx.rotation.z = Math.PI / 2;
    const tx = addCyl(root, 0.2, 0.2, 0.6, seg, 1.7, 0.28, 0.28,
      new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.7 }));
    tx.rotation.z = Math.PI / 2;
    const indMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0 });
    addBox(root, 0.2, 0.12, 0.12, -0.8, 0.28, 0.35, indMat, false);
    dynamic.irLedMat = indMat;
  } else if (comp.type === 'rotary_encoder') {
    addBox(root, 1.85, 0.18, 2.5, 0, 0.14, 0, new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 }));
    addBox(root, 1.25, 0.6, 1.25, 0, 0.52, -0.25, matMetal);
    const shaft = new THREE.Group();
    shaft.position.set(0, 0.85, -0.25);
    addCyl(shaft, 0.32, 0.32, 0.9, seg, 0, 0.45, 0, matMetal);
    addBox(shaft, 0.1, 0.1, 0.35, 0, 0.92, -0.1, new THREE.MeshStandardMaterial({ color: 0x5eead4 }));
    root.add(shaft);
    dynamic.knob = shaft;
  }

  // =================== OUTPUTS & DISPLAYS ===================
  else if (comp.type === 'buzzer_active' || comp.type === 'buzzer_passive') {
    addCyl(root, 0.58, 0.58, 0.85, seg, 0, 0.48, 0, matDarkPlastic);
    addCyl(root, 0.16, 0.16, 0.04, seg, 0, 0.91, 0, matMetal);
    const ringMat = new THREE.MeshBasicMaterial({
      color: comp.type === 'buzzer_active' ? 0xf59e0b : 0x5eead4,
      transparent: true, opacity: 0, side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.82, 20), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.95, 0);
    root.add(ring);
    dynamic.buzzRing = ring;
    dynamic.buzzRingMat = ringMat;
  } else if (comp.type === 'dc_motor') {
    const body = addCyl(root, 0.95, 0.95, 2.2, seg, 0, 0.96, 0, matMetal);
    body.rotation.z = Math.PI / 2;
    const cap = addCyl(root, 0.95, 0.95, 0.25, seg, -1.15, 0.96, 0, matDarkPlastic);
    cap.rotation.z = Math.PI / 2;
    const rotor = new THREE.Group();
    rotor.position.set(1.15, 0.96, 0);
    const shaft = addCyl(rotor, 0.12, 0.12, 0.8, 12, 0.4, 0, 0, matMetal);
    shaft.rotation.z = Math.PI / 2;
    // Indicator blade so spinning is super clear
    addBox(rotor, 0.08, 1.35, 0.26, 0.72, 0, 0, new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.3 }));
    root.add(rotor);
    dynamic.rotor = rotor;
  } else if (comp.type === 'servo_sg90') {
    addBox(root, 2.25, 2.2, 1.2, 0, 1.12, 0, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, transparent: true, opacity: 0.9 }));
    addBox(root, 3.2, 0.2, 1.2, 0, 1.55, 0, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 }));
    addCyl(root, 0.48, 0.48, 0.36, seg, 0.55, 2.35, 0, new THREE.MeshStandardMaterial({ color: 0x0369a1 }));
    const horn = new THREE.Group();
    horn.position.set(0.55, 2.58, 0);
    addCyl(horn, 0.28, 0.28, 0.18, seg, 0, 0, 0, matWhitePlastic);
    addBox(horn, 1.45, 0.14, 0.3, 0.55, 0, 0, matWhitePlastic);
    root.add(horn);
    dynamic.horn = horn;
  } else if (comp.type === 'oled_096') {
    addBox(root, 2.75, 0.18, 2.75, 0, 0.12, 0, new THREE.MeshStandardMaterial({ color: 0x0f2a5c, roughness: 0.4 }));
    const scr = makeTextCanvas(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#040a14';
      ctx.fillRect(0, 0, w, h);
    });
    const scrMat = new THREE.MeshStandardMaterial({ map: scr.tex, emissiveMap: scr.tex, emissive: 0x38bdf8, emissiveIntensity: 0.95, roughness: 0.15 });
    const glass = addBox(root, 2.45, 0.08, 1.45, 0, 0.24, 0.2, scrMat, false);
    dynamic.oled = { ...scr, mat: scrMat, mesh: glass, lastKey: '' };
  } else if (comp.type === 'lcd_16x2') {
    addBox(root, 8.0, 0.2, 3.6, 0, 0.14, 0, new THREE.MeshStandardMaterial({ color: 0x155e43, roughness: 0.45 }));
    addBox(root, 7.1, 0.72, 2.4, 0, 0.6, 0.1, matDarkPlastic);
    const scr = makeTextCanvas(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, w, h);
    });
    const scrMat = new THREE.MeshStandardMaterial({ map: scr.tex, emissiveMap: scr.tex, emissive: 0x86efac, emissiveIntensity: 0.45, roughness: 0.2 });
    addBox(root, 6.4, 0.08, 1.65, 0, 0.96, 0.1, scrMat, false);
    dynamic.lcd = { ...scr, mat: scrMat, lastKey: '' };
  }

  // =================== PIN HEADERS / HITBOXES ===================
  const pinHitboxes = [];
  const skipHitboxOnHugeBreadboard = comp.type === 'breadboard' || comp.type === 'breadboard_mini';

  for (const p of def.pins) {
    // Only render small visible metal pads on non-breadboard parts for clean look & fast mobile FPS
    if (!skipHitboxOnHugeBreadboard) {
      const padColor = p.type === 'gnd' ? 0x64748b : p.type === 'power' ? 0xef4444 : 0xe6b84d;
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.06, 8),
        new THREE.MeshStandardMaterial({ color: padColor, metalness: 0.85, roughness: 0.25 })
      );
      pad.position.set(p.pos[0], p.pos[1], p.pos[2]);
      pad.userData = { isPin: true, compId: comp.id, pinId: p.id, pinName: p.name };
      root.add(pad);
      pinHitboxes.push(pad);
    } else {
      // Invisible lightweight raycast target on breadboard tie points
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.16, 0.22),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(p.pos[0], p.pos[1], p.pos[2]);
      hit.userData = { isPin: true, compId: comp.id, pinId: p.id, pinName: p.name };
      root.add(hit);
      pinHitboxes.push(hit);
    }
  }

  // Selection outline ring (shown when selected)
  const selRing = new THREE.Mesh(
    new THREE.RingGeometry(
      Math.max(def.size[0], def.size[2]) * 0.56,
      Math.max(def.size[0], def.size[2]) * 0.61,
      32
    ),
    new THREE.MeshBasicMaterial({ color: 0x5eead4, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  selRing.rotation.x = -Math.PI / 2;
  selRing.position.y = 0.03;
  selRing.visible = false;
  root.add(selRing);

  root.userData.dynamic = dynamic;
  root.userData.pinHitboxes = pinHitboxes;
  root.userData.selRing = selRing;

  root.position.set(comp.pos[0], comp.pos[1], comp.pos[2]);
  root.rotation.y = comp.rotY || 0;
  return root;
}

// Live per-frame visual sync from simulator & component properties
export function updateComponentVisuals(group, comp, simState, timeSec) {
  const dyn = group.userData?.dynamic;
  if (!dyn) return;
  const props = comp.props || {};

  // Single LED
  if (dyn.ledMat) {
    const b = simState.brightness ?? 0;
    const over = simState.status === 'OVERCURRENT';
    dyn.ledMat.emissive.copy(over ? new THREE.Color(0xffffff) : dyn.baseColor);
    dyn.ledMat.emissiveIntensity = 0.04 + b * (over ? 3.2 : 2.1);
    dyn.haloMat.opacity = Math.min(0.65, b * 0.55);
    dyn.haloMat.color.copy(over ? new THREE.Color(0xff4444) : dyn.baseColor);
  }
  // RGB LED
  if (dyn.rgbMat) {
    const [r, g, b] = simState.rgb || [0, 0, 0];
    const col = new THREE.Color(r, g, b);
    dyn.rgbMat.emissive.copy(col);
    const maxC = Math.max(r, g, b);
    dyn.rgbMat.emissiveIntensity = maxC * 2.1;
    dyn.haloMat.color.copy(col);
    dyn.haloMat.opacity = maxC * 0.5;
  }
  // Resistor color bands update dynamically
  if (dyn.resistorBands) {
    const bands = getResistorBands(props.resistance ?? 220);
    for (let i = 0; i < 4; i++) dyn.resistorBands[i].color.set(bands[i]);
  }
  // Potentiometer & Encoder knob
  if (dyn.knob) {
    if (comp.type === 'potentiometer') {
      dyn.knob.rotation.y = ((props.value ?? 0.5) - 0.5) * -Math.PI * 1.5;
    } else {
      dyn.knob.rotation.y = -((props.angle ?? 0) * Math.PI) / 180;
    }
  }
  // Push button press depression
  if (dyn.btnCap) {
    dyn.btnCap.position.y = props.pressed ? 0.36 : 0.44;
  }
  // Slide switch toggle
  if (dyn.slider) {
    dyn.slider.position.x = (props.position || 'A') === 'A' ? -0.22 : 0.22;
  }
  // IR Sensor indicator
  if (dyn.irLedMat) {
    dyn.irLedMat.emissiveIntensity = props.detected ? 1.8 : 0.0;
  }
  // Buzzer vibration ring
  if (dyn.buzzRingMat) {
    if (simState.active) {
      const pulse = (timeSec * 4) % 1;
      dyn.buzzRing.scale.setScalar(1 + pulse * 1.4);
      dyn.buzzRingMat.opacity = (1 - pulse) * 0.85;
    } else {
      dyn.buzzRingMat.opacity = 0;
    }
  }
  // DC Motor spinning rotor
  if (dyn.rotor && simState.angle !== undefined) {
    dyn.rotor.rotation.x = simState.angle;
  }
  // SG90 Servo horn angle
  if (dyn.horn) {
    const deg = simState.angle ?? props.angle ?? 90;
    dyn.horn.rotation.y = ((deg - 90) * Math.PI) / 180;
  }
  // OLED 0.96" live pixel canvas
  if (dyn.oled) {
    const lines = simState.lines || props.textLines || ['QUARTZ LAB', 'READY'];
    const powered = simState.powered !== false;
    const key = (powered ? '1|' : '0|') + lines.join('\n');
    if (dyn.oled.lastKey !== key) {
      dyn.oled.lastKey = key;
      const { ctx, canvas, tex } = dyn.oled;
      ctx.fillStyle = powered ? '#040a14' : '#080b10';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (powered) {
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 18px monospace';
        lines.slice(0, 5).forEach((ln, i) => {
          ctx.fillText(String(ln).slice(0, 21), 10, 26 + i * 22);
        });
      }
      tex.needsUpdate = true;
    }
  }
  // LCD 16x2 live character canvas
  if (dyn.lcd) {
    const lines = simState.lines || props.lines || ['QUARTZ LAB v1.0', 'READY...'];
    const powered = simState.powered !== false;
    const key = (powered ? '1|' : '0|') + lines.join('\n');
    if (dyn.lcd.lastKey !== key) {
      dyn.lcd.lastKey = key;
      const { ctx, canvas, tex } = dyn.lcd;
      ctx.fillStyle = powered ? '#166534' : '#0f2922';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = powered ? '#d9f99d' : '#1e3a32';
      ctx.font = 'bold 38px monospace';
      ctx.fillText(String(lines[0] || '').slice(0, 16), 24, 52);
      ctx.fillText(String(lines[1] || '').slice(0, 16), 24, 102);
      tex.needsUpdate = true;
    }
  }
}

// Build a curved 3D jumper wire between two world Vector3 points
export function buildWireMesh(p1, p2, colorHex = '#2dd4bf', lowPoly = false) {
  const dist = p1.distanceTo(p2);
  const arch = Math.max(0.9, Math.min(3.4, dist * 0.36));
  const mid1 = new THREE.Vector3(
    p1.x + (p2.x - p1.x) * 0.25,
    Math.max(p1.y, p2.y) + arch,
    p1.z + (p2.z - p1.z) * 0.25
  );
  const mid2 = new THREE.Vector3(
    p1.x + (p2.x - p1.x) * 0.75,
    Math.max(p1.y, p2.y) + arch,
    p1.z + (p2.z - p1.z) * 0.75
  );
  const curve = new THREE.CubicBezierCurve3(p1, mid1, mid2, p2);
  const geo = new THREE.TubeGeometry(curve, lowPoly ? 14 : 26, 0.055, lowPoly ? 6 : 8, false);
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

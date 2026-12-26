// QUARTZ LAB — Main Application Orchestrator
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import {
  COMPONENT_CATALOG, CATALOG_BY_ID, CATEGORIES, WIRE_COLORS,
  formatResistance, formatCapacitance
} from './data/componentCatalog.js';
import {
  loadProjects, saveProjects, getActiveProjectId, setActiveProjectId,
  loadSettings, saveSettings, createBlankProject, createStarterProjects,
  exportProjectJSON, importProjectJSON, HistoryStack, uid
} from './engine/storage.js';
import { CircuitSimulator } from './engine/circuitSim.js';
import { ArduinoRunner, validateArduinoCode } from './engine/arduinoRunner.js';
import { buildComponentMesh, updateComponentVisuals, buildWireMesh } from './engine/modelFactory.js';
import { PCBDesigner } from './engine/pcbDesigner.js';
import { VRSystem } from './engine/vrSystem.js';
import { audioEngine } from './engine/audioEngine.js';
import { CodeEditor } from './ui/codeEditor.js';

// ===================== STATE =====================
let projects = loadProjects();
let activeProjectId = getActiveProjectId(projects);
let project = projects.find(p => p.id === activeProjectId) || projects[0];
let settings = loadSettings();

const history = new HistoryStack(40);
const simulator = new CircuitSimulator();
let runner = null;
let isSimRunning = false;
let currentMode = 'bench'; // 'bench' | 'pcb'
let activeTool = 'select'; // 'select' | 'wire'
let activeCategory = 'all';
let selectedWireColor = WIRE_COLORS[0].hex;
let selectedCompId = null;
let selectedWireId = null;
let wireStart = null; // { compId, pinId, worldPos }
let previewWireMesh = null;
let showPcb3DPreview = false;
let pcbPreviewMesh = null;
let errorCount = 0;

// Three.js scene references
const vpEl = document.getElementById('viewport-3d');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b12);
scene.fog = new THREE.FogExp2(0x070b12, 0.014);

const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 180);
camera.position.set(0, 8.8, 14.0);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
vpEl.prepend(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 2.2;
controls.maxDistance = 42;
controls.target.set(0, 0.5, 0);
controls.update();

const vrSystem = new VRSystem(renderer, scene, camera, controls, (msg) => showToast(msg, 'warn', 5200));

// Scene Groups
const benchGroup = new THREE.Group();
const componentsGroup = new THREE.Group();
const wiresGroup = new THREE.Group();
scene.add(benchGroup, componentsGroup, wiresGroup);

const compMeshMap = new Map(); // compId -> THREE.Group
const wireMeshMap = new Map(); // wireId -> THREE.Mesh

// Lighting refs
let keyLight, fillLight, hemiLight, rimLight;

// ===================== 3D WORKBENCH & ENVIRONMENT =====================
function buildWorkbench() {
  // Lighting
  hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x162033, 0.65);
  scene.add(hemiLight);

  keyLight = new THREE.DirectionalLight(0xf8fbff, 1.45);
  keyLight.position.set(9, 16, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 45;
  const d = 16;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  fillLight = new THREE.DirectionalLight(0x2dd4bf, 0.42);
  fillLight.position.set(-12, 8, -8);
  scene.add(fillLight);

  rimLight = new THREE.DirectionalLight(0x818cf8, 0.4);
  rimLight.position.set(0, 6, -15);
  scene.add(rimLight);

  // ESD Anti-static bench mat texture with subtle engineering grid
  const matCanvas = document.createElement('canvas');
  matCanvas.width = 1024;
  matCanvas.height = 1024;
  const mctx = matCanvas.getContext('2d');
  mctx.fillStyle = '#0c1522';
  mctx.fillRect(0, 0, 1024, 1024);
  // Fine grid
  mctx.strokeStyle = 'rgba(94, 234, 212, 0.08)';
  mctx.lineWidth = 1;
  for (let i = 0; i <= 1024; i += 32) {
    mctx.beginPath(); mctx.moveTo(i, 0); mctx.lineTo(i, 1024); mctx.stroke();
    mctx.beginPath(); mctx.moveTo(0, i); mctx.lineTo(1024, i); mctx.stroke();
  }
  // Major grid
  mctx.strokeStyle = 'rgba(94, 234, 212, 0.2)';
  mctx.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 128) {
    mctx.beginPath(); mctx.moveTo(i, 0); mctx.lineTo(i, 1024); mctx.stroke();
    mctx.beginPath(); mctx.moveTo(0, i); mctx.lineTo(1024, i); mctx.stroke();
  }
  // Border + QUARTZ LAB watermark
  mctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
  mctx.lineWidth = 6;
  mctx.strokeRect(20, 20, 984, 984);
  mctx.fillStyle = 'rgba(94, 234, 212, 0.22)';
  mctx.font = 'bold 34px monospace';
  mctx.textAlign = 'right';
  mctx.fillText('QUARTZ LAB · ESD WORKBENCH', 980, 976);

  const matTex = new THREE.CanvasTexture(matCanvas);
  matTex.colorSpace = THREE.SRGBColorSpace;
  matTex.anisotropy = 4;

  const esdMat = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.14, 18),
    new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.72, metalness: 0.1 })
  );
  esdMat.position.y = -0.07;
  esdMat.receiveShadow = true;
  benchGroup.add(esdMat);

  // Dark anodized desk frame beneath mat
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(36, 0.7, 24),
    new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.55, metalness: 0.45 })
  );
  desk.position.y = -0.49;
  desk.receiveShadow = true;
  benchGroup.add(desk);

  // Subtle glowing quartz crystal ornament at far back-right corner (signature identity!)
  const crystalGroup = new THREE.Group();
  crystalGroup.position.set(12.2, 0, -7.2);
  const cMat = new THREE.MeshPhysicalMaterial({
    color: 0x5eead4, emissive: 0x0d9488, emissiveIntensity: 0.38,
    roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.78
  });
  const shardSpecs = [
    { h: 2.3, r: 0.42, x: 0, z: 0, rx: 0.1, rz: -0.08 },
    { h: 1.5, r: 0.32, x: 0.48, z: 0.2, rx: -0.25, rz: 0.32 },
    { h: 1.2, r: 0.28, x: -0.42, z: 0.28, rx: 0.22, rz: -0.35 }
  ];
  for (const s of shardSpecs) {
    const geo = new THREE.ConeGeometry(s.r, s.h, 6);
    const m = new THREE.Mesh(geo, cMat);
    m.position.set(s.x, s.h / 2 - 0.1, s.z);
    m.rotation.set(s.rx, 0, s.rz);
    crystalGroup.add(m);
  }
  const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.14, 6),
    new THREE.MeshStandardMaterial({ color: 0x162033, metalness: 0.7, roughness: 0.3 })
  );
  baseRing.position.y = 0.07;
  crystalGroup.add(baseRing);
  benchGroup.add(crystalGroup);
}

function getEffectiveLowPoly() {
  if (settings.quality === 'low') return true;
  if (settings.quality === 'auto') {
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  }
  return false;
}

function applyQualitySettings() {
  const low = getEffectiveLowPoly();
  if (settings.quality === 'low') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    keyLight.castShadow = false;
  } else if (settings.quality === 'medium' || low) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
  }
  renderer.shadowMap.needsUpdate = true;
  rebuildSceneMeshes();
}

// ===================== SCENE SYNC =====================
function getPinWorldPos(compId, pinId) {
  const mesh = compMeshMap.get(compId);
  const comp = project.components.find(c => c.id === compId);
  const def = CATALOG_BY_ID[comp?.type];
  if (!mesh || !def) return null;
  const pin = def.pins.find(p => p.id === pinId);
  if (!pin) return null;
  mesh.updateMatrixWorld();
  return new THREE.Vector3(pin.pos[0], pin.pos[1], pin.pos[2]).applyMatrix4(mesh.matrixWorld);
}

function rebuildSceneMeshes() {
  // Clear old
  while (componentsGroup.children.length) componentsGroup.remove(componentsGroup.children[0]);
  while (wiresGroup.children.length) wiresGroup.remove(wiresGroup.children[0]);
  compMeshMap.clear();
  wireMeshMap.clear();

  const lowPoly = getEffectiveLowPoly();
  for (const comp of project.components) {
    const grp = buildComponentMesh(comp, lowPoly);
    componentsGroup.add(grp);
    compMeshMap.set(comp.id, grp);
  }
  rebuildWires();
  updateSelectionRings();
  updatePcbPreviewMesh();
}

function rebuildWires() {
  while (wiresGroup.children.length) wiresGroup.remove(wiresGroup.children[0]);
  wireMeshMap.clear();
  const lowPoly = getEffectiveLowPoly();
  for (const w of project.wires || []) {
    const p1 = getPinWorldPos(w.from.compId, w.from.pinId);
    const p2 = getPinWorldPos(w.to.compId, w.to.pinId);
    if (!p1 || !p2) continue;
    const isSel = w.id === selectedWireId;
    const mesh = buildWireMesh(p1, p2, isSel ? '#fde047' : (w.color || '#2dd4bf'), lowPoly);
    mesh.userData = { isWire: true, wireId: w.id };
    wiresGroup.add(mesh);
    wireMeshMap.set(w.id, mesh);
  }
}

function updateSelectionRings() {
  for (const [id, grp] of compMeshMap.entries()) {
    if (grp.userData.selRing) {
      grp.userData.selRing.visible = (id === selectedCompId);
    }
  }
}

function updatePcbPreviewMesh() {
  if (pcbPreviewMesh) {
    scene.remove(pcbPreviewMesh);
    pcbPreviewMesh = null;
  }
  if (showPcb3DPreview && project?.pcb) {
    pcbPreviewMesh = PCBDesigner.build3DPreview(project.pcb);
    pcbPreviewMesh.position.set(0, 0.05, -5.6);
    scene.add(pcbPreviewMesh);
  }
}

// ===================== RAYCASTING & INTERACTION =====================
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let draggingComp = null;
let dragOffset = new THREE.Vector3();
let activeButtonPressId = null;

function setPointerFromEvent(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

function findCompAncestor(obj) {
  let cur = obj;
  while (cur && cur !== scene) {
    if (cur.userData?.compId) return cur;
    cur = cur.parent;
  }
  return null;
}

function clearPreviewWire() {
  if (previewWireMesh) {
    scene.remove(previewWireMesh);
    previewWireMesh.geometry?.dispose();
    previewWireMesh = null;
  }
}

function getAllPinHitboxes() {
  const arr = [];
  for (const grp of compMeshMap.values()) {
    if (grp.userData.pinHitboxes) arr.push(...grp.userData.pinHitboxes);
  }
  return arr;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button === 2 || vrSystem.mode === 'mobile_stereo') return;
  setPointerFromEvent(e);
  raycaster.setFromCamera(pointerNDC, camera);

  // 1. Check pin hit first (always works in Wire tool, or when clicking non-breadboard pins)
  const pinHits = raycaster.intersectObjects(getAllPinHitboxes(), false);
  if (pinHits.length > 0 && (activeTool === 'wire' || !CATALOG_BY_ID[project.components.find(c => c.id === pinHits[0].object.userData.compId)?.type]?.isBoard)) {
    const pData = pinHits[0].object.userData;
    if (activeTool === 'wire') {
      handlePinClick(pData.compId, pData.pinId);
      return;
    }
  }

  // 2. Wire click selection
  if (activeTool === 'select') {
    const wHits = raycaster.intersectObjects(wiresGroup.children, false);
    if (wHits.length > 0) {
      selectedWireId = wHits[0].object.userData.wireId;
      selectedCompId = null;
      rebuildWires();
      updateSelectionRings();
      renderInspector();
      return;
    }
  }

  // 3. Component click selection / drag / direct tactile toggle
  const compHits = raycaster.intersectObjects(componentsGroup.children, true);
  if (compHits.length > 0) {
    const root = findCompAncestor(compHits[0].object);
    if (root) {
      const comp = project.components.find(c => c.id === root.userData.compId);
      if (!comp) return;
      selectedCompId = comp.id;
      selectedWireId = null;
      updateSelectionRings();
      rebuildWires();
      renderInspector();

      // Interactive components directly respond to clicks during simulation or select!
      if (comp.type === 'push_button') {
        comp.props.pressed = true;
        activeButtonPressId = comp.id;
        controls.enabled = false;
        return;
      }
      if (comp.type === 'slide_switch' && e.detail === 2) {
        comp.props.position = comp.props.position === 'A' ? 'B' : 'A';
        pushHistory();
        showToast(`${comp.props.label || 'Switch'} → Position ${comp.props.position}`);
        renderInspector();
        return;
      }

      if (activeTool === 'select') {
        const hitPt = new THREE.Vector3();
        raycaster.ray.intersectPlane(groundPlane, hitPt);
        draggingComp = comp;
        dragOffset.set(comp.pos[0] - hitPt.x, 0, comp.pos[2] - hitPt.z);
        controls.enabled = false;
        vrSystem.setGrabState(true);
      }
      return;
    }
  }

  // Empty bench click cancels pending wire / selection
  if (activeTool === 'wire' && wireStart) {
    wireStart = null;
    clearPreviewWire();
    showToast('Wire cancelled.');
  } else {
    selectedCompId = null;
    selectedWireId = null;
    updateSelectionRings();
    rebuildWires();
    renderInspector();
  }
});

window.addEventListener('pointermove', (e) => {
  if (vrSystem.mode !== 'none') {
    const rect = renderer.domElement.getBoundingClientRect();
    vrSystem.pointerRayDir.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      ((e.clientY - rect.top) / rect.height) * 2 - 1
    );
  }

  setPointerFromEvent(e);
  raycaster.setFromCamera(pointerNDC, camera);

  if (draggingComp) {
    const hitPt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
      let nx = hitPt.x + dragOffset.x;
      let nz = hitPt.z + dragOffset.z;
      if (settings.snapGrid) {
        const snap = 0.254;
        nx = Math.round(nx / snap) * snap;
        nz = Math.round(nz / snap) * snap;
      }
      nx = Math.max(-13, Math.min(13, nx));
      nz = Math.max(-8, Math.min(8, nz));
      draggingComp.pos[0] = +nx.toFixed(3);
      draggingComp.pos[2] = +nz.toFixed(3);
      const grp = compMeshMap.get(draggingComp.id);
      if (grp) grp.position.set(draggingComp.pos[0], draggingComp.pos[1], draggingComp.pos[2]);
      rebuildWires();
    }
    return;
  }

  // Live preview wire when connecting pins
  if (activeTool === 'wire' && wireStart) {
    const hitPt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -wireStart.worldPos.y), hitPt)) {
      clearPreviewWire();
      previewWireMesh = buildWireMesh(wireStart.worldPos, hitPt, selectedWireColor, true);
      scene.add(previewWireMesh);
    }
  }
});

window.addEventListener('pointerup', () => {
  if (activeButtonPressId) {
    const c = project.components.find(x => x.id === activeButtonPressId);
    if (c) c.props.pressed = false;
    activeButtonPressId = null;
    controls.enabled = true;
    renderInspector();
  }
  if (draggingComp) {
    draggingComp = null;
    controls.enabled = true;
    vrSystem.setGrabState(false);
    pushHistory();
    saveCurrentProject();
    renderInspector();
  }
});

function handlePinClick(compId, pinId) {
  const wp = getPinWorldPos(compId, pinId);
  if (!wp) return;
  if (!wireStart) {
    wireStart = { compId, pinId, worldPos: wp };
    showToast(`Wire started at ${pinId} — click target pin to connect.`);
  } else {
    if (wireStart.compId === compId && wireStart.pinId === pinId) {
      wireStart = null;
      clearPreviewWire();
      return;
    }
    project.wires.push({
      id: uid('w'),
      from: { compId: wireStart.compId, pinId: wireStart.pinId },
      to: { compId, pinId },
      color: selectedWireColor
    });
    wireStart = null;
    clearPreviewWire();
    rebuildWires();
    pushHistory();
    saveCurrentProject();
    showToast(`Connected ${pinId}!`);
    renderInspector();
  }
}

// ===================== COMPONENT LIBRARY UI =====================
function renderCategoryPills() {
  const el = document.getElementById('category-pills');
  el.innerHTML = CATEGORIES.map(c =>
    `<button class="cat-pill ${c.id === activeCategory ? 'active' : ''}" data-cat="${c.id}">${c.name.split(' ')[0]}</button>`
  ).join('');
  el.querySelectorAll('.cat-pill').forEach(btn => {
    btn.onclick = () => {
      activeCategory = btn.dataset.cat;
      renderCategoryPills();
      renderComponentList();
    };
  });
}

function renderWireSwatches() {
  const el = document.getElementById('wire-swatches');
  el.innerHTML = WIRE_COLORS.map(c =>
    `<button class="wire-swatch ${c.hex === selectedWireColor ? 'active' : ''}" style="background:${c.hex}" title="${c.name}" data-hex="${c.hex}"></button>`
  ).join('');
  el.querySelectorAll('.wire-swatch').forEach(sw => {
    sw.onclick = () => {
      selectedWireColor = sw.dataset.hex;
      renderWireSwatches();
      setTool('wire');
    };
  });
}

function renderComponentList() {
  const q = (document.getElementById('comp-search').value || '').trim().toLowerCase();
  const list = COMPONENT_CATALOG.filter(c => {
    if (activeCategory !== 'all' && c.category !== activeCategory) return false;
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.shortDesc.toLowerCase().includes(q) || c.category.includes(q);
  });

  const el = document.getElementById('component-list');
  el.innerHTML = list.map(c => `
    <div class="comp-card" data-type="${c.id}" draggable="true">
      <div class="comp-card-top">
        <span class="comp-name">${c.name}</span>
        <span class="comp-cat">${c.category.slice(0, 5)}</span>
      </div>
      <div class="comp-desc">${c.shortDesc}</div>
    </div>
  `).join('') || '<div class="empty-state">No matching components.</div>';

  el.querySelectorAll('.comp-card').forEach(card => {
    card.onclick = () => addComponentToBench(card.dataset.type);
    card.ondragstart = (ev) => ev.dataTransfer.setData('text/quartz-comp', card.dataset.type);
  });
}

// Allow dropping directly onto 3D viewport
vpEl.addEventListener('dragover', (e) => e.preventDefault());
vpEl.addEventListener('drop', (e) => {
  e.preventDefault();
  const type = e.dataTransfer.getData('text/quartz-comp');
  if (!type) return;
  setPointerFromEvent(e);
  raycaster.setFromCamera(pointerNDC, camera);
  const pt = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, pt)) {
    addComponentToBench(type, [+(pt.x).toFixed(2), 0, +(pt.z).toFixed(2)]);
  } else {
    addComponentToBench(type);
  }
});

function addComponentToBench(type, pos = null) {
  const def = CATALOG_BY_ID[type];
  if (!def) return;
  const count = project.components.filter(c => c.type === type).length + 1;
  const labelPrefix = (def.defaultProps?.label || 'C').replace(/\d+$/, '');
  const spawnPos = pos || [
    +((Math.random() - 0.5) * 4).toFixed(2),
    def.isBoard ? 0 : 0.45,
    +((Math.random() - 0.5) * 4).toFixed(2)
  ];
  const comp = {
    id: uid('cmp'),
    type,
    pos: spawnPos,
    rotY: 0,
    props: { ...structuredClone(def.defaultProps || {}), label: `${labelPrefix}${count}` }
  };
  project.components.push(comp);
  selectedCompId = comp.id;
  selectedWireId = null;
  rebuildSceneMeshes();
  pcbDesigner.syncFootprints();
  pushHistory();
  saveCurrentProject();
  renderInspector();
  showToast(`Added ${def.name} (${comp.props.label})`);
  // Auto close mobile drawer
  document.getElementById('left-sidebar').classList.remove('open');
}

// ===================== INSPECTOR PANEL =====================
function renderInspector() {
  const el = document.getElementById('inspector-body');

  if (selectedWireId) {
    const wire = project.wires.find(w => w.id === selectedWireId);
    if (!wire) { el.innerHTML = '<div class="empty-state">Wire not found.</div>'; return; }
    const v = isSimRunning ? simulator.getPinVoltage(wire.from.compId, wire.from.pinId).toFixed(2) + ' V' : '—';
    el.innerHTML = `
      <div class="panel-section">
        <div class="section-title">Selected Jumper Wire</div>
        <div class="kv-row"><span class="kv-k">From</span><span class="kv-v">${wire.from.pinId}</span></div>
        <div class="kv-row"><span class="kv-k">To</span><span class="kv-v">${wire.to.pinId}</span></div>
        <div class="kv-row"><span class="kv-k">Net Voltage</span><span class="kv-v hi">${v}</span></div>
        <button id="insp-del-wire" class="btn-sm danger" style="margin-top:6px;">Delete Wire</button>
      </div>`;
    document.getElementById('insp-del-wire').onclick = () => deleteSelected();
    return;
  }

  const comp = project.components.find(c => c.id === selectedCompId);
  if (!comp) {
    el.innerHTML = `<div class="empty-state">
      <p>Select any component or wire on the workbench to inspect properties, pin voltages, and live telemetry.</p>
      <div class="kv-row"><span class="kv-k">Components</span><span class="kv-v">${project.components.length}</span></div>
      <div class="kv-row"><span class="kv-k">Wires</span><span class="kv-v">${project.wires.length}</span></div>
      <div class="kv-row"><span class="kv-k">Simulation</span><span class="kv-v ${isSimRunning ? 'hi' : ''}">${isSimRunning ? 'RUNNING' : 'STOPPED'}</span></div>
    </div>`;
    return;
  }

  const def = CATALOG_BY_ID[comp.type];
  const simSt = simulator.getComponentState(comp.id);
  const props = comp.props || {};

  // Build interactive property controls
  let propControls = `
    <label class="field-row"><span>Label</span><input id="p-label" type="text" value="${props.label || ''}" /></label>
    <label class="field-row"><span>Height (Y)</span><input id="p-posy" type="number" step="0.05" value="${comp.pos[1]}" /></label>
  `;
  if ('resistance' in props) {
    propControls += `<label class="field-row"><span>Resistance (Ω)</span><input id="p-res" type="number" min="1" max="10000000" step="10" value="${props.resistance}" /></label>
      <div class="kv-row"><span class="kv-k">Formatted</span><span class="kv-v hi">${formatResistance(props.resistance)}</span></div>`;
  }
  if ('capacitanceUf' in props) {
    propControls += `<label class="field-row"><span>Capacitance (µF)</span><input id="p-cap" type="number" min="0.001" max="10000" step="1" value="${props.capacitanceUf}" /></label>
      <div class="kv-row"><span class="kv-k">Formatted</span><span class="kv-v hi">${formatCapacitance(props.capacitanceUf)}</span></div>`;
  }
  if ('inductanceUh' in props) {
    propControls += `<label class="field-row"><span>Inductance (µH)</span><input id="p-ind" type="number" min="1" max="100000" value="${props.inductanceUh}" /></label>`;
  }
  if (comp.type === 'potentiometer') {
    propControls += `<label class="field-row"><span>Knob (${Math.round((props.value ?? 0.5) * 100)}%)</span><input id="p-pot" type="range" min="0" max="1" step="0.01" value="${props.value ?? 0.5}" /></label>`;
  }
  if (comp.type === 'ldr' || comp.type === 'photodiode') {
    propControls += `<label class="field-row"><span>Light (Lux)</span><input id="p-lux" type="range" min="1" max="2000" step="10" value="${props.lux ?? 500}" /></label>`;
  }
  if (comp.type === 'hcsr04') {
    propControls += `<label class="field-row"><span>Distance (${props.distanceCm} cm)</span><input id="p-dist" type="range" min="2" max="400" step="1" value="${props.distanceCm ?? 42}" /></label>`;
  }
  if (comp.type === 'dht11') {
    propControls += `
      <label class="field-row"><span>Temp (${props.temperature}°C)</span><input id="p-temp" type="range" min="0" max="50" step="0.5" value="${props.temperature ?? 24.5}" /></label>
      <label class="field-row"><span>Humidity (${props.humidity}%)</span><input id="p-hum" type="range" min="20" max="90" step="1" value="${props.humidity ?? 48}" /></label>`;
  }
  if (comp.type === 'ir_sensor') {
    propControls += `<label class="field-row"><span>Obstacle Detected</span><input id="p-ir" type="checkbox" ${props.detected ? 'checked' : ''} /></label>`;
  }
  if (comp.type === 'slide_switch') {
    propControls += `<button id="p-toggle-sw" class="btn-sm">Toggle Switch (Now: ${props.position || 'A'})</button>`;
  }
  if (comp.type === 'push_button') {
    propControls += `<button id="p-press-btn" class="btn-sm">Hold to Press Button</button>`;
  }
  if (comp.type === 'rotary_encoder') {
    propControls += `<label class="field-row"><span>Angle (${props.angle || 0}°)</span><input id="p-enc" type="range" min="0" max="360" step="18" value="${props.angle || 0}" /></label>`;
  }
  if (comp.type === 'servo_sg90') {
    propControls += `<label class="field-row"><span>Angle (${Math.round(simSt.angle ?? props.angle ?? 90)}°)</span><input id="p-srv" type="range" min="0" max="180" step="1" value="${props.angle ?? 90}" /></label>`;
  }

  // Live Electrical Values
  const liveRows = Object.entries(simSt)
    .filter(([k]) => !['lines', 'rgb'].includes(k))
    .map(([k, v]) => `<div class="kv-row"><span class="kv-k">${k}</span><span class="kv-v ${v === 'OVERCURRENT' ? 'warn' : 'hi'}">${v}</span></div>`)
    .join('') || '<div class="kv-row"><span class="kv-k">State</span><span class="kv-v">Press Run to simulate</span></div>';

  // Specs
  const specRows = Object.entries(def.specs || {})
    .map(([k, v]) => `<div class="kv-row"><span class="kv-k">${k}</span><span class="kv-v">${v}</span></div>`).join('');

  // Connected wires
  const myWires = project.wires.filter(w => w.from.compId === comp.id || w.to.compId === comp.id);
  const pinChips = def.pins.slice(0, 24).map(p => {
    const v = isSimRunning ? ` ${simulator.getPinVoltage(comp.id, p.id).toFixed(1)}V` : '';
    return `<span class="pin-chip" title="${p.name}">${p.id}${v}</span>`;
  }).join('');

  el.innerHTML = `
    <div class="panel-section">
      <div class="section-title">${def.name}</div>
      ${propControls}
      <div class="btn-row" style="margin-top:4px;">
        <button id="insp-rot" class="btn-sm">Rotate 90°</button>
        <button id="insp-del" class="btn-sm danger">Delete</button>
      </div>
    </div>
    <div class="panel-section">
      <div class="section-title">Live Electrical Values</div>
      ${liveRows}
    </div>
    <div class="panel-section">
      <div class="section-title">Specifications</div>
      ${specRows}
    </div>
    <div class="panel-section">
      <div class="section-title">Pins (${def.pins.length}) & Wires (${myWires.length})</div>
      <div class="pin-chip-list">${pinChips}${def.pins.length > 24 ? `<span class="pin-chip">+${def.pins.length - 24}</span>` : ''}</div>
    </div>
  `;

  // Bind inspector inputs
  const bindVal = (id, fn) => {
    const inp = document.getElementById(id);
    if (!inp) return;
    inp.oninput = inp.onchange = () => { fn(inp); saveCurrentProject(); };
  };
  bindVal('p-label', (i) => { comp.props.label = i.value; });
  bindVal('p-posy', (i) => { comp.pos[1] = Number(i.value) || 0; compMeshMap.get(comp.id)?.position.set(...comp.pos); rebuildWires(); });
  bindVal('p-res', (i) => { comp.props.resistance = Math.max(1, Number(i.value) || 220); });
  bindVal('p-cap', (i) => { comp.props.capacitanceUf = Math.max(0.001, Number(i.value) || 10); });
  bindVal('p-ind', (i) => { comp.props.inductanceUh = Math.max(1, Number(i.value) || 100); });
  bindVal('p-pot', (i) => { comp.props.value = Number(i.value); });
  bindVal('p-lux', (i) => { comp.props.lux = Number(i.value); });
  bindVal('p-dist', (i) => { comp.props.distanceCm = Number(i.value); });
  bindVal('p-temp', (i) => { comp.props.temperature = Number(i.value); });
  bindVal('p-hum', (i) => { comp.props.humidity = Number(i.value); });
  bindVal('p-ir', (i) => { comp.props.detected = i.checked; });
  bindVal('p-enc', (i) => { comp.props.angle = Number(i.value); });
  bindVal('p-srv', (i) => { comp.props.angle = Number(i.value); simulator.servoAngles.set(comp.id, Number(i.value)); });

  const swBtn = document.getElementById('p-toggle-sw');
  if (swBtn) swBtn.onclick = () => {
    comp.props.position = comp.props.position === 'A' ? 'B' : 'A';
    swBtn.textContent = `Toggle Switch (Now: ${comp.props.position})`;
    saveCurrentProject();
  };
  const prBtn = document.getElementById('p-press-btn');
  if (prBtn) {
    prBtn.onpointerdown = () => { comp.props.pressed = true; };
    prBtn.onpointerup = prBtn.onpointerleave = () => { comp.props.pressed = false; };
  }
  document.getElementById('insp-rot').onclick = () => rotateSelected();
  document.getElementById('insp-del').onclick = () => deleteSelected();
}

// ===================== TOOLS & COMMANDS =====================
function setTool(tool) {
  activeTool = tool;
  wireStart = null;
  clearPreviewWire();
  document.getElementById('tool-select').classList.toggle('active', tool === 'select');
  document.getElementById('tool-wire').classList.toggle('active', tool === 'wire');
  document.getElementById('hud-tool-badge').textContent = `Tool: ${tool === 'wire' ? 'Connect Wire' : 'Select / Move'}`;
}

function rotateSelected() {
  if (!selectedCompId) return;
  const comp = project.components.find(c => c.id === selectedCompId);
  if (!comp) return;
  comp.rotY = (comp.rotY || 0) + Math.PI / 2;
  const grp = compMeshMap.get(comp.id);
  if (grp) grp.rotation.y = comp.rotY;
  rebuildWires();
  pushHistory();
  saveCurrentProject();
}

function deleteSelected() {
  if (selectedWireId) {
    project.wires = project.wires.filter(w => w.id !== selectedWireId);
    selectedWireId = null;
    rebuildWires();
    pushHistory();
    saveCurrentProject();
    renderInspector();
    return;
  }
  if (!selectedCompId) return;
  const id = selectedCompId;
  project.components = project.components.filter(c => c.id !== id);
  project.wires = project.wires.filter(w => w.from.compId !== id && w.to.compId !== id);
  selectedCompId = null;
  rebuildSceneMeshes();
  pcbDesigner.syncFootprints();
  pushHistory();
  saveCurrentProject();
  renderInspector();
}

// ===================== LOGS & TOASTS =====================
function appendLog(elId, text) {
  const el = document.getElementById(elId);
  el.textContent += text;
  if (el.textContent.length > 25000) el.textContent = el.textContent.slice(-18000);
  el.scrollTop = el.scrollHeight;
}
function logConsole(msg) { appendLog('console-output', `[${new Date().toLocaleTimeString()}] ${msg}\n`); }
function logSerial(chunk) { appendLog('serial-output', chunk); }
function logError(msg) {
  errorCount++;
  const badge = document.getElementById('error-badge');
  badge.textContent = errorCount;
  badge.classList.remove('hidden');
  appendLog('error-output', `✖ ${msg}\n`);
}
function clearLogs() {
  errorCount = 0;
  document.getElementById('error-badge').classList.add('hidden');
  document.getElementById('serial-output').textContent = '';
  document.getElementById('console-output').textContent = '';
  document.getElementById('error-output').textContent = '';
}
function showToast(msg, type = 'info', ms = 2600) {
  const bar = document.getElementById('toast-bar');
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.textContent = msg;
  bar.appendChild(div);
  setTimeout(() => div.remove(), ms);
}

// ===================== SIMULATION CONTROL =====================
runner = new ArduinoRunner(
  simulator,
  (chunk) => logSerial(chunk),
  (err) => { logError(err); switchBottomTab('errors'); },
  (msg) => logConsole(msg)
);

async function startSimulation() {
  audioEngine.ensureContext();
  clearLogs();
  simulator.resetState();
  project.code = codeEditor.getValue();
  saveCurrentProject();

  isSimRunning = true;
  const ok = await runner.start(project);
  if (!ok) {
    isSimRunning = false;
    updateSimButtons();
    return;
  }
  updateSimButtons();
  showToast('Simulation running!');
}

function stopSimulation() {
  isSimRunning = false;
  runner.stop();
  audioEngine.stopAll();
  simulator.resetState();
  updateSimButtons();
  logConsole('Simulation stopped.');
  renderInspector();
}

function updateSimButtons() {
  document.getElementById('btn-run').disabled = isSimRunning;
  document.getElementById('btn-stop').disabled = !isSimRunning;
  const badge = document.getElementById('hud-sim-badge');
  badge.textContent = isSimRunning ? 'Sim: RUNNING' : 'Sim: Stopped';
  badge.classList.toggle('running', isSimRunning);
}

// ===================== CODE EDITOR & BOTTOM TABS =====================
const codeEditor = new CodeEditor(document.getElementById('code-editor-host'), (val) => {
  project.code = val;
  saveCurrentProject();
});

function switchBottomTab(tabId) {
  document.querySelectorAll('.btab').forEach(b => b.classList.toggle('active', b.dataset.btab === tabId));
  document.querySelectorAll('.btab-pane').forEach(p => p.classList.toggle('active', p.id === `btab-${tabId}`));
}
document.querySelectorAll('.btab').forEach(b => {
  b.onclick = () => switchBottomTab(b.dataset.btab);
});

document.getElementById('btn-validate').onclick = () => {
  const errs = validateArduinoCode(codeEditor.getValue());
  document.getElementById('error-output').textContent = '';
  errorCount = 0;
  document.getElementById('error-badge').classList.add('hidden');
  if (errs.length === 0) {
    logConsole('Code check passed — no syntax issues found.');
    showToast('Code valid ✓');
  } else {
    errs.forEach(e => logError(`Line ${e.line}: ${e.message}`));
    switchBottomTab('errors');
  }
};
document.getElementById('btn-clear-logs').onclick = clearLogs;
document.getElementById('btn-serial-send').onclick = () => {
  const inp = document.getElementById('serial-input');
  if (!inp.value) return;
  runner.pushSerialInput(inp.value + '\n');
  logSerial(`> ${inp.value}\n`);
  inp.value = '';
};
document.getElementById('btn-toggle-bottom').onclick = () => {
  document.getElementById('app').classList.toggle('bottom-collapsed');
  setTimeout(handleResize, 40);
};

// ===================== PCB DESIGNER =====================
const pcbDesigner = new PCBDesigner(document.getElementById('pcb-canvas'), () => {
  pushHistory();
  saveCurrentProject();
  updatePcbPreviewMesh();
});

function switchMode(mode) {
  currentMode = mode;
  document.getElementById('mode-bench').classList.toggle('active', mode === 'bench');
  document.getElementById('mode-pcb').classList.toggle('active', mode === 'pcb');
  document.getElementById('viewport-3d').classList.toggle('hidden', mode !== 'bench');
  document.getElementById('viewport-pcb').classList.toggle('hidden', mode !== 'pcb');
  if (mode === 'pcb') {
    document.querySelector('[data-ltab="pcb"]').click();
    pcbDesigner.setProject(project);
    setTimeout(() => pcbDesigner.resize(), 20);
  } else {
    handleResize();
  }
}
document.getElementById('mode-bench').onclick = () => switchMode('bench');
document.getElementById('mode-pcb').onclick = () => switchMode('pcb');

// PCB sidebar buttons
const setPcbToolBtn = (tool) => {
  pcbDesigner.setTool(tool);
  ['select', 'trace', 'via', 'delete'].forEach(t =>
    document.getElementById(`pcb-tool-${t}`).classList.toggle('active', t === tool)
  );
};
document.getElementById('pcb-tool-select').onclick = () => setPcbToolBtn('select');
document.getElementById('pcb-tool-trace').onclick = () => setPcbToolBtn('trace');
document.getElementById('pcb-tool-via').onclick = () => setPcbToolBtn('via');
document.getElementById('pcb-tool-delete').onclick = () => setPcbToolBtn('delete');
document.getElementById('pcb-finish-trace').onclick = () => pcbDesigner.finishTrace();
document.getElementById('pcb-rotate-fp').onclick = () => pcbDesigner.rotateSelected();
document.getElementById('pcb-clear-traces').onclick = () => { pcbDesigner.clearTraces(); showToast('Cleared PCB traces.'); };
document.getElementById('pcb-view-top').onclick = () => {
  pcbDesigner.setViewSide('top');
  document.getElementById('pcb-view-top').classList.add('active');
  document.getElementById('pcb-view-bottom').classList.remove('active');
  document.getElementById('pcb-layer').value = 'F.Cu';
};
document.getElementById('pcb-view-bottom').onclick = () => {
  pcbDesigner.setViewSide('bottom');
  document.getElementById('pcb-view-bottom').classList.add('active');
  document.getElementById('pcb-view-top').classList.remove('active');
  document.getElementById('pcb-layer').value = 'B.Cu';
};
document.getElementById('pcb-width').onchange = (e) => {
  project.pcb.widthMm = Math.max(30, Math.min(200, Number(e.target.value) || 80));
  pcbDesigner.render(); updatePcbPreviewMesh(); saveCurrentProject();
};
document.getElementById('pcb-height').onchange = (e) => {
  project.pcb.heightMm = Math.max(30, Math.min(180, Number(e.target.value) || 60));
  pcbDesigner.render(); updatePcbPreviewMesh(); saveCurrentProject();
};
document.getElementById('pcb-mask').onchange = (e) => {
  project.pcb.solderMask = e.target.value;
  pcbDesigner.render(); updatePcbPreviewMesh(); saveCurrentProject();
};
document.getElementById('pcb-layer').onchange = (e) => {
  project.pcb.activeLayer = e.target.value;
  pcbDesigner.render();
};
document.getElementById('pcb-preview-3d').onclick = () => {
  showPcb3DPreview = !showPcb3DPreview;
  updatePcbPreviewMesh();
  if (showPcb3DPreview) switchMode('bench');
  showToast(showPcb3DPreview ? '3D PCB preview placed on back of bench.' : '3D PCB preview hidden.');
};

// ===================== PROJECTS & STORAGE =====================
function pushHistory() {
  history.push({ components: project.components, wires: project.wires, pcb: project.pcb });
}
function saveCurrentProject() {
  project.updatedAt = Date.now();
  const idx = projects.findIndex(p => p.id === project.id);
  if (idx >= 0) projects[idx] = project;
  else projects.push(project);
  saveProjects(projects);
  setActiveProjectId(project.id);
}
function loadProject(proj) {
  stopSimulation();
  project = proj;
  activeProjectId = proj.id;
  setActiveProjectId(proj.id);
  selectedCompId = null;
  selectedWireId = null;
  document.getElementById('project-name-input').value = project.name;
  codeEditor.setValue(project.code || '');
  document.getElementById('pcb-width').value = project.pcb?.widthMm || 80;
  document.getElementById('pcb-height').value = project.pcb?.heightMm || 60;
  document.getElementById('pcb-mask').value = project.pcb?.solderMask || '#0b4f4a';
  history.clear({ components: project.components, wires: project.wires, pcb: project.pcb });
  rebuildSceneMeshes();
  pcbDesigner.setProject(project);
  renderInspector();
  logConsole(`Loaded project: ${project.name}`);
}

function renderProjectsModal() {
  const list = document.getElementById('projects-list');
  list.innerHTML = projects.map(p => `
    <div class="proj-item ${p.id === project.id ? 'active' : ''}">
      <div class="proj-meta" data-open="${p.id}">
        <strong>${p.name}</strong>
        <span>${p.components.length} parts · ${p.wires.length} wires</span>
      </div>
      <button class="btn-xs" data-dup="${p.id}">Copy</button>
      <button class="btn-xs" data-del="${p.id}">Delete</button>
    </div>
  `).join('');
  list.querySelectorAll('[data-open]').forEach(el => el.onclick = () => {
    const p = projects.find(x => x.id === el.dataset.open);
    if (p) { loadProject(p); document.getElementById('projects-modal').classList.add('hidden'); }
  });
  list.querySelectorAll('[data-dup]').forEach(el => el.onclick = () => {
    const src = projects.find(x => x.id === el.dataset.dup);
    if (!src) return;
    const copy = structuredClone(src);
    copy.id = uid('proj');
    copy.name = src.name + ' (Copy)';
    projects.unshift(copy);
    saveProjects(projects);
    renderProjectsModal();
  });
  list.querySelectorAll('[data-del]').forEach(el => el.onclick = () => {
    if (projects.length <= 1) { showToast('Cannot delete the only project.'); return; }
    projects = projects.filter(x => x.id !== el.dataset.del);
    saveProjects(projects);
    if (project.id === el.dataset.del) loadProject(projects[0]);
    renderProjectsModal();
  });
}

// Topbar bindings
document.getElementById('project-name-input').onchange = (e) => {
  project.name = e.target.value.trim() || 'Untitled Lab';
  saveCurrentProject();
};
document.getElementById('btn-projects').onclick = () => {
  renderProjectsModal();
  document.getElementById('projects-modal').classList.remove('hidden');
};
document.getElementById('close-projects-modal').onclick = () => document.getElementById('projects-modal').classList.add('hidden');
document.getElementById('modal-new-blank').onclick = () => {
  const np = createBlankProject(`Quartz Lab ${projects.length + 1}`);
  projects.unshift(np);
  loadProject(np);
  saveProjects(projects);
  document.getElementById('projects-modal').classList.add('hidden');
};
document.getElementById('modal-restore-starters').onclick = () => {
  projects = createStarterProjects();
  saveProjects(projects);
  loadProject(projects[0]);
  renderProjectsModal();
  showToast('Restored starter projects.');
};
document.getElementById('btn-new').onclick = () => {
  const np = createBlankProject(`Quartz Lab ${projects.length + 1}`);
  projects.unshift(np);
  loadProject(np);
  saveProjects(projects);
  showToast('Created new blank lab.');
};
document.getElementById('btn-save').onclick = () => { saveCurrentProject(); showToast('Saved locally ✓'); };
document.getElementById('btn-undo').onclick = () => {
  const snap = history.undo();
  if (!snap) return;
  project.components = snap.components; project.wires = snap.wires; project.pcb = snap.pcb;
  rebuildSceneMeshes(); pcbDesigner.setProject(project); renderInspector(); saveCurrentProject();
};
document.getElementById('btn-redo').onclick = () => {
  const snap = history.redo();
  if (!snap) return;
  project.components = snap.components; project.wires = snap.wires; project.pcb = snap.pcb;
  rebuildSceneMeshes(); pcbDesigner.setProject(project); renderInspector(); saveCurrentProject();
};
document.getElementById('btn-run').onclick = startSimulation;
document.getElementById('btn-stop').onclick = stopSimulation;
document.getElementById('tool-select').onclick = () => setTool('select');
document.getElementById('tool-wire').onclick = () => setTool('wire');
document.getElementById('tool-rotate').onclick = rotateSelected;
document.getElementById('tool-delete').onclick = deleteSelected;
document.getElementById('tool-reset-cam').onclick = () => vrSystem.resetView();

// Export / Import JSON
document.getElementById('btn-export-json').onclick = () => exportProjectJSON(project);
document.getElementById('btn-import-json').onclick = () => document.getElementById('import-file-input').click();
document.getElementById('import-file-input').onchange = async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    const imported = await importProjectJSON(f);
    projects.unshift(imported);
    loadProject(imported);
    saveProjects(projects);
    showToast(`Imported "${imported.name}"`);
  } catch (err) {
    showToast(err.message, 'warn');
  }
  e.target.value = '';
};

// Left sidebar tabs & mobile drawer toggles
document.querySelectorAll('.stab').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.stab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    ['library', 'pcb', 'settings'].forEach(t =>
      document.getElementById(`ltab-${t}`).classList.toggle('hidden', t !== btn.dataset.ltab)
    );
  };
});
document.getElementById('btn-toggle-left').onclick = () => {
  document.getElementById('left-sidebar').classList.toggle('open');
  document.getElementById('right-sidebar').classList.remove('open');
};
document.getElementById('btn-toggle-right').onclick = () => {
  document.getElementById('right-sidebar').classList.toggle('open');
  document.getElementById('left-sidebar').classList.remove('open');
};
document.getElementById('comp-search').oninput = renderComponentList;

// Settings
document.getElementById('set-quality').value = settings.quality;
document.getElementById('set-snap').checked = settings.snapGrid;
document.getElementById('set-mute').checked = settings.muted;
document.getElementById('set-joysticks').checked = settings.showJoysticks;
audioEngine.setMuted(settings.muted);

document.getElementById('set-quality').onchange = (e) => { settings.quality = e.target.value; saveSettings(settings); applyQualitySettings(); };
document.getElementById('set-snap').onchange = (e) => { settings.snapGrid = e.target.checked; saveSettings(settings); };
document.getElementById('set-mute').onchange = (e) => { settings.muted = e.target.checked; saveSettings(settings); audioEngine.setMuted(settings.muted); };
document.getElementById('set-joysticks').onchange = (e) => {
  settings.showJoysticks = e.target.checked;
  saveSettings(settings);
  document.getElementById('mobile-controls').classList.toggle('hidden', !settings.showJoysticks && vrSystem.mode !== 'mobile_stereo');
};
document.getElementById('set-hands').onchange = (e) => vrSystem.setHandsVisible(e.target.checked);

// ===================== VR MODE & VIRTUAL JOYSTICKS =====================
document.getElementById('btn-vr').onclick = async () => {
  document.getElementById('vr-modal').classList.remove('hidden');
  const caps = await vrSystem.detectCapabilities();
  document.getElementById('vr-compat-status').textContent =
    `WebXR Headset: ${caps.webxrSupported ? 'Supported ✓' : 'Unavailable (use Split-Screen VR Box)'} · Motion Sensors: ${caps.gyroPossible ? 'Detected' : 'Not detected'}`;
};
document.getElementById('btn-vr-settings-open').onclick = () => document.getElementById('vr-modal').classList.remove('hidden');
document.getElementById('close-vr-modal').onclick = () => document.getElementById('vr-modal').classList.add('hidden');

const syncVrOverlay = () => {
  const isStereo = vrSystem.mode === 'mobile_stereo';
  document.getElementById('vr-overlay').classList.toggle('hidden', !isStereo);
  document.getElementById('mobile-controls').classList.toggle('hidden', !isStereo && !settings.showJoysticks);
  document.querySelector('.vr-vignette-left').style.display = settings.vrVignette ? 'block' : 'none';
  document.querySelector('.vr-vignette-right').style.display = settings.vrVignette ? 'block' : 'none';
};

document.getElementById('btn-launch-webxr').onclick = async () => {
  document.getElementById('vr-modal').classList.add('hidden');
  await vrSystem.enterWebXR();
  syncVrOverlay();
};
document.getElementById('btn-launch-stereo').onclick = async () => {
  document.getElementById('vr-modal').classList.add('hidden');
  switchMode('bench');
  await vrSystem.enterMobileStereo();
  syncVrOverlay();
};
document.getElementById('btn-exit-vr').onclick = () => {
  vrSystem.exitVR();
  syncVrOverlay();
};

// VR sliders
['vr-ipd', 'vr-sep', 'vr-fov', 'vr-headtrack', 'vr-vignette'].forEach(id => {
  const el = document.getElementById(id);
  el.oninput = el.onchange = () => {
    settings.vrIpd = Number(document.getElementById('vr-ipd').value);
    settings.vrSeparation = Number(document.getElementById('vr-sep').value);
    settings.vrFov = Number(document.getElementById('vr-fov').value);
    settings.vrHeadTrack = document.getElementById('vr-headtrack').checked;
    settings.vrVignette = document.getElementById('vr-vignette').checked;
    vrSystem.applySettings({
      ipd: settings.vrIpd, separation: settings.vrSeparation, fov: settings.vrFov,
      headTrack: settings.vrHeadTrack, vignette: settings.vrVignette
    });
    saveSettings(settings);
    syncVrOverlay();
  };
});

// Virtual joystick touch bindings
function bindJoystick(elId, stickObj) {
  const pad = document.getElementById(elId);
  const knob = pad.querySelector('.joystick-knob');
  let activeId = null;
  const update = (cx, cy) => {
    const r = pad.getBoundingClientRect();
    const maxR = r.width * 0.36;
    let dx = cx - (r.left + r.width / 2);
    let dy = cy - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > maxR) { dx = (dx / len) * maxR; dy = (dy / len) * maxR; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stickObj.x = dx / maxR;
    stickObj.y = dy / maxR;
  };
  const end = () => {
    activeId = null;
    stickObj.x = 0; stickObj.y = 0;
    knob.style.transform = 'translate(0, 0)';
  };
  pad.addEventListener('pointerdown', (e) => { activeId = e.pointerId; pad.setPointerCapture(e.pointerId); update(e.clientX, e.clientY); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === activeId) update(e.clientX, e.clientY); });
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
}
bindJoystick('joy-left', vrSystem.leftStick);
bindJoystick('joy-right', vrSystem.rightStick);

// VR Action Bar buttons
document.querySelectorAll('[data-vrbtn]').forEach(btn => {
  btn.onclick = () => {
    const act = btn.dataset.vrbtn;
    if (act === 'select') setTool('select');
    else if (act === 'wire') setTool('wire');
    else if (act === 'grab') { vrSystem.setGrabState(true); showToast('Virtual hand grabbing'); }
    else if (act === 'release') { vrSystem.setGrabState(false); }
    else if (act === 'rotate') rotateSelected();
    else if (act === 'delete') deleteSelected();
    else if (act === 'back') { if (vrSystem.mode !== 'none') { vrSystem.exitVR(); syncVrOverlay(); } }
    else if (act === 'reset') vrSystem.resetView();
  };
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveCurrentProject(); showToast('Saved locally ✓'); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); document.getElementById('btn-undo').click(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); document.getElementById('btn-redo').click(); }
  else if (e.key.toLowerCase() === 'v') setTool('select');
  else if (e.key.toLowerCase() === 'w') setTool('wire');
  else if (e.key.toLowerCase() === 'r') rotateSelected();
  else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
});

// ===================== RESIZE & MAIN LOOP =====================
function handleResize() {
  const w = vpEl.clientWidth;
  const h = vpEl.clientHeight;
  if (w > 0 && h > 0) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  if (currentMode === 'pcb') pcbDesigner.resize();
}
window.addEventListener('resize', handleResize);

let lastTime = performance.now();
let lastInspectorRefresh = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const timeSec = now / 1000;

  if (currentMode === 'bench') {
    controls.update();
    vrSystem.update(dt, timeSec);

    // Step electrical circuit physics
    if (isSimRunning) {
      simulator.step(project, dt, true, (warn) => {
        logConsole(`⚠ ${warn}`);
        showToast(warn, 'warn', 3500);
      });
      // Update audio buzzers
      for (const comp of project.components) {
        if (comp.type.startsWith('buzzer_')) {
          const st = simulator.getComponentState(comp.id);
          audioEngine.updateBuzzer(comp.id, !!st.active, st.freq || 2400);
        }
      }
    }

    // Update all 3D component live visuals
    for (const comp of project.components) {
      const grp = compMeshMap.get(comp.id);
      if (!grp) continue;
      updateComponentVisuals(grp, comp, simulator.getComponentState(comp.id), timeSec);
    }

    // Refresh inspector electrical readout ~5Hz while running
    if (isSimRunning && selectedCompId && now - lastInspectorRefresh > 200) {
      lastInspectorRefresh = now;
      const focused = document.activeElement;
      if (!focused || (focused.tagName !== 'INPUT' && focused.tagName !== 'SELECT')) {
        renderInspector();
      }
    }

    vrSystem.render();
  }
}

// ===================== BOOTSTRAP =====================
buildWorkbench();
renderCategoryPills();
renderWireSwatches();
renderComponentList();
applyQualitySettings();
loadProject(project);
handleResize();
requestAnimationFrame(animate);
logConsole('QUARTZ LAB initialized. Click "▶ Run" to start live simulation!');

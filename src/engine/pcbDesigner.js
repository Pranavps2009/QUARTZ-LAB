// QUARTZ LAB — Dedicated Virtual PCB Designer (2D Interactive Canvas + 3D FR-4 Preview)
import * as THREE from 'three';
import { CATALOG_BY_ID } from '../data/componentCatalog.js';
import { uid } from './storage.js';

export class PCBDesigner {
  constructor(canvas, onChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = onChange;
    this.project = null;
    this.tool = 'select'; // 'select' | 'trace' | 'via' | 'delete'
    this.selectedCompId = null;
    this.dragging = null;
    this.drawingTrace = null;
    this.viewSide = 'top'; // 'top' | 'bottom'
    this.zoom = 6.2; // pixels per mm
    this.panX = 0;
    this.panY = 0;

    this.bindEvents();
  }

  setProject(project) {
    this.project = project;
    this.syncFootprints();
    this.render();
  }

  // Ensure every non-breadboard component has a PCB footprint
  syncFootprints() {
    if (!this.project) return;
    const pcb = this.project.pcb;
    if (!pcb.footprints) pcb.footprints = [];
    const existingIds = new Set(pcb.footprints.map(f => f.compId));
    let autoIdx = 0;

    for (const comp of this.project.components) {
      const def = CATALOG_BY_ID[comp.type];
      if (!def || def.isBoard) continue;
      if (!existingIds.has(comp.id)) {
        const col = autoIdx % 4;
        const row = Math.floor(autoIdx / 4);
        pcb.footprints.push({
          compId: comp.id,
          xMm: -22 + col * 16,
          yMm: -15 + row * 14,
          rotDeg: 0,
          label: comp.props?.label || def.defaultProps?.label || comp.id
        });
        autoIdx++;
      }
    }
    // Remove footprints for deleted components
    const validIds = new Set(this.project.components.map(c => c.id));
    pcb.footprints = pcb.footprints.filter(f => validIds.has(f.compId));
  }

  setTool(tool) {
    this.tool = tool;
    this.drawingTrace = null;
    this.render();
  }

  setViewSide(side) {
    this.viewSide = side;
    if (this.project) {
      this.project.pcb.activeLayer = side === 'bottom' ? 'B.Cu' : 'F.Cu';
    }
    this.render();
  }

  rotateSelected() {
    if (!this.project || !this.selectedCompId) return;
    const fp = this.project.pcb.footprints.find(f => f.compId === this.selectedCompId);
    if (!fp) return;
    fp.rotDeg = (fp.rotDeg + 90) % 360;
    this.onChange();
    this.render();
  }

  clearTraces() {
    if (!this.project) return;
    this.project.pcb.traces = [];
    this.project.pcb.vias = [];
    this.onChange();
    this.render();
  }

  screenToMm(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const cx = rect.width / 2 + this.panX;
    const cy = rect.height / 2 + this.panY;
    let xMm = (clientX - rect.left - cx) / this.zoom;
    const yMm = (clientY - rect.top - cy) / this.zoom;
    if (this.viewSide === 'bottom') xMm = -xMm;
    const g = this.project?.pcb.gridMm || 2.54;
    return [
      +(Math.round(xMm / (g / 2)) * (g / 2)).toFixed(2),
      +(Math.round(yMm / (g / 2)) * (g / 2)).toFixed(2)
    ];
  }

  mmToScreen(xMm, yMm, w, h) {
    const sx = this.viewSide === 'bottom' ? -xMm : xMm;
    return [w / 2 + this.panX + sx * this.zoom, h / 2 + this.panY + yMm * this.zoom];
  }

  findFootprintAt(xMm, yMm) {
    if (!this.project) return null;
    for (let i = this.project.pcb.footprints.length - 1; i >= 0; i--) {
      const fp = this.project.pcb.footprints[i];
      const comp = this.project.components.find(c => c.id === fp.compId);
      const def = CATALOG_BY_ID[comp?.type];
      if (!def) continue;
      const hw = (def.pcbFootprint?.w || 10) / 2 + 2;
      const hh = (def.pcbFootprint?.h || 10) / 2 + 2;
      if (Math.abs(xMm - fp.xMm) <= hw && Math.abs(yMm - fp.yMm) <= hh) {
        return fp;
      }
    }
    return null;
  }

  bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.project) return;
      const [xMm, yMm] = this.screenToMm(e.clientX, e.clientY);
      const pcb = this.project.pcb;

      if (this.tool === 'select') {
        const hit = this.findFootprintAt(xMm, yMm);
        this.selectedCompId = hit ? hit.compId : null;
        if (hit) this.dragging = { fp: hit, ox: xMm - hit.xMm, oy: yMm - hit.yMm };
        this.render();
      } else if (this.tool === 'trace') {
        if (!this.drawingTrace) {
          this.drawingTrace = {
            id: uid('tr'),
            layer: pcb.activeLayer || 'F.Cu',
            widthMm: 0.6,
            points: [[xMm, yMm]],
            netName: 'NET'
          };
        } else {
          this.drawingTrace.points.push([xMm, yMm]);
        }
        this.render();
      } else if (this.tool === 'via') {
        pcb.vias.push({ id: uid('via'), xMm, yMm, netName: 'VIA' });
        this.onChange();
        this.render();
      } else if (this.tool === 'delete') {
        // Delete closest trace or via
        const vIdx = pcb.vias.findIndex(v => Math.hypot(v.xMm - xMm, v.yMm - yMm) < 2.2);
        if (vIdx >= 0) {
          pcb.vias.splice(vIdx, 1);
          this.onChange();
          this.render();
          return;
        }
        const tIdx = pcb.traces.findIndex(t =>
          t.points.some(([px, py]) => Math.hypot(px - xMm, py - yMm) < 3.0)
        );
        if (tIdx >= 0) {
          pcb.traces.splice(tIdx, 1);
          this.onChange();
          this.render();
        }
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.project) return;
      const [xMm, yMm] = this.screenToMm(e.clientX, e.clientY);
      if (this.dragging) {
        this.dragging.fp.xMm = xMm - this.dragging.ox;
        this.dragging.fp.yMm = yMm - this.dragging.oy;
        this.render();
      } else if (this.drawingTrace) {
        this.cursorMm = [xMm, yMm];
        this.render();
      }
    });

    window.addEventListener('pointerup', () => {
      if (this.dragging) {
        this.dragging = null;
        this.onChange();
      }
    });

    this.canvas.addEventListener('dblclick', () => {
      if (this.drawingTrace && this.drawingTrace.points.length >= 2) {
        this.project.pcb.traces.push(this.drawingTrace);
        this.drawingTrace = null;
        this.onChange();
        this.render();
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = Math.max(2.5, Math.min(18, this.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
      this.render();
    }, { passive: false });
  }

  finishTrace() {
    if (this.drawingTrace && this.drawingTrace.points.length >= 2) {
      this.project.pcb.traces.push(this.drawingTrace);
      this.drawingTrace = null;
      this.onChange();
      this.render();
    }
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = parent.clientWidth * dpr;
    this.canvas.height = parent.clientHeight * dpr;
    this.canvas.style.width = `${parent.clientWidth}px`;
    this.canvas.style.height = `${parent.clientHeight}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  render() {
    if (!this.project) return;
    const ctx = this.ctx;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;

    const pcb = this.project.pcb;
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);

    // Subtle millimeter grid
    const gPx = (pcb.gridMm || 2.54) * this.zoom;
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.06)';
    ctx.lineWidth = 1;
    const startX = (w / 2 + this.panX) % gPx;
    const startY = (h / 2 + this.panY) % gPx;
    for (let x = startX; x < w; x += gPx) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = startY; y < h; y += gPx) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Board outline
    const [bx1, by1] = this.mmToScreen(-pcb.widthMm / 2, -pcb.heightMm / 2, w, h);
    const bw = pcb.widthMm * this.zoom;
    const bh = pcb.heightMm * this.zoom;
    const left = Math.min(bx1, bx1 + (this.viewSide === 'bottom' ? -bw : bw));
    ctx.fillStyle = pcb.solderMask || '#0b4f4a';
    ctx.fillRect(left, by1, bw, bh);
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 2;
    ctx.strokeRect(left, by1, bw, bh);

    // Mounting holes
    const mOff = 3;
    for (const [hx, hy] of [
      [-pcb.widthMm / 2 + mOff, -pcb.heightMm / 2 + mOff],
      [pcb.widthMm / 2 - mOff, -pcb.heightMm / 2 + mOff],
      [-pcb.widthMm / 2 + mOff, pcb.heightMm / 2 - mOff],
      [pcb.widthMm / 2 - mOff, pcb.heightMm / 2 - mOff]
    ]) {
      const [sx, sy] = this.mmToScreen(hx, hy, w, h);
      ctx.beginPath(); ctx.arc(sx, sy, 1.8 * this.zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#d4af37'; ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy, 1.0 * this.zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#090d14'; ctx.fill();
    }

    // Copper traces (dim opposite layer)
    const drawTrace = (t, isPreview = false) => {
      if (t.points.length < 2) return;
      const isTop = t.layer === 'F.Cu';
      const active = (this.viewSide === 'top' && isTop) || (this.viewSide === 'bottom' && !isTop);
      ctx.strokeStyle = isTop ? '#ef4444' : '#38bdf8';
      ctx.globalAlpha = isPreview ? 0.95 : active ? 0.92 : 0.32;
      ctx.lineWidth = Math.max(2, (t.widthMm || 0.6) * this.zoom);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      t.points.forEach(([px, py], i) => {
        const [sx, sy] = this.mmToScreen(px, py, w, h);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    pcb.traces.forEach(t => drawTrace(t));
    if (this.drawingTrace && this.cursorMm) {
      drawTrace({ ...this.drawingTrace, points: [...this.drawingTrace.points, this.cursorMm] }, true);
    }

    // Vias
    for (const v of pcb.vias || []) {
      const [sx, sy] = this.mmToScreen(v.xMm, v.yMm, w, h);
      ctx.beginPath(); ctx.arc(sx, sy, 1.0 * this.zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#eab308'; ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy, 0.48 * this.zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#090d14'; ctx.fill();
    }

    // Footprints + Pads + Silkscreen labels
    for (const fp of pcb.footprints || []) {
      const comp = this.project.components.find(c => c.id === fp.compId);
      const def = CATALOG_BY_ID[comp?.type];
      if (!def) continue;

      const [cx, cy] = this.mmToScreen(fp.xMm, fp.yMm, w, h);
      const rad = (fp.rotDeg * Math.PI) / 180;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.viewSide === 'bottom' ? -rad : rad);

      const fw = (def.pcbFootprint?.w || 10) * this.zoom;
      const fh = (def.pcbFootprint?.h || 6) * this.zoom;
      const isSel = fp.compId === this.selectedCompId;
      ctx.strokeStyle = isSel ? '#fde047' : 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = isSel ? 2.2 : 1.2;
      ctx.strokeRect(-fw / 2, -fh / 2, fw, fh);

      // Pads (limit visual pads for cleanliness)
      for (const p of def.pins.slice(0, 32)) {
        const pxMm = p.pos[0] * 10;
        const pyMm = p.pos[2] * 10;
        const sx = (this.viewSide === 'bottom' ? -pxMm : pxMm) * this.zoom;
        const sy = pyMm * this.zoom;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(2.5, 0.85 * this.zoom), 0, Math.PI * 2);
        ctx.fillStyle = '#eab308';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1, 0.35 * this.zoom), 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      }

      // Silkscreen Designator
      ctx.fillStyle = '#f8fafc';
      ctx.font = `bold ${Math.max(10, Math.min(16, 2.2 * this.zoom))}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(fp.label || comp.props?.label || def.id, 0, -fh / 2 - 4);
      ctx.restore();
    }

    // View Badge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(14, 14, 210, 32);
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`VIEW: ${this.viewSide.toUpperCase()}  |  LAYER: ${pcb.activeLayer}`, 24, 34);
  }

  // Generate real 3D FR-4 PCB mesh preview for Workbench 3D
  static build3DPreview(pcb) {
    const group = new THREE.Group();
    const w = (pcb.widthMm || 80) / 10;
    const d = (pcb.heightMm || 60) / 10;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.16, d),
      new THREE.MeshStandardMaterial({ color: pcb.solderMask || '#0b4f4a', roughness: 0.38, metalness: 0.18 })
    );
    board.position.y = 0.08;
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);

    // Copper traces raised slightly above solder mask
    for (const t of pcb.traces || []) {
      const y = t.layer === 'F.Cu' ? 0.175 : -0.015;
      const mat = new THREE.MeshStandardMaterial({
        color: t.layer === 'F.Cu' ? 0xef4444 : 0x38bdf8,
        metalness: 0.8, roughness: 0.25
      });
      for (let i = 0; i < t.points.length - 1; i++) {
        const [x1, z1] = t.points[i];
        const [x2, z2] = t.points[i + 1];
        const dx = (x2 - x1) / 10;
        const dz = (z2 - z1) / 10;
        const len = Math.hypot(dx, dz);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.025, Math.max(0.05, (t.widthMm || 0.6) / 10)), mat);
        seg.position.set((x1 + x2) / 20, y, (z1 + z2) / 20);
        seg.rotation.y = -Math.atan2(dz, dx);
        group.add(seg);
      }
    }

    // Gold plated vias
    const viaMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.92, roughness: 0.2 });
    for (const v of pcb.vias || []) {
      const via = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 10), viaMat);
      via.position.set(v.xMm / 10, 0.08, v.yMm / 10);
      group.add(via);
    }

    // Footprint silkscreen pads
    for (const fp of pcb.footprints || []) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.4), viaMat);
      pad.position.set(fp.xMm / 10, 0.17, fp.yMm / 10);
      group.add(pad);
    }
    return group;
  }
}

// QUARTZ LAB — Real-Time Modified Nodal Analysis (MNA) Circuit Simulation Engine
import { CATALOG_BY_ID } from '../data/componentCatalog.js';

class UnionFind {
  constructor() { this.parent = new Map(); }
  find(x) {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let r = x;
    while (this.parent.get(r) !== r) r = this.parent.get(r);
    let c = x;
    while (c !== r) {
      const n = this.parent.get(c);
      this.parent.set(c, r);
      c = n;
    }
    return r;
  }
  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

// Gaussian elimination with partial pivoting for small/medium sparse-like MNA matrices
function solveLinear(A, b) {
  const n = b.length;
  if (n === 0) return [];
  // Copy matrix
  const M = A.map((row, i) => {
    const copy = new Float64Array(n + 1);
    copy.set(row);
    copy[n] = b[i];
    return copy;
  });

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) { maxVal = v; pivotRow = r; }
    }
    if (maxVal < 1e-13) {
      // Singular guard — add tiny Gmin diagonal
      M[col][col] += 1e-9;
    }
    if (pivotRow !== col) {
      const tmp = M[col]; M[col] = M[pivotRow]; M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }

  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) sum -= M[r][c] * x[c];
    x[r] = Math.abs(M[r][r]) > 1e-13 ? sum / M[r][r] : 0;
  }
  return x;
}

const pinKey = (compId, pinId) => `${compId}::${pinId}`;

export class CircuitSimulator {
  constructor() {
    this.capVoltages = new Map();     // compId -> previous voltage across capacitor
    this.indCurrents = new Map();     // compId -> previous current through inductor
    this.diodeConduct = new Map();    // diodeKey -> { on, breakdown }
    this.netVoltages = new Map();     // netId -> voltage
    this.pinToNet = new Map();        // pinKey -> netId
    this.netMembers = new Map();      // netId -> [pinKey, ...]
    this.compResults = new Map();     // compId -> rich electrical state
    this.warnings = [];               // array of active electrical warnings
    this.mcuPinStates = new Map();    // `${compId}::${pinId}` -> { mode, value (0..1), pwm }
    this.oledBuffers = new Map();     // compId -> { lines: [] }
    this.lcdBuffers = new Map();      // compId -> { lines: ['', ''] }
    this.servoAngles = new Map();     // compId -> angle deg
    this.buzzerTones = new Map();     // compId -> freq Hz (0 = off)
    this.motorAngle = new Map();      // compId -> shaft radians
    this.warnThrottle = new Set();
  }

  resetState() {
    this.capVoltages.clear();
    this.indCurrents.clear();
    this.diodeConduct.clear();
    this.compResults.clear();
    this.warnings = [];
    this.warnThrottle.clear();
    this.mcuPinStates.clear();
    this.servoAngles.clear();
    this.buzzerTones.clear();
  }

  setMcuPin(compId, pinId, mode, duty = 0) {
    this.mcuPinStates.set(pinKey(compId, pinId), {
      mode,
      duty: Math.max(0, Math.min(1, duty))
    });
  }

  getMcuPin(compId, pinId) {
    return this.mcuPinStates.get(pinKey(compId, pinId)) || { mode: 'INPUT', duty: 0 };
  }

  getPinVoltage(compId, pinId) {
    const net = this.pinToNet.get(pinKey(compId, pinId));
    if (net === undefined) return 0;
    return this.netVoltages.get(net) ?? 0;
  }

  getNetMembers(compId, pinId) {
    const net = this.pinToNet.get(pinKey(compId, pinId));
    if (net === undefined) return [];
    return this.netMembers.get(net) || [];
  }

  getComponentState(compId) {
    return this.compResults.get(compId) || {};
  }

  // Build electrical connectivity nets using Union-Find
  buildNets(project) {
    const uf = new UnionFind();
    const allPins = [];

    for (const comp of project.components) {
      const def = CATALOG_BY_ID[comp.type];
      if (!def) continue;

      const groupFirstPin = new Map();
      for (const p of def.pins) {
        const k = pinKey(comp.id, p.id);
        uf.find(k);
        allPins.push(k);

        // Breadboard internal row & rail connectivity
        if (p.group) {
          if (groupFirstPin.has(p.group)) {
            uf.union(groupFirstPin.get(p.group), k);
          } else {
            groupFirstPin.set(p.group, k);
          }
        }
      }

      // Internal switch ties on tactile push buttons
      if (comp.type === 'push_button') {
        uf.union(pinKey(comp.id, '1A'), pinKey(comp.id, '1B'));
        uf.union(pinKey(comp.id, '2A'), pinKey(comp.id, '2B'));
      }
      // Internal MCU GND pins share reference
      if (def.mcuFamily) {
        const gndPins = def.pins.filter(p => p.type === 'gnd');
        for (let i = 1; i < gndPins.length; i++) {
          uf.union(pinKey(comp.id, gndPins[0].id), pinKey(comp.id, gndPins[i].id));
        }
      }
    }

    // Jumper wires
    for (const w of project.wires || []) {
      if (!w.from || !w.to) continue;
      uf.union(pinKey(w.from.compId, w.from.pinId), pinKey(w.to.compId, w.to.pinId));
    }

    // Map net roots to compact IDs
    const rootToId = new Map();
    const pinToNet = new Map();
    const netMembers = new Map();
    let nextId = 0;

    for (const k of allPins) {
      const r = uf.find(k);
      if (!rootToId.has(r)) {
        rootToId.set(r, nextId);
        netMembers.set(nextId, []);
        nextId++;
      }
      const id = rootToId.get(r);
      pinToNet.set(k, id);
      netMembers.get(id).push(k);
    }

    this.pinToNet = pinToNet;
    this.netMembers = netMembers;
    return nextId;
  }

  // Main MNA simulation step
  step(project, dt = 0.016, isRunning = true, onWarning = null) {
    const safeDt = Math.max(0.002, Math.min(0.05, dt));
    const numNets = this.buildNets(project);
    this.warnings = [];

    if (!isRunning || numNets === 0) {
      this.netVoltages.clear();
      this.compResults.clear();
      return;
    }

    // Identify Ground reference nets (all pins of type 'gnd' on MCUs, or negative rails if no MCU)
    const gndNets = new Set();
    let hasMcuGnd = false;
    for (const comp of project.components) {
      const def = CATALOG_BY_ID[comp.type];
      if (!def) continue;
      if (def.mcuFamily) {
        for (const p of def.pins) {
          if (p.type === 'gnd') {
            const n = this.pinToNet.get(pinKey(comp.id, p.id));
            if (n !== undefined) { gndNets.add(n); hasMcuGnd = true; }
          }
        }
      }
    }
    if (!hasMcuGnd) {
      for (const comp of project.components) {
        const def = CATALOG_BY_ID[comp.type];
        if (!def) continue;
        for (const p of def.pins) {
          if (p.type === 'gnd') {
            const n = this.pinToNet.get(pinKey(comp.id, p.id));
            if (n !== undefined) gndNets.add(n);
          }
        }
      }
    }

    // Assign matrix indices to non-ground nets
    const netToIdx = new Map();
    let matN = 0;
    for (let i = 0; i < numNets; i++) {
      if (!gndNets.has(i)) netToIdx.set(i, matN++);
    }

    // Collect Norton/conductance stamps helper
    const stampG = (A, n1, n2, g) => {
      const i1 = netToIdx.get(n1);
      const i2 = netToIdx.get(n2);
      if (i1 !== undefined) A[i1][i1] += g;
      if (i2 !== undefined) A[i2][i2] += g;
      if (i1 !== undefined && i2 !== undefined) {
        A[i1][i2] -= g;
        A[i2][i1] -= g;
      }
    };
    const stampI = (b, nFrom, nTo, curr) => {
      // Positive current leaves nFrom and enters nTo
      const iFrom = netToIdx.get(nFrom);
      const iTo = netToIdx.get(nTo);
      if (iFrom !== undefined) b[iFrom] -= curr;
      if (iTo !== undefined) b[iTo] += curr;
    };
    // Norton source: V_src from nPos to nNeg with internal R_int
    const stampV = (A, b, nPos, nNeg, volts, rInt = 0.5) => {
      const g = 1 / Math.max(0.05, rInt);
      stampG(A, nPos, nNeg, g);
      stampI(b, nNeg, nPos, volts * g);
    };

    // Helper: get node voltage from last iteration vector
    let V = new Float64Array(matN);
    const getV = (net) => {
      if (gndNets.has(net)) return 0;
      const idx = netToIdx.get(net);
      return idx !== undefined ? V[idx] : 0;
    };
    const netOf = (compId, pinId) => this.pinToNet.get(pinKey(compId, pinId));

    // Nonlinear Newton-like fixed-point iterations for diodes/LEDs/transistors
    const ITERS = 8;
    for (let iter = 0; iter < ITERS; iter++) {
      const A = Array.from({ length: matN }, () => new Float64Array(matN));
      const b = new Float64Array(matN);

      // Tiny Gmin to ground on every node to prevent floating singular matrices
      for (let i = 0; i < matN; i++) A[i][i] += 1e-7;

      for (const comp of project.components) {
        const def = CATALOG_BY_ID[comp.type];
        if (!def) continue;
        const props = comp.props || {};

        // 1. Microcontrollers: power rails + GPIO outputs
        if (def.mcuFamily) {
          const vLogic = def.logicVoltage || 5.0;
          const gndNet = netOf(comp.id, def.pins.find(p => p.type === 'gnd')?.id);
          for (const p of def.pins) {
            const n = netOf(comp.id, p.id);
            if (n === undefined || gndNet === undefined) continue;
            if (p.id === '5V' || p.id === 'VBUS' || p.id === 'VIN' || p.id === 'VSYS' || p.id === 'VCC') {
              stampV(A, b, n, gndNet, 5.0, 0.4);
            } else if (p.id === '3V3' || p.id.startsWith('3V3')) {
              stampV(A, b, n, gndNet, 3.3, 0.8);
            } else if (p.type === 'gpio' || p.type === 'power_or_analog' || p.type === 'analog') {
              const st = this.getMcuPin(comp.id, p.id);
              if (st.mode === 'OUTPUT') {
                stampV(A, b, n, gndNet, vLogic * st.duty, 22);
              } else if (st.mode === 'INPUT_PULLUP') {
                stampV(A, b, n, gndNet, vLogic, 30000);
              } else {
                stampG(A, n, gndNet, 1e-7); // high-Z input
              }
            }
          }
          continue;
        }

        // 2. Resistors
        if (comp.type === 'resistor') {
          const R = Math.max(1, Number(props.resistance) || 220);
          stampG(A, netOf(comp.id, '1'), netOf(comp.id, '2'), 1 / R);
        }
        // 3. Potentiometer
        else if (comp.type === 'potentiometer') {
          const R = Math.max(100, Number(props.resistance) || 10000);
          const pos = Math.max(0.01, Math.min(0.99, Number(props.value ?? 0.5)));
          stampG(A, netOf(comp.id, '1'), netOf(comp.id, 'W'), 1 / (R * pos));
          stampG(A, netOf(comp.id, 'W'), netOf(comp.id, '2'), 1 / (R * (1 - pos)));
        }
        // 4. LDR
        else if (comp.type === 'ldr') {
          const lux = Math.max(1, Number(props.lux ?? 500));
          const R = Math.max(150, Math.min(1e6, 500000 / Math.pow(lux, 0.85)));
          stampG(A, netOf(comp.id, '1'), netOf(comp.id, '2'), 1 / R);
        }
        // 5. Push button
        else if (comp.type === 'push_button') {
          const R = props.pressed ? 0.1 : 1e8;
          stampG(A, netOf(comp.id, '1A'), netOf(comp.id, '2A'), 1 / R);
        }
        // 6. Slide switch
        else if (comp.type === 'slide_switch') {
          const isA = (props.position || 'A') === 'A';
          stampG(A, netOf(comp.id, 'COM'), netOf(comp.id, 'A'), isA ? 1 / 0.1 : 1e-8);
          stampG(A, netOf(comp.id, 'COM'), netOf(comp.id, 'B'), isA ? 1e-8 : 1 / 0.1);
        }
        // 7. Capacitors (Backward-Euler companion model)
        else if (comp.type === 'capacitor' || comp.type === 'capacitor_ceramic' || comp.type === 'capacitor_electrolytic') {
          const uf = Math.max(0.001, Number(props.capacitanceUf) || 10);
          const C = uf * 1e-6;
          // Slightly scale effective dt for pleasant visual RC response on large caps
          const Geq = C / safeDt;
          const p1 = comp.type === 'capacitor_electrolytic' ? 'POS' : '1';
          const p2 = comp.type === 'capacitor_electrolytic' ? 'NEG' : '2';
          const n1 = netOf(comp.id, p1);
          const n2 = netOf(comp.id, p2);
          const Vprev = this.capVoltages.get(comp.id) ?? 0;
          stampG(A, n1, n2, Geq);
          stampI(b, n2, n1, Geq * Vprev);
        }
        // 8. Inductor (Backward-Euler companion model)
        else if (comp.type === 'inductor') {
          const L = Math.max(1, Number(props.inductanceUh) || 100) * 1e-6;
          const DCR = 0.8;
          const Geq = 1 / (DCR + L / safeDt);
          const Iprev = this.indCurrents.get(comp.id) ?? 0;
          const n1 = netOf(comp.id, '1');
          const n2 = netOf(comp.id, '2');
          stampG(A, n1, n2, Geq);
          stampI(b, n1, n2, Iprev * ((L / safeDt) / (DCR + L / safeDt)));
        }
        // 9. Single LEDs & Diodes (piecewise linear model)
        else if (
          comp.type.startsWith('led_') && comp.type !== 'led_rgb' ||
          comp.type.startsWith('diode_') ||
          comp.type === 'photodiode'
        ) {
          const nA = netOf(comp.id, 'A');
          const nK = netOf(comp.id, 'K');
          const vf = Number(props.vf ?? def.vf ?? 0.7);
          const isLed = comp.type.startsWith('led_');
          const Rd = isLed ? 18 : 2.5;
          const vd = getV(nA) - getV(nK);
          const dk = comp.id;
          let st = this.diodeConduct.get(dk) || { on: false, zener: false };

          if (iter > 0) {
            st.on = vd >= vf - 0.05;
            st.zener = !st.on && comp.type === 'diode_zener' && vd <= -(props.vz ?? def.vz ?? 5.1) + 0.05;
            this.diodeConduct.set(dk, st);
          }

          if (st.on) {
            const g = 1 / Rd;
            stampG(A, nA, nK, g);
            stampI(b, nK, nA, vf * g); // I = (Vd - Vf)/Rd => +Vf*g on anode RHS
          } else if (st.zener) {
            const vz = props.vz ?? def.vz ?? 5.1;
            const g = 1 / 5;
            stampG(A, nA, nK, g);
            stampI(b, nA, nK, vz * g); // Reverse breakdown: +Vz*g on cathode RHS
          } else if (comp.type === 'photodiode') {
            const lux = Math.max(0, Number(props.lux ?? 400));
            stampG(A, nA, nK, 1e-7 + lux * 1e-6);
          } else {
            stampG(A, nA, nK, 1e-7); // Reverse leakage ~10MΩ
          }
        }
        // 10. RGB LED (3 independent channels R, G, B -> Common K)
        else if (comp.type === 'led_rgb') {
          const nK = netOf(comp.id, 'K');
          const channels = [
            { pin: 'R', vf: 2.0 },
            { pin: 'G', vf: 3.0 },
            { pin: 'B', vf: 3.1 }
          ];
          for (const ch of channels) {
            const nA = netOf(comp.id, ch.pin);
            const vd = getV(nA) - getV(nK);
            const dk = `${comp.id}_${ch.pin}`;
            let on = this.diodeConduct.get(dk)?.on || false;
            if (iter > 0) { on = vd >= ch.vf - 0.05; this.diodeConduct.set(dk, { on }); }
            if (on) {
              const g = 1 / 18;
              stampG(A, nA, nK, g);
              stampI(b, nK, nA, ch.vf * g);
            } else {
              stampG(A, nA, nK, 1e-7);
            }
          }
        }
        // 11. NPN BJT Transistor (2N2222)
        else if (comp.type === 'transistor_npn') {
          const nB = netOf(comp.id, 'B');
          const nC = netOf(comp.id, 'C');
          const nE = netOf(comp.id, 'E');
          const vbe = getV(nB) - getV(nE);
          if (vbe >= 0.65) {
            stampG(A, nB, nE, 1 / 1200);
            stampG(A, nC, nE, 1 / 4); // saturated / conducting
          } else {
            stampG(A, nB, nE, 1e-6);
            stampG(A, nC, nE, 1e-7);
          }
        }
        // 12. N-Channel MOSFET (IRLZ44N)
        else if (comp.type === 'mosfet_n') {
          const nG = netOf(comp.id, 'G');
          const nD = netOf(comp.id, 'D');
          const nS = netOf(comp.id, 'S');
          const vgs = getV(nG) - getV(nS);
          const vth = Number(props.vth ?? 1.8);
          stampG(A, nG, nS, 1e-8);
          stampG(A, nD, nS, vgs >= vth ? 1 / 0.12 : 1e-7);
        }
        // 13. Buzzers & DC Motor loads
        else if (comp.type === 'buzzer_active') {
          stampG(A, netOf(comp.id, 'POS'), netOf(comp.id, 'NEG'), 1 / 120);
        } else if (comp.type === 'buzzer_passive') {
          stampG(A, netOf(comp.id, 'SIG'), netOf(comp.id, 'GND'), 1 / 80);
        } else if (comp.type === 'dc_motor') {
          stampG(A, netOf(comp.id, 'POS'), netOf(comp.id, 'NEG'), 1 / 25);
        }
      }

      V = solveLinear(A, b);
    }

    // Store solved net voltages
    this.netVoltages.clear();
    for (let i = 0; i < numNets; i++) {
      this.netVoltages.set(i, gndNets.has(i) ? 0 : (V[netToIdx.get(i)] ?? 0));
    }

    // Post-process component states & energy storage updates
    this.compResults.clear();
    for (const comp of project.components) {
      const def = CATALOG_BY_ID[comp.type];
      if (!def) continue;
      const props = comp.props || {};
      const state = {};

      if (comp.type === 'resistor') {
        const v = this.getPinVoltage(comp.id, '1') - this.getPinVoltage(comp.id, '2');
        const R = Math.max(1, Number(props.resistance) || 220);
        const iMa = (v / R) * 1000;
        state.voltage = +v.toFixed(3);
        state.currentMa = +iMa.toFixed(2);
        state.powerMw = +Math.abs(v * iMa).toFixed(2);
        if (state.powerMw > 250) {
          this.warnings.push(`${props.label || comp.id} dissipating ${state.powerMw} mW (>250 mW rating)!`);
        }
      } else if (comp.type === 'capacitor' || comp.type === 'capacitor_ceramic' || comp.type === 'capacitor_electrolytic') {
        const p1 = comp.type === 'capacitor_electrolytic' ? 'POS' : '1';
        const p2 = comp.type === 'capacitor_electrolytic' ? 'NEG' : '2';
        const vNow = this.getPinVoltage(comp.id, p1) - this.getPinVoltage(comp.id, p2);
        const vPrev = this.capVoltages.get(comp.id) ?? 0;
        const uf = Math.max(0.001, Number(props.capacitanceUf) || 10);
        const iMa = (uf * 1e-6 * (vNow - vPrev) / safeDt) * 1000;
        this.capVoltages.set(comp.id, vNow);
        state.voltage = +vNow.toFixed(3);
        state.currentMa = +iMa.toFixed(3);
        state.chargePct = Math.round(Math.min(100, Math.max(0, (Math.abs(vNow) / 5) * 100)));
      } else if (comp.type === 'inductor') {
        const vNow = this.getPinVoltage(comp.id, '1') - this.getPinVoltage(comp.id, '2');
        const L = Math.max(1, Number(props.inductanceUh) || 100) * 1e-6;
        const iPrev = this.indCurrents.get(comp.id) ?? 0;
        const iNow = (iPrev + (safeDt / L) * vNow) / (1 + (0.8 * safeDt) / L);
        this.indCurrents.set(comp.id, iNow);
        state.voltage = +vNow.toFixed(3);
        state.currentMa = +(iNow * 1000).toFixed(2);
      } else if (comp.type.startsWith('led_') && comp.type !== 'led_rgb') {
        const vd = this.getPinVoltage(comp.id, 'A') - this.getPinVoltage(comp.id, 'K');
        const vf = Number(props.vf ?? def.vf ?? 2.0);
        const iMa = vd >= vf - 0.05 ? Math.max(0, ((vd - vf) / 18) * 1000) : 0;
        state.voltage = +vd.toFixed(3);
        state.currentMa = +iMa.toFixed(2);
        state.brightness = Math.min(1, iMa / 15);
        state.status = iMa > 30 ? 'OVERCURRENT' : iMa > 0.2 ? 'ON (Forward)' : vd < -0.1 ? 'BLOCKED (Reverse)' : 'OFF';
        if (iMa > 30) {
          this.warnings.push(`${props.label || comp.id} OVERCURRENT (${state.currentMa} mA)! Add a resistor.`);
        }
      } else if (comp.type === 'led_rgb') {
        const vk = this.getPinVoltage(comp.id, 'K');
        const calc = (pin, vf) => {
          const vd = this.getPinVoltage(comp.id, pin) - vk;
          return vd >= vf - 0.05 ? Math.min(1, ((vd - vf) / 18) * 1000 / 15) : 0;
        };
        state.rgb = [calc('R', 2.0), calc('G', 3.0), calc('B', 3.1)];
        state.status = Math.max(...state.rgb) > 0.05 ? 'ON' : 'OFF';
      } else if (comp.type.startsWith('diode_')) {
        const vd = this.getPinVoltage(comp.id, 'A') - this.getPinVoltage(comp.id, 'K');
        const vf = Number(props.vf ?? def.vf ?? 0.7);
        const vz = Number(props.vz ?? def.vz ?? 5.1);
        if (vd >= vf - 0.05) {
          state.currentMa = +(((vd - vf) / 2.5) * 1000).toFixed(2);
          state.status = 'Forward Biased';
        } else if (comp.type === 'diode_zener' && vd <= -vz + 0.05) {
          state.currentMa = +(((vd + vz) / 5) * 1000).toFixed(2);
          state.status = 'Zener Breakdown';
        } else {
          state.currentMa = 0;
          state.status = vd < -0.1 ? 'Reverse Blocking' : 'Idle';
        }
        state.voltage = +vd.toFixed(3);
      } else if (comp.type === 'potentiometer') {
        const vw = this.getPinVoltage(comp.id, 'W');
        state.voltage = +vw.toFixed(3);
        state.percent = Math.round((props.value ?? 0.5) * 100);
      } else if (comp.type === 'dc_motor') {
        const v = this.getPinVoltage(comp.id, 'POS') - this.getPinVoltage(comp.id, 'NEG');
        state.voltage = +v.toFixed(3);
        state.currentMa = +((v / 25) * 1000).toFixed(1);
        state.rpm = Math.round(v * 1200);
        const prevAngle = this.motorAngle.get(comp.id) || 0;
        const newAngle = prevAngle + v * 3.8 * safeDt;
        this.motorAngle.set(comp.id, newAngle);
        state.angle = newAngle;
      } else if (comp.type === 'buzzer_active') {
        const v = this.getPinVoltage(comp.id, 'POS') - this.getPinVoltage(comp.id, 'NEG');
        state.voltage = +v.toFixed(3);
        state.active = Math.abs(v) > 2.0;
        state.freq = state.active ? 2400 : 0;
      } else if (comp.type === 'buzzer_passive') {
        const freq = this.buzzerTones.get(comp.id) || 0;
        const v = this.getPinVoltage(comp.id, 'SIG') - this.getPinVoltage(comp.id, 'GND');
        state.voltage = +v.toFixed(3);
        state.active = freq > 20 || Math.abs(v) > 2.0;
        state.freq = freq > 20 ? freq : 0;
      } else if (comp.type === 'servo_sg90') {
        const ang = this.servoAngles.has(comp.id) ? this.servoAngles.get(comp.id) : (props.angle ?? 90);
        state.angle = ang;
        state.voltage = +(this.getPinVoltage(comp.id, 'VCC') - this.getPinVoltage(comp.id, 'GND')).toFixed(2);
      } else if (comp.type === 'oled_096') {
        state.lines = this.oledBuffers.get(comp.id)?.lines || props.textLines || ['QUARTZ LAB', 'READY'];
        state.powered = (this.getPinVoltage(comp.id, 'VCC') - this.getPinVoltage(comp.id, 'GND')) > 2.2;
      } else if (comp.type === 'lcd_16x2') {
        state.lines = this.lcdBuffers.get(comp.id)?.lines || props.lines || ['QUARTZ LAB v1.0', 'READY...'];
        state.powered = (this.getPinVoltage(comp.id, 'VCC') - this.getPinVoltage(comp.id, 'GND')) > 2.5;
      }

      this.compResults.set(comp.id, state);
    }

    if (onWarning && this.warnings.length > 0) {
      for (const w of this.warnings) {
        if (!this.warnThrottle.has(w)) {
          this.warnThrottle.add(w);
          onWarning(w);
        }
      }
    }
  }
}

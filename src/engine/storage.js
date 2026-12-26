// QUARTZ LAB — Private Single-User Local Project Storage, Presets & JSON Backup

const STORAGE_KEY = 'quartz_lab_projects_v1';
const SETTINGS_KEY = 'quartz_lab_settings_v1';
const ACTIVE_KEY = 'quartz_lab_active_id_v1';

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
}

export function createDefaultPCB(widthMm = 80, heightMm = 60) {
  return {
    widthMm,
    heightMm,
    thicknessMm: 1.6,
    solderMask: '#0b4f4a',
    activeLayer: 'F.Cu',
    gridMm: 2.54,
    footprints: [], // { compId, xMm, yMm, rotDeg, label }
    traces: [],     // { id, layer: 'F.Cu'|'B.Cu', widthMm, points: [[x,y],...], netName }
    vias: []        // { id, xMm, yMm, netName }
  };
}

export function createStarterProjects() {
  const now = Date.now();
  return [
    {
      id: 'proj_blink',
      name: 'Arduino LED Blink & Rail Demo',
      updatedAt: now,
      components: [
        { id: 'uno1', type: 'arduino_uno', pos: [-5.5, 0, 0.5], rotY: 0, props: { label: 'U1' } },
        { id: 'bb1', type: 'breadboard', pos: [4.2, 0, 0.5], rotY: 0, props: { label: 'BB1' } },
        { id: 'r1', type: 'resistor', pos: [2.2, 0.45, -1.0], rotY: 0, props: { label: 'R1', resistance: 220 } },
        { id: 'led1', type: 'led_red', pos: [3.6, 0.45, -1.0], rotY: 0, props: { label: 'LED1', vf: 2.0, color: '#ff2b2b' } },
        { id: 'r2', type: 'resistor', pos: [2.2, 0.45, 0.6], rotY: 0, props: { label: 'R2', resistance: 220 } },
        { id: 'led2', type: 'led_blue', pos: [3.6, 0.45, 0.6], rotY: 0, props: { label: 'LED2', vf: 3.1, color: '#2997ff' } },
        { id: 'r3', type: 'resistor', pos: [2.2, 0.45, 2.0], rotY: 0, props: { label: 'R3', resistance: 330 } },
        { id: 'led3', type: 'led_green', pos: [3.6, 0.45, 2.0], rotY: 0, props: { label: 'LED3', vf: 2.2, color: '#22ff66' } }
      ],
      wires: [
        { id: 'w1', from: { compId: 'uno1', pinId: 'D13' }, to: { compId: 'r1', pinId: '1' }, color: '#ef4444' },
        { id: 'w2', from: { compId: 'r1', pinId: '2' }, to: { compId: 'led1', pinId: 'A' }, color: '#f59e0b' },
        { id: 'w3', from: { compId: 'led1', pinId: 'K' }, to: { compId: 'bb1', pinId: 'TN5' }, color: '#1e293b' },
        { id: 'w4', from: { compId: 'uno1', pinId: 'D12' }, to: { compId: 'r2', pinId: '1' }, color: '#38bdf8' },
        { id: 'w5', from: { compId: 'r2', pinId: '2' }, to: { compId: 'led2', pinId: 'A' }, color: '#38bdf8' },
        { id: 'w6', from: { compId: 'led2', pinId: 'K' }, to: { compId: 'bb1', pinId: 'TN11' }, color: '#1e293b' },
        { id: 'w7', from: { compId: 'uno1', pinId: 'D11' }, to: { compId: 'r3', pinId: '1' }, color: '#22c55e' },
        { id: 'w8', from: { compId: 'r3', pinId: '2' }, to: { compId: 'led3', pinId: 'A' }, color: '#22c55e' },
        { id: 'w9', from: { compId: 'led3', pinId: 'K' }, to: { compId: 'bb1', pinId: 'TN17' }, color: '#1e293b' },
        { id: 'w10', from: { compId: 'uno1', pinId: 'GND' }, to: { compId: 'bb1', pinId: 'TN1' }, color: '#1e293b' },
        { id: 'w11', from: { compId: 'uno1', pinId: '5V' }, to: { compId: 'bb1', pinId: 'TP1' }, color: '#ef4444' }
      ],
      code: `// QUARTZ LAB — Sequential Quartz LED Chaser
// Demonstrates real current limiting through 220Ω / 330Ω resistors.

const int LED_RED   = 13;
const int LED_BLUE  = 12;
const int LED_GREEN = 11;

int step = 0;

void setup() {
  Serial.begin(9600);
  pinMode(LED_RED, OUTPUT);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_GREEN, OUTPUT);
  Serial.println("QUARTZ LAB: LED Chaser initialized.");
}

void loop() {
  digitalWrite(LED_RED,   step == 0 ? HIGH : LOW);
  digitalWrite(LED_BLUE,  step == 1 ? HIGH : LOW);
  digitalWrite(LED_GREEN, step == 2 ? HIGH : LOW);

  Serial.print("Active channel -> ");
  Serial.println(step == 0 ? "RED (D13)" : step == 1 ? "BLUE (D12)" : "GREEN (D11)");

  step = (step + 1) % 3;
  delay(450);
}
`,
      pcb: {
        ...createDefaultPCB(85, 55),
        footprints: [
          { compId: 'r1', xMm: -15, yMm: -10, rotDeg: 0, label: 'R1' },
          { compId: 'led1', xMm: 10, yMm: -10, rotDeg: 0, label: 'LED1' },
          { compId: 'r2', xMm: -15, yMm: 0, rotDeg: 0, label: 'R2' },
          { compId: 'led2', xMm: 10, yMm: 0, rotDeg: 0, label: 'LED2' },
          { compId: 'r3', xMm: -15, yMm: 10, rotDeg: 0, label: 'R3' },
          { compId: 'led3', xMm: 10, yMm: 10, rotDeg: 0, label: 'LED3' }
        ],
        traces: [
          { id: 't1', layer: 'F.Cu', widthMm: 0.6, points: [[-9.9, -10], [8.7, -10]], netName: 'LED1_A' },
          { id: 't2', layer: 'F.Cu', widthMm: 0.6, points: [[-9.9, 0], [8.7, 0]], netName: 'LED2_A' },
          { id: 't3', layer: 'F.Cu', widthMm: 0.6, points: [[-9.9, 10], [8.7, 10]], netName: 'LED3_A' },
          { id: 't4', layer: 'B.Cu', widthMm: 0.8, points: [[11.3, -10], [18, -10], [18, 10], [11.3, 10]], netName: 'GND' }
        ],
        vias: [{ id: 'v1', xMm: 18, yMm: 0, netName: 'GND' }]
      }
    },
    {
      id: 'proj_servo_pot',
      name: 'Potentiometer, Button & SG90 Servo',
      updatedAt: now - 1000,
      components: [
        { id: 'uno1', type: 'arduino_uno', pos: [-4.5, 0, 0.2], rotY: 0, props: { label: 'U1' } },
        { id: 'pot1', type: 'potentiometer', pos: [2.2, 0, -2.1], rotY: 0, props: { label: 'RV1', resistance: 10000, value: 0.5 } },
        { id: 'btn1', type: 'push_button', pos: [2.2, 0, 1.5], rotY: 0, props: { label: 'SW1', pressed: false } },
        { id: 'srv1', type: 'servo_sg90', pos: [5.5, 0, -0.5], rotY: 0, props: { label: 'SV1', angle: 90 } },
        { id: 'led1', type: 'led_green', pos: [3.8, 0, 2.2], rotY: 0, props: { label: 'LED1', vf: 2.2, color: '#22ff66' } },
        { id: 'r1', type: 'resistor', pos: [4.8, 0, 2.2], rotY: 0, props: { label: 'R1', resistance: 220 } }
      ],
      wires: [
        { id: 'w1', from: { compId: 'uno1', pinId: '5V' }, to: { compId: 'pot1', pinId: '1' }, color: '#ef4444' },
        { id: 'w2', from: { compId: 'uno1', pinId: 'GND' }, to: { compId: 'pot1', pinId: '2' }, color: '#1e293b' },
        { id: 'w3', from: { compId: 'pot1', pinId: 'W' }, to: { compId: 'uno1', pinId: 'A0' }, color: '#2dd4bf' },
        { id: 'w4', from: { compId: 'uno1', pinId: '5V' }, to: { compId: 'srv1', pinId: 'VCC' }, color: '#ef4444' },
        { id: 'w5', from: { compId: 'uno1', pinId: 'GND2' }, to: { compId: 'srv1', pinId: 'GND' }, color: '#1e293b' },
        { id: 'w6', from: { compId: 'uno1', pinId: 'D9' }, to: { compId: 'srv1', pinId: 'SIG' }, color: '#f59e0b' },
        { id: 'w7', from: { compId: 'uno1', pinId: 'D2' }, to: { compId: 'btn1', pinId: '1A' }, color: '#38bdf8' },
        { id: 'w8', from: { compId: 'btn1', pinId: '2A' }, to: { compId: 'uno1', pinId: 'GND_T' }, color: '#1e293b' },
        { id: 'w9', from: { compId: 'uno1', pinId: 'D6' }, to: { compId: 'led1', pinId: 'A' }, color: '#22c55e' },
        { id: 'w10', from: { compId: 'led1', pinId: 'K' }, to: { compId: 'r1', pinId: '1' }, color: '#22c55e' },
        { id: 'w11', from: { compId: 'r1', pinId: '2' }, to: { compId: 'uno1', pinId: 'GND' }, color: '#1e293b' }
      ],
      code: `// QUARTZ LAB — Interactive Servo + Potentiometer + Push Button
// Select RV1 in the scene or right panel to turn the knob!
// Click SW1 in 3D to sweep the servo to 180°.

#include <Servo.h>
Servo myServo;

void setup() {
  Serial.begin(9600);
  myServo.attach(9);
  pinMode(2, INPUT_PULLUP);
  pinMode(6, OUTPUT);
  Serial.println("Servo controller ready.");
}

void loop() {
  int raw = analogRead(A0);
  int angle = map(raw, 0, 1023, 0, 180);
  bool btn = digitalRead(2) == LOW;

  if (btn) {
    angle = 180;
    digitalWrite(6, HIGH);
  } else {
    digitalWrite(6, angle > 90 ? HIGH : LOW);
  }

  myServo.write(angle);
  Serial.print("ADC=");
  Serial.print(raw);
  Serial.print("  Servo=");
  Serial.print(angle);
  Serial.println(" deg");
  delay(120);
}
`,
      pcb: createDefaultPCB(80, 60)
    },
    {
      id: 'proj_oled_radar',
      name: 'OLED Ultrasonic Rangefinder',
      updatedAt: now - 2000,
      components: [
        { id: 'uno1', type: 'arduino_uno', pos: [-4.5, 0, 0.5], rotY: 0, props: { label: 'U1' } },
        { id: 'oled1', type: 'oled_096', pos: [2.8, 0, -1.6], rotY: 0, props: { label: 'OLED1', textLines: ['QUARTZ LAB', 'RANGEFINDER'] } },
        { id: 'us1', type: 'hcsr04', pos: [3.2, 0, 2.0], rotY: 0, props: { label: 'US1', distanceCm: 38 } },
        { id: 'bz1', type: 'buzzer_active', pos: [6.2, 0, 0.2], rotY: 0, props: { label: 'BZ1' } }
      ],
      wires: [
        { id: 'w1', from: { compId: 'uno1', pinId: '5V' }, to: { compId: 'oled1', pinId: 'VCC' }, color: '#ef4444' },
        { id: 'w2', from: { compId: 'uno1', pinId: 'GND' }, to: { compId: 'oled1', pinId: 'GND' }, color: '#1e293b' },
        { id: 'w3', from: { compId: 'uno1', pinId: 'SCL' }, to: { compId: 'oled1', pinId: 'SCL' }, color: '#a78bfa' },
        { id: 'w4', from: { compId: 'uno1', pinId: 'SDA' }, to: { compId: 'oled1', pinId: 'SDA' }, color: '#2dd4bf' },
        { id: 'w5', from: { compId: 'uno1', pinId: '5V' }, to: { compId: 'us1', pinId: 'VCC' }, color: '#ef4444' },
        { id: 'w6', from: { compId: 'uno1', pinId: 'GND2' }, to: { compId: 'us1', pinId: 'GND' }, color: '#1e293b' },
        { id: 'w7', from: { compId: 'uno1', pinId: 'D7' }, to: { compId: 'us1', pinId: 'TRIG' }, color: '#38bdf8' },
        { id: 'w8', from: { compId: 'uno1', pinId: 'D8' }, to: { compId: 'us1', pinId: 'ECHO' }, color: '#f59e0b' },
        { id: 'w9', from: { compId: 'uno1', pinId: 'D5' }, to: { compId: 'bz1', pinId: 'POS' }, color: '#ef4444' },
        { id: 'w10', from: { compId: 'uno1', pinId: 'GND_T' }, to: { compId: 'bz1', pinId: 'NEG' }, color: '#1e293b' }
      ],
      code: `// QUARTZ LAB — SSD1306 OLED + HC-SR04 Rangefinder
// Select US1 and adjust "Distance (cm)" to watch the OLED update live!

const int TRIG = 7;
const int ECHO = 8;
const int BUZZ = 5;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZ, OUTPUT);
  display.begin();
}

void loop() {
  long dur = pulseIn(ECHO, HIGH);
  int cm = dur / 58;

  display.clearDisplay();
  display.setCursor(0, 0);
  display.println("QUARTZ SONAR");
  display.print("Dist: ");
  display.print(cm);
  display.println(" cm");
  if (cm < 20) {
    display.println("STATUS: ALERT!");
    digitalWrite(BUZZ, HIGH);
  } else {
    display.println("STATUS: CLEAR");
    digitalWrite(BUZZ, LOW);
  }
  display.display();

  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  delay(200);
}
`,
      pcb: createDefaultPCB(80, 60)
    },
    {
      id: 'proj_rc_diode',
      name: 'RC Capacitor Charge & Diode Bench',
      updatedAt: now - 3000,
      components: [
        { id: 'uno1', type: 'arduino_uno', pos: [-4.5, 0, 0.2], rotY: 0, props: { label: 'U1' } },
        { id: 'sw1', type: 'slide_switch', pos: [1.5, 0, -1.5], rotY: 0, props: { label: 'SW1', position: 'A' } },
        { id: 'd1', type: 'diode_1n4007', pos: [3.2, 0, -1.5], rotY: 0, props: { label: 'D1', vf: 0.7 } },
        { id: 'r1', type: 'resistor', pos: [4.8, 0, -1.5], rotY: 0, props: { label: 'R1', resistance: 1000 } },
        { id: 'c1', type: 'capacitor_electrolytic', pos: [4.8, 0, 0.6], rotY: 0, props: { label: 'C1', capacitanceUf: 470 } },
        { id: 'led1', type: 'led_red', pos: [2.8, 0, 1.4], rotY: 0, props: { label: 'LED1', vf: 2.0, color: '#ff2b2b' } }
      ],
      wires: [
        { id: 'w1', from: { compId: 'uno1', pinId: '5V' }, to: { compId: 'sw1', pinId: 'A' }, color: '#ef4444' },
        { id: 'w2', from: { compId: 'uno1', pinId: 'GND' }, to: { compId: 'sw1', pinId: 'B' }, color: '#1e293b' },
        { id: 'w3', from: { compId: 'sw1', pinId: 'COM' }, to: { compId: 'd1', pinId: 'A' }, color: '#f59e0b' },
        { id: 'w4', from: { compId: 'd1', pinId: 'K' }, to: { compId: 'r1', pinId: '1' }, color: '#f59e0b' },
        { id: 'w5', from: { compId: 'r1', pinId: '2' }, to: { compId: 'c1', pinId: 'POS' }, color: '#2dd4bf' },
        { id: 'w6', from: { compId: 'c1', pinId: 'NEG' }, to: { compId: 'uno1', pinId: 'GND2' }, color: '#1e293b' },
        { id: 'w7', from: { compId: 'c1', pinId: 'POS' }, to: { compId: 'led1', pinId: 'A' }, color: '#2dd4bf' },
        { id: 'w8', from: { compId: 'led1', pinId: 'K' }, to: { compId: 'uno1', pinId: 'GND2' }, color: '#1e293b' },
        { id: 'w9', from: { compId: 'c1', pinId: 'POS' }, to: { compId: 'uno1', pinId: 'A0' }, color: '#a78bfa' }
      ],
      code: `// QUARTZ LAB — RC Capacitor Charge & Diode Demo
// Click Slide Switch SW1 in 3D to toggle between 5V Charge & GND!
// Watch the capacitor voltage ramp up via real Backward-Euler MNA physics.

void setup() {
  Serial.begin(9600);
  Serial.println("Toggle SW1 to charge/discharge C1 (470 uF) through D1 + R1.");
}

void loop() {
  int raw = analogRead(A0);
  float volts = (raw / 1023.0) * 5.0;
  Serial.print("V_cap = ");
  Serial.print(volts, 2);
  Serial.println(" V");
  delay(200);
}
`,
      pcb: createDefaultPCB(80, 60)
    }
  ];
}

export function createBlankProject(name = 'Untitled Quartz Lab') {
  return {
    id: uid('proj'),
    name,
    updatedAt: Date.now(),
    components: [
      { id: 'bb1', type: 'breadboard', pos: [0, 0, 0], rotY: 0, props: { label: 'BB1' } }
    ],
    wires: [],
    code: `// ${name}
void setup() {
  Serial.begin(9600);
  Serial.println("QUARTZ LAB ready.");
}

void loop() {
  delay(500);
}
`,
    pcb: createDefaultPCB(80, 60)
  };
}

export function loadProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  const starters = createStarterProjects();
  saveProjects(starters);
  return starters;
}

export function saveProjects(projects) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    return true;
  } catch (e) {
    console.warn('LocalStorage save failed:', e);
    return false;
  }
}

export function getActiveProjectId(projects) {
  const id = localStorage.getItem(ACTIVE_KEY);
  if (id && projects.some(p => p.id === id)) return id;
  return projects[0]?.id ?? null;
}

export function setActiveProjectId(id) {
  try { localStorage.setItem(ACTIVE_KEY, id); } catch {}
}

export function loadSettings() {
  const defaults = {
    quality: 'auto', // 'low' | 'medium' | 'high' | 'auto'
    snapGrid: true,
    muted: false,
    vrIpd: 0.064,
    vrSeparation: 0.0,
    vrFov: 78,
    vrHeadTrack: true,
    vrVignette: true,
    showJoysticks: false
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
}

export function exportProjectJSON(project) {
  const blob = new Blob([JSON.stringify({ app: 'QUARTZ LAB', version: 1, project }, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (project.name || 'project').replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
  a.href = url;
  a.download = `${safeName}.quartz.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importProjectJSON(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const proj = data.project || data;
        if (!proj || !Array.isArray(proj.components)) {
          throw new Error('Invalid QUARTZ LAB project JSON.');
        }
        proj.id = uid('proj');
        proj.updatedAt = Date.now();
        proj.name = proj.name || 'Imported Project';
        proj.wires = proj.wires || [];
        proj.code = proj.code || '';
        proj.pcb = proj.pcb || createDefaultPCB();
        resolve(proj);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsText(file);
  });
}

// Undo / Redo History Stack
export class HistoryStack {
  constructor(limit = 40) {
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
  }

  push(snapshot) {
    const str = JSON.stringify(snapshot);
    if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === str) return;
    this.undoStack.push(str);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  canUndo() { return this.undoStack.length > 1; }
  canRedo() { return this.redoStack.length > 0; }

  undo() {
    if (!this.canUndo()) return null;
    const current = this.undoStack.pop();
    this.redoStack.push(current);
    return JSON.parse(this.undoStack[this.undoStack.length - 1]);
  }

  redo() {
    if (!this.canRedo()) return null;
    const next = this.redoStack.pop();
    this.undoStack.push(next);
    return JSON.parse(next);
  }

  clear(initial) {
    this.undoStack = initial ? [JSON.stringify(initial)] : [];
    this.redoStack = [];
  }
}

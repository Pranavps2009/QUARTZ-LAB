// QUARTZ LAB — Arduino-Style C/C++ Validator, Transpiler & Cooperative Emulator
import { CATALOG_BY_ID } from '../data/componentCatalog.js';

// Map numeric Arduino pin (13, 2, 14/A0) to pinId on connected MCU
function resolveMcuPinId(mcuDef, rawPin) {
  if (typeof rawPin === 'string') {
    const up = rawPin.toUpperCase();
    if (mcuDef.pins.some(p => p.id === up)) return up;
    if (up.startsWith('D') && mcuDef.pins.some(p => p.id === up)) return up;
    return up;
  }
  const num = Number(rawPin);
  if (mcuDef.id === 'arduino_uno' || mcuDef.id === 'arduino_nano') {
    if (num >= 14 && num <= 19) return `A${num - 14}`;
    return `D${num}`;
  }
  if (mcuDef.id === 'esp32' || mcuDef.id === 'esp8266') {
    return `D${num}`;
  }
  if (mcuDef.id === 'rpi_pico') {
    return `GP${num}`;
  }
  if (mcuDef.id === 'attiny85') {
    return `PB${num}`;
  }
  return `D${num}`;
}

// Validate Arduino C/C++ code and return structured errors
export function validateArduinoCode(source) {
  const errors = [];
  const lines = source.split('\n');

  // Check balanced braces and parentheses (ignoring strings and comments)
  let braceDepth = 0;
  let parenDepth = 0;
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (inBlockComment) {
      const endIdx = line.indexOf('*/');
      if (endIdx >= 0) {
        line = line.slice(endIdx + 2);
        inBlockComment = false;
      } else {
        continue;
      }
    }
    const blockStart = line.indexOf('/*');
    if (blockStart >= 0) {
      const blockEnd = line.indexOf('*/', blockStart + 2);
      if (blockEnd >= 0) {
        line = line.slice(0, blockStart) + line.slice(blockEnd + 2);
      } else {
        line = line.slice(0, blockStart);
        inBlockComment = true;
      }
    }
    // Strip // comments and string literals
    const cleaned = line
      .replace(/\/\/.*$/, '')
      .replace(/"(?:\\.|[^"\\])*"/g, '""')
      .replace(/'(?:\\.|[^'\\])*'/g, "''");

    for (const ch of cleaned) {
      if (ch === '{') braceDepth++;
      if (ch === '}') braceDepth--;
      if (ch === '(') parenDepth++;
      if (ch === ')') parenDepth--;
    }

    if (braceDepth < 0) {
      errors.push({ line: i + 1, message: 'Unexpected closing brace "}"' });
      braceDepth = 0;
    }
    if (parenDepth < 0) {
      errors.push({ line: i + 1, message: 'Unexpected closing parenthesis ")"' });
      parenDepth = 0;
    }
  }

  if (braceDepth !== 0) errors.push({ line: lines.length, message: `Unclosed brace(s): missing ${braceDepth} "}"` });
  if (parenDepth !== 0) errors.push({ line: lines.length, message: `Unclosed parenthesis: missing ${parenDepth} ")"` });
  if (!/\bvoid\s+setup\s*\(/.test(source)) {
    errors.push({ line: 1, message: 'Missing required function: void setup()' });
  }
  if (!/\bvoid\s+loop\s*\(/.test(source)) {
    errors.push({ line: 1, message: 'Missing required function: void loop()' });
  }
  return errors;
}

// Convert Arduino-style C/C++ into safe async JS body runnable cooperatively
function transpileArduinoToJS(source) {
  let code = source;
  // Strip preprocessor includes
  code = code.replace(/^\s*#include\s+[<"].*[>"]/gm, '// include');
  // #define NAME VALUE
  code = code.replace(/^\s*#define\s+(\w+)\s+(.+)$/gm, 'const $1 = $2;');
  // Strip Servo declarations
  code = code.replace(/\bServo\s+(\w+)\s*;/g, 'const $1 = __createServo("$1");');
  // Strip LiquidCrystal declarations
  code = code.replace(/\bLiquidCrystal\s+(\w+)\s*\([^)]*\)\s*;/g, 'const $1 = __createLCD("$1");');
  // Strip Adafruit_SSD1306 declarations
  code = code.replace(/\bAdafruit_SSD1306\s+(\w+)\s*\([^)]*\)\s*;/g, 'const $1 = display;');
  // Convert void setup() / void loop() -> async function setup() / async function loop()
  code = code.replace(/\bvoid\s+(setup|loop)\s*\(\s*\)/g, 'async function $1()');
  // Convert other typed function definitions
  code = code.replace(
    /\b(?:void|int|long|float|double|bool|boolean|byte|char|unsigned\s+long|unsigned\s+int|String)\s+(\w+)\s*\(([^)]*)\)\s*\{/g,
    (_, name, args) => {
      if (name === 'setup' || name === 'loop') return `async function ${name}() {`;
      const cleanArgs = args
        .split(',')
        .map(a => a.trim().split(/\s+/).pop()?.replace(/[\[\]]/g, '') || '')
        .filter(Boolean)
        .join(', ');
      return `async function ${name}(${cleanArgs}) {`;
    }
  );
  // Convert C variable declarations inside & outside functions
  code = code.replace(
    /\b(?:const\s+)?(?:unsigned\s+long|unsigned\s+int|static\s+int|static\s+unsigned\s+long|int|long|float|double|bool|boolean|byte|char|short|uint8_t|uint16_t|uint32_t|int16_t|String)\s+(\w+)\s*(\[[^\]]*\])?\s*(?==|;|,)/g,
    (match, varName, arr) => {
      const isConst = /^\s*const\b/.test(match);
      if (arr) return `${isConst ? 'const' : 'let'} ${varName}`;
      return `${isConst ? 'const' : 'let'} ${varName}`;
    }
  );
  // Convert C array literals `{1, 2, 3}` after `=` into `[1, 2, 3]`
  code = code.replace(/=\s*\{([^;{}]*)\}\s*;/g, '= [$1];');
  // Make delay(...) cooperative await
  code = code.replace(/\bdelay\s*\(/g, 'await __delay(');
  // Map Arduino pin constants
  code = code.replace(/\bA([0-7])\b/g, '"A$1"');
  return code;
}

export class ArduinoRunner {
  constructor(simulator, onSerial, onError, onLog) {
    this.sim = simulator;
    this.onSerial = onSerial;
    this.onError = onError;
    this.onLog = onLog;
    this.running = false;
    this.abortToken = 0;
    this.startTime = 0;
    this.serialInputQueue = [];
    this.activeMcu = null;
    this.project = null;
  }

  pushSerialInput(text) {
    for (const ch of text) this.serialInputQueue.push(ch);
  }

  stop() {
    this.running = false;
    this.abortToken++;
    this.sim.buzzerTones.clear();
  }

  // Locate sensor or actuator connected electrically to a given MCU pin
  findConnectedByType(mcuId, pinId, typeFilter) {
    const net = this.sim.pinToNet.get(`${mcuId}::${pinId}`);
    if (net === undefined) return null;
    const members = this.sim.netMembers.get(net) || [];
    for (const m of members) {
      const [cid] = m.split('::');
      const comp = this.project.components.find(c => c.id === cid);
      if (comp && typeFilter(comp)) return comp;
    }
    return null;
  }

  findAnyByType(type) {
    return this.project?.components.find(c => c.type === type) || null;
  }

  async start(project) {
    this.stop();
    this.project = project;
    const errors = validateArduinoCode(project.code || '');
    if (errors.length > 0) {
      errors.forEach(e => this.onError(`Line ${e.line}: ${e.message}`));
      return false;
    }

    const mcu = project.components.find(c => CATALOG_BY_ID[c.type]?.mcuFamily);
    if (!mcu) {
      this.onLog('No microcontroller on bench — running passive circuit physics only.');
      return true;
    }
    this.activeMcu = mcu;
    const mcuDef = CATALOG_BY_ID[mcu.type];
    const token = ++this.abortToken;
    this.running = true;
    this.startTime = performance.now();
    this.serialInputQueue = [];

    // Initialize OLED / LCD buffers
    let oledCursor = { x: 0, y: 0 };
    let oledPending = [];
    let lcdCursor = { col: 0, row: 0 };
    let lcdLines = ['                ', '                '];

    const ensureNotAborted = () => {
      if (!this.running || token !== this.abortToken) throw new Error('__SIM_ABORT__');
    };

    const self = this;
    const env = {
      HIGH: 1,
      LOW: 0,
      OUTPUT: 'OUTPUT',
      INPUT: 'INPUT',
      INPUT_PULLUP: 'INPUT_PULLUP',
      LED_BUILTIN: mcuDef.id === 'rpi_pico' ? 25 : 13,
      PI: Math.PI,
      TWO_PI: Math.PI * 2,
      millis: () => Math.floor(performance.now() - self.startTime),
      micros: () => Math.floor((performance.now() - self.startTime) * 1000),
      map: (v, inMin, inMax, outMin, outMax) =>
        Math.round(((v - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin),
      constrain: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
      abs: Math.abs,
      min: Math.min,
      max: Math.max,
      sq: x => x * x,
      sqrt: Math.sqrt,
      sin: Math.sin,
      cos: Math.cos,
      pow: Math.pow,
      random: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : Math.floor(Math.random() * (b - a)) + a),

      pinMode: (pin, mode) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        self.sim.setMcuPin(mcu.id, pid, mode, 0);
      },

      digitalWrite: (pin, val) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        self.sim.setMcuPin(mcu.id, pid, 'OUTPUT', val ? 1 : 0);
      },

      analogWrite: (pin, val) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        const duty = Math.max(0, Math.min(255, Number(val) || 0)) / 255;
        self.sim.setMcuPin(mcu.id, pid, 'OUTPUT', duty);
      },

      digitalRead: (pin) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        const pinState = self.sim.getMcuPin(mcu.id, pid);
        // Check IR sensor or button directly tied to this net
        const ir = self.findConnectedByType(mcu.id, pid, c => c.type === 'ir_sensor');
        if (ir) return ir.props?.detected ? 0 : 1; // Active-LOW IR obstacle sensor
        const v = self.sim.getPinVoltage(mcu.id, pid);
        if (pinState.mode === 'INPUT_PULLUP') {
          return v < (mcuDef.logicVoltage * 0.45) ? 0 : 1;
        }
        return v >= (mcuDef.logicVoltage * 0.5) ? 1 : 0;
      },

      analogRead: (pin) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        const v = self.sim.getPinVoltage(mcu.id, pid);
        const maxAdc = mcuDef.adcMax || 1023;
        return Math.round(Math.max(0, Math.min(maxAdc, (v / mcuDef.logicVoltage) * maxAdc)));
      },

      tone: (pin, freq) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        self.sim.setMcuPin(mcu.id, pid, 'OUTPUT', 0.5);
        const bz = self.findConnectedByType(mcu.id, pid, c => c.type.startsWith('buzzer_'));
        if (bz) self.sim.buzzerTones.set(bz.id, Number(freq) || 1000);
      },

      noTone: (pin) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        self.sim.setMcuPin(mcu.id, pid, 'OUTPUT', 0);
        const bz = self.findConnectedByType(mcu.id, pid, c => c.type.startsWith('buzzer_'));
        if (bz) self.sim.buzzerTones.set(bz.id, 0);
      },

      pulseIn: (pin) => {
        const pid = resolveMcuPinId(mcuDef, pin);
        const us = self.findConnectedByType(mcu.id, pid, c => c.type === 'hcsr04') || self.findAnyByType('hcsr04');
        const dist = Number(us?.props?.distanceCm ?? 42);
        return Math.round(dist * 58); // realistic µs round-trip echo time
      },

      delayMicroseconds: () => {},

      __delay: async (ms) => {
        ensureNotAborted();
        const capped = Math.max(10, Math.min(10000, Number(ms) || 10));
        await new Promise(r => setTimeout(r, capped));
        ensureNotAborted();
      },

      Serial: {
        begin: (baud) => self.onLog(`Serial initialized @ ${baud || 9600} baud`),
        print: (val, fmt) => {
          if (typeof val === 'number' && typeof fmt === 'number') self.onSerial(val.toFixed(fmt));
          else self.onSerial(String(val));
        },
        println: (val = '', fmt) => {
          if (typeof val === 'number' && typeof fmt === 'number') self.onSerial(val.toFixed(fmt) + '\n');
          else self.onSerial(String(val) + '\n');
        },
        available: () => self.serialInputQueue.length,
        read: () => (self.serialInputQueue.length ? self.serialInputQueue.shift().charCodeAt(0) : -1)
      },

      __createServo: () => {
        let attachedPin = null;
        return {
          attach: (pin) => { attachedPin = resolveMcuPinId(mcuDef, pin); },
          write: (deg) => {
            const clamped = Math.max(0, Math.min(180, Number(deg) || 0));
            const srv = (attachedPin && self.findConnectedByType(mcu.id, attachedPin, c => c.type === 'servo_sg90'))
              || self.findAnyByType('servo_sg90');
            if (srv) self.sim.servoAngles.set(srv.id, clamped);
          }
        };
      },

      __createLCD: () => ({
        begin: () => { lcdLines = ['                ', '                ']; },
        clear: () => { lcdLines = ['                ', '                ']; lcdCursor = { col: 0, row: 0 }; },
        setCursor: (c, r) => { lcdCursor = { col: Math.max(0, c), row: Math.max(0, Math.min(1, r)) }; },
        print: (val) => {
          const s = String(val);
          const row = lcdLines[lcdCursor.row].split('');
          for (let i = 0; i < s.length && lcdCursor.col + i < 16; i++) {
            row[lcdCursor.col + i] = s[i];
          }
          lcdLines[lcdCursor.row] = row.join('');
          lcdCursor.col += s.length;
          const lcd = self.findAnyByType('lcd_16x2');
          if (lcd) self.sim.lcdBuffers.set(lcd.id, { lines: [...lcdLines] });
        }
      }),

      display: {
        begin: () => {
          const oled = self.findAnyByType('oled_096');
          if (oled) self.sim.oledBuffers.set(oled.id, { lines: ['OLED ONLINE'] });
        },
        clearDisplay: () => { oledPending = ['']; oledCursor = { x: 0, y: 0 }; },
        setCursor: (x, y) => { oledCursor = { x, y }; },
        setTextSize: () => {},
        setTextColor: () => {},
        drawRect: () => {},
        fillCircle: () => {},
        drawLine: () => {},
        print: (val) => {
          if (oledPending.length === 0) oledPending.push('');
          oledPending[oledPending.length - 1] += String(val);
        },
        println: (val = '') => {
          if (oledPending.length === 0) oledPending.push('');
          oledPending[oledPending.length - 1] += String(val);
          oledPending.push('');
        },
        display: () => {
          const oled = self.findAnyByType('oled_096');
          if (oled) self.sim.oledBuffers.set(oled.id, { lines: oledPending.filter((_, i, arr) => i < arr.length - 1 || arr[i] !== '').slice(0, 6) });
        }
      },

      dht: {
        readTemperature: () => Number(self.findAnyByType('dht11')?.props?.temperature ?? 24.5),
        readHumidity: () => Number(self.findAnyByType('dht11')?.props?.humidity ?? 48)
      }
    };

    try {
      const jsBody = transpileArduinoToJS(project.code || '');
      const paramNames = Object.keys(env);
      const paramValues = Object.values(env);

      // Wrap setup & loop execution
      const wrapped = `
        "use strict";
        ${jsBody}
        return (async () => {
          if (typeof setup === 'function') await setup();
          while (true) {
            if (typeof loop === 'function') await loop();
            await __delay(16);
          }
        })();
      `;
      const fn = new Function(...paramNames, wrapped);
      this.onLog(`Compiled & started on ${mcuDef.name} (${mcuDef.logicVoltage}V logic).`);

      fn(...paramValues).catch(err => {
        if (err?.message === '__SIM_ABORT__') return;
        this.onError(`Runtime error: ${err.message}`);
        this.running = false;
      });
      return true;
    } catch (err) {
      this.onError(`Compile error: ${err.message}`);
      this.running = false;
      return false;
    }
  }
}

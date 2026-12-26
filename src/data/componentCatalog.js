// QUARTZ LAB — Master Component Catalog
// Units: 1 Three.js world unit = 1 cm (approx. 10 mm) for comfortable workbench scale.
// 0.1" (2.54 mm) breadboard pitch = 0.254 world units.

export const PITCH = 0.254; // 2.54 mm standard DIP / breadboard pitch

export const CATEGORIES = [
  { id: 'all', name: 'All Components' },
  { id: 'microcontrollers', name: 'Microcontrollers' },
  { id: 'boards', name: 'Boards & Wiring' },
  { id: 'diodes', name: 'Diodes & LEDs' },
  { id: 'passive', name: 'Passive & Active' },
  { id: 'inputs', name: 'Sensors & Inputs' },
  { id: 'outputs', name: 'Outputs & Displays' }
];

// Helper to build standard Breadboard 830-point pin map (63 cols x 10 rows + 2 dual power rails)
function makeBreadboardPins(cols = 30, isMini = false) {
  const pins = [];
  const rowLabelsTop = ['A', 'B', 'C', 'D', 'E'];
  const rowLabelsBot = ['F', 'G', 'H', 'I', 'J'];
  const startX = -((cols - 1) * PITCH) / 2;

  for (let c = 0; c < cols; c++) {
    const x = +(startX + c * PITCH).toFixed(4);
    // Top terminal strip (net group: T_col)
    for (let r = 0; r < 5; r++) {
      const z = +(-PITCH * (1.5 + (4 - r))).toFixed(4);
      pins.push({
        id: `${rowLabelsTop[r]}${c + 1}`,
        name: `${rowLabelsTop[r]}${c + 1}`,
        type: 'passive',
        group: `T_${c}`,
        pos: [x, 0.42, z]
      });
    }
    // Bottom terminal strip (net group: B_col)
    for (let r = 0; r < 5; r++) {
      const z = +(PITCH * (1.5 + r)).toFixed(4);
      pins.push({
        id: `${rowLabelsBot[r]}${c + 1}`,
        name: `${rowLabelsBot[r]}${c + 1}`,
        type: 'passive',
        group: `B_${c}`,
        pos: [x, 0.42, z]
      });
    }
  }

  if (!isMini) {
    // Power rails (every hole on rail shares same net group)
    const railDefs = [
      { id: 'TP', label: '+T', z: -PITCH * 7.2, group: 'RAIL_TOP_POS' },
      { id: 'TN', label: '-T', z: -PITCH * 6.2, group: 'RAIL_TOP_NEG' },
      { id: 'BP', label: '+B', z: PITCH * 6.2, group: 'RAIL_BOT_POS' },
      { id: 'BN', label: '-B', z: PITCH * 7.2, group: 'RAIL_BOT_NEG' }
    ];
    for (const rail of railDefs) {
      for (let c = 0; c < cols; c++) {
        if (c % 6 === 5) continue; // realistic visual gap
        const x = +(startX + c * PITCH).toFixed(4);
        pins.push({
          id: `${rail.id}${c + 1}`,
          name: `${rail.label}${c + 1}`,
          type: 'power',
          group: rail.group,
          pos: [x, 0.42, +rail.z.toFixed(4)]
        });
      }
    }
  }
  return pins;
}

// Pin builder for linear IC/header rows
function headerRow(names, startX, z, y, step = PITCH, type = 'gpio') {
  return names.map((name, i) => ({
    id: name,
    name,
    type,
    pos: [+(startX + i * step).toFixed(4), y, z]
  }));
}

export const COMPONENT_CATALOG = [
  // ===================== MICROCONTROLLERS =====================
  {
    id: 'arduino_uno',
    name: 'Arduino Uno R3',
    category: 'microcontrollers',
    shortDesc: 'ATmega328P · 5V · 14 Digital / 6 Analog',
    mcuFamily: 'avr',
    adcMax: 1023,
    logicVoltage: 5.0,
    size: [6.86, 1.3, 5.33],
    specs: {
      MCU: 'ATmega328P (16 MHz)',
      Voltage: '5V Logic / 7–12V Vin',
      Flash: '32 KB (2 KB SRAM)',
      DigitalIO: '14 (6 PWM: D3,5,6,9,10,11)',
      AnalogIn: '6 (A0–A5, 10-bit ADC)'
    },
    defaultProps: { label: 'U1' },
    pcbFootprint: { w: 68.6, h: 53.3, shape: 'uno' },
    pins: [
      ...headerRow(
        ['SCL', 'SDA', 'AREF', 'GND_T', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'],
        -2.4, -2.35, 0.72, 0.254, 'gpio'
      ),
      ...headerRow(
        ['IOREF', 'RESET', '3V3', '5V', 'GND', 'GND2', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
        -1.15, 2.35, 0.72, 0.254, 'power_or_analog'
      )
    ].map(p => {
      if (['GND', 'GND2', 'GND_T'].includes(p.id)) return { ...p, type: 'gnd' };
      if (['5V', '3V3', 'VIN', 'IOREF'].includes(p.id)) return { ...p, type: 'power' };
      if (p.id.startsWith('A') && p.id !== 'AREF') return { ...p, type: 'analog' };
      return p;
    })
  },
  {
    id: 'arduino_nano',
    name: 'Arduino Nano',
    category: 'microcontrollers',
    shortDesc: 'ATmega328P compact breadboard form',
    mcuFamily: 'avr',
    adcMax: 1023,
    logicVoltage: 5.0,
    size: [4.5, 0.9, 1.8],
    specs: {
      MCU: 'ATmega328P (16 MHz)',
      Voltage: '5V Logic',
      DigitalIO: '14 (6 PWM)',
      AnalogIn: '8 (A0–A7)'
    },
    defaultProps: { label: 'U1' },
    pcbFootprint: { w: 45, h: 18, shape: 'dip' },
    pins: [
      ...headerRow(['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'D0', 'D1'], -1.78, -0.76, 0.35, PITCH),
      ...headerRow(['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST2', 'GND2', 'VIN'], -1.78, 0.76, 0.35, PITCH)
    ].map(p => {
      if (['GND', 'GND2'].includes(p.id)) return { ...p, type: 'gnd' };
      if (['5V', '3V3', 'VIN'].includes(p.id)) return { ...p, type: 'power' };
      if (p.id.startsWith('A') && p.id.length === 2) return { ...p, type: 'analog' };
      return p;
    })
  },
  {
    id: 'esp32',
    name: 'ESP32 DevKit V1',
    category: 'microcontrollers',
    shortDesc: 'Dual-Core 240MHz · Wi-Fi / BLE · 3.3V',
    mcuFamily: 'esp32',
    adcMax: 4095,
    logicVoltage: 3.3,
    size: [5.5, 1.1, 2.8],
    specs: {
      MCU: 'Xtensa LX6 Dual-Core 240 MHz',
      Voltage: '3.3V Logic (5V USB)',
      Wireless: 'Wi-Fi 802.11 b/g/n + BLE 4.2',
      ADC: '12-bit (0–4095)',
      GPIO: '30 pins exposed'
    },
    defaultProps: { label: 'U1' },
    pcbFootprint: { w: 55, h: 28, shape: 'dip' },
    pins: [
      ...headerRow(['EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'D13', 'GND', 'VIN'], -1.78, -1.15, 0.42, PITCH),
      ...headerRow(['D23', 'D22', 'TX0', 'RX0', 'D21', 'D19', 'D18', 'D5', 'TX2', 'RX2', 'D4', 'D2', 'D15', 'GND2', '3V3'], -1.78, 1.15, 0.42, PITCH)
    ].map(p => {
      if (['GND', 'GND2'].includes(p.id)) return { ...p, type: 'gnd' };
      if (['3V3', 'VIN'].includes(p.id)) return { ...p, type: 'power' };
      return p;
    })
  },
  {
    id: 'esp8266',
    name: 'ESP8266 NodeMCU',
    category: 'microcontrollers',
    shortDesc: 'Wi-Fi SoC · 80MHz · 3.3V Logic',
    mcuFamily: 'esp8266',
    adcMax: 1023,
    logicVoltage: 3.3,
    size: [4.9, 1.0, 2.54],
    specs: {
      MCU: 'Tensilica L106 80 MHz',
      Voltage: '3.3V Logic',
      Wireless: 'Wi-Fi 2.4 GHz',
      ADC: '1x A0 (10-bit)'
    },
    defaultProps: { label: 'U1' },
    pcbFootprint: { w: 49, h: 25.4, shape: 'dip' },
    pins: [
      ...headerRow(['A0', 'GND', 'VU', 'S3', 'S2', 'S1', 'SC', 'S0', 'SK', 'GND2', '3V3', 'EN', 'RST', 'GND3', 'VIN'], -1.78, -1.05, 0.38, PITCH),
      ...headerRow(['D0', 'D1', 'D2', 'D3', 'D4', '3V3B', 'GNDB', 'D5', 'D6', 'D7', 'D8', 'RX', 'TX', 'GNDC', '3V3C'], -1.78, 1.05, 0.38, PITCH)
    ].map(p => {
      if (p.id.startsWith('GND')) return { ...p, type: 'gnd' };
      if (p.id.startsWith('3V3') || p.id === 'VIN' || p.id === 'VU') return { ...p, type: 'power' };
      return p;
    })
  },
  {
    id: 'rpi_pico',
    name: 'Raspberry Pi Pico',
    category: 'microcontrollers',
    shortDesc: 'RP2040 Dual Cortex-M0+ · 3.3V',
    mcuFamily: 'rp2040',
    adcMax: 4095,
    logicVoltage: 3.3,
    size: [5.1, 0.7, 2.1],
    specs: {
      MCU: 'RP2040 Dual ARM Cortex-M0+ 133 MHz',
      Voltage: '3.3V Logic',
      SRAM: '264 KB / 2 MB Flash',
      GPIO: '26 Multi-function (3 ADC)'
    },
    defaultProps: { label: 'U1' },
    pcbFootprint: { w: 51, h: 21, shape: 'dip' },
    pins: [
      ...headerRow(['GP0', 'GP1', 'GND', 'GP2', 'GP3', 'GP4', 'GP5', 'GND2', 'GP6', 'GP7', 'GP8', 'GP9', 'GND3', 'GP10', 'GP11', 'GP12', 'GP13', 'GND4', 'GP14', 'GP15'], -2.41, -0.89, 0.32, PITCH),
      ...headerRow(['VBUS', 'VSYS', 'GND5', '3V3_EN', '3V3', 'AREF', 'GP28', 'GND6', 'GP27', 'GP26', 'RUN', 'GP22', 'GND7', 'GP21', 'GP20', 'GP19', 'GP18', 'GND8', 'GP17', 'GP16'], -2.41, 0.89, 0.32, PITCH)
    ].map(p => {
      if (p.id.startsWith('GND')) return { ...p, type: 'gnd' };
      if (['3V3', 'VBUS', 'VSYS'].includes(p.id)) return { ...p, type: 'power' };
      return p;
    })
  },
  {
    id: 'attiny85',
    name: 'ATtiny85',
    category: 'microcontrollers',
    shortDesc: '8-pin DIP · 8KB Flash · Compact AVR',
    mcuFamily: 'avr',
    adcMax: 1023,
    logicVoltage: 5.0,
    size: [0.95, 0.5, 0.78],
    specs: {
      MCU: 'ATtiny85 (8 MHz Internal)',
      Package: 'DIP-8',
      Voltage: '2.7–5.5V',
      GPIO: '6 I/O (PB0–PB5)'
    },
    defaultProps: { label: 'U1' },
    pcbFootprint: { w: 9.5, h: 7.8, shape: 'dip' },
    pins: [
      { id: 'PB5', name: 'PB5 (RST)', type: 'gpio', pos: [-0.381, 0.1, -0.381] },
      { id: 'PB3', name: 'PB3 (A3)', type: 'gpio', pos: [-0.127, 0.1, -0.381] },
      { id: 'PB4', name: 'PB4 (A2)', type: 'gpio', pos: [0.127, 0.1, -0.381] },
      { id: 'GND', name: 'GND', type: 'gnd', pos: [0.381, 0.1, -0.381] },
      { id: 'PB0', name: 'PB0 (PWM)', type: 'gpio', pos: [0.381, 0.1, 0.381] },
      { id: 'PB1', name: 'PB1 (PWM)', type: 'gpio', pos: [0.127, 0.1, 0.381] },
      { id: 'PB2', name: 'PB2 (A1)', type: 'gpio', pos: [-0.127, 0.1, 0.381] },
      { id: 'VCC', name: 'VCC (5V)', type: 'power', pos: [-0.381, 0.1, 0.381] }
    ]
  },

  // ===================== BOARDS & WIRING =====================
  {
    id: 'breadboard',
    name: 'Breadboard (Full)',
    category: 'boards',
    shortDesc: 'Solderless prototyping board w/ power rails',
    isBoard: true,
    size: [8.4, 0.45, 4.4],
    specs: {
      Pitch: '2.54 mm (0.1")',
      Columns: '30 (A–E, F–J connected vertically)',
      PowerRails: 'Top +/− & Bottom +/− buses'
    },
    defaultProps: { label: 'BB1' },
    pcbFootprint: { w: 84, h: 44, shape: 'rect' },
    pins: makeBreadboardPins(30, false)
  },
  {
    id: 'breadboard_mini',
    name: 'Mini Breadboard',
    category: 'boards',
    shortDesc: 'Compact 170-tie-point solderless board',
    isBoard: true,
    size: [4.6, 0.45, 3.3],
    specs: {
      Pitch: '2.54 mm (0.1")',
      Columns: '17 (A–E, F–J)',
      TiePoints: '170'
    },
    defaultProps: { label: 'BB2' },
    pcbFootprint: { w: 46, h: 33, shape: 'rect' },
    pins: makeBreadboardPins(17, true)
  },
  {
    id: 'arduino_pcb',
    name: 'Arduino Shield PCB',
    category: 'boards',
    shortDesc: 'Prototyping shield footprint for Uno R3',
    isBoard: true,
    size: [6.8, 0.3, 5.3],
    specs: {
      Material: 'FR-4 1.6mm',
      Finish: 'Quartz Dark Teal Solder Mask',
      Pads: 'Standard Uno header grid'
    },
    defaultProps: { label: 'SHD1', color: '#0f766e' },
    pcbFootprint: { w: 68, h: 53, shape: 'rect' },
    pins: [
      ...headerRow(['D13', 'D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2'], -1.4, -2.3, 0.25, PITCH),
      ...headerRow(['3V3', '5V', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'], -1.1, 2.3, 0.25, PITCH)
    ]
  },
  {
    id: 'custom_pcb',
    name: 'Custom PCB',
    category: 'boards',
    shortDesc: 'Editable FR-4 board synced w/ PCB Designer',
    isBoard: true,
    size: [8.0, 0.25, 6.0],
    specs: {
      Material: 'FR-4 Dual-Layer Copper',
      Thickness: '1.6 mm',
      Layers: 'F.Cu, B.Cu, Silkscreen'
    },
    defaultProps: { label: 'PCB1', widthMm: 80, heightMm: 60, solderMask: '#0b4f4a' },
    pcbFootprint: { w: 80, h: 60, shape: 'rect' },
    pins: [
      { id: 'P1', name: 'P1', type: 'passive', pos: [-3.2, 0.22, -2.0] },
      { id: 'P2', name: 'P2', type: 'passive', pos: [-3.2, 0.22, 0] },
      { id: 'P3', name: 'P3', type: 'passive', pos: [-3.2, 0.22, 2.0] },
      { id: 'P4', name: 'P4', type: 'passive', pos: [3.2, 0.22, -2.0] },
      { id: 'P5', name: 'P5', type: 'passive', pos: [3.2, 0.22, 0] },
      { id: 'P6', name: 'P6', type: 'passive', pos: [3.2, 0.22, 2.0] }
    ]
  },
  {
    id: 'perfboard',
    name: 'Perfboard',
    category: 'boards',
    shortDesc: 'Prototype matrix board with copper pads',
    isBoard: true,
    size: [7.0, 0.25, 5.0],
    specs: {
      Pitch: '2.54 mm',
      Material: 'Phenolic / FR-4',
      Pads: 'Isolated solder rings'
    },
    defaultProps: { label: 'PF1' },
    pcbFootprint: { w: 70, h: 50, shape: 'rect' },
    pins: (() => {
      const ps = [];
      for (let r = -2; r <= 2; r++) {
        for (let c = -3; c <= 3; c++) {
          const id = `R${r + 3}C${c + 4}`;
          ps.push({ id, name: id, type: 'passive', pos: [+(c * PITCH * 3).toFixed(3), 0.22, +(r * PITCH * 3).toFixed(3)] });
        }
      }
      return ps;
    })()
  },

  // ===================== DIODES & LEDS =====================
  {
    id: 'led_red',
    name: 'Red LED (5mm)',
    category: 'diodes',
    shortDesc: 'Vf ≈ 2.0V · Max 20mA · 625nm',
    colorHex: '#ff2b2b',
    vf: 2.0,
    maxMa: 25,
    size: [0.6, 1.1, 0.6],
    specs: { Wavelength: '625 nm (Red)', ForwardVoltage: '2.0 V', MaxCurrent: '20 mA (25 mA peak)' },
    defaultProps: { label: 'LED1', vf: 2.0, color: '#ff2b2b' },
    pcbFootprint: { w: 6, h: 6, shape: 'led' },
    pins: [
      { id: 'A', name: 'Anode (+)', type: 'passive', pos: [-0.127, 0.08, 0] },
      { id: 'K', name: 'Cathode (−)', type: 'passive', pos: [0.127, 0.08, 0] }
    ]
  },
  {
    id: 'led_green',
    name: 'Green LED (5mm)',
    category: 'diodes',
    shortDesc: 'Vf ≈ 2.2V · Max 20mA · 565nm',
    colorHex: '#22ff66',
    vf: 2.2,
    maxMa: 25,
    size: [0.6, 1.1, 0.6],
    specs: { Wavelength: '565 nm (Green)', ForwardVoltage: '2.2 V', MaxCurrent: '20 mA' },
    defaultProps: { label: 'LED2', vf: 2.2, color: '#22ff66' },
    pcbFootprint: { w: 6, h: 6, shape: 'led' },
    pins: [
      { id: 'A', name: 'Anode (+)', type: 'passive', pos: [-0.127, 0.08, 0] },
      { id: 'K', name: 'Cathode (−)', type: 'passive', pos: [0.127, 0.08, 0] }
    ]
  },
  {
    id: 'led_blue',
    name: 'Blue LED (5mm)',
    category: 'diodes',
    shortDesc: 'Vf ≈ 3.1V · Max 20mA · 465nm',
    colorHex: '#2997ff',
    vf: 3.1,
    maxMa: 25,
    size: [0.6, 1.1, 0.6],
    specs: { Wavelength: '465 nm (Blue)', ForwardVoltage: '3.1 V', MaxCurrent: '20 mA' },
    defaultProps: { label: 'LED3', vf: 3.1, color: '#2997ff' },
    pcbFootprint: { w: 6, h: 6, shape: 'led' },
    pins: [
      { id: 'A', name: 'Anode (+)', type: 'passive', pos: [-0.127, 0.08, 0] },
      { id: 'K', name: 'Cathode (−)', type: 'passive', pos: [0.127, 0.08, 0] }
    ]
  },
  {
    id: 'led_rgb',
    name: 'RGB LED (Common Cathode)',
    category: 'diodes',
    shortDesc: 'Tri-color 5mm diffused LED',
    size: [0.7, 1.15, 0.7],
    specs: { Config: 'Common Cathode', Vf: 'R:2.0V G:3.0V B:3.1V', MaxCurrent: '20 mA / ch' },
    defaultProps: { label: 'RGB1' },
    pcbFootprint: { w: 7, h: 7, shape: 'led' },
    pins: [
      { id: 'R', name: 'Red (R)', type: 'passive', pos: [-0.381, 0.08, 0] },
      { id: 'K', name: 'Common (−)', type: 'passive', pos: [-0.127, 0.08, 0] },
      { id: 'G', name: 'Green (G)', type: 'passive', pos: [0.127, 0.08, 0] },
      { id: 'B', name: 'Blue (B)', type: 'passive', pos: [0.381, 0.08, 0] }
    ]
  },
  {
    id: 'diode_1n4007',
    name: '1N4007 Rectifier',
    category: 'diodes',
    shortDesc: '1000V · 1A · Vf ≈ 0.7V',
    vf: 0.7,
    size: [1.0, 0.4, 0.4],
    specs: { Type: 'Silicon Rectifier', ReverseVoltage: '1000 V', ForwardCurrent: '1 A', Vf: '0.7 V' },
    defaultProps: { label: 'D1', vf: 0.7 },
    pcbFootprint: { w: 10, h: 4, shape: 'axial' },
    pins: [
      { id: 'A', name: 'Anode', type: 'passive', pos: [-0.508, 0.14, 0] },
      { id: 'K', name: 'Cathode (Band)', type: 'passive', pos: [0.508, 0.14, 0] }
    ]
  },
  {
    id: 'diode_1n4148',
    name: '1N4148 Signal Diode',
    category: 'diodes',
    shortDesc: 'Fast switching glass diode · 0.65V',
    vf: 0.65,
    size: [0.85, 0.35, 0.35],
    specs: { Type: 'Fast Switching', ReverseVoltage: '100 V', Speed: '4 ns', Vf: '0.65 V' },
    defaultProps: { label: 'D2', vf: 0.65 },
    pcbFootprint: { w: 8.5, h: 3.5, shape: 'axial' },
    pins: [
      { id: 'A', name: 'Anode', type: 'passive', pos: [-0.381, 0.12, 0] },
      { id: 'K', name: 'Cathode (Band)', type: 'passive', pos: [0.381, 0.12, 0] }
    ]
  },
  {
    id: 'diode_zener',
    name: 'Zener Diode (5.1V)',
    category: 'diodes',
    shortDesc: 'Voltage regulator / clamp diode',
    vf: 0.7,
    vz: 5.1,
    size: [0.85, 0.35, 0.35],
    specs: { Type: 'Zener', Vz: '5.1 V', Power: '500 mW', Vf: '0.7 V' },
    defaultProps: { label: 'ZD1', vf: 0.7, vz: 5.1 },
    pcbFootprint: { w: 8.5, h: 3.5, shape: 'axial' },
    pins: [
      { id: 'A', name: 'Anode', type: 'passive', pos: [-0.381, 0.12, 0] },
      { id: 'K', name: 'Cathode (Band)', type: 'passive', pos: [0.381, 0.12, 0] }
    ]
  },
  {
    id: 'diode_schottky',
    name: 'Schottky Diode (1N5819)',
    category: 'diodes',
    shortDesc: 'Low drop · Vf ≈ 0.3V · Fast',
    vf: 0.32,
    size: [0.95, 0.4, 0.4],
    specs: { Type: 'Schottky Barrier', ReverseVoltage: '40 V', ForwardCurrent: '1 A', Vf: '0.32 V' },
    defaultProps: { label: 'SD1', vf: 0.32 },
    pcbFootprint: { w: 9.5, h: 4, shape: 'axial' },
    pins: [
      { id: 'A', name: 'Anode', type: 'passive', pos: [-0.508, 0.14, 0] },
      { id: 'K', name: 'Cathode (Band)', type: 'passive', pos: [0.508, 0.14, 0] }
    ]
  },
  {
    id: 'photodiode',
    name: 'Photodiode',
    category: 'diodes',
    shortDesc: 'Light-sensitive reverse current diode',
    vf: 0.7,
    size: [0.6, 0.9, 0.6],
    specs: { SpectralPeak: '940 nm', DarkCurrent: '2 nA', Package: '5mm Clear' },
    defaultProps: { label: 'PD1', lux: 400 },
    pcbFootprint: { w: 6, h: 6, shape: 'led' },
    pins: [
      { id: 'A', name: 'Anode', type: 'passive', pos: [-0.127, 0.08, 0] },
      { id: 'K', name: 'Cathode', type: 'passive', pos: [0.127, 0.08, 0] }
    ]
  },

  // ===================== PASSIVE & ACTIVE =====================
  {
    id: 'resistor',
    name: 'Resistor (1/4W)',
    category: 'passive',
    shortDesc: 'Axial carbon film w/ live color bands',
    size: [1.1, 0.38, 0.38],
    specs: { Power: '0.25 W', Tolerance: '±5% (Gold)', Package: 'Axial Through-Hole' },
    defaultProps: { label: 'R1', resistance: 220 },
    pcbFootprint: { w: 11, h: 4, shape: 'axial' },
    pins: [
      { id: '1', name: 'Lead 1', type: 'passive', pos: [-0.508, 0.14, 0] },
      { id: '2', name: 'Lead 2', type: 'passive', pos: [0.508, 0.14, 0] }
    ]
  },
  {
    id: 'capacitor',
    name: 'Film Capacitor',
    category: 'passive',
    shortDesc: 'Non-polarized capacitor (real RC sim)',
    size: [0.7, 0.75, 0.4],
    specs: { Rating: '63 V', Dielectric: 'Polyester Film', Behavior: 'RC Charge / Discharge' },
    defaultProps: { label: 'C1', capacitanceUf: 10 },
    pcbFootprint: { w: 7, h: 4, shape: 'box' },
    pins: [
      { id: '1', name: 'Lead 1', type: 'passive', pos: [-0.254, 0.08, 0] },
      { id: '2', name: 'Lead 2', type: 'passive', pos: [0.254, 0.08, 0] }
    ]
  },
  {
    id: 'capacitor_ceramic',
    name: 'Ceramic Capacitor',
    category: 'passive',
    shortDesc: 'Decoupling disc capacitor (100nF default)',
    size: [0.55, 0.65, 0.28],
    specs: { Rating: '50 V', Dielectric: 'X7R Ceramic', Default: '100 nF (0.1 µF)' },
    defaultProps: { label: 'C2', capacitanceUf: 0.1 },
    pcbFootprint: { w: 5.5, h: 3, shape: 'box' },
    pins: [
      { id: '1', name: 'Lead 1', type: 'passive', pos: [-0.127, 0.08, 0] },
      { id: '2', name: 'Lead 2', type: 'passive', pos: [0.127, 0.08, 0] }
    ]
  },
  {
    id: 'capacitor_electrolytic',
    name: 'Electrolytic Capacitor',
    category: 'passive',
    shortDesc: 'Polarized bulk cap (470µF default)',
    size: [0.85, 1.35, 0.85],
    specs: { Rating: '25 V', Polarized: 'Yes (Stripe = −)', Default: '470 µF' },
    defaultProps: { label: 'C3', capacitanceUf: 470 },
    pcbFootprint: { w: 8.5, h: 8.5, shape: 'circle' },
    pins: [
      { id: 'POS', name: 'Positive (+)', type: 'passive', pos: [-0.127, 0.08, 0] },
      { id: 'NEG', name: 'Negative (−)', type: 'passive', pos: [0.127, 0.08, 0] }
    ]
  },
  {
    id: 'potentiometer',
    name: 'Potentiometer (10kΩ)',
    category: 'passive',
    shortDesc: 'Rotary variable voltage divider',
    size: [1.5, 1.4, 1.5],
    specs: { Resistance: '10 kΩ Linear', Rotation: '270°', Pins: 'VCC, Wiper, GND' },
    defaultProps: { label: 'RV1', resistance: 10000, value: 0.5 },
    pcbFootprint: { w: 15, h: 15, shape: 'box' },
    pins: [
      { id: '1', name: 'Terminal 1', type: 'passive', pos: [-0.254, 0.1, 0.72] },
      { id: 'W', name: 'Wiper (Out)', type: 'analog', pos: [0, 0.1, 0.72] },
      { id: '2', name: 'Terminal 2', type: 'passive', pos: [0.254, 0.1, 0.72] }
    ]
  },
  {
    id: 'inductor',
    name: 'Inductor (100µH)',
    category: 'passive',
    shortDesc: 'Toroidal/bobbin coil energy store',
    size: [1.0, 0.65, 0.65],
    specs: { Inductance: '100 µH', DCR: '0.4 Ω', MaxCurrent: '1.2 A' },
    defaultProps: { label: 'L1', inductanceUh: 100 },
    pcbFootprint: { w: 10, h: 6.5, shape: 'axial' },
    pins: [
      { id: '1', name: 'Lead 1', type: 'passive', pos: [-0.508, 0.14, 0] },
      { id: '2', name: 'Lead 2', type: 'passive', pos: [0.508, 0.14, 0] }
    ]
  },
  {
    id: 'transistor_npn',
    name: 'NPN Transistor (2N2222)',
    category: 'passive',
    shortDesc: 'TO-92 general purpose BJT switch/amp',
    size: [0.65, 0.85, 0.5],
    specs: { Type: 'NPN BJT', IcMax: '800 mA', Gain_hFE: '100–300', Pinout: 'E-B-C' },
    defaultProps: { label: 'Q1', gain: 150 },
    pcbFootprint: { w: 6.5, h: 5, shape: 'to92' },
    pins: [
      { id: 'E', name: 'Emitter (E)', type: 'passive', pos: [-0.254, 0.08, 0] },
      { id: 'B', name: 'Base (B)', type: 'passive', pos: [0, 0.08, 0] },
      { id: 'C', name: 'Collector (C)', type: 'passive', pos: [0.254, 0.08, 0] }
    ]
  },
  {
    id: 'mosfet_n',
    name: 'N-MOSFET (IRLZ44N)',
    category: 'passive',
    shortDesc: 'TO-220 logic-level power MOSFET',
    size: [1.0, 1.55, 0.5],
    specs: { Type: 'N-Channel Logic MOSFET', Vds: '55 V', IdMax: '47 A', RdsOn: '22 mΩ' },
    defaultProps: { label: 'Q2', vth: 1.8 },
    pcbFootprint: { w: 10, h: 5, shape: 'to220' },
    pins: [
      { id: 'G', name: 'Gate (G)', type: 'passive', pos: [-0.254, 0.08, 0] },
      { id: 'D', name: 'Drain (D)', type: 'passive', pos: [0, 0.08, 0] },
      { id: 'S', name: 'Source (S)', type: 'passive', pos: [0.254, 0.08, 0] }
    ]
  },

  // ===================== INPUTS & SENSORS =====================
  {
    id: 'push_button',
    name: 'Push Button',
    category: 'inputs',
    shortDesc: 'Momentary tactile switch (click in 3D!)',
    interactive: true,
    size: [0.75, 0.6, 0.75],
    specs: { Type: 'SPST Momentary NO', Rating: '12V / 50mA', Pitch: '6×6 mm Tactile' },
    defaultProps: { label: 'SW1', pressed: false },
    pcbFootprint: { w: 7.5, h: 7.5, shape: 'box' },
    pins: [
      { id: '1A', name: 'Pin 1A', type: 'passive', pos: [-0.32, 0.08, -0.254] },
      { id: '1B', name: 'Pin 1B', type: 'passive', pos: [0.32, 0.08, -0.254] },
      { id: '2A', name: 'Pin 2A', type: 'passive', pos: [-0.32, 0.08, 0.254] },
      { id: '2B', name: 'Pin 2B', type: 'passive', pos: [0.32, 0.08, 0.254] }
    ]
  },
  {
    id: 'slide_switch',
    name: 'Slide Switch (SPDT)',
    category: 'inputs',
    shortDesc: '2-position toggle switch (click in 3D!)',
    interactive: true,
    size: [1.1, 0.65, 0.55],
    specs: { Type: 'SPDT Latching', Positions: 'Left (A) / Right (B)' },
    defaultProps: { label: 'SW2', position: 'A' },
    pcbFootprint: { w: 11, h: 5.5, shape: 'box' },
    pins: [
      { id: 'A', name: 'Throw A', type: 'passive', pos: [-0.254, 0.08, 0] },
      { id: 'COM', name: 'Common', type: 'passive', pos: [0, 0.08, 0] },
      { id: 'B', name: 'Throw B', type: 'passive', pos: [0.254, 0.08, 0] }
    ]
  },
  {
    id: 'ldr',
    name: 'LDR Photoresistor',
    category: 'inputs',
    shortDesc: 'Light-dependent resistor (adjustable lux)',
    size: [0.65, 0.6, 0.65],
    specs: { DarkResistance: '1 MΩ', Light10Lux: '~10 kΩ', Bright1000Lux: '~400 Ω' },
    defaultProps: { label: 'LDR1', lux: 500 },
    pcbFootprint: { w: 6.5, h: 6.5, shape: 'circle' },
    pins: [
      { id: '1', name: 'Lead 1', type: 'passive', pos: [-0.15, 0.08, 0] },
      { id: '2', name: 'Lead 2', type: 'passive', pos: [0.15, 0.08, 0] }
    ]
  },
  {
    id: 'hcsr04',
    name: 'HC-SR04 Ultrasonic',
    category: 'inputs',
    shortDesc: 'Distance rangefinder (2–400 cm)',
    size: [4.5, 2.0, 1.5],
    specs: { Voltage: '5V DC', Range: '2 cm – 400 cm', Accuracy: '±3 mm', Interface: 'TRIG / ECHO' },
    defaultProps: { label: 'US1', distanceCm: 42 },
    pcbFootprint: { w: 45, h: 15, shape: 'box' },
    pins: [
      { id: 'VCC', name: 'VCC (5V)', type: 'power', pos: [-0.381, 0.15, 0.68] },
      { id: 'TRIG', name: 'TRIG', type: 'gpio', pos: [-0.127, 0.15, 0.68] },
      { id: 'ECHO', name: 'ECHO', type: 'gpio', pos: [0.127, 0.15, 0.68] },
      { id: 'GND', name: 'GND', type: 'gnd', pos: [0.381, 0.15, 0.68] }
    ]
  },
  {
    id: 'dht11',
    name: 'DHT11 Temp & Humidity',
    category: 'inputs',
    shortDesc: 'Digital climate sensor (°C & %RH)',
    size: [1.55, 2.1, 0.75],
    specs: { TempRange: '0–50 °C (±2°C)', Humidity: '20–90% RH', Voltage: '3.3–5V' },
    defaultProps: { label: 'DHT1', temperature: 24.5, humidity: 48 },
    pcbFootprint: { w: 15.5, h: 7.5, shape: 'box' },
    pins: [
      { id: 'VCC', name: 'VCC', type: 'power', pos: [-0.254, 0.1, 0.2] },
      { id: 'DATA', name: 'DATA', type: 'gpio', pos: [0, 0.1, 0.2] },
      { id: 'GND', name: 'GND', type: 'gnd', pos: [0.254, 0.1, 0.2] }
    ]
  },
  {
    id: 'ir_sensor',
    name: 'IR Obstacle Sensor',
    category: 'inputs',
    shortDesc: 'Active-LOW infrared proximity module',
    size: [3.2, 1.0, 1.4],
    specs: { Range: '2–30 cm', Output: 'Digital (LOW on detect)', Voltage: '3.3–5V' },
    defaultProps: { label: 'IR1', detected: false },
    pcbFootprint: { w: 32, h: 14, shape: 'box' },
    pins: [
      { id: 'VCC', name: 'VCC', type: 'power', pos: [-1.45, 0.2, -0.254] },
      { id: 'GND', name: 'GND', type: 'gnd', pos: [-1.45, 0.2, 0] },
      { id: 'OUT', name: 'OUT', type: 'gpio', pos: [-1.45, 0.2, 0.254] }
    ]
  },
  {
    id: 'rotary_encoder',
    name: 'Rotary Encoder (KY-040)',
    category: 'inputs',
    shortDesc: 'Incremental quadrature knob + push SW',
    size: [1.9, 1.8, 2.6],
    specs: { PulsesPerRev: '20 detents', Switch: 'Push Shaft SW', Voltage: '5V' },
    defaultProps: { label: 'ENC1', angle: 0, pressed: false },
    pcbFootprint: { w: 19, h: 26, shape: 'box' },
    pins: [
      { id: 'CLK', name: 'CLK (A)', type: 'gpio', pos: [-0.508, 0.2, 1.15] },
      { id: 'DT', name: 'DT (B)', type: 'gpio', pos: [-0.254, 0.2, 1.15] },
      { id: 'SW', name: 'SW', type: 'gpio', pos: [0, 0.2, 1.15] },
      { id: 'VCC', name: 'VCC (+)', type: 'power', pos: [0.254, 0.2, 1.15] },
      { id: 'GND', name: 'GND', type: 'gnd', pos: [0.508, 0.2, 1.15] }
    ]
  },

  // ===================== OUTPUTS & DISPLAYS =====================
  {
    id: 'buzzer_active',
    name: 'Active Buzzer',
    category: 'outputs',
    shortDesc: 'Fixed 2.4 kHz tone when powered',
    size: [1.2, 0.95, 1.2],
    specs: { Type: 'Piezo Active', Tone: '2400 Hz internal', Voltage: '3.3–5V' },
    defaultProps: { label: 'BZ1' },
    pcbFootprint: { w: 12, h: 12, shape: 'circle' },
    pins: [
      { id: 'POS', name: 'Positive (+)', type: 'passive', pos: [-0.254, 0.08, 0] },
      { id: 'NEG', name: 'Negative (−)', type: 'passive', pos: [0.254, 0.08, 0] }
    ]
  },
  {
    id: 'buzzer_passive',
    name: 'Passive Buzzer',
    category: 'outputs',
    shortDesc: 'Variable frequency via tone() PWM',
    size: [1.2, 0.85, 1.2],
    specs: { Type: 'Electromagnetic Passive', Range: '100–8000 Hz', Drive: 'Arduino tone()' },
    defaultProps: { label: 'BZ2' },
    pcbFootprint: { w: 12, h: 12, shape: 'circle' },
    pins: [
      { id: 'SIG', name: 'Signal (+)', type: 'passive', pos: [-0.254, 0.08, 0] },
      { id: 'GND', name: 'GND (−)', type: 'passive', pos: [0.254, 0.08, 0] }
    ]
  },
  {
    id: 'dc_motor',
    name: 'DC Motor',
    category: 'outputs',
    shortDesc: 'Brushed hobby motor (spinning shaft)',
    size: [2.6, 1.9, 2.0],
    specs: { Voltage: '3–9V DC', Speed: 'Up to 9000 RPM (scaled)', Load: '15 Ω equiv' },
    defaultProps: { label: 'M1' },
    pcbFootprint: { w: 26, h: 20, shape: 'box' },
    pins: [
      { id: 'POS', name: 'Terminal +', type: 'passive', pos: [-1.35, 0.65, -0.35] },
      { id: 'NEG', name: 'Terminal −', type: 'passive', pos: [-1.35, 0.65, 0.35] }
    ]
  },
  {
    id: 'servo_sg90',
    name: 'SG90 Servo Motor',
    category: 'outputs',
    shortDesc: 'Micro 9g positional servo (0–180°)',
    size: [2.3, 2.9, 1.25],
    specs: { Voltage: '5V DC', Torque: '1.8 kg·cm', Range: '0° – 180° (PWM)' },
    defaultProps: { label: 'SV1', angle: 90 },
    pcbFootprint: { w: 23, h: 12.5, shape: 'box' },
    pins: [
      { id: 'GND', name: 'GND (Brown)', type: 'gnd', pos: [-0.254, 0.25, 0.72] },
      { id: 'VCC', name: 'VCC (Red)', type: 'power', pos: [0, 0.25, 0.72] },
      { id: 'SIG', name: 'SIG (Orange)', type: 'gpio', pos: [0.254, 0.25, 0.72] }
    ]
  },
  {
    id: 'oled_096',
    name: '0.96" OLED (SSD1306)',
    category: 'outputs',
    shortDesc: '128×64 I²C live pixel display',
    size: [2.75, 0.45, 2.75],
    specs: { Resolution: '128 × 64 px', Interface: 'I²C (0x3C)', Voltage: '3.3–5V' },
    defaultProps: { label: 'OLED1', textLines: ['QUARTZ LAB', 'READY'] },
    pcbFootprint: { w: 27.5, h: 27.5, shape: 'box' },
    pins: [
      { id: 'GND', name: 'GND', type: 'gnd', pos: [-0.381, 0.22, -1.2] },
      { id: 'VCC', name: 'VCC', type: 'power', pos: [-0.127, 0.22, -1.2] },
      { id: 'SCL', name: 'SCL', type: 'gpio', pos: [0.127, 0.22, -1.2] },
      { id: 'SDA', name: 'SDA', type: 'gpio', pos: [0.381, 0.22, -1.2] }
    ]
  },
  {
    id: 'lcd_16x2',
    name: 'LCD 16×2 Display',
    category: 'outputs',
    shortDesc: 'Backlit alphanumeric live screen',
    size: [8.0, 1.15, 3.6],
    specs: { Format: '16 chars × 2 lines', Controller: 'HD44780', Backlight: 'Quartz Cyan/Green' },
    defaultProps: { label: 'LCD1', lines: ['QUARTZ LAB v1.0', 'READY...'] },
    pcbFootprint: { w: 80, h: 36, shape: 'box' },
    pins: [
      ...headerRow(['GND', 'VCC', 'V0', 'RS', 'RW', 'EN', 'D4', 'D5', 'D6', 'D7', 'BLA', 'BLK'], -2.9, -1.55, 0.35, PITCH)
    ].map(p => {
      if (['GND', 'BLK'].includes(p.id)) return { ...p, type: 'gnd' };
      if (['VCC', 'BLA'].includes(p.id)) return { ...p, type: 'power' };
      return p;
    })
  }
];

export const CATALOG_BY_ID = Object.fromEntries(COMPONENT_CATALOG.map(c => [c.id, c]));

export const WIRE_COLORS = [
  { name: 'Quartz Teal', hex: '#2dd4bf' },
  { name: 'Red (+5V)', hex: '#ef4444' },
  { name: 'Black (GND)', hex: '#1e293b' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Sky Blue', hex: '#38bdf8' },
  { name: 'Emerald', hex: '#22c55e' },
  { name: 'Violet', hex: '#a78bfa' },
  { name: 'White', hex: '#e2e8f0' }
];

// Resistor 4-band color helper
const BAND_COLORS = ['#1a1a1a', '#7c3f1c', '#dc2626', '#f97316', '#eab308', '#16a34a', '#2563eb', '#9333ea', '#64748b', '#f8fafc'];
export function getResistorBands(ohms) {
  const val = Math.max(1, Number(ohms) || 220);
  const exp = Math.floor(Math.log10(val)) - 1;
  const sig = Math.round(val / Math.pow(10, Math.max(0, exp)));
  const d1 = Math.floor(sig / 10) % 10;
  const d2 = sig % 10;
  const mul = Math.max(0, Math.min(9, exp));
  return [
    BAND_COLORS[d1] || '#dc2626',
    BAND_COLORS[d2] || '#dc2626',
    BAND_COLORS[mul] || '#7c3f1c',
    '#d4af37' // ±5% gold
  ];
}

export function formatResistance(ohms) {
  const r = Number(ohms) || 0;
  if (r >= 1e6) return `${(r / 1e6).toFixed(r % 1e6 === 0 ? 0 : 2)} MΩ`;
  if (r >= 1e3) return `${(r / 1e3).toFixed(r % 1e3 === 0 ? 0 : 2)} kΩ`;
  return `${r} Ω`;
}

export function formatCapacitance(uf) {
  const c = Number(uf) || 0;
  if (c >= 1) return `${c} µF`;
  if (c >= 0.001) return `${+(c * 1000).toFixed(2)} nF`;
  return `${+(c * 1e6).toFixed(1)} pF`;
}

# QUARTZ LAB

**Advanced Virtual Engineering Laboratory** — *Explore. Engineer. Experiment.*

A private, single-user, browser-based 3D electronics simulation and engineering laboratory built with **Three.js**, **Vite**, **WebXR**, and a real-time **Modified Nodal Analysis (MNA)** JavaScript simulation engine.

## Features

- **3D Electronics Workbench (Three.js):** Interactive 360° camera orbit, zoom, pan, ESD grid mat, soft shadows, drag-and-drop placement, snap-to-grid, rotation, deletion, and curved 3D jumper wires.
- **35+ Electronic Components:**
  - *Microcontrollers:* Arduino Uno R3, Arduino Nano, ESP32 DevKit V1, ESP8266 NodeMCU, Raspberry Pi Pico, ATtiny85
  - *Diodes & LEDs:* 1N4007, 1N4148, Zener (5.1V), Schottky (1N5819), Red/Green/Blue LEDs, RGB LED, Photodiode
  - *Passive & Active:* Resistor (live 4-band color code), Film/Ceramic/Electrolytic Capacitors, Potentiometer, Inductor, NPN 2N2222, N-MOSFET IRLZ44N
  - *Sensors & Inputs:* Push Button, Slide Switch, LDR, HC-SR04 Ultrasonic, DHT11, IR Obstacle Sensor, Rotary Encoder
  - *Outputs & Displays:* Active/Passive Buzzer (Web Audio), DC Motor, SG90 Servo Motor, 0.96" OLED (SSD1306), LCD 16×2
  - *Boards:* Full & Mini Breadboards (real row & power-rail connectivity), Arduino Shield PCB, Custom PCB, Perfboard
- **Real Circuit Simulation Engine (`src/engine/circuitSim.js`):** Union-Find netlist builder + MNA DC/transient solver supporting forward/reverse diode behavior, Zener breakdown, RC capacitor charging/discharging, inductor dynamics, BJT/MOSFET switching, and live overcurrent warnings.
- **Arduino-Style C/C++ Editor & Cooperative Runtime:** Syntax highlighting, validation, live Serial Monitor, digital/analog GPIO, `tone()`, `pulseIn()`, `Servo`, `LiquidCrystal`, and `SSD1306` display integration.
- **Virtual PCB Designer (`src/engine/pcbDesigner.js`):** Custom dimensions, solder mask colors, Top (`F.Cu`) & Bottom (`B.Cu`) copper layer views, footprint placement/rotation, trace & via routing, and 3D PCB bench preview.
- **VR & Mobile VR Box Support (`src/engine/vrSystem.js`):** WebXR headset detection + stereoscopic split-screen Mobile VR Box fallback (IPD, lens separation, FOV, gyro head tracking, vignette), virtual 3D hands, dual on-screen joysticks (`MOVE` / `LOOK`), and VR action bar.
- **Private Single-User Storage:** All projects and settings stay locally in `localStorage` with Undo/Redo, duplication, deletion, and `.quartz.json` backup export/import. No accounts, sign-ups, or cloud databases.

## Starter Projects Included

1. **Arduino LED Blink & Rail Demo**
2. **Potentiometer, Button & SG90 Servo**
3. **OLED Ultrasonic Rangefinder**
4. **RC Capacitor Charge & Diode Bench**

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173/`), or open the `Network` URL from your smartphone on the same Wi-Fi to try Mobile VR Box mode and virtual joysticks.

### Production Build

```bash
npm run build
npm run preview
```

## Notes

- The Arduino runtime transpiles and executes Arduino-style C/C++ cooperatively in JavaScript rather than emulating raw AVR/ESP32 machine code.
- Smartphone VR Boxes track head rotation via phone sensors (not optical hand tracking), so virtual hand interaction uses on-screen joysticks, touch input, and action buttons when WebXR hand tracking is unavailable.

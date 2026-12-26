# Bill of Materials — Turret MK-I

**Camera-Guided Nerf Turret · Inert Engineering Display Model**

> **Inert prop only — no firing mechanism · no projectiles · no laser emission.**
> Every blaster option in this BOM is a static, non-operational display prop. Do **not** install or enable firing mechanisms, propulsion parts, ammunition/projectiles, functional laser emitters or aiming lasers. Build and operate the physical prop only within local law and range-safety rules, and isolate power before service.

This BOM mirrors the options modelled in the application (`src/config/hardware.ts`) and the summary sheet in `public/turret-blueprint.svg` (DWG GA-01, Rev A). It lists the recommended configuration and the supported alternatives for each category. Quantities are for one complete turret display.

---

## 1. Hardware selection matrix

| Category | Recommended | Supported alternatives / reference | Live in 3D? |
| --- | --- | --- | --- |
| Camera | 1080p USB zoom camera | 1080p ordinary webcam | Yes |
| Computer | Laptop (Python host) | Raspberry Pi 5 (8 GB); NVIDIA Jetson Orin Nano (8 GB) | Yes |
| Controller | ESP32 DevKitC (ESP32-WROOM-32) | Arduino Nano (ATmega328P) | Yes |
| Servo interface | Dedicated half-duplex TTL bus adapter | Bus servo adapter with built-in ESP32 (replaces separate controller) | Yes |
| Servos | 2× Feetech STS3215 bus servos | 2× high-torque 12 V bus servos (~60 kg·cm class) | Yes |
| Frame | 2 mm aluminium pan-tilt frame + bearings | 3D-printed PETG frame; 12 mm birch plywood frame | Yes |
| Power | Regulated servo PSU, 10 A | 3S LiPo 5200 mAh + 8 A DC-DC regulator | Yes |
| Blaster prop (inert) | Stock motorised flywheel blaster shape | Stock spring-powered blaster shape; photo-style black spring pistol prop (reference) | Yes |
| Mounting base | Steel tripod + pedestal, Ø800 footprint | Fixed 3-leg base (no 3D alternative option) | Fixed |
| Safety equipment | Inline cutoff + fuse, e-stop, safety goggles | — | Fixed |
| Wiring / hardware | USB, power/servo wiring, connectors, fasteners | — | Fixed |

Default configuration: **zoom camera · laptop · ESP32 · dedicated bus adapter · STS3215 ×2 · metal frame · regulated PSU · inert photo-style pistol prop**.

---

## 2. Configurable assemblies

### 2.1 Camera ×1

| Option | Tier | Key specifications |
| --- | --- | --- |
| **1080p Zoom Camera (narrow-angle)** | Recommended | 1920×1080 @ 30 fps; 1/2.8″ CMOS low-light sensor; 5–50 mm varifocal manual lens with locking set-screws; ~10° narrow FOV at tele; USB 3.0 UVC; ¼″-20 mount; machined aluminium housing with IR-cut filter. Simulation FOV preset: 50°. |
| **Ordinary 1080p Webcam** | Alternative | 1920×1080 @ 30 fps; fixed-focus ~78° diagonal FOV; USB 2.0 UVC with integrated cable; auto exposure / auto white balance; ABS clip-on body; unused built-in microphone. Simulation FOV preset: 78° (wider FOV, slightly lower simulated confidence). |

- Mounted on the tilt cradle camera mast, boresighted along the prop axis.
- Purpose: supply the OpenCV/YOLO image stream; no laser or IR emitter is fitted.

### 2.2 Host computer ×1

| Option | Tier | Key specifications |
| --- | --- | --- |
| **Laptop (Python vision host)** | Recommended | x86-64 quad-core+ CPU, 16 GB RAM; optional CUDA GPU; Python 3.12, OpenCV 4.10, Ultralytics YOLO, pyserial; integrated display mirrors annotated feed; USB-A/USB-C host link; mains or internal battery. |
| **Raspberry Pi 5 (8 GB)** | Alternative | Broadcom BCM2712, 4× Cortex-A76 @ 2.4 GHz; 8 GB LPDDR4X-4267; 2× USB 3.0, 2× USB 2.0, Gigabit Ethernet, 40-pin GPIO; dual 4Kp60 micro-HDMI for 7″ preview; 5 V/5 A USB-C supply; 64-bit OS, OpenCV + NCNN/ONNX YOLO; active cooler. |
| **NVIDIA Jetson Orin Nano (8 GB)** | Alternative | 6-core Arm Cortex-A78AE @ 1.5 GHz; 1024-core Ampere GPU, 40 TOPS sparse INT8; 8 GB LPDDR5; JetPack 6 + TensorRT YOLO + CUDA; USB 3.2 / CSI-2 / Gigabit Ethernet / NVMe; DisplayPort preview; 19 V DC, 15–25 W. |

- Sits on the operator desk on the side console, outside the pan/tilt slew envelope.
- Runs camera capture, OpenCV preprocessing, YOLO or HSV colour tracking, target selection, dual PID pan/tilt control and USB serial telemetry.

### 2.3 Controller ×1 (or integrated on adapter)

| Option | Tier | Key specifications |
| --- | --- | --- |
| **ESP32 DevKitC (ESP32-WROOM-32)** | Recommended | Dual-core Xtensa LX6 @ 240 MHz; 520 KB SRAM, 4 MB flash; Wi-Fi/BLE (unused); UART0 over micro-USB for PC link, UART2 to servo bus; 3.3 V I/O, 5 V USB supply; 115 200 baud serial parser, 50 Hz control loop, soft limits, 250 ms watchdog, 1 Mbps bus servo packets. |
| **Arduino Nano (ATmega328P)** | Alternative | 8-bit AVR @ 16 MHz; 32 KB flash, 2 KB SRAM, 1 KB EEPROM; mini-USB hardware UART at 115 200 baud; SoftwareSerial or timer-driven half-duplex bus output; 5 V logic with level shifting to 3.3 V bus; same setpoint protocol and 50 Hz loop. |

> **Integration note:** selecting the **Bus Servo Adapter with Built-in ESP32** removes the separate controller board and performs both roles on the integrated adapter PCB.

### 2.4 Servo interface ×1

| Option | Tier | Key specifications |
| --- | --- | --- |
| **Dedicated Bus Servo Adapter** | Recommended | Transparent USB/UART ↔ half-duplex TTL bus adapter; host side USB-C / 3.3 V UART up to 1 Mbps; 2× 3-pin daisy-chain servo bus ports (5–8.4 V tolerant); 6–12.6 V DC screw terminal input with 470 µF bulk capacitor; half-duplex direction control + logic level shifting; PWR (green) and BUS (amber) LEDs; 4× M3 standoffs on controller tray. |
| **Bus Servo Adapter with Built-in ESP32** | Alternative | Integrates ESP32-WROOM-32, USB-C CH343/UART bridge, half-duplex bus transceiver and servo power input on one PCB; 115 200 baud host setpoints; 2× 3-pin 1 Mbps bus ports, 6–12.6 V; onboard 5 A fuse, TVS and bulk capacitor; PWR/BUS/LINK LEDs; same firmware protocol and 50 Hz loop. |

- Converts host serial setpoints into half-duplex bus-servo packets and distributes the servo rail.
- Mounted on the controller tray at the front of the pedestal.

### 2.5 Pan and tilt servos ×2

| Option | Tier | Key specifications |
| --- | --- | --- |
| **Feetech STS3215 Bus Servos (×2)** | Recommended | 2 units: **pan ID 1**, **tilt ID 2**; 19.5 kg·cm stall @ 7.4 V (5 kg·cm rated); 0.192 s/60° @ 7.4 V, 52 RPM no-load; 12-bit magnetic encoder, 4096 counts/rev (0.088°/step), 360° + multi-turn; metal copper gears, 1/345 ratio, ball bearings; half-duplex TTL 1 Mbps; 6–7.4 V, 2.5 A stall; 3-pin 5264 connector; 45.2 × 24.7 × 35 mm, 55 g PA+GF case; position/speed/load/voltage/current/temperature feedback. |
| **High-Torque Bus Servos (×2)** | Alternative | 2 units: pan ID 1, tilt ID 2; ~60 kg·cm class stall @ 12 V; ~0.16 s/60°; 12-bit magnetic encoder, 4096 counts/rev; steel gears + ball bearings, 1/345-class ratio; half-duplex TTL/RS-485 up to 1 Mbps, daisy-chain; 12 V nominal, ~5 A stall, 3-pin connector; ≈60 × 40 × 38 mm finned aluminium housing. |

- The pan servo drives the turntable inside the pedestal; the tilt servo drives the trunnion through the right yoke arm.
- Both use the same 3-wire daisy-chain bus (adapter → pan ID 1 → tilt ID 2).

### 2.6 Mechanical frame / yoke ×1

| Option | Tier | Key specifications |
| --- | --- | --- |
| **Metal Pan-Tilt Frame with Bearings** | Recommended | 6061-T6 aluminium plates + steel fasteners; 2 mm boxed U-yoke, 290 mm span, olive anodized; 6810-2RS thin-section pan bearing + turntable; 2× 608ZZ sealed ball bearings in tilt blocks; 4 mm machined aluminium cradle with quick-release clamp; M4 socket screws, nyloc nuts, thread-locker; olive/black anodized finish with laser-etched labels. |
| **3D-Printed Frame (PETG)** | Alternative | PETG FDM, 0.2 mm layers, 4 walls, 40% gyroid infill; printed yoke arms, crossbar, cradle plates, bearing caps, motor mounts; ribbed gussets, 608ZZ steel bearings, brass heat-set inserts; M3/M4 stainless screws; ≈40% lighter than metal frame; keep below 60 °C — not for sustained heavy loads. |
| **Plywood Frame (12 mm birch)** | Alternative | 12 mm Baltic birch plywood, oiled/varnished; layered yoke side plates, cradle floor, trunnion cheeks; steel L-brackets, 608ZZ bearing blocks, M4 bolts + nyloc nuts; bolted/glued dado joints; steel lazy-susan/6810 pan bearing flange; matte clear varnish. |

- All three share the 290 mm yoke span and 340 mm cradle envelope so the hardware, servos, camera and prop clamp remain interchangeable.
- Tilt cradle and quick-release clamp are part of the frame assembly (340 mm nominal cradle length, 250 mm nominal photo-pistol payload).
- Frame design is a display study — verify loads, tolerance and fasteners before any physical build.

### 2.7 Power supply ×1

| Option | Tier | Key specifications |
| --- | --- | --- |
| **Regulated Servo Power Supply** | Recommended | 100–240 V AC, 50/60 Hz input; regulated output auto-matched to **7.4 V for STS3215** or **12 V for high-torque servos**; 10 A continuous / 12 A peak; ±1% regulation, <50 mV ripple, CV/CC; OCP, OVP, OTP, short-circuit protection, cooling fan; live voltage/current display + trim pot; screw terminals/binding posts. |
| **Battery with Voltage Regulator** | Alternative | 3S LiPo 11.1 V 5200 mAh 25C (57.7 Wh); 8 A DC-DC buck-boost regulator set to 7.4 V or 12 V servo rail; XT60 + JST-XH balance plug; 20 A blade fuse at pack; 470 µF output capacitor + ferrite bead; low-voltage buzzer/alarm and LED; ≈1.5–2 h typical estimated tracking runtime. |

- **Power path:** supply → inline cutoff switch + fuse → emergency stop → servo adapter power input. The host computer is powered separately (mains/battery).
- The controller/adapter logic supply (5 V USB / fused hub) is isolated from the high-current servo rail except at the common ground reference.

### 2.8 Inert blaster prop ×1

> **All three options are inert, non-operational display props.** No firing mechanism, no powered motors, no spring propulsion path, no ammunition/projectiles and no laser emission. Triggers are fixed/locked and prop geometry is never animated to fire.

| Option | Tier | Key specifications |
| --- | --- | --- |
| **Stock Motorised-style Blaster Prop (inert)** | Recommended | Flywheel-blaster silhouette; ≈560 mm long × 240 mm tall × 70 mm wide; ABS two-tone polymer shell (orange/white/grey); dual-flywheel cage represented statically, motors disconnected/unpowered; empty battery tray with contacts removed; locked trigger and empty magazine well; top-rail clamp + rear support post. |
| **Stock Spring-Powered Blaster Prop (inert)** | Alternative | Pump-action springer silhouette; ≈480 mm long × 200 mm tall × 62 mm wide; ABS teal/orange shell; static locked top slide/pump handle; decorative plunger-tube window with static spring, air path sealed; empty magazine and barrel, no darts; top-rail clamp on tilt cradle. |
| **Spring Pistol Prop — Reference Photo Style (inert)** | Reference photo | Black spring-action toy-pistol silhouette; ≈250 mm long × 150 mm tall × 34 mm wide; matte black polymer frame, checkered grip panels, grip medallion; metalized slide with serrations, sealed non-functional muzzle; moulded static trigger with no linkage; decorative under-barrel light/laser housing with non-emitting lenses (no LED/emitter/battery); empty look-alike magazine base plate, no projectiles; quick-release cradle clamp. Matches the supplied black spring pistol reference photo. |

- The mounted dispenser/prop is strictly cosmetic and balanced as a display payload; it is not wired to power, fire control or a laser driver.
- **Never** fit an operational blaster, projectile feed, compressed-gas/spring propulsion or emitting laser to this display turret.

---

## 3. Fixed components

These components ship in the default build and are not replaced by a hardware category switch, though their appearance can be hidden/shown with Assembly-tree eye toggles.

| # | Component | Qty | Specifications / role |
| --- | --- | --- | --- |
| F1 | **Mounting base & tripod** | 1 | Three-leg bolted steel tripod, Ø800 mm footprint across rubber levelling feet at 120° spacing (400 mm radius); Ø90 mm central steel pedestal, 425 mm to pan plane; 10 mm steel top plate with 4× M6 bolts; telescoping/square-tube legs with clamp collars; bolted side console backplate + shelf (shelf y ≈ 310 mm); black/olive powder coat, zinc fasteners. Matches olive tripod turret reference stance. |
| F2 | **Electronics enclosure** | 1 | Olive die-cast-aluminium-look sealed enclosure ≈130 × 170 × 110 mm; gasketed lid, 2 draw latches, 2 hinges, cooling ribs, mounting bracket, 2 cable glands, labels. Houses camera USB hub, servo power distribution and spare fuses. |
| F3 | **Side guard / shield panel** | 1 | Angular olive 3 mm ABS/polymer-look cosmetic panel bolted to yoke arms with 4× M4 screws; clears blaster, camera and ±35° tilt sweep. **Cosmetic only — NOT ballistic protection.** |
| F4 | **Inline power cutoff switch + fuse** | 1 | Panel-mount DPST illuminated rocker (250 V AC / 10 A rated, used at 12 V DC) in series with a 5 A fast-blow glass cartridge fuse (5×20 mm) in a panel holder; mounted on console backplate at y ≈ 264 mm; first isolation device in the DC servo rail. |
| F5 | **Emergency stop button** | 1 | Ø40 mm red mushroom-head latching switch, twist-to-release, in 62 × 62 × 42 mm yellow ABS station; 1 NC latching contact breaking servo power; console panel at y ≈ 196 mm; marked EMERGENCY STOP. |
| F6 | **Safety goggles** | 1 | ANSI Z87.1 / EN 166 impact-rated clear polycarbonate indirect-vent goggles with adjustable elastic headband; stored on the console shelf within operator reach. Required when assembling or servicing the prop. |
| F7 | **USB cables** | 1 set | Shielded USB 3.0 camera cable (or USB 2.0 for webcam) to hub/host; USB-A/USB-C to micro-USB or USB-C controller link at 115 200 baud; black PVC, braided shield, strain reliefs, ferrite bead; routing with service loops at pan/tilt axes. |
| F8 | **Power wiring** | 1 set | 18 AWG red (+V) / black (GND) silicone-insulated 200 °C leads; path supply → cutoff switch → fuse → e-stop → adapter power input; ferrules, spade terminals, XT60 / DC barrel connectors; braided sleeving, cable ties, both-end labels. |
| F9 | **Servo bus wiring** | 1 set | 22 AWG three-conductor cable: red VCC, black GND, white TTL DATA; daisy chain adapter → pan servo ID 1 → tilt servo ID 2; 1 Mbps half-duplex TTL, 20 ms/50 Hz packets; 3-pin 5264/JST-style latching plugs; routed up pedestal conduit, pan-axis service loop and across right yoke with trunnion service loop. |
| F10 | **Connectors** | 1 lot | XT60 battery connector, DC barrel 5.5/2.1 mm, insulated 4.8 mm spade terminals, 3-pin 5264 servo bus plugs, JST-XH balance plug, DuPont jumpers, USB-C / micro-USB / USB-A, bootlace ferrules, ring terminals, WAGO lever nuts, cable glands, heat-shrink, zip ties, cable labels. |
| F11 | **Screws & fasteners** | 1 lot | Frame: M4 × 16 mm socket screws, washers, nyloc nuts. Electronics: M3 × 8 mm screws, brass 6 mm standoffs, M3 heat-set inserts. Base/tripod: M6 pedestal flange bolts, M8 × 30 mm anchor bolts. Servos: M3 mounting screws, 25T horn screws, 8 mm horn bolts. Extras: cable clips, zip ties, thread-locker, spare fasteners. |

---

## 4. Summary bill of materials (17-line drawing form)

The blueprint BOM (`DWG GA-01`) condenses the build into 17 lines; this matches the physical kit layout:

| # | Qty | Component / specification |
| --- | --- | --- |
| 01 | 1 | Camera — 1080p USB zoom (webcam alternative) |
| 02 | 1 | Host computer — laptop / Raspberry Pi 5 / Jetson |
| 03 | 1 | Controller — ESP32 DevKitC (Arduino Nano alternative) |
| 04 | 1 | Bus adapter — half-duplex TTL servo adapter, 1 Mbps (or integrated ESP32 adapter, which replaces line 03) |
| 05 | 1 | Pan servo — STS3215 serial bus, ID 1 (or high-torque bus servo) |
| 06 | 1 | Tilt servo — STS3215 serial bus, ID 2 (or high-torque bus servo) |
| 07 | 1 | U-yoke + trunnion — 2 mm Al (PETG / plywood alternative) |
| 08 | 1 | Tilt cradle + quick-release clamp — 340 mm |
| 09 | 1 | Mounting base — steel tripod, Ø800 footprint |
| 10 | 1 | Electronics enclosure — sealed die-cast, ≈130 × 170 × 110 mm |
| 11 | 1 | Inert prop — motorised / spring / photo-style pistol, fixed trigger, no firing |
| 12 | 1 | Power — regulated 7.4/12 V PSU or 3S LiPo + regulator |
| 13 | 1 | Cutoff + fuse — DPST rocker switch + 5 A glass fuse |
| 14 | 1 | E-stop — latching mushroom, NC contact |
| 15 | 1 | Safety goggles — ANSI Z87.1 / EN 166 |
| 16 | 1 lot | Fasteners — M3/M4 socket screws, inserts, washers, nyloc nuts, standoffs |
| 17 | 1 lot | Cabling & connectors — USB, silicone power wire, 3-wire servo bus, ferrules, XT60/JST-XH/3-pin/USB |

The drawing summary does not show the separate cosmetic guard, spare fuses and USB hub inside the electronics box; they are included on the fixed-component list above.

---

## 5. Software & tools (build support)

- **Host software:** Python 3.12, OpenCV 4.10, NumPy, Ultralytics YOLOv8n (ONNX/NCNN/TensorRT as required), pyserial.
- **Controller toolchain:** Arduino IDE / PlatformIO with ESP32 Arduino core (ESP32 DevKitC) or AVR toolchain (Arduino Nano).
- **Assembly tools:** metric hex keys, screwdrivers, torque-limited driver, crimping tool for ferrules/connectors, heat-shrink gun, multimeter, continuity tester, cable cutters/strippers; optional 3D printer/CNC for alternative frames.
- **PPE:** ANSI Z87.1 / EN 166 safety goggles during assembly and any powered testing.

---

## 6. Power, data and safety architecture

### Power path

```
Mains (PSU) or 3S LiPo + 8 A DC-DC regulator
        │  DC+ / GND (18 AWG silicone)
        ▼
Inline DPST cutoff switch ──► 5 A glass fuse
        ▼
Emergency-stop mushroom (NC latching contact)
        ▼
Servo adapter power input (6–12.6 V, 470 µF bulk capacitor)
        ├──► Pan servo (ID 1)  ── daisy chain ──► Tilt servo (ID 2)
        └──► Logic / USB hub 5 V rail (fused)
```

### Signal path

```
Camera ──USB──► Host computer (Python / OpenCV / YOLO or HSV / PID)
                     │  USB serial 115 200 baud, 50 Hz
                     │  P12.42,T-4.08,E1\n  →  OK,P12.41,T-4.10,V7.42,I0.63\n
                     ▼
              Controller (ESP32 / Nano) or integrated ESP32 adapter
                     │  Half-duplex TTL bus, 1 Mbps, 20 ms loop
                     ▼
              Pan ID 1 + Tilt ID 2 STS3215 bus servos ──► encoder feedback
```

### Safety rules for the physical build

1. **Treat this as an inert display model.** Do not add firing mechanisms, motors wired for propulsion, springs under load feeding a projectile path, projectiles, or emitting lasers. Cover or remove any functional laser module from a donor under-barrel shell.
2. **Isolate before service:** switch off the cutoff, press the e-stop, unplug the supply and remove/isolate the battery pack before adjusting mechanics or wiring.
3. **Wear safety goggles** whenever assembling or working around the frame, spring-look prop parts or powered servo mechanisms.
4. **Check polarity and voltage** before connecting the servo rail: 7.4 V for STS3215, 12 V for high-torque bus servos. Configure the PSU/regulator before energising.
5. **Keep people clear of the slew envelope** (±80° pan, −20°/+35° tilt) during powered testing; keep cables and hands away from the yoke and trunnion.
6. **Use the 250 ms watchdog and soft limits** in firmware; test with wheels/props removed or props powered from a current-limited supply first.
7. **Do not use the cosmetic shield as ballistic protection** — it is a 3 mm polymer-look prop panel only.
8. **Battery safety:** use a proper LiPo charger/balance lead, fuse at the pack, inspect for swelling/damage, and never leave a LiPo unattended while charging.

---

## 7. Reference photos

The design references two supplied photos:

1. **Black spring pistol prop** — informs the photo-style inert pistol prop (matte black textured grip, slide serrations, static trigger, decorative non-emitting under-barrel module).
2. **Olive tripod turret** — informs the olive-drab/black colour scheme, three-leg tripod stance, boxed U-yoke, large olive electronics box and angular cosmetic guard.

The motorised and spring blaster alternatives share the same cradle top-rail clamp interface so the prop can be swapped as a static display piece without altering the turret wiring or control system.

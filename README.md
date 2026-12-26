# Turret MK-I — Camera-Guided Nerf Turret

Interactive **3D engineering simulator, AI-tracking demo and CAD presentation** for a camera-guided turret prop. The single-page app lets you orbit and inspect a detailed Three.js assembly, switch hardware variants live, watch a closed-loop vision → PID → bus-servo tracking simulation, and review or export the engineering documentation.

> **Inert prop only — no firing mechanism · no projectiles · no laser emission.**
> This is a non-operational engineering study and display model. All blaster variants are static, inert props with fixed triggers and no propulsion path. Do not construct this design as an operational device; wear ANSI Z87.1 / EN 166 eye protection when assembling the real prop hardware.

---

## What's in the app

| Area | What it does |
| --- | --- |
| **3D assembly** | Detailed procedural Three.js model of the turret: tripod/pedestal, U-yoke, trunnion cradle, pan/tilt servos, electronics box, camera, inert prop, computer desk, PSU/battery, cutoff + fuse, e-stop, goggles, wiring, connectors and fasteners. Orbit, zoom, click to select, double-click to focus, Reset view, auto-orbit and 0–100% exploded view. |
| **Assembly tree** | 20 component entries grouped into Vision & Compute, Control & Actuation, Structure & Payload, Power & Safety, and Wiring & Fasteners. Eye buttons hide/show parts in 3D; selected parts are highlighted and the camera can focus on them. |
| **Inspector** | Specs, description and variant chips for every component. Configurable parts expose their alternatives directly in the inspector; fixed components list their engineering specs. |
| **Hardware tab** | 8 switchable hardware categories with **19 options** in total. Switching an option rebuilds that subassembly in 3D and updates the inspector, camera FOV/tracking model, power layout and blueprint variant notes. |
| **Software tab** | Software architecture, vision → PID → serial pipeline, annotated Python 3.12 host and ESP32 firmware excerpts, example serial/bus frames, and deployment performance notes for laptop, Raspberry Pi 5 and Jetson Orin Nano. |
| **AI tracker** | Live synthetic 640×360 camera feed rendered into both the side panel and the 3D camera screen. Shows YOLO-style or OpenCV HSV colour-tracking boxes, confidence, target telemetry, closed-loop PID terms and bars, an 8 s tracking-error chart, and a serial-monitor log. Supports pause/resume, forced target loss, target-speed presets, detector switching and automatic random occlusion to demonstrate **lock → loss → search → reacquisition**. |
| **Flow overlays** | Animated **Power flow** (PSU → cutoff/fuse → e-stop → adapter) and **Data flow** (host ↔ controller ↔ servo bus) paths in the 3D scene. |
| **CAD mode** | Blueprint material override, CAD edge lines, drafting grid, hidden decals, dimension witness lines and 3D labels for overall height, pan/tilt axis heights, tripod footprint and lens height. |
| **Blueprint sheet** | Dimensioned A3-style SVG general-arrangement sheet (`DWG GA-01 · Rev A · Sheet 1 of 1`): front elevation, right-side elevation, plan view, general notes, supported variants, 17-row summary BOM, key dimensions and title block — all carrying the inert-prop notice. View it in the modal at 100/135/175/220% or open/download the SVG. |
| **CAD exports** | Client-side **binary glTF (`.glb`)** and **binary STL (`.stl`)** export of the 3D assembly. |
| **Responsive UI** | Three-column desktop layout (workbench / 3D stage / tracker) and a mobile layout with **Workbench** and **AI Tracker** tabs; the feed canvas remains mounted for the 3D camera texture even when the tracker panel is hidden. |

---

## Hardware variants

All variants below are live in the 3D scene. The default configuration is the recommended column.

| Category | Recommended | Alternatives / reference | Notes |
| --- | --- | --- | --- |
| **Camera** | 1080p USB zoom camera, 5–50 mm, ~50° simulation FOV | 1080p ordinary webcam, 78° FOV | The webcam widens the simulated FOV, lowers detector confidence and makes tracking slightly harder. |
| **Computer** | Laptop (Python vision host) | Raspberry Pi 5 (8 GB), NVIDIA Jetson Orin Nano (8 GB) | Laptop runs PyTorch/ONNX YOLOv8n; Pi 5 uses NCNN/ONNX; Jetson uses TensorRT. |
| **Controller** | ESP32 DevKitC (ESP32-WROOM-32) | Arduino Nano (ATmega328P) | Both parse `P<pan>,T<tilt>,E<enabled>` frames at 115 200 baud and enforce limits and a 250 ms watchdog. |
| **Servo interface** | Dedicated half-duplex TTL bus servo adapter | Bus servo adapter with built-in ESP32 | The integrated adapter replaces the separate controller board in the 3D tray. |
| **Servos (×2)** | 2× Feetech STS3215 bus servos (pan ID 1, tilt ID 2) | 2× high-torque 12 V bus servos (~60 kg·cm class) | Bus protocol: 1 Mbps half-duplex TTL, 4096 counts/rev (0.088°/step). |
| **Mechanical frame** | 2 mm boxed 6061-T6 aluminium U-yoke + trunnion bearings | 3D-printed PETG frame; 12 mm Baltic birch plywood frame | Same 290 mm yoke / 340 mm cradle interface across all three materials. |
| **Power supply** | Regulated servo PSU, 10 A (7.4 V for STS3215, 12 V for high-torque) | 3S LiPo 5200 mAh + 8 A DC-DC regulator | Output passes through cutoff/fuse → e-stop → servo adapter. |
| **Blaster prop** | Stock motorised flywheel blaster shape (inert) | Spring-powered blaster prop; photo-style spring pistol prop (reference) | **All are inert display props.** Motors are dead, triggers are fixed, magazines are empty, plumbing and air paths are sealed, and the under-barrel module is non-emitting. |
| **Mounting base** (fixed) | Steel tripod / pedestal, Ø 800 mm footprint, pan axis 425 mm | — | 120° leg spacing; bolted console shelf carries cutoff, e-stop and goggles. |
| **Electronics box** (fixed) | Sealed olive die-cast enclosure, ≈130×170×110 mm | — | Houses camera USB hub, servo power distribution and spare fuses. |
| **Side guard** (fixed) | Olive polymer cosmetic guard panel | — | **Cosmetic only — not ballistic protection.** |

Other fixed items from the assembly: inline DPST cutoff switch + 5 A fast-blow glass fuse, latching red mushroom e-stop (NC contact), clear ANSI Z87.1 / EN 166 safety goggles, USB camera/host cables, 18 AWG power wiring, 22 AWG 3-wire servo-bus daisy-chain, XT60/DC barrel/JST-XH/3-pin servo/USB/ferrule connector set, and M3–M8 screws, nuts, washers, standoffs, heat-set inserts and cable clips.

---

## Software & control architecture

The Software tab documents the real-build software stack; the in-browser simulation implements the same closed-loop behaviour in TypeScript:

| Layer | Implementation |
| --- | --- |
| **Host language** | Python 3.12, OpenCV 4.10, NumPy, Ultralytics YOLOv8n (ONNX/NCNN/TensorRT), pyserial. The visualisation itself is TypeScript + React 19 + Vite + Three.js 0.180. |
| **Vision** | 1080p USB capture at 30 fps → resize to 640×360 inference buffer → OpenCV Gaussian blur / colour-space conversion. **YOLO** gives class-labelled boxes; **OpenCV HSV colour tracking** is the lighter alternative (orange foam target, lower confidence, looser jitter). |
| **Target tracking** | IoU + centre-distance association between frames, prioritising the previous lock/highest confidence; normalised image error drives the controllers. |
| **PID** | Independent pan and tilt PIDs: `Kp = 0.44`, `Ki = 0.16`, `Kd = 0.015`; output limits **40°/s pan** and **26°/s tilt**; anti-windup, derivative filter (`τ = 0.045 s`), dead-band `0.6 px`. |
| **Soft limits** | Pan **±80°**, tilt **−20° / +35°**; 250 ms serial watchdog stops motion if setpoints stop arriving. |
| **Serial link** | ASCII line protocol at **115 200 baud, 50 Hz** host setpoints: `P12.42,T-4.08,E1\n`; controller telemetry at ~12.5 Hz: `OK,P12.41,T-4.10,V7.42,I0.63\n`. |
| **Servo bus** | Half-duplex TTL at **1 Mbps**, STS3215 pan ID 1 / tilt ID 2, 4096 counts per turn, 20 ms update loop; encoder/load/voltage/temperature feedback. |
| **Target loss demo** | Automatic random occlusion (22–28 s intervals) or **Simulate target loss** forces ~3.4 s occlusion → 0.9 s hold → search sweep → 0.25 s reacquisition, with counters and serial traffic shown live. |
| **Detector modes** | `YOLO · AI` simulates 3-class detection with confidence and ~6.5 ms inference; `Colour · HSV` uses lower confidence and noisier boxes. |
| **Camera model** | Simulation horizontal FOV 50° for the zoom camera, 78° for the webcam; the 3D camera feed texture uses the same synthetic scene. |

The default simulation configuration is deterministic (`mode: 'yolo'`, `autoLoss: true`, `fovH: 50`, `targetSpeed: 1`). PID, lock-on, bounds and loss/reacquisition logic are covered by 15 Vitest tests.

---

## Quick start

Requirements: Node.js 20+ (or 18+ with Vite 6), npm, and a browser with WebGL 2 support.

```bash
cd /root/projects/turret-sim
npm install
npm run dev
```

Open **http://127.0.0.1:5188**.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on `127.0.0.1:5188` |
| `npm run typecheck` | TypeScript project build check (`tsc -b --pretty false`) |
| `npm test` | Vitest simulation test suite |
| `npm run build` | Type-check and build production bundle into `dist/` |
| `npm run preview` | Serve the production build on `127.0.0.1:4188` |

The production build is self-contained in `dist/` (`index.html`, hashed JS/CSS assets and `turret-blueprint.svg`). If you copy the project without `node_modules`, run `npm install` in the copy before `npm run dev`.

---

## Using the workbench

- **3D controls:** drag to orbit, wheel/pinch to zoom; click a part to select it and open its inspector; double-click a part to focus the camera on it. Press **Esc** to clear the selection. Toolbar **Reset view** returns to the default presentation view.
- **Toolbar:** Reset view · Focus selected · Orbit (auto-rotate) · Labels · CAD mode · Power flow · Data flow · Exploded slider (0–100%) · Blueprint · GLB · STL.
- **Assembly tab:** click a row to select/focus or use its eye icon to hide/show. **Show all** restores hidden components. Hidden components remain in the tree but disappear from the 3D view; **GLB export excludes them**.
- **Hardware tab:** choose a category and an option card. The 3D assembly rebuilds immediately; the selected option is highlighted with its tier (Recommended / Alternative / Reference photo) and specs.
- **Software tab:** switch between Overview, Code (Python + firmware), Serial protocol and Deployment notes.
- **Tracker panel:** Pause/Resume, **Simulate target loss**, Reset (time, pose, PID, logs), Detector YOLO / Colour, target speed 0.6× / 1× / 1.6×, Auto target loss switch. The password-free serial monitor auto-scrolls and colour-codes TX/RX/BUS traffic.
- **Mobile:** use the **Workbench** and **AI Tracker** tabs above the 3D stage. The feed canvas stays mounted in the DOM so the camera-screen texture continues to update.
- **Blueprint:** open the drawing modal, zoom 100/135/175/220%, open in a new tab, download SVG, or export GLB/STL from the modal footer. Closing with Esc or the backdrop restores page scroll.

---

## CAD, blueprint and exports

- **Blueprint sheet:** `public/turret-blueprint.svg` (1600×1100 viewBox, served at `/turret-blueprint.svg`), drawing **GA-01 Rev A, Sheet 1 of 1**, A3 1:8 with front, right-side and plan views, general notes, supported variants, summary BOM, key dimensions and title block.
- **CAD mode:** blueprint-blue surface shading, CAD edge overlay, drafting grid floor, hidden decals, dimension witness lines and 3D measurement labels (`745 mm`, `425 pan axis`, `605 tilt axis`, `Ø 800 tripod footprint`, `735 camera`). Annotations and edge helpers are visual only and are not included in exports.
- **GLB export (`nerf-turret-assembly.glb`):** binary glTF via Three.js `GLTFExporter`; exports the visible assembly in its current pan/tilt pose. Visibility eye toggles are respected (`onlyVisible: true`), CAD helper edges are stripped, and even if CAD mode is active the export copy restores each mesh's original material for normal shading.
- **STL export (`nerf-turret-assembly.stl`):** binary STL via Three.js `STLExporter`; exports all mesh geometry in the assembly, including hidden components (STL has no visibility filter), in the current pan/tilt pose. It is a **multi-body assembly mesh, not a single watertight printable solid**. Labels, flow particles, CAD helpers and the studio floor are not part of the exported assembly.
- **Dimensions:** units are millimetres; overall height 745 mm, tripod footprint Ø 800 mm, pan axis 425 mm, tilt axis 605 mm, yoke 290 mm, cradle 340 mm, nominal inert-prop payload 250 mm, lens height 735 mm. See [`docs/CAD.md`](docs/CAD.md) for the full datum/export notes.
- **BOM:** see [`docs/BOM.md`](docs/BOM.md) for the complete component list, variants, quantities and design notes.

---

## Project structure

```
turret-sim/
├── index.html
├── package.json / package-lock.json / vite.config.ts / tsconfig*.json
├── README.md
├── docs/
│   ├── BOM.md                # Bill of materials, variants, safety & wiring notes
│   └── CAD.md                # Units, datums, CAD mode, blueprint & export reference
├── public/
│   └── turret-blueprint.svg  # A3-style GA-01 engineering sheet
├── src/
│   ├── main.tsx / App.tsx    # App shell, rAF loop, state, mobile tabs
│   ├── styles.css            # Responsive engineering-console theme
│   ├── config/
│   │   ├── hardware.ts       # 8 categories / 19 options / fixed components / specs
│   │   └── software.ts       # Software layers, pipeline, serial frames, code excerpts
│   ├── scene/
│   │   ├── TurretScene.ts    # Three.js scene, CAD mode, exports, callouts, flow
│   │   ├── layout.ts         # Named layout positions and published dimensions
│   │   ├── materials.ts      # Shared PBR materials
│   │   └── builders/         # frame, servos, camera, blasters, electronics,
│   │                         # computer, power, safety, wiring, helpers
│   ├── sim/
│   │   ├── TrackingSim.ts    # Deterministic target trajectory, PID, serial log
│   │   ├── pid.ts            # PID with anti-windup, filter, dead-band
│   │   ├── cameraView.ts     # 640×360 synthetic feed renderer + overlays
│   │   ├── types.ts / index.ts
│   │   └── sim.test.ts       # 15 Vitest tests
│   └── ui/                   # LeftPanel tabs, Inspector, Toolbar, TrackerHud,
│                             # BlueprintModal, ErrorChart, icons, bits
└── dist/                     # Production build (after npm run build)
```

---

## Verification notes & limitations

- `npm run typecheck`, `npm test` (15/15 tests) and `npm run build` are the validation gates for this project.
- The 3D model is a **concept-level engineering study** built from procedural primitives, not manufacturing CAD; dimensions are nominal envelope datums for presentation and interface checking. Do not use the STL directly for fabrication without redesigning/manifold-checking the individual parts.
- Exports run client-side in the browser via Three.js exporters; the exact file contents depend on the current pose and (for GLB) visibility toggles.
- There is no live camera or serial connection: the tracker feed, serial frames and servo responses are a deterministic simulated demonstration of the control architecture described in the Software tab.
- **Safety:** This remains an inert display prop. The blaster geometry is never animated to fire, there is no laser emitter, and the trigger is fixed. Any physical realisation must follow local law and range safety practice; always isolate power before service and wear safety goggles when assembling.

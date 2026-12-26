# CAD & Engineering Drawing Reference

**Turret MK-I — Camera-Guided Nerf Turret**

> **Inert prop only — no firing mechanism · no projectiles · no laser emission.**
> The geometry, drawing and exports describe a non-operational display/study model. Blaster shapes are static props with fixed triggers; nothing in the model or software fires projectiles or emits laser light.

---

## 1. Scope and source files

This document describes the coordinate system, datums, CAD-mode presentation, blueprint sheet and client-side exports implemented in the application. The canonical numeric sources are:

| File | Purpose |
| --- | --- |
| `src/scene/layout.ts` | Named scene layout positions (`LAYOUT`) and published dimensions (`DIMENSIONS`) in centimetres / millimetres. |
| `src/scene/TurretScene.ts` | Scene graph, geometry rebuilds, CAD mode, dimension annotations, GLB/STL export routines. |
| `src/scene/builders/*.ts` | Procedural geometry for every subassembly (frame, servos, camera, blasters, electronics, computer, power, safety, wiring). |
| `src/config/hardware.ts` | Hardware categories, variants and specification text shown in the Inspector. |
| `public/turret-blueprint.svg` | Dimensioned A3-style general-arrangement drawing sheet (GA-01). |

The model is a **concept-level engineering study**, not a manufacturing-ready CAD package. Geometry is authored from procedural primitives for clear visual communication of layout, envelope, proportions and interfaces.

---

## 2. Units and coordinate system

- **Scene units:** 1 scene unit = **1 cm = 10 mm**. Layout entries such as `panAxisY: 42.5` mean 425 mm above the floor.
- **Axes (at pan = 0°, tilt = 0°):**
  - **+Y** — up from the floor (`y = 0` at the floor plane).
  - **+Z** — forward along the muzzle / optical axis.
  - **+X** — right (positive pan moves the muzzle toward +X).
- **Pan axis:** world **Y** axis through `(0, y, 0)`, at **Y = 425 mm** (top of the pedestal / pan rotation plane).
- **Tilt axis:** local **X** axis through the pan-head origin at a local height of **180 mm** → **605 mm** above the floor.
- **Tilt sign:** positive tilt raises the muzzle (+Y); software travel is **−20° to +35°**.
- **Pan travel:** **±80°** software soft limits around vertical.
- **Angular rates:** controller/PID limits **40°/s pan**, **26°/s tilt**.

Model orientation of the turret at rest faces `+Z`. The simulated tracker drives `TurretScene.setPose(panDeg, tiltDeg)` from the same values displayed in the tracker telemetry, so the 3D turret matches the synthetic camera feed.

---

## 3. Key dimensions and datums

All values in millimetres unless noted. These come from `DIMENSIONS` in `src/scene/layout.ts` and are repeated in the blueprint key-dimensions panel.

| Feature | Value | Datum / note |
| --- | --- | --- |
| **Overall height** | **745** | Floor to top of camera / turret envelope |
| **Tripod footprint** | **Ø 800** | Across levelling feet; 3 legs at 120° spacing, 400 mm radius |
| **Base foot diameter** | **180** | Lower base / pedestal foot |
| **Pedestal diameter** | **90** | Steel central column |
| **Pan axis height** | **425** | Top plate / pan rotation plane |
| **Tilt axis height** | **605** | Trunnion axis above floor |
| **Yoke width** | **290** | Outside span of the U-yoke arms (arm centre lines at ±135 mm, 20 mm arm thickness) |
| **Camera lens height** | **735** | Nominal optical height at rest pose |
| **Payload length** | **250** | Nominal photo-style inert pistol prop envelope in the cradle |
| **Cradle length** | **340** | Tilt cradle / quick-release clamp platform |
| **Pan range** | **±80°** | Software-limited |
| **Tilt range** | **−20° / +35°** | Software-limited |
| **STS3215 servo body** | **45.2 × 35.0 × 25.5** | Nominal case envelope (see hardware specs for 45.2 × 24.7 × 35 mm mounting dimensions) |
| **Zoom camera body** | **44 × 40 × 52** | Approximate body envelope, excluding lens rings |
| **Operator desk** | Outside slew envelope | Host laptop / Pi / Jetson sits on a desk beside the tripod |

**Variant envelopes:** the motorised and spring blaster props are longer than the 250 mm reference pistol envelope (≈560 mm and ≈480 mm respectively). When those variants are selected, the visual payload extends beyond the nominal 250 mm datum; the cradle/yoke/tilt-axis datums remain unchanged.

---

## 4. Assembly structure

The scene is rebuilt from subassembly builders whenever a hardware variant changes. The assembly tree in the UI exposes **20 component entries** across five groups; **8 categories are switchable** and **11 components are fixed**.

### 4.1 Configurable hardware (8 categories / 19 options)

| Category | Default | Alternatives | Affected component IDs | Builder |
| --- | --- | --- | --- | --- |
| **Camera** | 1080p zoom (5–50 mm) | 1080p webcam | `camera` | `builders/camera.ts` |
| **Computer** | Laptop host | Raspberry Pi 5, Jetson Orin Nano | `computer` | `builders/computer.ts` |
| **Controller** | ESP32 DevKitC | Arduino Nano | `controller` | `builders/electronics.ts` |
| **Servo interface** | Dedicated bus adapter | ESP32 integrated bus adapter | `servo-interface` (and `controller` alias) | `builders/electronics.ts` |
| **Servos (×2)** | Feetech STS3215 ×2 | High-torque 12 V bus servos ×2 | `servo-pan` (ID 1), `servo-tilt` (ID 2) | `builders/servos.ts` |
| **Mechanical frame** | 2 mm aluminium yoke + bearings | PETG printed frame, 12 mm birch plywood frame | `frame` (yoke + cradle material variants) | `builders/frame.ts` |
| **Power supply** | Regulated PSU (7.4 V or 12 V auto-matched) | 3S LiPo + 8 A regulator | `power` | `builders/power.ts` |
| **Blaster prop** | Stock motorised-style inert prop | Spring-powered inert prop, photo-style black spring pistol prop | `blaster` | `builders/blasters.ts` |

### 4.2 Fixed components (11)

| Component ID | Contents | Builder / location |
| --- | --- | --- |
| `mounting-base` | Steel tripod (Ø800 footprint, 120° legs, levelling feet), central Ø90 pedestal, top plate, side console backplate and shelf | `builders/frame.ts` (`buildMountingBase`) |
| `electronics-box` | Sealed olive die-cast enclosure ≈130×170×110 mm with gasketed lid, latches, hinges, cable glands, brackets and labels | `builders/frame.ts` (`buildElectronicsBox`) |
| `shield` | Cosmetic olive polymer guard fitted behind the prop — **not ballistic protection** | `builders/frame.ts` / scene assembly |
| `safety-cutoff` | Panel-mount DPST rocker + 5 A fast-blow glass fuse holder in the servo DC rail | `builders/safety.ts` |
| `safety-estop` | Red mushroom latching e-stop on yellow enclosure, NC contact breaking servo power | `builders/safety.ts` |
| `safety-goggles` | Clear impact-rated polycarbonate goggles on the console shelf | `builders/safety.ts` |
| `cables-usb` | Camera USB link and host-to-controller USB cable with strain reliefs / ferrite | `builders/wiring.ts` |
| `wiring-power` | Red/black 18 AWG DC leads: PSU → cutoff/fuse → e-stop → adapter | `builders/wiring.ts` |
| `wiring-servo` | 22 AWG three-wire TTL daisy chain: adapter → pan ID 1 → tilt ID 2 | `builders/wiring.ts` |
| `connectors` | XT60, DC barrel, JST-XH, 3-pin servo plugs, USB, spade terminals, ferrules, glands | `builders/wiring.ts` |
| `fasteners` | M3/M4 socket screws, nyloc nuts, washers, brass standoffs, M6 pedestal / M8 anchor bolts, inserts, cable clips | Various builders via `builders/helpers.ts` |

### 4.3 Scene layout positions

Key `LAYOUT` values (in cm; multiply by 10 for mm):

| Element | Position / axis |
| --- | --- |
| Pan axis origin | `y = 42.5` (425 mm) |
| Tilt axis (pan-local) | `y = 18.0` above pan plane (605 mm world) |
| Yoke arm centres | `x = ±13.5`, thickness 2.0 |
| Pan servo body bottom | `y = 34.6` (pedestal top plate at 34.0) |
| Controller | `(0, 16.8, 6.0)` |
| Separate bus adapter | `(0, 24.8, 6.0)` |
| Integrated ESP32 adapter | `(0, 20.5, 6.2)` |
| Cutoff switch | `(12.2, 26.4, 5.2)` |
| E-stop | `(12.2, 19.6, 5.6)` |
| Goggles | `(12.0, 32.1, 6.8)` |
| PSU | `(26, 0, 2)` |
| Operator desk | `(48, 0, 18)` |
| Tilt servo (pan-local) | `(14.7, 18, 0)` |
| Electronics box (pan-local) | `(-21.5, 7.5, -1)` |
| Blaster prop (tilt-local) | `(0, 2.6, 1.5)` |
| Camera (tilt-local) | `(0, 11.5, 6.0)` |

Power and data overlays animate along authored curves between the PSU, safety chain, controller/adapter and servos; they are presentation graphics, not physical geometry.

---

## 5. CAD mode

CAD mode is toggled from the main toolbar (**CAD mode**). It transforms the presentation without changing the assembly geometry:

1. Switches the background/fog to blueprint navy and the floor to a drafting grid texture.
2. Lowers environment lighting intensity so surfaces read as technical shading.
3. Overrides all component mesh materials with the blueprint-blue CAD surface material.
4. Generates cached `EdgesGeometry` line overlays (`34°` threshold, meshes above a minimum bounding radius) on top of meshes. These helper lines are tagged `cadEdge` and are excluded from pointer selection.
5. Hides decal planes so the geometry reads cleanly.
6. Shows dimension witness lines and sprite labels for:
   - `745 mm` overall height
   - `425 pan axis`
   - `605 tilt axis`
   - `Ø 800 tripod footprint`
   - `735 camera` lens height
7. Leaves visibility eye toggles active and re-applies them.

Turning CAD mode off removes all edge overlays, restores every original mesh material and returns the studio background/lighting. The CAD annotations and edge lines are presentation helpers; they are **not** exported to GLB/STL.

---

## 6. Blueprint sheet (GA-01)

The dimensioned sheet lives at `public/turret-blueprint.svg` and is served at `/turret-blueprint.svg` (copied into `dist/` by the production build). It is a self-contained vector SVG with a `1600 × 1100` viewBox, styled as a dark navy/cyan engineering drawing sheet.

| Region | Contents |
| --- | --- |
| Header strip | `GENERAL ARRANGEMENT & ENVELOPE — CAMERA-GUIDED TURRET MK-I`, `DWG GA-01 · REV A · SHEET 1 OF 1`, units and A3 1:8 scale / 3rd-angle projection note |
| Left view | Front elevation looking aft (`+X` right, `+Y` up), scale 1:8 — tripod, console, yoke, pan/tilt servos, camera, inert prop callouts, heights |
| Centre-left view | Right-side elevation looking inboard from `+X` (`+Z` muzzle right, `+Y` up) — tilt range, cradle 340, payload 250, pan/tilt axis heights, footprint |
| Lower-left view | Plan view looking down — pan ±80° envelope, Ø800 footprint, camera on top, inert payload, yoke 290 |
| Centre column | General notes 1–9, inert-prop warning panel (fixed trigger, no firing mechanism, no projectiles, no laser emission), reference photo note |
| Right column | Supported variants matrix, 17-row summary BOM, key dimensions & datums, engineering title block (GA-01, Rev A, 2026-12-26, scale 1:8 @ A3, status INERT PROP) |
| Footer | `INERT PROP NOTICE — NON-OPERATIONAL ENGINEERING STUDY` with no-firing / no-projectile / no-laser statement, PPE note and revision tag |

The sheet is static: it reflects the default recommended configuration and documented alternatives, not the live variant selections in the 3D scene.

### Viewing and downloading

- Click **Blueprint** in the toolbar to open the modal.
- Zoom with the −/+ buttons: **100%, 135%, 175%, 220%**.
- **Open** opens the SVG in a new tab; **SVG** downloads it as `turret-blueprint-GA01.svg`.
- Click the backdrop, press **Esc**, or click the close button to dismiss the modal.
- The modal also exposes **GLB** and **STL** export buttons.

---

## 7. CAD export reference

Both exports are generated client-side from the live Three.js scene and trigger a browser download. They operate on `assemblyRoot`, which contains the component subassemblies and geometry only; the floor, callout labels, CAD dimension annotations, and power/data flow particles are separate scene objects and are not part of either export.

| Property | GLB | STL |
| --- | --- | --- |
| Trigger | Toolbar **GLB** or Blueprint modal **GLB** | Toolbar **STL** or Blueprint modal **STL** |
| Default filename | `nerf-turret-assembly.glb` | `nerf-turret-assembly.stl` |
| Format | Binary glTF 2.0 (`model/gltf-binary`) via `GLTFExporter` | Binary STL (`model/stl`) via `STLExporter` |
| Geometry scope | Visible components only — respects Assembly-tree eye toggles (`onlyVisible: true`) | All meshes in the modeled assembly, **including hidden components** (STL exporter has no visibility filter) |
| Pose | Current pan/tilt pose at export time | Current pan/tilt pose at export time |
| Materials | Preserved PBR materials; if CAD mode is active, the export copy restores each mesh's original material instead of the blueprint overrides | Not applicable (STL stores geometry/triangles only) |
| CAD helpers | Edge line helpers (`cadEdge`) are stripped from the export copy | Non-mesh objects (edge lines, labels, sprites) are ignored by the STL exporter |
| Notes | Good for viewing/importing the assembly with part hierarchy, names and materials in glTF viewers, Blender, etc. | Multi-body triangle soup; **not** a single watertight solid and not print-ready without remeshing/union. Hidden parts are present. |

### Export procedure

1. Optionally select hardware variants, hide components, and set the desired pan/tilt pose (the pose follows the live tracking simulation; pause it to freeze the pose).
2. For a normal material GLB, leave CAD mode off (or leave it on — the export restores original materials automatically).
3. Click **GLB** or **STL**; keep the browser tab active while the client-side export completes and downloads.
4. For a visibility-filtered subset, use **GLB**. For a complete modeled assembly regardless of eye toggles, use **STL**.

### Known limitations

- Procedural geometry is intended for visual engineering communication; tolerances, fastener threads, fillets, clearances and printability are not production-validated.
- The STL is a multi-body assembly and hidden components cannot be filtered out; separate/union/hidden-removal work is required before treating any part as a printable solid.
- Blaster props are static inert geometry: no firing animation, trigger linkage, emissive laser or projectile is modeled or exported.
- CAD mode helpers and blueprint sheets are visual design aids, not a substitute for controlled manufacturing drawings.

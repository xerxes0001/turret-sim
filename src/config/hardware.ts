export type ConfigKey =
  | 'camera'
  | 'computer'
  | 'controller'
  | 'servos'
  | 'servoInterface'
  | 'frame'
  | 'power'
  | 'blaster';

export type Tier = 'recommended' | 'alternative' | 'reference';

export interface SpecRow {
  label: string;
  value: string;
}

export interface HardwareOption {
  id: string;
  name: string;
  shortName: string;
  tier: Tier;
  tagline: string;
  description: string;
  specs: SpecRow[];
}

export interface CategoryDef {
  key: ConfigKey;
  label: string;
  icon: string;
  blurb: string;
  /** 3D component ids influenced by this category. */
  affects: string[];
  defaultOption: string;
  options: HardwareOption[];
}

export type TurretConfig = Record<ConfigKey, string>;

export const TIER_LABEL: Record<Tier, string> = {
  recommended: 'Recommended',
  alternative: 'Alternative',
  reference: 'Reference photo',
};

export const HARDWARE_CATEGORIES: CategoryDef[] = [
  {
    key: 'camera',
    label: 'Camera',
    icon: 'Camera',
    blurb: 'Vision sensor mounted on the tilt cradle, boresighted along the prop axis.',
    affects: ['camera'],
    defaultOption: 'zoom1080',
    options: [
      {
        id: 'zoom1080',
        name: '1080p Zoom Camera (narrow-angle)',
        shortName: '1080p Zoom · 5–50 mm',
        tier: 'recommended',
        tagline: 'Narrow-angle varifocal lens for long-range target lock',
        description:
          'Industrial-style 1080p camera with a varifocal zoom lens. The narrow field of view concentrates pixels on distant targets so YOLO and colour tracking resolve a stable bounding box, while the PID loop drives the pan/tilt axes to keep the target centred.',
        specs: [
          { label: 'Resolution', value: '1920 × 1080 @ 30 fps' },
          { label: 'Sensor', value: '1/2.8" CMOS, low-light STARVIS-class' },
          { label: 'Lens', value: '5–50 mm varifocal zoom, ~10° narrow FOV at tele' },
          { label: 'Focus / zoom', value: 'Manual rings with locking set-screws' },
          { label: 'Interface', value: 'USB 3.0 UVC + ¼"-20 tripod mount' },
          { label: 'Housing', value: 'Machined aluminium body, IR-cut filter' },
        ],
      },
      {
        id: 'webcam',
        name: 'Ordinary 1080p Webcam',
        shortName: '1080p Webcam · 78°',
        tier: 'alternative',
        tagline: 'Low-cost wide-angle USB webcam clipped to the camera mast',
        description:
          'A standard consumer 1080p webcam used as the budget vision option. Its wider field of view sees more background clutter and the target occupies fewer pixels, so the simulated detector confidence is slightly lower and the PID loop works a little harder.',
        specs: [
          { label: 'Resolution', value: '1920 × 1080 @ 30 fps' },
          { label: 'Lens', value: 'Fixed focus, ~78° diagonal FOV' },
          { label: 'Interface', value: 'USB 2.0 UVC (integrated cable)' },
          { label: 'Exposure', value: 'Auto exposure / auto white balance' },
          { label: 'Housing', value: 'ABS clip-on body, privacy shutter removed' },
          { label: 'Audio', value: 'Built-in microphone — unused' },
        ],
      },
    ],
  },
  {
    key: 'computer',
    label: 'Computer',
    icon: 'Laptop',
    blurb: 'Runs Python, OpenCV, YOLO / colour tracking, PID and serial communication.',
    affects: ['computer'],
    defaultOption: 'laptop',
    options: [
      {
        id: 'laptop',
        name: 'Laptop (Python vision host)',
        shortName: 'Laptop · Python host',
        tier: 'recommended',
        tagline: 'Full Python stack on an operator desk beside the turret',
        description:
          'The primary host: a laptop on the operator stand runs Python 3.12, OpenCV, Ultralytics YOLO and the PID loop, streams setpoints over USB serial to the controller and shows the live annotated camera feed on its screen.',
        specs: [
          { label: 'CPU / RAM', value: 'x86-64 quad-core+ / 16 GB' },
          { label: 'GPU', value: 'Optional CUDA GPU; CPU inference works for YOLOv8n' },
          { label: 'Software', value: 'Python 3.12, OpenCV 4.10, Ultralytics YOLO, pyserial' },
          { label: 'Display', value: 'Integrated screen mirrors the annotated camera feed' },
          { label: 'Link', value: 'USB-A / USB-C host → controller or integrated adapter' },
          { label: 'Power', value: 'Mains / internal battery' },
        ],
      },
      {
        id: 'rpi5',
        name: 'Raspberry Pi 5 (8 GB)',
        shortName: 'Raspberry Pi 5 · 8 GB',
        tier: 'alternative',
        tagline: 'Embedded Linux vision host with a small HDMI monitor',
        description:
          'A compact single-board computer on the operator stand. YOLO runs through NCNN / ONNX Runtime on the Cortex-A76 cores and OpenCV handles capture and colour tracking; the board talks to the controller over USB.',
        specs: [
          { label: 'SoC', value: 'Broadcom BCM2712, 4× Cortex-A76 @ 2.4 GHz' },
          { label: 'Memory', value: '8 GB LPDDR4X-4267' },
          { label: 'I/O', value: '2× USB 3.0, 2× USB 2.0, Gigabit Ethernet, 40-pin GPIO' },
          { label: 'Video', value: 'Dual 4Kp60 micro-HDMI → 7" preview display' },
          { label: 'Power', value: '5 V / 5 A USB-C (25 W)' },
          { label: 'Software', value: 'Raspberry Pi OS 64-bit, OpenCV, NCNN / ONNX YOLO, pyserial' },
          { label: 'Cooling', value: 'Active cooler heatsink + fan' },
        ],
      },
      {
        id: 'jetson',
        name: 'NVIDIA Jetson Orin Nano (8 GB)',
        shortName: 'Jetson Orin Nano · 8 GB',
        tier: 'alternative',
        tagline: 'GPU-accelerated edge AI host with TensorRT',
        description:
          'The highest-throughput alternative: an Orin Nano developer kit on the operator stand runs the YOLO model through TensorRT on its Ampere GPU, leaving ample headroom for OpenCV pre-processing and the PID loop.',
        specs: [
          { label: 'CPU', value: '6-core Arm Cortex-A78AE @ 1.5 GHz' },
          { label: 'GPU', value: '1024-core NVIDIA Ampere, 40 TOPS (sparse INT8)' },
          { label: 'Memory', value: '8 GB 128-bit LPDDR5' },
          { label: 'AI stack', value: 'JetPack 6, TensorRT YOLO, CUDA, cuVSLAM' },
          { label: 'I/O', value: 'USB 3.2, CSI-2 camera, Gigabit Ethernet, NVMe' },
          { label: 'Video', value: 'DisplayPort → 7" preview display' },
          { label: 'Power', value: '19 V DC barrel, 15–25 W' },
        ],
      },
    ],
  },
  {
    key: 'controller',
    label: 'Controller',
    icon: 'Cpu',
    blurb: 'Receives serial setpoints from the computer and transmits bus-servo packets.',
    affects: ['controller'],
    defaultOption: 'esp32',
    options: [
      {
        id: 'esp32',
        name: 'ESP32 DevKitC (ESP32-WROOM-32)',
        shortName: 'ESP32 DevKitC',
        tier: 'recommended',
        tagline: 'Dual-core 240 MHz MCU with Wi-Fi/BLE and two UARTs',
        description:
          'The recommended real-time controller. It parses newline-delimited pan/tilt setpoints from USB serial at 115 200 baud, enforces soft limits and a command watchdog, and forwards position/speed commands onto the half-duplex servo bus at 1 Mbps every 20 ms.',
        specs: [
          { label: 'MCU', value: 'ESP32-WROOM-32, dual-core Xtensa LX6 @ 240 MHz' },
          { label: 'Memory', value: '520 KB SRAM, 4 MB SPI flash' },
          { label: 'Wireless', value: 'Wi-Fi 802.11 b/g/n 2.4 GHz + Bluetooth 4.2 LE (unused)' },
          { label: 'UARTs', value: 'UART0 over micro-USB (PC link), UART2 to servo bus' },
          { label: 'Logic', value: '3.3 V I/O, 5 V micro-USB supply' },
          { label: 'Firmware', value: 'Serial parser 115 200 baud, servo packets 1 Mbps, 50 Hz loop, watchdog' },
        ],
      },
      {
        id: 'nano',
        name: 'Arduino Nano (ATmega328P)',
        shortName: 'Arduino Nano',
        tier: 'alternative',
        tagline: 'Classic 8-bit AVR microcontroller for simple real-time control',
        description:
          'A low-cost alternative controller. With only one hardware UART, the Nano uses SoftwareSerial or a timer-driven half-duplex routine to send servo packets while receiving setpoints over mini-USB; the command protocol is identical.',
        specs: [
          { label: 'MCU', value: 'ATmega328P, 8-bit AVR @ 16 MHz' },
          { label: 'Memory', value: '32 KB flash, 2 KB SRAM, 1 KB EEPROM' },
          { label: 'UARTs', value: '1× hardware UART (mini-USB), SoftwareSerial for servo bus' },
          { label: 'Logic', value: '5 V I/O with level shifter to 3.3 V bus' },
          { label: 'Link', value: 'Mini-USB, 115 200 baud' },
          { label: 'Firmware', value: 'Timer-driven bus packets, soft limits, 50 Hz setpoint loop' },
        ],
      },
    ],
  },
  {
    key: 'servos',
    label: 'Servos (×2)',
    icon: 'Cog',
    blurb: 'Pan (ID 1) and tilt (ID 2) bus servos driving the two axes through bearings.',
    affects: ['servo-pan', 'servo-tilt'],
    defaultOption: 'sts3215',
    options: [
      {
        id: 'sts3215',
        name: 'Feetech STS3215 Bus Servos (×2)',
        shortName: 'STS3215 · 19.5 kg·cm @ 7.4 V',
        tier: 'recommended',
        tagline: 'Serial-bus smart servos with magnetic encoders and metal gears',
        description:
          'Two daisy-chained Feetech STS3215 smart bus servos: ID 1 drives the pan turntable inside the pedestal and ID 2 drives the tilt trunnion through the right yoke arm. Feedback (position, speed, load, voltage, temperature) returns on the same half-duplex TTL bus.',
        specs: [
          { label: 'Quantity / IDs', value: '2 units — pan ID 1, tilt ID 2' },
          { label: 'Stall torque', value: '19.5 kg·cm @ 7.4 V (rated 5 kg·cm)' },
          { label: 'Speed', value: '0.192 s / 60° @ 7.4 V (52 RPM no-load)' },
          { label: 'Encoder', value: '12-bit magnetic, 4096 steps (0.088°/step), 360° + multi-turn' },
          { label: 'Gearbox', value: 'Metal (copper) gears, ratio 1/345, ball bearings' },
          { label: 'Bus', value: 'Half-duplex TTL serial, 38 400 bps – 1 Mbps (1 Mbps default)' },
          { label: 'Electrical', value: '6–7.4 V operating, 2.5 A stall, 3-pin 5264 connector' },
          { label: 'Size / mass', value: '45.2 × 24.7 × 35 mm, 55 g, PA+GF case' },
          { label: 'Feedback', value: 'Position, speed, load, input voltage, current, temperature' },
        ],
      },
      {
        id: 'highTorque',
        name: 'High-Torque Bus Servos (×2, heavier loads)',
        shortName: 'High-torque bus · 60 kg·cm class',
        tier: 'alternative',
        tagline: 'Larger 12 V bus servos with steel gears and cooling fins',
        description:
          'For heavier payloads or faster slews, the alternative servos use a larger 12 V bus-servo housing with finned aluminium case, steel gears and roughly triple the stall torque. The power option automatically matches its output voltage to the 12 V rail.',
        specs: [
          { label: 'Quantity / IDs', value: '2 units — pan ID 1, tilt ID 2' },
          { label: 'Stall torque', value: '~60 kg·cm @ 12 V class' },
          { label: 'Speed', value: '0.16 s / 60° @ 12 V (approx.)' },
          { label: 'Encoder', value: '12-bit magnetic, 4096 steps, 360° + multi-turn' },
          { label: 'Gearbox', value: 'Steel gears, ball bearings, 1/345-class ratio' },
          { label: 'Bus', value: 'Half-duplex TTL / RS-485, up to 1 Mbps, daisy-chain' },
          { label: 'Electrical', value: '12 V nominal, ~5 A stall, 3-pin connector' },
          { label: 'Size / mass', value: '≈60 × 40 × 38 mm finned aluminium housing' },
        ],
      },
    ],
  },
  {
    key: 'servoInterface',
    label: 'Servo Interface',
    icon: 'CircuitBoard',
    blurb: 'Converts host USB/UART commands to half-duplex bus-servo packets.',
    affects: ['servo-interface'],
    defaultOption: 'adapter',
    options: [
      {
        id: 'adapter',
        name: 'Dedicated Bus Servo Adapter',
        shortName: 'Dedicated bus adapter',
        tier: 'recommended',
        tagline: 'Transparent USB/UART ↔ half-duplex TTL bus adapter board',
        description:
          'A compact adapter board that handles USB/UART to half-duplex TTL bus conversion, bus direction switching, level shifting and servo power distribution with a bulk capacitor. It connects the ESP32 to the pan and tilt servos.',
        specs: [
          { label: 'Host side', value: 'USB-C / 3.3 V UART, up to 1 Mbps' },
          { label: 'Servo side', value: '2× 3-pin bus ports (daisy-chain), 5–8.4 V tolerant' },
          { label: 'Power input', value: '6–12.6 V DC screw terminal + 470 µF bulk capacitor' },
          { label: 'Transceiver', value: 'Half-duplex direction control + logic level shifter' },
          { label: 'Indicators', value: 'PWR (green) and BUS (amber) LEDs' },
          { label: 'Mounting', value: '4× M3 standoffs on controller tray' },
        ],
      },
      {
        id: 'esp32Adapter',
        name: 'Bus Servo Adapter with Built-in ESP32',
        shortName: 'ESP32 bus adapter (integrated)',
        tier: 'alternative',
        tagline: 'Controller and bus interface merged onto one board',
        description:
          'An integrated board that combines the ESP32-WROOM module, USB-C serial bridge, half-duplex bus transceiver and servo power input. Selecting it removes the separate controller board and mounts one larger board on the front tray.',
        specs: [
          { label: 'Integration', value: 'ESP32-WROOM-32 + half-duplex bus transceiver on one PCB' },
          { label: 'Host link', value: 'USB-C (CH343/UART bridge), 115 200 baud setpoints' },
          { label: 'Servo side', value: '2× 3-pin bus ports, 1 Mbps daisy-chain, 6–12.6 V' },
          { label: 'Protection', value: 'Onboard 5 A fuse, TVS, bulk capacitor' },
          { label: 'Indicators', value: 'PWR / BUS / LINK LEDs' },
          { label: 'Firmware', value: 'Same serial command protocol and 50 Hz control loop' },
        ],
      },
    ],
  },
  {
    key: 'frame',
    label: 'Mechanical Frame',
    icon: 'Frame',
    blurb: 'Yoke, trunnion cradle, bearings and pan-tilt structure holding the payload.',
    affects: ['frame'],
    defaultOption: 'metal',
    options: [
      {
        id: 'metal',
        name: 'Metal Pan-Tilt Frame with Bearings',
        shortName: 'Metal frame + 608ZZ bearings',
        tier: 'recommended',
        tagline: 'Rigid 6061 aluminium U-yoke and trunnion cradle on real bearings',
        description:
          'The primary structure: a bolted metal U-yoke on a pan turntable with twin 608ZZ trunnion bearings, a 6810 pan bearing, and a machined cradle with a quick-release prop clamp. Matches the reference tripod turret silhouette in olive-drab and black.',
        specs: [
          { label: 'Material', value: '6061-T6 aluminium plates + steel fasteners' },
          { label: 'Yoke', value: '2 mm boxed U-frame, 290 mm span, olive anodized' },
          { label: 'Pan bearing', value: '6810-2RS thin-section ball bearing + turntable' },
          { label: 'Tilt bearings', value: '2× 608ZZ sealed ball bearings in bearing blocks' },
          { label: 'Cradle', value: 'Machined 4 mm aluminium plate + quick-release clamp' },
          { label: 'Fasteners', value: 'M4 socket screws, nyloc nuts, thread-locker' },
          { label: 'Finish', value: 'Olive drab / black anodized, laser-etched labels' },
        ],
      },
      {
        id: 'printed',
        name: '3D-Printed Frame (PETG)',
        shortName: '3D-printed PETG frame',
        tier: 'alternative',
        tagline: 'FDM-printed ribbed yoke and cradle with brass bushings',
        description:
          'A lightweight FDM alternative: PETG yoke arms and cradle printed with 4 perimeters and 40% gyroid infill, reinforced with ribbing and gussets. Bearings remain steel 608ZZ units pressed into printed housings with brass heat-set inserts.',
        specs: [
          { label: 'Material', value: 'PETG filament, 0.2 mm layers, 4 walls, 40% gyroid' },
          { label: 'Print parts', value: 'Yoke arms, crossbar, cradle plates, bearing caps, motor mounts' },
          { label: 'Reinforcement', value: 'Ribbed gussets, 608ZZ steel bearings, brass heat-set inserts' },
          { label: 'Fasteners', value: 'M3/M4 stainless screws into heat-set inserts' },
          { label: 'Mass', value: '≈40% lighter than metal frame' },
          { label: 'Limits', value: 'Keep below 60 °C; not for sustained heavy loads' },
        ],
      },
      {
        id: 'plywood',
        name: 'Plywood Frame (12 mm birch)',
        shortName: 'Plywood frame · 12 mm birch',
        tier: 'alternative',
        tagline: 'CNC-cut Baltic birch panels with steel bearing blocks',
        description:
          'A workshop-friendly alternative: 12 mm Baltic birch plywood parts cut on a CNC or laser, oiled and varnished, assembled with steel corner brackets and bolted bearing blocks. Easy to repair and demonstrate.',
        specs: [
          { label: 'Material', value: '12 mm Baltic birch plywood, oiled/varnished' },
          { label: 'Parts', value: 'Layered yoke side plates, cradle floor, trunnion cheeks' },
          { label: 'Hardware', value: 'Steel L-brackets, 608ZZ bearing blocks, M4 bolts + nyloc nuts' },
          { label: 'Joining', value: 'Bolted and glued dado joints, replaceable panels' },
          { label: 'Pan bearing', value: 'Steel lazy-susan / 6810 bearing flange' },
          { label: 'Finish', value: 'Clear matte varnish over sanded edges' },
        ],
      },
    ],
  },
  {
    key: 'power',
    label: 'Power Supply',
    icon: 'PlugZap',
    blurb: 'Regulated servo-rail power, routed through cutoff, fuse and e-stop.',
    affects: ['power'],
    defaultOption: 'psu',
    options: [
      {
        id: 'psu',
        name: 'Regulated Servo Power Supply',
        shortName: 'Regulated PSU · 10 A',
        tier: 'recommended',
        tagline: 'Bench PSU regulated to the exact servo voltage requirement',
        description:
          'A fan-cooled regulated switching supply set to the servo rail voltage — 7.42 V for the STS3215 servos, or 12.0 V when the high-torque servos are fitted. Its DC output runs first through the inline cutoff switch and fuse, then the emergency stop, then the servo adapter.',
        specs: [
          { label: 'Input', value: '100–240 V AC, 50/60 Hz' },
          { label: 'Output', value: 'Regulated 7.4 V (STS3215) or 12 V (high-torque) — auto-matched' },
          { label: 'Current', value: '10 A continuous / 12 A peak' },
          { label: 'Regulation', value: '±1%, ripple < 50 mV, CV/CC' },
          { label: 'Protection', value: 'OCP, OVP, OTP, short-circuit; cooling fan' },
          { label: 'Display', value: 'Live voltage / current readout, trim pot' },
          { label: 'Terminals', value: 'Screw terminals + binding posts' },
        ],
      },
      {
        id: 'battery',
        name: 'Battery with Voltage Regulator',
        shortName: '3S LiPo + 8 A regulator',
        tier: 'alternative',
        tagline: 'Portable 3S LiPo pack with a step-down servo-rail regulator',
        description:
          'A portable alternative: a 3S 11.1 V LiPo pack feeds an 8 A synchronous buck regulator adjusted to the servo rail requirement (7.4 V or 12 V boost/buck). An XT60 connector and low-voltage alarm make the pack easy to swap and monitor.',
        specs: [
          { label: 'Battery', value: '3S LiPo 11.1 V 5200 mAh 25C, 57.7 Wh' },
          { label: 'Regulator', value: '8 A DC-DC buck-boost, set to 7.4 V or 12 V servo rail' },
          { label: 'Connector', value: 'XT60 + JST-XH balance plug, 20 A blade fuse at pack' },
          { label: 'Filtering', value: '470 µF output capacitor, ferrite bead' },
          { label: 'Monitoring', value: 'Low-voltage buzzer/alarm, LED indicator' },
          { label: 'Runtime', value: '≈1.5–2 h typical tracking duty (estimated)' },
        ],
      },
    ],
  },
  {
    key: 'blaster',
    label: 'Blaster Prop',
    icon: 'Crosshair',
    blurb: 'Inert, non-operational visual prop mounted in the tilt cradle. No firing function.',
    affects: ['blaster'],
    defaultOption: 'pistolProp',
    options: [
      {
        id: 'pistolProp',
        name: 'Spring Pistol Prop — Reference Photo Style',
        shortName: 'Photo-style pistol prop',
        tier: 'reference',
        tagline: 'Inert prop modelled on the supplied toy-pistol photo',
        description:
          'Matches the supplied photo: a black spring-action toy-pistol silhouette with textured grip, machined-look slide, fixed trigger and a decorative under-barrel light/laser module. Built strictly as an inert visual prop — the firing mechanism, air nozzle, laser emitter and trigger linkage are omitted or locked, and no ammunition is present.',
        specs: [
          { label: 'Status', value: 'INERT PROP — no firing mechanism, no laser emission' },
          { label: 'Envelope', value: '≈250 mm long × 150 mm tall × 34 mm wide' },
          { label: 'Body', value: 'Matte black polymer frame, checkered grip panels, grip medallion' },
          { label: 'Slide / barrel', value: 'Metalized slide with serrations; sealed non-functional muzzle' },
          { label: 'Trigger', value: 'Moulded static trigger, fixed, no linkage' },
          { label: 'Under-barrel module', value: 'Decorative light/laser housing, lenses non-emitting (no LED/battery)' },
          { label: 'Magazine', value: 'Empty look-alike base plate, no projectiles' },
          { label: 'Mounting', value: 'Quick-release cradle clamp on the tilt axis' },
        ],
      },
      {
        id: 'motorised',
        name: 'Stock Motorised Nerf Blaster (inert)',
        shortName: 'Motorised flywheel prop',
        tier: 'recommended',
        tagline: 'Flywheel blaster silhouette with motors and cage represented statically',
        description:
          'A stock motorised flywheel blaster rendered as a non-operational prop: the flywheel cage, motors, battery tray, trigger and magazine are static visual geometry with no wiring, no power and no projectiles. It clamps into the same cradle via its top rail.',
        specs: [
          { label: 'Status', value: 'INERT PROP — motors disconnected, no firing circuit' },
          { label: 'Envelope', value: '≈560 mm long × 240 mm tall × 70 mm wide' },
          { label: 'Shell', value: 'ABS two-tone polymer shell (orange / white / grey)' },
          { label: 'Flywheel cage', value: 'Dual-flywheel cage visual, motors static and unpowered' },
          { label: 'Battery tray', value: 'Empty battery compartment, contacts removed' },
          { label: 'Trigger / magazine', value: 'Locked inert trigger, empty magazine well' },
          { label: 'Mounting', value: 'Top-rail clamp + rear support post' },
        ],
      },
      {
        id: 'spring',
        name: 'Stock Spring-Powered Nerf Blaster (inert)',
        shortName: 'Spring blaster prop',
        tier: 'alternative',
        tagline: 'Pump-action springer silhouette with static plunger and slide',
        description:
          'A stock spring-powered blaster silhouette rendered inert: the slide/pump, plunger tube, spring and trigger are static visual components with no propulsion path and no darts. The same cradle clamp holds its top rail.',
        specs: [
          { label: 'Status', value: 'INERT PROP — no plunger motion, no firing function' },
          { label: 'Envelope', value: '≈480 mm long × 200 mm tall × 62 mm wide' },
          { label: 'Shell', value: 'ABS polymer shell (teal / orange accents)' },
          { label: 'Action', value: 'Static top slide / pump handle, locked' },
          { label: 'Internals', value: 'Decorative plunger-tube window, spring static, air path sealed' },
          { label: 'Magazine', value: 'Empty magazine and barrel, no darts' },
          { label: 'Mounting', value: 'Top-rail clamp on tilt cradle' },
        ],
      },
    ],
  },
];

export const HARDWARE_BY_KEY: Record<ConfigKey, CategoryDef> = Object.fromEntries(
  HARDWARE_CATEGORIES.map((c) => [c.key, c]),
) as Record<ConfigKey, CategoryDef>;

export const DEFAULT_CONFIG: TurretConfig = {
  camera: 'zoom1080',
  computer: 'laptop',
  controller: 'esp32',
  servos: 'sts3215',
  servoInterface: 'adapter',
  frame: 'metal',
  power: 'psu',
  blaster: 'pistolProp',
};

export function getOption(category: ConfigKey, optionId: string): HardwareOption {
  const cat = HARDWARE_BY_KEY[category];
  return cat.options.find((o) => o.id === optionId) ?? cat.options[0];
}

export interface ComponentGroup {
  id: string;
  label: string;
  components: string[];
}

export const COMPONENT_GROUPS: ComponentGroup[] = [
  { id: 'vision', label: 'Vision & Compute', components: ['camera', 'computer'] },
  { id: 'control', label: 'Control & Actuation', components: ['controller', 'servo-interface', 'servo-pan', 'servo-tilt'] },
  { id: 'structure', label: 'Structure & Payload', components: ['frame', 'mounting-base', 'blaster', 'electronics-box', 'shield'] },
  { id: 'power', label: 'Power & Safety', components: ['power', 'safety-cutoff', 'safety-estop', 'safety-goggles'] },
  { id: 'wiring', label: 'Wiring & Fasteners', components: ['cables-usb', 'wiring-power', 'wiring-servo', 'connectors', 'fasteners'] },
];

export const ALL_COMPONENT_IDS = COMPONENT_GROUPS.flatMap((g) => g.components);

/** Component id → hardware config category that controls its appearance. */
export const COMPONENT_CATEGORY: Partial<Record<string, ConfigKey>> = {
  camera: 'camera',
  computer: 'computer',
  controller: 'controller',
  'servo-interface': 'servoInterface',
  'servo-pan': 'servos',
  'servo-tilt': 'servos',
  frame: 'frame',
  power: 'power',
  blaster: 'blaster',
};

export interface FixedComponentMeta {
  name: string;
  icon: string;
  tagline: string;
  description: string;
  specs: SpecRow[];
  tier?: Tier;
}

export const FIXED_COMPONENTS: Record<string, FixedComponentMeta> = {
  'mounting-base': {
    name: 'Sturdy Mounting Base & Tripod',
    icon: 'Anchor',
    tagline: 'Bolted steel tripod, pedestal and console shelf',
    description:
      'The foundation of the turret: a three-leg steel tripod with telescoping lower legs and rubber feet, a bolted central pedestal with top plate, and a side console backplate that carries the cutoff switch, e-stop and goggles shelf. Matches the deployed tripod stance of the reference turret photo.',
    specs: [
      { label: 'Footprint', value: 'Ø 800 mm across feet, 120° leg spacing' },
      { label: 'Pedestal', value: 'Ø 90 mm steel column, 425 mm to pan plane' },
      { label: 'Top plate', value: '10 mm steel, 4× M6 bolts' },
      { label: 'Legs', value: 'Square steel tube, clamp collars, rubber leveling feet' },
      { label: 'Console', value: 'Bolted side backplate + tray shelf (y = 310 mm)' },
      { label: 'Finish', value: 'Black / olive powder coat, zinc fasteners' },
    ],
    tier: 'recommended',
  },
  'electronics-box': {
    name: 'Electronics Enclosure',
    icon: 'Box',
    tagline: 'Olive die-cast enclosure on the pan head (bus hub / distribution)',
    description:
      'A sealed olive-grey enclosure mounted on the left of the pan head, echoing the large box on the reference turret. It houses the camera USB hub and power distribution, with a gasketed lid, latches, cable glands and a mounting bracket to the yoke.',
    specs: [
      { label: 'Envelope', value: '≈130 × 170 × 110 mm die-cast aluminium look' },
      { label: 'Ingress', value: 'Gasketed lid, 2 draw latches, 2 cable glands' },
      { label: 'Contents', value: 'USB hub, servo power distribution, spare fuses' },
      { label: 'Mounting', value: 'Bolted bracket to pan turntable / yoke' },
      { label: 'Finish', value: 'Olive drab powder coat, stainless hardware' },
    ],
  },
  shield: {
    name: 'Side Guard / Shield Panel',
    icon: 'Shield',
    tagline: 'Cosmetic olive guard panel around the payload (non-ballistic)',
    description:
      'An angular olive polymer guard panel fitted to the yoke behind the prop, visually matching the angular shield in the reference turret image. It is strictly a cosmetic guard for the demonstration model and offers no ballistic protection.',
    specs: [
      { label: 'Purpose', value: 'Cosmetic prop guard — NOT ballistic protection' },
      { label: 'Material', value: '3 mm olive ABS/polymer panel look' },
      { label: 'Mounting', value: 'Bolted to yoke arms with 4× M4 screws' },
      { label: 'Clearance', value: 'Clears blaster, camera and tilt sweep ±35°' },
    ],
  },
  'safety-cutoff': {
    name: 'Inline Power Cutoff Switch + Fuse',
    icon: 'Power',
    tagline: 'DPST rocker + 5 A glass fuse in the DC servo rail',
    description:
      'The first safety element in the power chain: a panel-mount DPST rocker switch and a 5 A glass cartridge fuse in a bayonet holder, mounted on the console backplate. It can isolate the servo rail from the supply before any other action.',
    specs: [
      { label: 'Switch', value: 'DPST illuminated rocker, 250 V AC / 10 A rated, 12 V DC' },
      { label: 'Fuse', value: '5 A fast-blow glass fuse (5×20 mm) in panel holder' },
      { label: 'Position', value: 'Console panel, top device (y = 264 mm)' },
      { label: 'Wiring', value: 'Series with DC+ from PSU / regulator to e-stop' },
    ],
  },
  'safety-estop': {
    name: 'Emergency Stop Button',
    icon: 'OctagonAlert',
    tagline: 'Red mushroom-head latching switch on yellow enclosure',
    description:
      'A prominent 22 mm red mushroom-head latching emergency stop on a yellow enclosure, mounted on the console panel below the cutoff switch. In the real build its normally-closed contacts break the servo power circuit immediately when pressed.',
    specs: [
      { label: 'Head', value: 'Ø 40 mm red mushroom, twist-to-release' },
      { label: 'Contact', value: '1 NC latching (breaks servo power circuit)' },
      { label: 'Enclosure', value: 'Yellow ABS station, 62 × 62 × 42 mm' },
      { label: 'Position', value: 'Console panel, lower device (y = 196 mm)' },
      { label: 'Marking', value: 'EMERGENCY STOP legend plate' },
    ],
  },
  'safety-goggles': {
    name: 'Eye Protection Equipment',
    icon: 'Glasses',
    tagline: 'Clear polycarbonate safety goggles on the console shelf',
    description:
      'Impact-rated clear safety goggles resting on the console shelf within reach of the operator. They are part of the safety system for any work around spring-loaded props and spinning servos.',
    specs: [
      { label: 'Standard', value: 'ANSI Z87.1 / EN 166 style impact-rated' },
      { label: 'Lens', value: 'Clear polycarbonate, indirect vented' },
      { label: 'Strap', value: 'Adjustable elastic headband' },
      { label: 'Position', value: 'Console shelf beside the pan pedestal' },
    ],
  },
  'cables-usb': {
    name: 'USB Cables',
    icon: 'Usb',
    tagline: 'Camera and host-to-controller USB links with strain reliefs',
    description:
      'Shielded USB cables connect the camera (or USB hub) and the computer to the controller board. The simulated data-flow overlay traces setpoints along these links.',
    specs: [
      { label: 'Camera link', value: 'USB 3.0 (zoom camera) or USB 2.0 (webcam) to hub / host' },
      { label: 'Controller link', value: 'USB-A / USB-C to micro-USB or USB-C, 115 200 baud serial' },
      { label: 'Cable', value: 'Black PVC, braided shield, strain reliefs, ferrite bead' },
      { label: 'Routing', value: 'Camera → yoke gland → desk host (service loop at pan/tilt axes)' },
    ],
  },
  'wiring-power': {
    name: 'Power Wiring',
    icon: 'Zap',
    tagline: '18 AWG silicone leads: PSU → cutoff/fuse → e-stop → adapter',
    description:
      'Red and black 18 AWG silicone-insulated DC leads carry servo power from the supply through the cutoff switch, fuse and emergency stop to the servo adapter board. Bundled with braided sleeving and labelled ferrules.',
    specs: [
      { label: 'Conductors', value: '18 AWG red (+V) / black (GND) silicone, 200 °C' },
      { label: 'Path', value: 'PSU → cutoff switch → fuse → e-stop → adapter power input' },
      { label: 'Terminations', value: 'Stripped ferrules, spade terminals, XT60 / DC barrel plug' },
      { label: 'Bundle', value: 'Braided sleeving, cable ties, labelled at both ends' },
    ],
  },
  'wiring-servo': {
    name: 'Servo Bus Wiring',
    icon: 'Cable',
    tagline: '22 AWG 3-wire TTL bus daisy chain through the pedestal and yoke',
    description:
      'Three-conductor 22 AWG servo-bus cable (VCC / GND / DATA) runs from the adapter up the pedestal to the pan servo and across the yoke to the tilt servo. Service loops at the pan axis and trunnion prevent stress during rotation.',
    specs: [
      { label: 'Conductors', value: '22 AWG red (VCC), black (GND), white (TTL DATA)' },
      { label: 'Topology', value: 'Daisy chain: adapter → pan servo (ID 1) → tilt servo (ID 2)' },
      { label: 'Rate', value: '1 Mbps half-duplex TTL, 20 ms (50 Hz) setpoint packets' },
      { label: 'Connectors', value: '3-pin 5264 / JST-style plugs with locking latches' },
      { label: 'Routing', value: 'Pedestal conduit → pan axis service loop → right yoke → tilt servo' },
    ],
  },
  connectors: {
    name: 'Connectors',
    icon: 'Plug',
    tagline: 'XT60, JST-XH, 3-pin servo, DC barrel, USB and ferrules',
    description:
      'A full set of connectors used across the build: XT60 battery connector, DC barrel jack, JST-XH and 3-pin servo bus plugs, USB-A/C and micro-USB, insulated spade terminals, bootlace ferrules and cable glands.',
    specs: [
      { label: 'Power', value: 'XT60 (battery), DC barrel 5.5/2.1 mm, insulated spade 4.8 mm' },
      { label: 'Signal', value: '3-pin 5264 servo bus plugs, JST-XH balance, dupont jumpers' },
      { label: 'Data', value: 'USB-C, micro-USB, USB-A' },
      { label: 'Terminals', value: 'Bootlace ferrules, ring terminals, WAGO lever nuts' },
      { label: 'Accessories', value: 'Cable glands, heat-shrink, zip ties, cable labels' },
    ],
  },
  fasteners: {
    name: 'Screws & Fasteners',
    icon: 'Wrench',
    tagline: 'M3–M8 screws, nuts, washers, standoffs and heat-set inserts',
    description:
      'Every joint is held with modelled fasteners: M3/M4 socket-head screws and nyloc nuts through the yoke and cradle, brass standoffs under the electronics boards, M8 anchor bolts on the tripod and base, plus washers, heat-set inserts and cable clips.',
    specs: [
      { label: 'Frame', value: 'M4 × 16 mm socket screws, washers, nyloc nuts' },
      { label: 'Electronics', value: 'M3 × 8 mm screws, brass 6 mm standoffs, M3 heat-set inserts' },
      { label: 'Tripod / base', value: 'M8 × 30 mm anchor bolts, M6 pedestal flange bolts' },
      { label: 'Servos', value: 'M3 mounting screws, 25T horn screws, 8 mm horn bolts' },
      { label: 'Extras', value: 'Cable clips, zip ties, thread-locker, spare fasteners' },
    ],
  },
};

export interface ComponentInfo {
  id: string;
  name: string;
  groupLabel: string;
  tagline: string;
  description: string;
  specs: SpecRow[];
  tier?: Tier;
  tierLabel?: string;
  icon: string;
  category?: ConfigKey;
  optionId?: string;
  /** All options available when this component maps to a hardware category. */
  options?: Array<{ id: string; name: string; tier: Tier }>;
  note?: string;
}

function groupLabelFor(id: string): string {
  return COMPONENT_GROUPS.find((g) => g.components.includes(id))?.label ?? 'Assembly';
}

const CATEGORY_ICON: Record<ConfigKey, string> = {
  camera: 'Camera',
  computer: 'Laptop',
  controller: 'Cpu',
  servos: 'Cog',
  servoInterface: 'CircuitBoard',
  frame: 'Frame',
  power: 'PlugZap',
  blaster: 'Crosshair',
};

export function getComponentInfo(id: string, config: TurretConfig): ComponentInfo | null {
  const catKey = COMPONENT_CATEGORY[id];
  if (catKey) {
    const cat = HARDWARE_BY_KEY[catKey];
    const opt = getOption(catKey, config[catKey]);
    const mergedInterface = catKey === 'controller' && config.servoInterface === 'esp32Adapter';
    const mergedLabel = id === 'servo-pan' ? 'Pan Servo (ID 1)' : id === 'servo-tilt' ? 'Tilt Servo (ID 2)' : undefined;
    let name = opt.name;
    if (id === 'servo-pan') name = `Pan Servo — ${opt.name.replace(' (×2)', '').replace(' (×2, heavier loads)', '')}`;
    if (id === 'servo-tilt') name = `Tilt Servo — ${opt.name.replace(' (×2)', '').replace(' (×2, heavier loads)', '')}`;
    let tagline = opt.tagline;
    let description = opt.description;
    let tier: Tier | undefined = opt.tier;
    let note: string | undefined;
    if (mergedInterface) {
      if (id === 'controller') {
        name = 'ESP32 (integrated on bus adapter)';
        tagline = 'Controller merged into the ESP32 servo adapter board';
        description =
          'With the ESP32 bus adapter selected, the controller is integrated onto the adapter PCB rather than mounted as a separate dev board. The same firmware, serial command protocol and 50 Hz servo loop run on it.';
        note = 'On-canvas: shown as part of the “Servo Interface” board.';
        tier = 'alternative';
      } else if (id === 'servo-interface') {
        description =
          opt.description + ' It also performs the controller role, so the separate ESP32/Arduino board is omitted from the tray.';
      }
    }
    if (id === 'camera' && config.camera === 'webcam') {
      description =
        opt.description + ' In the simulation the wider FOV reduces target pixel size, so detector confidence and tracking precision are slightly lower.';
    }
    return {
      id,
      name,
      groupLabel: groupLabelFor(id),
      tagline,
      description,
      specs: opt.specs,
      tier,
      tierLabel: tier ? TIER_LABEL[tier] : undefined,
      icon: CATEGORY_ICON[catKey],
      category: catKey,
      optionId: opt.id,
      options: cat.options.map((o) => ({ id: o.id, name: o.name, tier: o.tier })),
      note,
      ...(mergedLabel ? {} : {}),
    };
  }
  const fixed = FIXED_COMPONENTS[id];
  if (!fixed) return null;
  return {
    id,
    name: fixed.name,
    groupLabel: groupLabelFor(id),
    tagline: fixed.tagline,
    description: fixed.description,
    specs: fixed.specs,
    tier: fixed.tier,
    tierLabel: fixed.tier ? TIER_LABEL[fixed.tier] : undefined,
    icon: fixed.icon,
  };
}

export function activeOptionSummary(config: TurretConfig): Array<{ key: ConfigKey; label: string; value: string; tier: Tier }> {
  return HARDWARE_CATEGORIES.map((cat) => {
    const opt = getOption(cat.key, config[cat.key]);
    return { key: cat.key, label: cat.label, value: opt.shortName, tier: opt.tier };
  });
}

/** Dynamic servo-rail voltage implied by the active servo choice (volts). */
export function servoRailVoltage(config: TurretConfig): number {
  return config.servos === 'highTorque' ? 12.0 : 7.4;
}

export function powerDisplayVoltage(config: TurretConfig): string {
  return config.servos === 'highTorque' ? '12.04V' : '7.42V';
}

export interface SoftwareItem {
  name: string;
  role: string;
  detail: string;
}

export interface SoftwareLayer {
  id: string;
  title: string;
  subtitle: string;
  items: SoftwareItem[];
}

export const SOFTWARE_LAYERS: SoftwareLayer[] = [
  {
    id: 'language',
    title: 'Primary language',
    subtitle: 'Python 3.12 host application; C++ firmware on the controller; TypeScript/Three.js for this visualisation',
    items: [
      {
        name: 'Python 3.12',
        role: 'Primary programming language',
        detail:
          'Host pipeline: camera capture, OpenCV preprocessing, YOLO / colour detection, target selection, PID pan/tilt control, pyserial link to the controller, telemetry logging and UI overlay.',
      },
      {
        name: 'C++ / Arduino framework',
        role: 'Controller firmware',
        detail:
          'ESP32 (or Arduino Nano) parses newline-delimited setpoints at 115 200 baud, enforces soft limits and failsafe timeout, and sends Feetech bus packets at 1 Mbps over half-duplex TTL.',
      },
    ],
  },
  {
    id: 'vision',
    title: 'Image processing',
    subtitle: 'OpenCV 4.10 · NumPy',
    items: [
      {
        name: 'OpenCV (cv2)',
        role: 'Image acquisition & processing',
        detail:
          'V4L2 / UVC capture at 1920×1080 → resize to 640×360 for inference → optional undistort, Gaussian blur, colour-space conversion, exposure/region-of-interest handling and annotated preview composition.',
      },
      {
        name: 'NumPy',
        role: 'Array math & filtering',
        detail:
          'Normalised error vectors, bbox centre maths, exponential smoothing of servo commands and ring buffers for telemetry plots.',
      },
    ],
  },
  {
    id: 'detection',
    title: 'Target detection',
    subtitle: 'YOLO (primary) · OpenCV colour tracking (alternative)',
    items: [
      {
        name: 'YOLO (Ultralytics YOLOv8n)',
        role: 'AI-based object detection',
        detail:
          'Single-stage CNN detector producing class-labelled bounding boxes with confidence scores. Exported to ONNX / NCNN on Raspberry Pi or TensorRT on Jetson. The simulation uses the same box/confidence/class model and overlays YOLO-style labels.',
      },
      {
        name: 'OpenCV colour tracking',
        role: 'Alternative detection method',
        detail:
          'HSV threshold → morphological open/close → contour extraction → largest-blob bounding box and centroid. Faster and lighter than YOLO but sensitive to lighting and background colour; lower confidence and looser jitter are simulated.',
      },
      {
        name: 'Target selection',
        role: 'Tracker logic',
        detail:
          'Associates detections between frames by IoU and centre distance, prefers the highest-confidence target near the previous lock, computes bbox centre, and declares target loss after a configurable miss count.',
      },
    ],
  },
  {
    id: 'control',
    title: 'Control loop',
    subtitle: 'Dual PID controllers → servo setpoints',
    items: [
      {
        name: 'PID controller (pan & tilt)',
        role: 'Smooth aiming',
        detail:
          'Error in normalised image space (bbox centre − frame centre) feeds independent pan and tilt PIDs with anti-windup, derivative filtering, output clamping to servo speed limits and a dead-band. Outputs angular velocity commands integrated into position setpoints.',
      },
      {
        name: 'Failsafe / limits',
        role: 'Safety logic',
        detail:
          'Soft limits on pan (±80°) and tilt (−20°/+35°), watchdog stops motion if serial setpoints stop for >250 ms, and target-loss handling holds then scans.',
      },
    ],
  },
  {
    id: 'comms',
    title: 'Communication',
    subtitle: 'USB serial (CDC) · 115 200 baud · bus servo TTL 1 Mbps',
    items: [
      {
        name: 'pyserial',
        role: 'Computer ↔ controller serial link',
        detail:
          'Python opens /dev/ttyUSB0 (or COM port) at 115 200 baud, writes setpoint frames at 50 Hz and reads status/error frames asynchronously.',
      },
      {
        name: 'Serial protocol (ASCII lines)',
        role: 'Host → controller frames',
        detail:
          '`P<pan_deg>,T<tilt_deg>,E<enabled>\\n` e.g. `P12.42,T-4.08,E1\\n` → controller replies `OK,P12.41,T-4.10,V7.42,I0.63\\n`. Watchdog disables motion if no frame arrives for 250 ms.',
      },
      {
        name: 'Bus servo packet protocol',
        role: 'Controller → STS3215 bus',
        detail:
          'Half-duplex TTL packets at 1 Mbps addressed by servo ID (pan 1, tilt 2). Position in 0–4095 encoder counts (0.088°/step), speed, torque limit; servos return position, load, voltage and temperature.',
      },
    ],
  },
];

export const PIPELINE_STEPS: Array<{ id: string; label: string; tech: string; detail: string }> = [
  { id: 'capture', label: 'Camera capture', tech: '1080p USB · 30 fps', detail: 'Frame grab → 640×360 inference buffer' },
  { id: 'preprocess', label: 'Preprocess', tech: 'OpenCV · NumPy', detail: 'Resize, blur, colour convert' },
  { id: 'detect', label: 'Detect target', tech: 'YOLO / HSV colour tracking', detail: 'Bounding boxes + confidence + class' },
  { id: 'track', label: 'Select & track', tech: 'IoU + centre association', detail: 'Lock primary target, compute bbox centre' },
  { id: 'pid', label: 'PID pan / tilt', tech: 'Dual PID controllers', detail: 'Image error → angular velocity → setpoint' },
  { id: 'serial', label: 'USB serial', tech: 'pyserial · 115 200 baud', detail: 'P/T/E setpoint lines → controller' },
  { id: 'controller', label: 'ESP32 firmware', tech: 'Real-time 50 Hz loop', detail: 'Watchdog, limits, bus packetise' },
  { id: 'adapter', label: 'Bus servo adapter', tech: 'TTL half-duplex · 1 Mbps', detail: 'Convert UART → bus frames, distribute power' },
  { id: 'servos', label: 'Pan + tilt servos', tech: 'STS3215 ID 1 / ID 2', detail: 'Encoder feedback closes the loop' },
];

export const SERIAL_FRAMES = [
  { dir: 'host → ctrl', example: 'P12.42,T-4.08,E1\\n', note: '50 Hz setpoint frame (pan°, tilt°, enable)' },
  { dir: 'ctrl → host', example: 'OK,P12.41,T-4.10,V7.42,I0.63\\n', note: '12–20 Hz telemetry frame' },
  { dir: 'ctrl → bus', example: 'FF FF 01 03 2A 00 ...', note: 'STS3215 position write, ID 1 (pan)' },
  { dir: 'ctrl → bus', example: 'FF FF 02 03 2B 00 ...', note: 'STS3215 position write, ID 2 (tilt)' },
  { dir: 'bus → ctrl', example: 'FF FF 01 05 3C 01 ...', note: 'Status: position, load, voltage, temperature' },
];

export const PYTHON_SNIPPET = `# turret_tracker.py — host vision + PID + serial (excerpt)
import cv2, time, serial, math
from ultralytics import YOLO
from pid import PID

FRAME_W, FRAME_H = 640, 360
KP, KI, KD = 0.44, 0.16, 0.015           # PID gains per axis (match sim PID_GAINS)
pan_pid  = PID(KP, KI, KD, out_limit=40.0)  # deg/s
# tilt_pid uses the same gains with out_limit=26.0 deg/s; limits 40 / 26
tilt_pid = PID(KP, KI, KD, out_limit=26.0)

cap    = cv2.VideoCapture(0, cv2.CAP_V4L2)   # 1080p USB camera
cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1920)
cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 1080)
model  = YOLO("yolov8n.onnx")                 # TensorRT on Jetson
link   = serial.Serial("/dev/ttyUSB0", 115200, timeout=0)

def detect(frame, mode="yolo"):
    small = cv2.resize(frame, (FRAME_W, FRAME_H))
    if mode == "yolo":
        res = model.predict(small, imgsz=640, conf=0.35, verbose=False)[0]
        boxes = res.boxes.xyxy.cpu().numpy()
        confs = res.boxes.conf.cpu().numpy()
        return [(b, float(c)) for b, c in zip(boxes, confs)]
    hsv = cv2.cvtColor(cv2.GaussianBlur(small, (5, 5), 0), cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, (5, 120, 120), (22, 255, 255))   # orange foam target
    cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cnts:
        return []
    c = max(cnts, key=cv2.contourArea)
    return [(cv2.boundingRect(c), 0.80)]       # x, y, w, h, conf

pan_deg, tilt_deg = 0.0, 0.0
last_ts = time.monotonic()
lost_frames = 0

while True:
    ok, frame = cap.read()
    if not ok:
        break
    dt = min(0.1, max(1e-3, time.monotonic() - last_ts))
    last_ts = time.monotonic()

    dets = detect(frame, mode="yolo")
    if dets:
        lost_frames = 0
        (x1, y1, x2, y2), conf = max(dets, key=lambda d: d[1])
        cx, cy = (x1 + x2) / 2.0, (y1 + y2) / 2.0
        err_x = (cx - FRAME_W / 2.0) / (FRAME_W / 2.0)     # −1 … +1
        err_y = (FRAME_H / 2.0 - cy) / (FRAME_H / 2.0)     # up = positive
        pan_rate  = pan_pid(err_x, dt)
        tilt_rate = tilt_pid(err_y, dt)
        pan_deg  = max(-80.0, min(80.0, pan_deg  + pan_rate  * dt))
        tilt_deg = max(-20.0, min(35.0, tilt_deg + tilt_rate * dt))
    else:
        lost_frames += 1
        if lost_frames > 8:                     # ~8 frames → declare loss
            pan_pid.reset(); tilt_pid.reset()   # hold position, search later

    enabled = 1 if lost_frames <= 8 else 0
    link.write(f"P{pan_deg:.2f},T{tilt_deg:.2f},E{enabled}\\n".encode())
    cv2.imshow("Turret vision", annotated(small, dets, pan_deg, tilt_deg))`;

export const FIRMWARE_SNIPPET = `// turret_firmware.ino — ESP32 serial → STS3215 bus servo bridge (excerpt)
#include <Arduino.h>

static const uint32_t HOST_BAUD = 115200;   // USB serial to Python host
static const uint32_t BUS_BAUD  = 1000000;  // STS3215 bus (default 1 Mbps)
static const uint8_t  PAN_ID = 1, TILT_ID = 2;
static const float PAN_LIMIT = 80.0;
static const float TILT_MIN = -20.0, TILT_MAX = 35.0;

float panCmd = 0.0, tiltCmd = 0.0;
uint32_t lastHostMs = 0;
bool enabled = false;

void writeServoPos(uint8_t id, float deg, float speed) {
  // deg relative to centre 2048 counts (0.088°/count), 0–4095 wrap
  int32_t counts = 2048 + (int32_t)lroundf(deg / 0.087890625f);
  counts = (counts + 4096) % 4096;
  uint8_t pkt[10] = {0xFF, 0xFF, id, 0x03, 0x2A, 0x00,
                     (uint8_t)(counts & 0xFF), (uint8_t)(counts >> 8),
                     (uint8_t)constrain((int)speed, 0, 1023), 0x00};
  sendBusPacket(pkt, sizeof(pkt));   // half-duplex TTL, DE pin toggled
}

void loop() {
  // 1) parse "P12.42,T-4.08,E1\\n" from Python host
  while (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    float p, t; int e;
    if (sscanf(line.c_str(), "P%f,T%f,E%d", &p, &t, &e) == 3) {
      panCmd  = constrain(p, -PAN_LIMIT, PAN_LIMIT);
      tiltCmd = constrain(t, TILT_MIN, TILT_MAX);
      enabled = (e != 0);
      lastHostMs = millis();
    }
  }
  // 2) watchdog: drop torque if the host goes silent for >250 ms
  if (millis() - lastHostMs > 250) enabled = false;

  // 3) 50 Hz bus update
  static uint32_t last = 0;
  if (millis() - last >= 20) {
    last = millis();
    if (enabled) {
      writeServoPos(PAN_ID,  panCmd,  300);
      writeServoPos(TILT_ID, tiltCmd, 200);
    }
    Serial.printf("OK,P%.2f,T%.2f,V%.2f,I%.2f\\n",
                  panCmd, tiltCmd, readBusVoltage(), readBusCurrent());
  }
}`;

export const SOFTWARE_DEPLOYMENT = [
  { platform: 'Laptop', detection: 'YOLOv8n (PyTorch / ONNX)', expected: '~25–60 FPS (CPU/GPU)', note: 'Reference host' },
  { platform: 'Raspberry Pi 5', detection: 'YOLOv8n → NCNN / ONNX', expected: '~8–15 FPS', note: 'Use 640×360 input; colour tracking > 30 FPS' },
  { platform: 'Jetson Orin Nano', detection: 'YOLOv8n → TensorRT FP16', expected: '~60+ FPS', note: 'Lowest latency, highest headroom' },
];

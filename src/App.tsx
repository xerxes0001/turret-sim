import { useCallback, useEffect, useRef, useState } from 'react';
import { TurretScene, type LabelAnchor, type SceneStats } from './scene/TurretScene';
import { TrackingSim, renderCameraView, type SimSnapshot } from './sim';
import type { DetectionMode } from './sim/types';
import {
  DEFAULT_CONFIG,
  getComponentInfo,
  getOption,
  type ConfigKey,
  type TurretConfig,
} from './config/hardware';
import { LeftPanel, type LeftTab } from './ui/LeftPanel';
import { Toolbar } from './ui/Toolbar';
import { TrackerHud } from './ui/TrackerHud';
import { BlueprintModal } from './ui/BlueprintModal';
import { Inspector } from './ui/Inspector';
import { UI } from './ui/icons';

type MobileTab = 'workbench' | 'tracker';

export default function App() {
  const [config, setConfig] = useState<TurretConfig>(DEFAULT_CONFIG);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('assembly');

  const [labelsOn, setLabelsOn] = useState(true);
  const [cadMode, setCadMode] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [powerFlow, setPowerFlow] = useState(true);
  const [dataFlow, setDataFlow] = useState(true);
  const [exploded, setExploded] = useState(0);
  const [blueprintOpen, setBlueprintOpen] = useState(false);

  const [snap, setSnap] = useState<SimSnapshot | null>(null);
  const [targetSpeed, setTargetSpeed] = useState(1);
  const [anchors, setAnchors] = useState<LabelAnchor[]>([]);
  const [stats, setStats] = useState<SceneStats | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('tracker');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const feedRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<TurretScene | null>(null);
  const simRef = useRef<TrackingSim | null>(null);

  const configRef = useRef(config);
  configRef.current = config;
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;

  const refreshSnap = useCallback(() => {
    const sim = simRef.current;
    if (sim) setSnap(sim.snapshot());
  }, []);

  // ------------------------------------------------------------------ scene + sim + loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = stageRef.current;
    const feedCanvas = feedRef.current;
    if (!canvas || !container || !feedCanvas) return;

    const sim = new TrackingSim({
      camera: configRef.current.camera === 'webcam' ? 'webcam' : 'zoom',
    });
    simRef.current = sim;

    let scene: TurretScene;
    try {
      scene = new TurretScene({
        canvas,
        container,
        feedCanvas,
        callbacks: {
          onSelect: (id) => setSelected(id),
          onStats: (s) => setStats(s),
          onAnchors: (a) => setAnchors(a),
          onHover: (id, x, y) => setHover(id ? { id, x, y } : null),
        },
      });
    } catch (err) {
      console.error('[turret] scene init failed', err);
      setSceneError(err instanceof Error ? err.message : 'WebGL initialisation failed');
      return;
    }
    sceneRef.current = scene;

    const feedCtx = feedCanvas.getContext('2d');
    const initial = sim.snapshot();
    setSnap(initial);
    if (feedCtx) renderCameraView(feedCtx, initial);

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    let lastUi = 0;
    let lastFeed = 0;
    let lastPausedDraw = false;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      sim.step(dt);
      const s = sim.snapshot();

      // Camera feed: ~30 Hz in normal running, immediate redraw when pausing/resuming.
      const pausedChanged = s.paused !== lastPausedDraw;
      if (feedCtx && (pausedChanged || now - lastFeed >= 32)) {
        lastFeed = now;
        lastPausedDraw = s.paused;
        renderCameraView(feedCtx, s);
      }

      scene.setPose(s.panDeg, s.tiltDeg);
      scene.frame(dt, elapsed);

      if (now - lastUi >= 95) {
        lastUi = now;
        setSnap(s);
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      scene.dispose();
      sceneRef.current = null;
      simRef.current = null;
    };
  }, []);

  // ------------------------------------------------------------------ reflect React state into scene
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setConfig(config);
    scene.setHidden(hiddenRef.current);
  }, [config]);

  useEffect(() => {
    sceneRef.current?.setHidden(hidden);
  }, [hidden]);

  useEffect(() => {
    sceneRef.current?.setSelected(selected);
  }, [selected]);

  useEffect(() => {
    sceneRef.current?.setCadMode(cadMode);
  }, [cadMode]);

  useEffect(() => {
    sceneRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    sceneRef.current?.setShowPowerFlow(powerFlow);
  }, [powerFlow]);

  useEffect(() => {
    sceneRef.current?.setShowDataFlow(dataFlow);
  }, [dataFlow]);

  useEffect(() => {
    sceneRef.current?.setExploded(exploded / 100);
  }, [exploded]);

  // Lens selection drives the simulated camera FOV.
  useEffect(() => {
    simRef.current?.configure({ camera: config.camera === 'webcam' ? 'webcam' : 'zoom' });
    refreshSnap();
  }, [config.camera, refreshSnap]);

  // ------------------------------------------------------------------ handlers
  const handleSelectOption = useCallback((cat: ConfigKey, optionId: string) => {
    setConfig((prev) => (prev[cat] === optionId ? prev : { ...prev, [cat]: optionId }));
  }, []);

  const toggleHidden = useCallback((id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const showAll = useCallback(() => setHidden(new Set()), []);

  const focusComponent = useCallback((id: string) => {
    sceneRef.current?.focusComponent(id);
  }, []);

  const handlePause = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    const paused = sim.snapshot().paused;
    sim.configure({ paused: !paused });
    refreshSnap();
  }, [refreshSnap]);

  const handleOcclude = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.triggerOcclusion(3.4);
    refreshSnap();
  }, [refreshSnap]);

  const handleResetSim = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.reset();
    const s = sim.snapshot();
    setSnap(s);
    sceneRef.current?.setPose(s.panDeg, s.tiltDeg);
    const ctx = feedRef.current?.getContext('2d');
    if (ctx) renderCameraView(ctx, s);
  }, []);

  const handleMode = useCallback(
    (mode: DetectionMode) => {
      simRef.current?.configure({ mode });
      refreshSnap();
    },
    [refreshSnap],
  );

  const handleAutoLoss = useCallback(
    (value: boolean) => {
      simRef.current?.configure({ autoLoss: value });
      refreshSnap();
    },
    [refreshSnap],
  );

  const handleSpeed = useCallback(
    (value: number) => {
      setTargetSpeed(value);
      simRef.current?.configure({ targetSpeed: value });
      refreshSnap();
    },
    [refreshSnap],
  );

  const handleResetView = useCallback(() => sceneRef.current?.resetView(), []);
  const handleFocusSelected = useCallback(() => {
    if (selected) sceneRef.current?.focusComponent(selected);
  }, [selected]);
  const handleExportGLB = useCallback(() => sceneRef.current?.exportGLB(), []);
  const handleExportSTL = useCallback(() => sceneRef.current?.exportSTL(), []);

  // Global shortcut: Escape clears the current selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !blueprintOpen) setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blueprintOpen]);

  const cameraName = getOption('camera', config.camera).shortName;
  const hoverInfo = hover ? getComponentInfo(hover.id, config) : null;

  return (
    <div className={`app mobile-tab-${mobileTab}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <UI.Crosshair size={20} />
          </span>
          <div className="brand-text">
            <h1>
              Turret <span>MK-I</span>
            </h1>
            <p>Camera-Guided Nerf Turret · Interactive 3D Engineering Simulation</p>
          </div>
        </div>

        <div className="topbar-meta">
          <span className="live-chip">
            <span className="live-dot" aria-hidden="true" /> LIVE SIM
          </span>
          <span className="spec-chip mono">745 mm tall · Ø 800 mm · pan ±80° · tilt −20°/+35°</span>
        </div>

        <div className="inert-banner" role="note">
          <UI.ShieldAlert size={15} />
          <span>
            <strong>INERT PROP</strong> — no firing mechanism · no projectiles · no laser emission
          </span>
        </div>
      </header>

      <main className="workspace">
        <div className="mobile-tabs" role="tablist" aria-label="Mobile panels">
          <button
            role="tab"
            aria-selected={mobileTab === 'workbench'}
            className={`mtab ${mobileTab === 'workbench' ? 'active' : ''}`}
            onClick={() => setMobileTab('workbench')}
          >
            <UI.Layers size={14} /> Workbench
          </button>
          <button
            role="tab"
            aria-selected={mobileTab === 'tracker'}
            className={`mtab ${mobileTab === 'tracker' ? 'active' : ''}`}
            onClick={() => setMobileTab('tracker')}
          >
            <UI.ScanEye size={14} /> AI Tracker
          </button>
        </div>

        <LeftPanel
          tab={leftTab}
          onTab={setLeftTab}
          config={config}
          hidden={hidden}
          selected={selected}
          onSelect={setSelected}
          onFocus={focusComponent}
          onToggleHidden={toggleHidden}
          onShowAll={showAll}
          onCloseInspector={() => setSelected(null)}
          onSelectOption={handleSelectOption}
        />

        <section className="stage-wrap" aria-label="3D assembly viewport">
          <div className="stage" ref={stageRef}>
            <canvas ref={canvasRef} className="gl-canvas" aria-label="Interactive 3D model of the camera-guided turret" />

            {sceneError && (
              <div className="stage-error" role="alert">
                <UI.Alert size={22} />
                <strong>3D viewport could not start</strong>
                <p>{sceneError}</p>
              </div>
            )}

            {labelsOn && !sceneError && (
              <div className="label-layer">
                {anchors.map((a) =>
                  a.visible ? (
                    <button
                      key={a.id}
                      className={`anchor ${selected === a.componentId ? 'active' : ''}`}
                      style={{ left: a.x, top: a.y }}
                      onClick={() => setSelected(a.componentId)}
                      title={`Inspect ${a.text}`}
                    >
                      <span className="anchor-dot" aria-hidden="true" />
                      <span className="anchor-text">
                        <b>{a.text}</b>
                        {a.sub && <em>{a.sub}</em>}
                      </span>
                    </button>
                  ) : null,
                )}
              </div>
            )}

            {hover && hoverInfo && (
              <div className="hover-tip" style={{ left: hover.x, top: hover.y }}>
                <b>{hoverInfo.name}</b>
                <span>Click to inspect · double-click to focus</span>
              </div>
            )}

            {selected && !sceneError && (
              <div className="stage-inspector">
                <Inspector
                  id={selected}
                  config={config}
                  hidden={hidden.has(selected)}
                  onClose={() => setSelected(null)}
                  onFocus={() => focusComponent(selected)}
                  onShow={() => toggleHidden(selected)}
                  onSelectOption={handleSelectOption}
                />
              </div>
            )}

            <div className="stage-hint">
              <UI.MousePointer2 size={12} /> Drag to orbit · scroll / pinch to zoom · click a part to inspect ·
              double-click to focus
            </div>
            {stats && !sceneError && (
              <div className="stage-stats mono">
                {stats.fps} fps · {(stats.triangles / 1000).toFixed(1)}k tris · {stats.meshes} draw calls
              </div>
            )}
          </div>

          <Toolbar
            labelsOn={labelsOn}
            cadMode={cadMode}
            autoRotate={autoRotate}
            powerFlow={powerFlow}
            dataFlow={dataFlow}
            exploded={exploded}
            hasSelection={selected !== null}
            onResetView={handleResetView}
            onFocusSelected={handleFocusSelected}
            onToggleLabels={() => setLabelsOn((v) => !v)}
            onToggleCad={() => setCadMode((v) => !v)}
            onToggleAutoRotate={() => setAutoRotate((v) => !v)}
            onTogglePower={() => setPowerFlow((v) => !v)}
            onToggleData={() => setDataFlow((v) => !v)}
            onExploded={setExploded}
            onOpenBlueprint={() => setBlueprintOpen(true)}
            onExportGLB={handleExportGLB}
            onExportSTL={handleExportSTL}
          />
        </section>

        <TrackerHud
          snap={snap}
          feedRef={feedRef}
          cameraName={cameraName}
          targetSpeed={targetSpeed}
          onPause={handlePause}
          onOcclude={handleOcclude}
          onReset={handleResetSim}
          onMode={handleMode}
          onAutoLoss={handleAutoLoss}
          onSpeed={handleSpeed}
        />
      </main>

      <BlueprintModal
        open={blueprintOpen}
        onClose={() => setBlueprintOpen(false)}
        onExportGLB={handleExportGLB}
        onExportSTL={handleExportSTL}
      />
    </div>
  );
}

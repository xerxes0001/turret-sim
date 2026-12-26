import { UI } from './icons';

interface ToolbarProps {
  labelsOn: boolean;
  cadMode: boolean;
  autoRotate: boolean;
  powerFlow: boolean;
  dataFlow: boolean;
  exploded: number;
  hasSelection: boolean;
  onResetView: () => void;
  onFocusSelected: () => void;
  onToggleLabels: () => void;
  onToggleCad: () => void;
  onToggleAutoRotate: () => void;
  onTogglePower: () => void;
  onToggleData: () => void;
  onExploded: (v: number) => void;
  onOpenBlueprint: () => void;
  onExportGLB: () => void;
  onExportSTL: () => void;
}

export function Toolbar({
  labelsOn,
  cadMode,
  autoRotate,
  powerFlow,
  dataFlow,
  exploded,
  hasSelection,
  onResetView,
  onFocusSelected,
  onToggleLabels,
  onToggleCad,
  onToggleAutoRotate,
  onTogglePower,
  onToggleData,
  onExploded,
  onOpenBlueprint,
  onExportGLB,
  onExportSTL,
}: ToolbarProps) {
  return (
    <div className="toolbar" role="toolbar" aria-label="3D view controls">
      <div className="tb-group">
        <button className="tb-btn" onClick={onResetView} title="Reset camera view">
          <UI.Rotate size={15} /> <span>Reset view</span>
        </button>
        <button
          className="tb-btn tb-icon-only"
          onClick={onFocusSelected}
          disabled={!hasSelection}
          title={hasSelection ? 'Focus selected component' : 'Select a component first'}
          aria-label="Focus selected component"
        >
          <UI.Focus size={15} />
        </button>
        <button
          className={`tb-btn ${autoRotate ? 'active' : ''}`}
          aria-pressed={autoRotate}
          onClick={onToggleAutoRotate}
          title="Toggle slow auto-rotate"
        >
          <UI.Rotate3d size={15} /> <span>Orbit</span>
        </button>
      </div>

      <div className="tb-divider" aria-hidden="true" />

      <div className="tb-group">
        <button
          className={`tb-btn ${labelsOn ? 'active' : ''}`}
          aria-pressed={labelsOn}
          onClick={onToggleLabels}
          title="Show / hide 3D callout labels"
        >
          <UI.Tag size={15} /> <span>Labels</span>
        </button>
        <button
          className={`tb-btn ${cadMode ? 'active active-amber' : ''}`}
          aria-pressed={cadMode}
          onClick={onToggleCad}
          title="CAD mode — blueprint shading, edges and dimensions"
        >
          <UI.FileCode size={15} /> <span>CAD mode</span>
        </button>
      </div>

      <div className="tb-divider" aria-hidden="true" />

      <div className="tb-group">
        <button
          className={`tb-btn ${powerFlow ? 'active active-amber' : ''}`}
          aria-pressed={powerFlow}
          onClick={onTogglePower}
          title="Show power flow: PSU → cutoff/fuse → e-stop → adapter"
        >
          <UI.Zap size={15} /> <span>Power flow</span>
        </button>
        <button
          className={`tb-btn ${dataFlow ? 'active active-cyan' : ''}`}
          aria-pressed={dataFlow}
          onClick={onToggleData}
          title="Show data & servo-bus flows: host ↔ controller ↔ servos"
        >
          <UI.Cable size={15} /> <span>Data flow</span>
        </button>
      </div>

      <div className="tb-divider" aria-hidden="true" />

      <label className="tb-slider" title="Explode the assembly along its assembly axes">
        <span className="tb-slider-label">Exploded</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(exploded)}
          onChange={(e) => onExploded(Number(e.target.value))}
          aria-label="Exploded view amount"
        />
        <span className="tb-slider-val">{Math.round(exploded)}%</span>
      </label>

      <div className="tb-spacer" />

      <div className="tb-group">
        <button className="tb-btn tb-blueprint" onClick={onOpenBlueprint} title="Open dimensioned engineering blueprint">
          <UI.FileImage size={15} /> <span>Blueprint</span>
        </button>
        <button className="tb-btn" onClick={onExportGLB} title="Export assembly as binary glTF (.glb)">
          <UI.Download size={15} /> <span>GLB</span>
        </button>
        <button className="tb-btn" onClick={onExportSTL} title="Export assembly as binary STL (.stl)">
          <UI.Download size={15} /> <span>STL</span>
        </button>
      </div>
    </div>
  );
}

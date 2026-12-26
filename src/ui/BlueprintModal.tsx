import { useEffect, useState } from 'react';
import { UI } from './icons';

interface BlueprintModalProps {
  open: boolean;
  onClose: () => void;
  onExportGLB: () => void;
  onExportSTL: () => void;
}

const ZOOMS = [100, 135, 175, 220] as const;

export function BlueprintModal({ open, onClose, onExportGLB, onExportSTL }: BlueprintModalProps) {
  const [zoomIdx, setZoomIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const svgUrl = `${import.meta.env.BASE_URL}turret-blueprint.svg`;

  useEffect(() => {
    if (!open) return;
    setZoomIdx(0);
    setLoaded(false);
    setFailed(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const zoom = ZOOMS[zoomIdx];

  return (
    <div className="bp-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bp-dialog" role="dialog" aria-modal="true" aria-label="Engineering blueprint — general arrangement">
        <header className="bp-head">
          <div className="bp-title">
            <span className="bp-title-icon">
              <UI.FileImage size={18} />
            </span>
            <div>
              <div className="bp-eyebrow">Drawing GA-01 · Sheet 1 of 1 · Rev A</div>
              <h2>General Arrangement &amp; Envelope — Camera-Guided Turret MK-I</h2>
            </div>
          </div>
          <div className="bp-actions">
            <div className="bp-zoom" role="group" aria-label="Zoom drawing">
              <button
                className="btn btn-tiny"
                onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
                disabled={zoomIdx === 0}
                aria-label="Zoom out"
              >
                −
              </button>
              <span className="bp-zoom-val">{zoom}%</span>
              <button
                className="btn btn-tiny"
                onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))}
                disabled={zoomIdx === ZOOMS.length - 1}
                aria-label="Zoom in"
              >
                +
              </button>
            </div>
            <a className="btn btn-soft" href={svgUrl} target="_blank" rel="noreferrer" title="Open drawing in a new tab">
              <UI.Maximize2 size={14} /> <span>Open</span>
            </a>
            <a className="btn btn-primary" href={svgUrl} download="turret-blueprint-GA01.svg" title="Download vector blueprint (SVG)">
              <UI.Download size={14} /> <span>SVG</span>
            </a>
            <button className="btn btn-soft" onClick={onExportGLB} title="Export 3D assembly (.glb)">
              <UI.Download size={14} /> <span>GLB</span>
            </button>
            <button className="btn btn-soft" onClick={onExportSTL} title="Export 3D assembly (.stl)">
              <UI.Download size={14} /> <span>STL</span>
            </button>
            <button className="btn btn-ghost btn-icon-only" onClick={onClose} aria-label="Close blueprint" title="Close (Esc)">
              <UI.X size={18} />
            </button>
          </div>
        </header>

        <div className={`bp-viewport ${zoom > 100 ? 'zoomed' : ''}`}>
          {!failed ? (
            <img
              key={svgUrl}
              src={svgUrl}
              alt="Dimensioned engineering blueprint of the inert camera-guided turret: front, right-side and top orthographic views, overall dimensions, bill of materials, title block and inert-prop notice."
              className="bp-sheet"
              style={{ width: `${zoom}%` }}
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              draggable={false}
            />
          ) : (
            <div className="bp-fallback">
              <UI.FileImage size={34} />
              <strong>Blueprint sheet not found</strong>
              <p>
                Expected <code>public/turret-blueprint.svg</code> to be served at <code>{svgUrl}</code>.
              </p>
            </div>
          )}
          {!loaded && !failed && <div className="bp-loading">Loading drawing sheet…</div>}
        </div>

        <footer className="bp-foot">
          <span className="bp-inert">
            <UI.ShieldAlert size={14} /> INERT PROP — NO FIRING MECHANISM · NO PROJECTILES · NO LASER EMISSION
          </span>
          <span className="bp-dims">
            Units mm · Overall H 745 · Pan axis 425 · Tilt axis 605 · Yoke 290 · Footprint Ø800 · Pan ±80° · Tilt −20°/+35°
          </span>
        </footer>
      </div>
    </div>
  );
}

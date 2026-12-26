import { getComponentInfo, type ConfigKey, type TurretConfig } from '../config/hardware';
import { Icon, UI } from './icons';
import { TierChip } from './bits';

interface InspectorProps {
  id: string;
  config: TurretConfig;
  hidden: boolean;
  compact?: boolean;
  onClose: () => void;
  onFocus: () => void;
  onShow: () => void;
  onSelectOption: (cat: ConfigKey, optionId: string) => void;
}

export function Inspector({ id, config, hidden, compact, onClose, onFocus, onShow, onSelectOption }: InspectorProps) {
  const info = getComponentInfo(id, config);
  if (!info) return null;
  const isBlaster = info.category === 'blaster' || id === 'blaster';
  const tierNote =
    info.tier === 'reference'
      ? 'Reference photo variant — matched to the supplied prop image.'
      : info.tier === 'recommended'
        ? 'Recommended configuration for this build.'
        : 'Alternative option supported by the same architecture.';

  return (
    <aside className={`inspector ${compact ? 'inspector-inline' : 'inspector-card'}`} aria-label={`Inspector — ${info.name}`}>
      <header className="insp-head">
        <span className="insp-icon">
          <Icon name={info.icon} size={18} />
        </span>
        <div className="insp-title">
          <div className="insp-group">{info.groupLabel}</div>
          <h3>{info.name}</h3>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close inspector" title="Close inspector">
          <UI.X size={16} />
        </button>
      </header>

      <div className="insp-chips">
        <TierChip tier={info.tier} label={info.tierLabel} />
        <span className="insp-tier-note">{tierNote}</span>
      </div>

      <p className="insp-tagline">{info.tagline}</p>
      <p className="insp-desc">{info.description}</p>
      {info.note && (
        <p className="insp-note">
          <UI.Info size={13} /> {info.note}
        </p>
      )}
      {isBlaster && (
        <p className="insp-callout">
          <UI.ShieldAlert size={14} />
          <span>
            <strong>Inert visual prop.</strong> Trigger is fixed, there is no firing mechanism, no ammunition and no
            laser emission. Geometry is never animated to fire.
          </span>
        </p>
      )}

      {info.category && info.options && info.options.length > 1 && (
        <div className="insp-options">
          <div className="mini-label">Switch variant</div>
          <div className="chip-row">
            {info.options.map((o) => {
              const active = info.optionId === o.id;
              return (
                <button
                  key={o.id}
                  className={`chip ${active ? 'chip-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onSelectOption(info.category as ConfigKey, o.id)}
                  title={`${o.name} — ${o.tier}`}
                >
                  {active && <UI.Check size={11} />}
                  {o.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <dl className="spec-list">
        {info.specs.map((s) => (
          <div key={s.label} className="spec-row">
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="insp-actions">
        <button className="btn btn-primary" onClick={onFocus}>
          <UI.Focus size={14} /> Focus in 3D
        </button>
        {hidden && (
          <button className="btn" onClick={onShow}>
            <UI.Eye size={14} /> Show component
          </button>
        )}
      </div>
    </aside>
  );
}

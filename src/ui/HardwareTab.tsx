import { memo } from 'react';
import {
  HARDWARE_CATEGORIES,
  getOption,
  type ConfigKey,
  type TurretConfig,
} from '../config/hardware';
import { Icon } from './icons';
import { TierChip } from './bits';

interface HardwareTabProps {
  config: TurretConfig;
  onSelectOption: (cat: ConfigKey, optionId: string) => void;
}

export const HardwareTab = memo(function HardwareTab({ config, onSelectOption }: HardwareTabProps) {
  return (
    <div className="tab-body">
      <div className="panel-intro">
        <strong>Build configuration</strong>
        <p>
          Every component and alternative below exists in the 3D model. Switch options to rebuild the assembly live —
          the tracker automatically follows the selected camera lens.
        </p>
      </div>

      {HARDWARE_CATEGORIES.map((cat) => {
        const current = getOption(cat.key, config[cat.key]);
        return (
          <section key={cat.key} className="hw-cat">
            <header className="hw-cat-head">
              <span className="hw-cat-ic">
                <Icon name={cat.icon} size={16} />
              </span>
              <div className="hw-cat-title">
                <h4>{cat.label}</h4>
                <p>{cat.blurb}</p>
              </div>
            </header>
            <div className="hw-current">
              <span className="mini-label">Active</span>
              <span className="hw-current-name">{current.shortName}</span>
              <TierChip tier={current.tier} short />
            </div>

            <div className="hw-options" role="radiogroup" aria-label={`${cat.label} options`}>
              {cat.options.map((opt) => {
                const active = opt.id === current.id;
                return (
                  <div key={opt.id} className={`hw-opt ${active ? 'active' : ''}`}>
                    <button
                      role="radio"
                      aria-checked={active}
                      className="hw-opt-head"
                      onClick={() => onSelectOption(cat.key, opt.id)}
                    >
                      <span className={`radio-dot ${active ? 'on' : ''}`} aria-hidden="true" />
                      <span className="hw-opt-main">
                        <span className="hw-opt-name">{opt.name}</span>
                        {!active && <span className="hw-opt-tag">{opt.tagline}</span>}
                      </span>
                      <TierChip tier={opt.tier} short />
                    </button>
                    {active && (
                      <div className="hw-opt-body">
                        <p className="hw-opt-tagline">{opt.tagline}</p>
                        <p className="hw-opt-desc">{opt.description}</p>
                        <dl className="spec-list spec-compact">
                          {opt.specs.map((s) => (
                            <div key={s.label} className="spec-row">
                              <dt>{s.label}</dt>
                              <dd>{s.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="tier-legend">
        <span className="mini-label">Tier key</span>
        <div className="tier-legend-row">
          <TierChip tier="recommended" short /> <span>baseline build for this demo</span>
        </div>
        <div className="tier-legend-row">
          <TierChip tier="alternative" short /> <span>swap-in option, same architecture</span>
        </div>
        <div className="tier-legend-row">
          <TierChip tier="reference" short /> <span>modelled on the supplied reference photo</span>
        </div>
      </div>
    </div>
  );
});

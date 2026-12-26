import { memo } from 'react';
import { COMPONENT_GROUPS, getComponentInfo, type TurretConfig } from '../config/hardware';
import { Icon, UI } from './icons';
import { SectionLabel } from './bits';
import { Inspector } from './Inspector';
import type { ConfigKey } from '../config/hardware';

interface AssemblyTabProps {
  config: TurretConfig;
  hidden: Set<string>;
  selected: string | null;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onShowAll: () => void;
  onCloseInspector: () => void;
  onSelectOption: (cat: ConfigKey, optionId: string) => void;
}

export const AssemblyTab = memo(function AssemblyTab({
  config,
  hidden,
  selected,
  onSelect,
  onFocus,
  onToggleHidden,
  onShowAll,
  onCloseInspector,
  onSelectOption,
}: AssemblyTabProps) {
  const total = COMPONENT_GROUPS.reduce((n, g) => n + g.components.length, 0);
  const hiddenCount = COMPONENT_GROUPS.reduce(
    (n, g) => n + g.components.filter((c) => hidden.has(c)).length,
    0,
  );

  return (
    <div className="tab-body">
      {selected && (
        <div className="inspector-mobile-wrap">
          <Inspector
            id={selected}
            config={config}
            hidden={hidden.has(selected)}
            compact
            onClose={onCloseInspector}
            onFocus={() => onFocus(selected)}
            onShow={() => onToggleHidden(selected)}
            onSelectOption={onSelectOption}
          />
        </div>
      )}

      <SectionLabel
        right={
          <span className="asm-count">
            {total - hiddenCount}/{total} shown
          </span>
        }
      >
        Assembly tree
      </SectionLabel>
      <div className="asm-tools">
        <span className="hint-text">Click to inspect · double-click to focus · eye hides in 3D</span>
        {hiddenCount > 0 && (
          <button className="btn btn-tiny" onClick={onShowAll}>
            <UI.Eye size={12} /> Show all
          </button>
        )}
      </div>

      {COMPONENT_GROUPS.map((group) => (
        <section key={group.id} className="tree-group">
          <header className="tree-group-head">
            <span>{group.label}</span>
            <span className="tree-group-count">{group.components.length}</span>
          </header>
          <div className="tree-rows">
            {group.components.map((id) => {
              const info = getComponentInfo(id, config);
              if (!info) return null;
              const isHidden = hidden.has(id);
              const isSelected = selected === id;
              return (
                <div
                  key={id}
                  className={`tree-row ${isSelected ? 'sel' : ''} ${isHidden ? 'is-hidden' : ''}`}
                >
                  <button
                    className="tree-main"
                    onClick={() => onSelect(id)}
                    onDoubleClick={() => {
                      onSelect(id);
                      onFocus(id);
                    }}
                    title="Click to inspect · double-click to focus in 3D"
                    aria-pressed={isSelected}
                  >
                    <span className="tree-ic">
                      <Icon name={info.icon} size={14} />
                    </span>
                    <span className="tree-text">
                      <span className="tree-name">{info.name}</span>
                      <span className="tree-sub">{info.tagline}</span>
                    </span>
                  </button>
                  <button
                    className="icon-btn eye"
                    aria-pressed={isHidden}
                    aria-label={`${isHidden ? 'Show' : 'Hide'} ${info.name} in 3D`}
                    title={isHidden ? 'Show in 3D' : 'Hide in 3D'}
                    onClick={() => onToggleHidden(id)}
                  >
                    {isHidden ? <UI.EyeOff size={14} /> : <UI.Eye size={14} />}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
});

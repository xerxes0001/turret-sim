import { memo } from 'react';
import type { ConfigKey, TurretConfig } from '../config/hardware';
import { UI } from './icons';
import { AssemblyTab } from './AssemblyTab';
import { HardwareTab } from './HardwareTab';
import { SoftwareTab } from './SoftwareTab';

export type LeftTab = 'assembly' | 'hardware' | 'software';

interface LeftPanelProps {
  tab: LeftTab;
  onTab: (tab: LeftTab) => void;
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

const TABS: Array<{ id: LeftTab; label: string; icon: typeof UI.Layers }> = [
  { id: 'assembly', label: 'Assembly', icon: UI.Layers },
  { id: 'hardware', label: 'Hardware', icon: UI.Sliders },
  { id: 'software', label: 'Software', icon: UI.Code },
];

export const LeftPanel = memo(function LeftPanel({
  tab,
  onTab,
  config,
  hidden,
  selected,
  onSelect,
  onFocus,
  onToggleHidden,
  onShowAll,
  onCloseInspector,
  onSelectOption,
}: LeftPanelProps) {
  return (
    <section className="left-panel panel" aria-label="Design workbench">
      <div className="panel-head">
        <div className="panel-eyebrow">Workbench</div>
        <div className="tabbar" role="tablist" aria-label="Workbench tabs">
          {TABS.map(({ id, label, icon: TabIcon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={`tab-btn ${tab === id ? 'active' : ''}`}
              onClick={() => onTab(id)}
            >
              <TabIcon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="panel-scroll" role="tabpanel">
        {tab === 'assembly' && (
          <AssemblyTab
            config={config}
            hidden={hidden}
            selected={selected}
            onSelect={onSelect}
            onFocus={onFocus}
            onToggleHidden={onToggleHidden}
            onShowAll={onShowAll}
            onCloseInspector={onCloseInspector}
            onSelectOption={onSelectOption}
          />
        )}
        {tab === 'hardware' && <HardwareTab config={config} onSelectOption={onSelectOption} />}
        {tab === 'software' && <SoftwareTab />}
      </div>
    </section>
  );
});

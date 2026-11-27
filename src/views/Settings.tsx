import { useState } from 'react';
import { Check, Download, FolderOpen, Volume2 } from 'lucide-react';
import { useApp } from '../store';
import { api } from '../api';
import { THEMES } from '../lib/themes';
import { chime } from '../lib/sound';
import type { Settings } from '@shared/types';

function Row({ label, desc, children }: { label: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-text">
        <div className="set-label">{label}</div>
        {desc && <div className="set-desc">{desc}</div>}
      </div>
      {children}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />;
}

export function SettingsView() {
  const settings = useApp((s) => s.settings);
  const dataDir = useApp((s) => s.dataDir);
  const version = useApp((s) => s.version);
  const { updateSettings, showToast, set: setState } = useApp.getState();
  const [exporting, setExporting] = useState(false);
  const set = (patch: Partial<Settings>) => void updateSettings(patch);

  return (
    <div className="page" data-testid="settings">
      <div className="page-head">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Everything stays on this computer.</p>
        </div>
      </div>

      <section className="set-section" aria-labelledby="set-appearance">
        <h2 className="set-title" id="set-appearance">
          Appearance
        </h2>
        <div className="card">
          <div className="theme-grid" role="radiogroup" aria-label="Theme">
            {THEMES.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={settings.theme === t.id}
                className="theme-swatch"
                onClick={() => set({ theme: t.id })}
                data-testid={`theme-${t.id}`}
              >
                <span
                  className="theme-preview"
                  style={{
                    background:
                      t.id === 'system' ? `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)` : t.swatch[0],
                  }}
                  aria-hidden
                >
                  <i style={{ background: t.id === 'system' ? '#e5e5e7' : t.swatch[1] }} />
                  <i style={{ background: t.id === 'system' ? '#2a2a2e' : t.swatch[1], height: 32 }} />
                  <i style={{ background: t.swatch[2], height: 14 }} />
                </span>
                <span className="theme-name">
                  {t.name}
                  {settings.theme === t.id && <Check size={14} aria-hidden />}
                </span>
              </button>
            ))}
          </div>
          <Row label="Clock format" desc="Used on Today, the world clock and alarms.">
            <div className="seg" role="group" aria-label="Clock format">
              <button aria-pressed={!settings.clock24h} onClick={() => set({ clock24h: false })}>
                12-hour
              </button>
              <button aria-pressed={settings.clock24h} onClick={() => set({ clock24h: true })}>
                24-hour
              </button>
            </div>
          </Row>
          <Row label="Sidebar" desc="Show labels, or collapse to a slim icon rail (Ctrl+B). Narrow windows always use the rail.">
            <div className="seg" role="group" aria-label="Sidebar">
              <button aria-pressed={!settings.sidebarCollapsed} onClick={() => set({ sidebarCollapsed: false })}>
                Expanded
              </button>
              <button aria-pressed={settings.sidebarCollapsed} onClick={() => set({ sidebarCollapsed: true })}>
                Icons only
              </button>
            </div>
          </Row>
          <Row label="Week starts on" desc="Affects the calendar and weekly goals.">
            <div className="seg" role="group" aria-label="Week starts on">
              <button aria-pressed={settings.weekStartsOn === 1} onClick={() => set({ weekStartsOn: 1 })}>
                Monday
              </button>
              <button aria-pressed={settings.weekStartsOn === 0} onClick={() => set({ weekStartsOn: 0 })}>
                Sunday
              </button>
            </div>
          </Row>
        </div>
      </section>

      <section className="set-section" aria-labelledby="set-alerts">
        <h2 className="set-title" id="set-alerts">
          Sound & alerts
        </h2>
        <div className="card">
          <Row label="Chime" desc="Play a soft sound when a timer, alarm or reminder goes off.">
            <Switch checked={settings.sound} onChange={(v) => set({ sound: v })} label="Chime" />
          </Row>
          <Row label="Volume">
            <div className="row" style={{ gap: 10 }}>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) => set({ volume: Number(e.target.value) })}
                aria-label="Volume"
                style={{ width: 160, accentColor: 'var(--accent)' }}
                disabled={!settings.sound}
              />
              <button className="btn sm" onClick={() => chime(settings.volume)} disabled={!settings.sound}>
                <Volume2 size={15} /> Test
              </button>
            </div>
          </Row>
          <Row label="Test notification" desc="Shows a Windows notification and an in-app alert.">
            <button className="btn sm" onClick={() => void api.testAlert()}>
              Send test
            </button>
          </Row>
        </div>
      </section>

      <section className="set-section" aria-labelledby="set-bg">
        <h2 className="set-title" id="set-bg">
          Background
        </h2>
        <div className="card">
          <Row
            label="Keep running in the tray when closed"
            desc="Recommended. Alarms, reminders and timers only fire while Kairo is running."
          >
            <Switch checked={settings.closeToTray} onChange={(v) => set({ closeToTray: v })} label="Keep running in the tray" />
          </Row>
          <Row label="Start with Windows" desc="Opens quietly in the tray when you sign in.">
            <Switch checked={settings.launchAtLogin} onChange={(v) => set({ launchAtLogin: v })} label="Start with Windows" />
          </Row>
        </div>
      </section>

      <section className="set-section" aria-labelledby="set-data">
        <h2 className="set-title" id="set-data">
          Your data
        </h2>
        <div className="card">
          <Row label="Stored on this computer" desc={dataDir}>
            <button className="btn sm" onClick={() => void api.openDataFolder()}>
              <FolderOpen size={15} /> Open folder
            </button>
          </Row>
          <Row label="Export a backup" desc="Saves everything as a JSON file. Kairo also keeps 7 daily backups automatically.">
            <button
              className="btn sm"
              disabled={exporting}
              onClick={async () => {
                setExporting(true);
                try {
                  const path = await api.exportBackup();
                  if (path) showToast({ message: `Backup saved to ${path}` });
                } finally {
                  setExporting(false);
                }
              }}
            >
              <Download size={15} /> Export
            </button>
          </Row>
        </div>
      </section>

      <section className="set-section" aria-labelledby="set-about">
        <h2 className="set-title" id="set-about">
          About
        </h2>
        <div className="card">
          <Row label={`Kairo ${version}`} desc="Works offline. No account. Nothing leaves your computer.">
            <button className="btn sm" onClick={() => setState({ shortcutsOpen: true })}>
              Keyboard shortcuts
            </button>
          </Row>
        </div>
      </section>
    </div>
  );
}

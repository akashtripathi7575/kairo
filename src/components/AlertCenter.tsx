import { useEffect, useRef } from 'react';
import { AlarmClock, Bell, CalendarDays, Info, Timer } from 'lucide-react';
import type { AlertEvent } from '@shared/types';
import { useApp } from '../store';
import { api } from '../api';
import { chime, ring } from '../lib/sound';

const ICONS = { alarm: AlarmClock, countdown: Timer, pomodoro: Timer, reminder: CalendarDays, info: Info } as const;

/** In-app alert cards + sound. Alerts originate in the main process. */
export function AlertCenter() {
  const alerts = useApp((s) => s.alerts);
  const settings = useApp((s) => s.settings);
  const { dismissAlert, snoozeAlert, go, set, timer } = useApp.getState();
  const ringers = useRef(new Map<string, () => void>());
  const played = useRef(new Set<string>());
  const autoHide = useRef(new Map<string, number>());

  // Start sound for new alerts, stop it for removed ones.
  useEffect(() => {
    const ids = new Set(alerts.map((a) => a.id));
    for (const a of alerts) {
      if (played.current.has(a.id)) continue;
      played.current.add(a.id);
      let result = { ok: false, detail: 'sound off' };
      if (settings.sound) {
        if (a.ringing) {
          const r = ring(settings.volume);
          ringers.current.set(a.id, r.stop);
          result = r.result;
        } else {
          result = chime(settings.volume);
        }
      }
      void api.alertPlayed(a.id, result);
      if (!a.ringing && a.kind !== 'reminder') {
        autoHide.current.set(
          a.id,
          window.setTimeout(() => dismissAlert(a.id), a.kind === 'info' ? 6000 : 30000),
        );
      }
    }
    for (const [id, stop] of ringers.current) {
      if (!ids.has(id)) {
        stop();
        ringers.current.delete(id);
      }
    }
    for (const [id, t] of autoHide.current) {
      if (!ids.has(id)) {
        window.clearTimeout(t);
        autoHide.current.delete(id);
      }
    }
  }, [alerts, settings.sound, settings.volume, dismissAlert]);

  useEffect(
    () => () => {
      for (const stop of ringers.current.values()) stop();
    },
    [],
  );

  if (!alerts.length) return null;

  const actions = (a: AlertEvent) => {
    switch (a.kind) {
      case 'alarm':
      case 'countdown':
        return (
          <>
            <button className="btn sm primary" onClick={() => dismissAlert(a.id)} autoFocus>
              Stop
            </button>
            <button className="btn sm" onClick={() => snoozeAlert(a.id, 5)}>
              Snooze 5 min
            </button>
          </>
        );
      case 'pomodoro':
        return (
          <>
            {a.nextPhase && (
              <button
                className="btn sm primary"
                onClick={() => {
                  dismissAlert(a.id);
                  void timer(() => api.pomodoro.start({ phase: a.nextPhase }));
                }}
              >
                {a.nextPhase === 'focus' ? 'Start focus' : 'Start break'}
              </button>
            )}
            <button className="btn sm" onClick={() => dismissAlert(a.id)}>
              Dismiss
            </button>
          </>
        );
      case 'reminder':
        return (
          <>
            <button
              className="btn sm"
              onClick={() => {
                dismissAlert(a.id);
                const entry = useApp.getState().entries.find((e) => e.id === a.refId);
                if (entry) set({ calendarDate: entry.date });
                go('calendar');
              }}
            >
              Open calendar
            </button>
            <button className="btn sm" onClick={() => dismissAlert(a.id)}>
              Dismiss
            </button>
          </>
        );
      default:
        return (
          <button className="btn sm" onClick={() => dismissAlert(a.id)}>
            OK
          </button>
        );
    }
  };

  return (
    <div className="alerts" role="region" aria-label="Alerts" aria-live="assertive">
      {alerts.map((a) => {
        const Icon = ICONS[a.kind] ?? Bell;
        return (
          <div key={a.id} className={`alert-card${a.ringing ? ' ringing' : ''}`} role="alertdialog" aria-label={a.title}>
            <div className="alert-icon" aria-hidden>
              <Icon size={18} />
            </div>
            <div className="alert-title">{a.title}</div>
            <div className="alert-body">{a.body}</div>
            <div className="alert-actions">{actions(a)}</div>
          </div>
        );
      })}
    </div>
  );
}

export function Toast() {
  const toast = useApp((s) => s.toast);
  const set = useApp((s) => s.set);
  if (!toast) return null;
  return (
    <div className="toast" role="status">
      <span className="toast-msg">{toast.message}</span>
      {toast.action && (
        <button
          onClick={() => {
            toast.action?.();
            set({ toast: null });
          }}
        >
          {toast.actionLabel ?? 'Undo'}
        </button>
      )}
    </div>
  );
}

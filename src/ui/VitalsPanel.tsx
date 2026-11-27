import { useEffect, useRef } from 'react';
import type { VitalsInfo } from '../engine/engine';
import { ICONS, Icon } from './kit';
import { sound } from '../engine/audio';

function quality(q: number) { return q < 0.35 ? 'faible' : q < 0.6 ? 'moyen' : 'bon'; }

function Wave({ data, color }: { data: Float32Array; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = devicePixelRatio, w = c.clientWidth, h = c.clientHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.beginPath(); g.strokeStyle = color; g.lineWidth = 1.5; g.lineJoin = 'round';
    const n = data.length; let started = false;
    for (let i = 0; i < n; i++) {
      const v = data[i]; if (v === 0 && !started) continue;
      const x = (i / (n - 1)) * w, y = h / 2 - v * (h / 2 - 4);
      if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
    }
    g.stroke();
  });
  return <canvas ref={ref} className="trace" role="img" aria-label="Signal du pouls mesuré" />;
}

export function VitalsPanel({ v, open, onToggle, onCalibrate, autoFit, onAutoFit, hearPulse, onHear }: {
  v: VitalsInfo | null; open: boolean; onToggle: () => void; onCalibrate: () => void;
  autoFit: boolean; onAutoFit: (b: boolean) => void; hearPulse: boolean; onHear: (b: boolean) => void;
}) {
  const bpm = v?.bpm && v.bpmQ >= 0.25 ? Math.round(v.bpm) : null;
  return (
    <aside className={'glass physio' + (open ? '' : ' closed')} aria-label="Signes vitaux">
      <button className="physio-head" aria-expanded={open} onClick={() => { sound.ui('tap'); onToggle(); }}>
        <span className="eyebrow">Signes vitaux</span>
        <span className="physio-hr"><span className="heart">●</span>{bpm ?? '…'} <small>bpm</small></span>
        <Icon d={ICONS.chevron} size={16} />
      </button>
      {open && <>
        <dl className="vitals">
          <div><dt>Pouls</dt><dd>{bpm ?? '…'}<small> /min</small></dd><span className={'q q-' + quality(v?.bpmQ ?? 0)}>Signal {quality(v?.bpmQ ?? 0)}</span></div>
          <div><dt>Respiration</dt><dd>{v?.rpm ? Math.round(v.rpm) : '…'}<small> /min</small></dd><span className="q">estimation</span></div>
          <div><dt>Clignements</dt><dd>{v?.blinks != null ? Math.round(v.blinks) : '…'}<small> /min</small></dd></div>
        </dl>
        <div className="trace-wrap"><span className="trace-label">Pouls mesuré sur ta peau</span>
          {v && <Wave data={v.wave} color="#ff6b6b" />}</div>
        {!bpm && <p className="physio-note">Reste immobile, bien éclairé, visage face à l’écran : la mesure se stabilise en 10 à 15 secondes.</p>}

        <div className="muscles" aria-live="polite">
          <span className="trace-label static">Muscles actifs</span>
          {v && v.muscles.length ? v.muscles.map((m) => (
            <div key={m.label} className="mrow"><span>{m.label}</span><i style={{ ['--w' as string]: `${Math.round(m.value * 100)}%` }} /></div>
          )) : <p className="physio-note">Souris, hausse les sourcils, fronce : les muscles correspondants s’allument.</p>}
        </div>

        <div className="calib">
          <button className="btn primary sm" onClick={onCalibrate} disabled={v?.calib != null}>{v?.calibrated ? 'Recalibrer mon visage' : 'Adapter le crâne à mon visage'}</button>
          {v?.props && <p className="physio-note">Ton visage par rapport au modèle moyen : largeur {Math.round(v.props.width * 100)} %, hauteur {Math.round(v.props.height * 100)} %, mâchoire {Math.round(v.props.jaw * 100)} %.</p>}
        </div>
        <div className="chips" role="group" aria-label="Options">
          <button className={'chip' + (autoFit ? ' on' : '')} aria-pressed={autoFit} onClick={() => { sound.ui(autoFit ? 'off' : 'on'); onAutoFit(!autoFit); }}>Crâne adapté</button>
          <button className={'chip' + (hearPulse ? ' on' : '')} aria-pressed={hearPulse} onClick={() => { sound.ui(hearPulse ? 'off' : 'on'); onHear(!hearPulse); }}>Entendre mon pouls</button>
        </div>
        <p className="physio-note">Estimations par la caméra, non médicales. L’intérieur (crâne, cerveau) est estimé d’après la forme du visage, pas mesuré.</p>
      </>}
    </aside>
  );
}

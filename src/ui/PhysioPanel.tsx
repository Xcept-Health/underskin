import { useEffect, useRef, useState } from 'react';
import type { Physio } from '../engine/physio';
import { ACTIVITY } from '../engine/physio';
import type { Activity, Systems } from '../settings';
import { ICONS, Icon, Segmented } from './kit';
import { sound } from '../engine/audio';

const SYS: [keyof Systems, string][] = [['heart', 'Cœur'], ['breath', 'Respiration'], ['circulation', 'Circulation'], ['nerve', 'Influx nerveux'], ['gut', 'Digestion']];

/** Scrolling trace, patient-monitor style. */
function Trace({ data, pos, color, min, max, label }: { data: Float32Array; pos: () => number; color: string; min: number; max: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = ref.current; if (!c) return;
      const dpr = devicePixelRatio, w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
      for (let x = 0; x < w; x += w / 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      const n = data.length, p0 = pos();
      g.beginPath(); g.lineWidth = 1.5; g.strokeStyle = color; g.lineJoin = 'round';
      for (let i = 0; i < n; i++) {
        const v = data[(p0 + i) % n], x = (i / (n - 1)) * w, y = h - ((v - min) / (max - min)) * (h - 6) - 3;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      const grd = g.createLinearGradient(0, 0, w * 0.15, 0); grd.addColorStop(0, 'rgba(20,20,22,1)'); grd.addColorStop(1, 'rgba(20,20,22,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w * 0.15, h);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [data, color, min, max]);
  return <canvas ref={ref} className="trace" role="img" aria-label={label} />;
}

export function PhysioPanel({ physio, activity, systems, onActivity, onSystem, open, onToggle }: {
  physio: Physio; activity: Activity; systems: Systems; open: boolean;
  onActivity: (a: Activity) => void; onSystem: (k: keyof Systems, v: boolean) => void; onToggle: () => void;
}) {
  const [v, setV] = useState({ hr: 0, rr: 0, sys: 0, dia: 0, co: 0, spo2: 0, mve: 0 });
  const heart = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const prev = physio.onBeat;
    const id = window.setInterval(() => setV({ hr: physio.hr, rr: physio.rr, sys: physio.sys, dia: physio.dia, co: physio.co, spo2: physio.spo2, mve: physio.mve }), 300);
    physio.onBeat = (k) => { prev?.(k); const el = heart.current; if (el) { el.classList.remove('beat'); void el.offsetWidth; el.classList.add('beat'); } };
    return () => { clearInterval(id); physio.onBeat = prev; };
  }, [physio]);

  return (
    <aside className={'glass physio' + (open ? '' : ' closed')} aria-label="Physiologie">
      <button className="physio-head" aria-expanded={open} onClick={() => { sound.ui('tap'); onToggle(); }}>
        <span className="eyebrow">Physiologie</span>
        <span className="physio-hr"><span className="heart" ref={heart}>●</span>{Math.round(v.hr)} <small>bpm</small></span>
        <Icon d={ICONS.chevron} size={16} />
      </button>
      {open && <>
        <Segmented size="s" label="Activité" value={activity} options={(Object.keys(ACTIVITY) as Activity[]).map((a) => [a, ACTIVITY[a].label])} onChange={onActivity} />
        <dl className="vitals">
          <div><dt>Fréquence cardiaque</dt><dd>{Math.round(v.hr)}<small> /min</small></dd></div>
          <div><dt>Pression artérielle</dt><dd>{Math.round(v.sys)}/{Math.round(v.dia)}<small> mmHg</small></dd></div>
          <div><dt>Débit cardiaque</dt><dd>{v.co.toFixed(1)}<small> L/min</small></dd></div>
          <div><dt>Fréquence respiratoire</dt><dd>{Math.round(v.rr)}<small> /min</small></dd></div>
          <div><dt>Ventilation</dt><dd>{v.mve.toFixed(0)}<small> L/min</small></dd></div>
          <div><dt>Saturation O₂</dt><dd>{Math.round(v.spo2)}<small> %</small></dd></div>
        </dl>
        <div className="trace-wrap"><span className="trace-label">ECG · dérivation II</span>
          <Trace data={physio.ecgHist} pos={() => physio.histPos} color="#30d158" min={-0.45} max={1.4} label="Électrocardiogramme" /></div>
        <div className="trace-wrap"><span className="trace-label">Volume pulmonaire</span>
          <Trace data={physio.respHist} pos={() => physio.respPos} color="#64d2ff" min={-0.05} max={1.05} label="Courbe respiratoire" /></div>
        <div className="chips" role="group" aria-label="Systèmes animés">
          {SYS.map(([k, l]) => (
            <button key={k} className={'chip' + (systems[k] ? ' on' : '')} aria-pressed={systems[k]} onClick={() => { sound.ui(systems[k] ? 'off' : 'on'); onSystem(k, !systems[k]); }}>{l}</button>
          ))}
        </div>
        <p className="physio-note">Modèle simplifié d’un adulte en bonne santé. Valeurs indicatives, non médicales.</p>
      </>}
    </aside>
  );
}

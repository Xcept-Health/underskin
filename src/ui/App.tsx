import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { AnatomyEngine, type PartInfo, type Stats } from '../engine/engine';
import { sound } from '../engine/audio';
import { DEFAULT_FIT, loadSettings, saveSettings, type BodyLayerKey, type Cut, type Fit, type LayerKey, type Mode, type Reveal, type Scope, type Settings } from '../settings';
import { TOUR, TOUR_BODY } from '../tour';
import { ICONS, Icon, IconButton, Picker, Section, Segmented, Slider, Toaster, Toggle, notify } from './kit';
import { PhysioPanel } from './PhysioPanel';
import { VitalsPanel } from './VitalsPanel';

const LAYERS: [LayerKey, string, string][] = [
  ['skull', 'Crâne', ICONS.skull], ['brain', 'Cerveau', ICONS.brain], ['muscles', 'Muscles', ICONS.muscle],
  ['eyes', 'Yeux', ICONS.eye], ['outline', 'Contour', ICONS.outline], ['hands', 'Mains', ICONS.hand], ['face', 'Maillage', ICONS.mesh],
];
const DEPTHS: [string, string][] = [['0', 'Peau'], ['1', 'Muscles'], ['2', 'Os'], ['3', 'Cerveau'], ['4', 'Cœur']];
const DEPTHS_BODY: [string, string][] = [['0', 'Peau'], ['1', 'Muscles'], ['2', 'Squelette'], ['3', 'Organes'], ['4', 'Circulation']];
const BODY_LAYERS: [BodyLayerKey, string, string][] = [
  ['skin', 'Peau', ICONS.outline], ['muscles', 'Muscles', ICONS.muscle], ['skeleton', 'Squelette', ICONS.skull],
  ['organs', 'Organes', ICONS.lungs], ['circulation', 'Circulation', ICONS.heart], ['nervous', 'Nerfs', ICONS.brain],
];
const CUTS: { value: Cut; label: string; hint?: string }[] = [
  { value: 'none', label: 'Aucune' }, { value: 'sagittal', label: 'Sagittale', hint: 'gauche / droite' },
  { value: 'coronal', label: 'Coronale', hint: 'avant / arrière' }, { value: 'axial', label: 'Axiale', hint: 'haut / bas' },
];
const REVEALS: { value: Reveal; label: string; hint?: string }[] = [
  { value: 'head', label: 'Toute la tête' }, { value: 'lens-hand', label: 'Loupe', hint: 'suit ton index' },
  { value: 'lens-mouse', label: 'Loupe', hint: 'suit le pointeur' }, { value: 'all', label: 'Tout l’écran' },
];
const FIT_ROWS: [keyof Fit, string, number, number, number, '%' | 'cm'][] = [
  ['scale', 'Taille', 0.6, 1.6, 0.01, '%'], ['w', 'Largeur', 0.7, 1.3, 0.01, '%'], ['h', 'Hauteur', 0.7, 1.3, 0.01, '%'],
  ['d', 'Profondeur', 0.7, 1.3, 0.01, '%'], ['x', 'Gauche / droite', -6, 6, 0.1, 'cm'], ['y', 'Haut / bas', -6, 6, 0.1, 'cm'],
  ['z', 'Avant / arrière', -8, 8, 0.1, 'cm'],
];
const pct = (v: number) => `${Math.round(v * 100)} %`;

export default function App() {
  const [s, setS] = useState<Settings>(loadSettings);
  const [phase, setPhase] = useState<'intro' | 'loading' | 'ready' | 'error'>('intro');
  const [busy, setBusy] = useState('');
  const [assets, setAssets] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [part, setPart] = useState<PartInfo | null>(null);
  const [tour, setTour] = useState<{ step: number; playing: boolean; body: boolean } | null>(null);
  const steps = tour?.body ? TOUR_BODY : TOUR;
  const ref = useRef(s); ref.current = s;
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const stage = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), anat = useRef<HTMLCanvasElement>(null);
  const ui = useRef<HTMLCanvasElement>(null), dark = useRef<HTMLDivElement>(null);
  const engine = useRef<AnatomyEngine | null>(null);
  const loadP = useRef<Promise<void> | null>(null);
  const anim = useRef(0);

  const set = useCallback((p: Partial<Settings>) => setS((o) => ({ ...o, ...p })), []);
  const drag = useRef<{ x: number; y: number } | null>(null);
  async function calibrate() {
    const e = engine.current; if (!e) return;
    if (!stats?.face) { notify('warning', 'Visage introuvable', 'Place ton visage face à la caméra, puis réessaie.'); return; }
    sound.speak('Regarde l’écran, visage détendu, sans bouger.');
    const ok = await e.calibrate();
    if (ok) { set({ autoFit: true }); notify('success', 'Crâne adapté à ton visage', 'Le crâne et le cerveau suivent maintenant tes proportions (estimation).'); }
    else notify('warning', 'Calibration incomplète', 'Garde un visage neutre, bouche fermée, pendant 3 secondes.');
  }
  useEffect(() => saveSettings(s), [s]);
  useEffect(() => { if (phase === 'ready' && assets) engine.current?.setShowcase(false); }, [phase, assets]);
  useEffect(() => { sound.setEnabled(s.sound); sound.voice = s.voice; }, [s.sound, s.voice]);
  useEffect(() => { sound.onNoVoice = () => notify('warning', 'Aucune voix française installée',
    'Windows : Paramètres › Heure et langue › Voix. Linux : installe speech-dispatcher et espeak-ng. La narration s’affiche en sous-titres.', 9000); }, []);

  // Create the engine immediately so models load while the intro screen is shown.
  useEffect(() => {
    // During the intro: explore-mode showcase, no labels.
    const view = () => phaseRef.current === 'ready' ? ref.current
      : { ...ref.current, mode: 'explore' as const, scope: 'head' as const, labels: false, depth: 0, cut: 'none' as const, look: 'xray' as const, layers: { ...ref.current.layers, skull: true, brain: true, muscles: true, eyes: true, outline: true } };
    const e = new AnatomyEngine({ stage: stage.current!, video: video.current!, anat: anat.current!, ui: ui.current!, dark: dark.current! }, view, {
      stats: setStats,
      select: (p) => { setPart(p); if (p) sound.ui('open'); },
      event: (ev) => {
        if (ev === 'camera-on') notify('success', 'Caméra active', 'Place ton visage face à l’écran.');
        if (ev === 'face-lost') notify('warning', 'Visage perdu', 'Reviens dans le cadre, face à la caméra.');
        if (ev === 'face-found') notify('info', 'Visage suivi');
        if (ev === 'hand-found') notify('info', 'Main détectée', 'Les os de ta main s’affichent.');
      },
    });
    engine.current = e;
    loadP.current = e.load(() => undefined).then(() => { setAssets(true); if (phaseRef.current !== 'ready') e.setShowcase(true); }).catch((err) => { console.error(err); setPhase('error'); setBusy(String(err?.message ?? err)); });
    const q = new URLSearchParams(location.search);
    if (q.has('demo')) loadP.current.then(() => { e.startDemo(); setPhase('ready'); });
    else if (q.get('mode') === 'explore') loadP.current.then(() => setPhase('ready'));
    if (q.has('reglages')) setDrawer(true);
    if (q.has('capture')) {
      document.body.classList.add('capture');
    }
    return () => e.dispose();
  }, []);

  // Ambient sound: explore mode only, more intense with depth.
  useEffect(() => { sound.ambient(phase === 'ready' && s.mode === 'explore' && s.sound, s.depth / 4, s.scope === 'body'); }, [phase, s.mode, s.depth, s.sound, s.scope]);
  const [bodyReady, setBodyReady] = useState(false);
  useEffect(() => {
    const e = engine.current;
    if (phase !== 'ready' || s.mode !== 'explore' || s.scope !== 'body' || !e || e.body) return;
    notify('info', 'Chargement du corps entier', 'Plus de 800 structures, quelques secondes.');
    e.ensureBody().then(() => { setBodyReady(true); notify('success', 'Corps entier prêt', 'Le cœur bat, les poumons respirent.'); })
      .catch((err) => { console.error(err); notify('error', 'Corps indisponible', String(err?.message ?? err)); set({ scope: 'head' }); });
  }, [phase, s.mode, s.scope]);

  const animate = useCallback((to: Partial<Pick<Settings, 'depth' | 'cutPos'>>, ms = 900) => {
    cancelAnimationFrame(anim.current);
    const from = { depth: ref.current.depth, cutPos: ref.current.cutPos }, t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const p: Partial<Settings> = {};
      if (to.depth !== undefined) p.depth = from.depth + (to.depth - from.depth) * e;
      if (to.cutPos !== undefined) p.cutPos = from.cutPos + (to.cutPos - from.cutPos) * e;
      setS((o) => ({ ...o, ...p }));
      if (k < 1) anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
  }, []);

  async function enterMirror() {
    const e = engine.current!;
    setPhase((p) => (p === 'intro' ? 'loading' : p)); setBusy('Préparation…');
    try {
      await loadP.current;
      if (!e.hasCamera) await e.startCamera(setBusy);
      set({ mode: 'mirror', cut: 'none', depth: 0 }); setPhase('ready');
    } catch (err) {
      console.error(err);
      const m = err instanceof Error ? err.message : String(err);
      const denied = /Permission|NotAllowed/i.test(m);
      notify('error', denied ? 'Caméra refusée' : 'Caméra indisponible', denied ? 'Autorise la caméra pour cette page, puis réessaie.' : m, 6000);
      if (phase === 'intro' || phase === 'loading') setPhase('intro');
    }
  }
  async function enterExplore() {
    setPhase((p) => (p === 'intro' ? 'loading' : p)); setBusy('Chargement des modèles…');
    await loadP.current; set({ mode: 'explore' }); setPhase('ready');
  }
  function switchMode(m: Mode) { stopTour(false); if (m === 'mirror') void enterMirror(); else { set({ mode: 'explore' }); } }

  // ------------------------------------------------------------ guided tour
  function startTour() {
    set({ mode: 'explore', labels: false }); setPart(null); engine.current?.select(-1, false);
    setTour({ step: 0, playing: true, body: ref.current.scope === 'body' }); sound.ui('on');
  }
  function stopTour(reset = true) {
    if (!tour) return;
    setTour(null); sound.stopVoice();
    if (reset) { animate({ depth: 0 }); set({ cut: 'none', labels: true, activity: 'rest' }); engine.current?.resetView(); }
  }
  useEffect(() => { if (engine.current) engine.current.interactive = !tour; }, [tour]);
  useEffect(() => {
    if (!tour) return;
    const st = steps[tour.step];
    if (st.activity) set({ activity: st.activity });
    engine.current?.flyTo(new THREE.Vector3(...st.target), new THREE.Vector3(...st.camera), 2800);
    if (st.cut !== ref.current.cut) set({ cut: st.cut, cutPos: st.cut === 'none' ? 0 : 0.6 });
    animate({ depth: st.depth, ...(st.cut !== 'none' ? { cutPos: st.cutPos } : {}) }, 2200);
    sound.speak(st.text);
    if (!tour.playing) return;
    const t = window.setTimeout(() => {
      if (tour.step < steps.length - 1) setTour({ ...tour, step: tour.step + 1 });
      else { notify('success', 'Plongée terminée', 'Clique sur une structure pour l’explorer.'); stopTour(); }
    }, st.ms);
    return () => clearTimeout(t);
  }, [tour?.step, tour?.playing]);

  // ------------------------------------------------------------ keyboard shortcuts
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea, [role=listbox]') || phase !== 'ready') return;
      if (e.key === 'Escape') { if (tour) stopTour(); else if (part) engine.current?.select(-1, false); else setDrawer(false); }
      else if (e.key === 'l' || e.key === 'L') set({ labels: !ref.current.labels });
      else if (e.key === 'x' || e.key === 'X') set({ look: ref.current.look === 'xray' ? 'solid' : 'xray' });
      else if (e.key === 'm' || e.key === 'M') switchMode(ref.current.mode === 'mirror' ? 'explore' : 'mirror');
      else if ((e.key === 'b' || e.key === 'B') && ref.current.mode === 'explore' && !tour) set({ scope: ref.current.scope === 'body' ? 'head' : 'body' });
      else if (ref.current.mode === 'explore' && /^[1-5]$/.test(e.key)) animate({ depth: +e.key - 1 });
      else if (tour && e.key === ' ') { e.preventDefault(); setTour({ ...tour, playing: !tour.playing }); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const explore = s.mode === 'explore', ready = phase === 'ready';
  const lens = s.reveal === 'lens-hand' || s.reveal === 'lens-mouse';
  const depthStop = String(Math.round(s.depth)) as string;
  const onBody = explore && s.scope === 'body';

  return (
    <div className="app">
      <div className="stage-wrap">
        <div className={'stage' + (explore ? ' explore' : '')} ref={stage}>
          <div className="backdrop" aria-hidden="true" />
          <div className="mirror">
            <video ref={video} playsInline muted />
            <div className="dark" ref={dark} />
            <canvas ref={anat} />
          </div>
          <canvas className="ui" ref={ui} />

          {!ready && (
            <div className="intro">
              <div className="intro-inner">
                <p className="eyebrow">Underskin · anatomie en réalité mixte</p>
                <h1>Voir sous la peau.</h1>
                <p className="lede">Ta webcam suit ton visage et tes mains. Ton crâne, ton cerveau et tes muscles apparaissent en direct, à leur place. Ou plonge dans une tête humaine en 3D.</p>
                {phase === 'error'
                  ? <p className="intro-error">Les modèles 3D n’ont pas pu être chargés. {busy}</p>
                  : <div className="intro-actions">
                      <button className="btn primary" disabled={phase === 'loading'} onClick={enterMirror}>{phase === 'loading' ? <><span className="spinner" />{busy}</> : 'Activer la caméra'}</button>
                      <button className="btn secondary" disabled={phase === 'loading'} onClick={enterExplore}>Explorer en 3D</button>
                    </div>}
                <p className="fine">{assets ? 'Modèles prêts.' : 'Chargement des modèles…'} La vidéo reste sur cet appareil et n’est jamais envoyée.</p>
              </div>
            </div>
          )}

          {ready && <>
            <header className="topbar">
              <div className="glass pill-group">
                <Segmented label="Mode" value={s.mode} options={[['mirror', 'Miroir'], ['explore', 'Exploration']]} onChange={switchMode} />
              </div>
              {explore && !tour && (
                <div className="glass pill-group scope">
                  <Segmented label="Sujet" value={s.scope} options={[['head', 'Tête'], ['body', 'Corps']]} onChange={(v: Scope) => set({ scope: v, cut: 'none' })} />
                </div>
              )}
              <div className="topbar-right">
                {!explore && (
                  <div className="glass status" aria-live="polite">
                    <i className={stats?.face ? 'live on' : 'live'} />
                    <span>{stats?.face ? 'Visage suivi' : 'Recherche du visage'}</span>
                  </div>
                )}
                <div className="glass pill-group icons">
                  <IconButton icon={s.sound ? ICONS.speaker : ICONS.mute} label={s.sound ? 'Couper le son' : 'Activer le son'} pressed={s.sound} onClick={() => set({ sound: !s.sound })} />
                  <IconButton icon={ICONS.sliders} label="Réglages" active={drawer} pressed={drawer} onClick={() => { sound.ui('open'); setDrawer(!drawer); }} />
                </div>
              </div>
            </header>

            {explore && !tour && (
              <div className="glass explore-bar">
                <div className="field">
                  <span className="field-label"><Icon d={ICONS.dive} size={14} />Profondeur</span>
                  <Segmented size="s" label="Profondeur" value={depthStop} options={onBody ? DEPTHS_BODY : DEPTHS} onChange={(v) => animate({ depth: +v })} />
                </div>
                <span className="vsep" />
                <Picker label="Coupe" icon={ICONS.cut} value={s.cut} options={CUTS} compact onChange={(v) => set({ cut: v, cutPos: v === 'none' ? 0 : s.cutPos })} />
                {s.cut !== 'none' && (
                  <input className="mini-range" type="range" min={-1} max={1} step={0.01} value={s.cutPos} aria-label="Position de la coupe"
                    style={{ ['--p' as string]: `${((s.cutPos + 1) / 2) * 100}%` }} onChange={(e) => set({ cutPos: +e.target.value })} />
                )}
                <span className="vsep" />
                <button className="btn primary sm" onClick={startTour}><Icon d={ICONS.play} size={14} />Plongée guidée</button>
                <IconButton icon={ICONS.target} label="Recentrer la vue" onClick={() => { sound.ui('tap'); engine.current?.resetView(); }} />
              </div>
            )}

            {tour && (
              <div className="glass caption" role="region" aria-label="Plongée guidée">
                <div className="caption-head">
                  <span className="eyebrow">{String(tour.step + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}</span>
                  <strong>{steps[tour.step].title}</strong>
                </div>
                <p>{steps[tour.step].text}</p>
                <div className="progress" aria-hidden="true">{steps.map((_, i) => <i key={i} className={i < tour.step ? 'done' : i === tour.step ? (tour.playing ? 'now playing' : 'now') : ''} style={i === tour.step ? { ['--d' as string]: `${steps[i].ms}ms` } : undefined} />)}</div>
                <div className="caption-ctrl">
                  <IconButton icon={ICONS.prev} label="Étape précédente" onClick={() => setTour({ ...tour, step: Math.max(0, tour.step - 1) })} />
                  <IconButton icon={tour.playing ? ICONS.pause : ICONS.play} label={tour.playing ? 'Pause' : 'Lecture'} onClick={() => setTour({ ...tour, playing: !tour.playing })} />
                  <IconButton icon={ICONS.next} label="Étape suivante" onClick={() => tour.step < steps.length - 1 ? setTour({ ...tour, step: tour.step + 1 }) : stopTour()} />
                  <button className="btn ghost sm" onClick={() => stopTour()}>Quitter</button>
                </div>
              </div>
            )}

            {explore && part && !tour && (
              <aside className={'glass info-card' + (onBody ? ' right' : '')} aria-live="polite">
                <div className="info-head">
                  <span className="eyebrow">{part.system}</span>
                  <IconButton icon={ICONS.close} label="Fermer la fiche" onClick={() => engine.current?.select(-1, false)} />
                </div>
                <h2>{part.name}</h2>
                {part.note && <p>{part.note}</p>}
                <p className="latin">{part.raw.replace(/_/g, ' ')}</p>
                {s.voice && s.sound && <button className="btn ghost sm" onClick={() => sound.speak(`${part.name}. ${part.note}`)}><Icon d={ICONS.speaker} size={14} />Écouter</button>}
              </aside>
            )}

            {!tour && (
              <nav className="glass dock" aria-label="Calques et rendu">
                {onBody && BODY_LAYERS.map(([k, l, d]) => (
                  <button key={k} className={'tool' + (s.bodyLayers[k] ? ' on' : '')} aria-pressed={s.bodyLayers[k]}
                    onClick={() => { sound.ui(s.bodyLayers[k] ? 'off' : 'on'); setS((o) => ({ ...o, bodyLayers: { ...o.bodyLayers, [k]: !o.bodyLayers[k] } })); }}>
                    <Icon d={d} /><span>{l}</span>
                  </button>
                ))}
                {!onBody && LAYERS.filter(([k]) => !(explore && (k === 'hands' || k === 'face'))).map(([k, l, d]) => (
                  <button key={k} className={'tool' + (s.layers[k] ? ' on' : '')} aria-pressed={s.layers[k]}
                    onClick={() => { sound.ui(s.layers[k] ? 'off' : 'on'); setS((o) => ({ ...o, layers: { ...o.layers, [k]: !o.layers[k] } })); }}>
                    <Icon d={d} /><span>{l}</span>
                  </button>
                ))}
                <span className="vsep" />
                <Segmented size="s" label="Rendu" value={s.look} options={[['xray', 'Rayons X'], ['solid', 'Solide']]} onChange={(v) => set({ look: v })} />
                <span className="vsep" />
                <button className={'tool' + (s.labels ? ' on' : '')} aria-pressed={s.labels} onClick={() => { sound.ui(s.labels ? 'off' : 'on'); set({ labels: !s.labels }); }}>
                  <Icon d={ICONS.tag} /><span>Légendes</span>
                </button>
                {!explore && <button className={'tool' + (s.twin ? ' on' : '')} aria-pressed={s.twin} onClick={() => { sound.ui(s.twin ? 'off' : 'on'); set({ twin: !s.twin }); }}>
                  <Icon d={ICONS.twin} /><span>Jumeau</span>
                </button>}
              </nav>
            )}

            <aside className={'glass drawer' + (drawer ? ' open' : '')} aria-hidden={!drawer} aria-label="Réglages">
              <header>
                <h3>Réglages</h3>
                <IconButton icon={ICONS.close} label="Fermer" onClick={() => setDrawer(false)} />
              </header>
              <div className="drawer-body">
                {!explore && <Section title="Miroir">
                  <Picker label="Zone révélée" value={s.reveal} options={REVEALS} onChange={(v) => set({ reveal: v })} />
                  {lens && <Slider label="Taille de la loupe" value={s.lens} min={0.08} max={0.6} step={0.01} format={pct} onChange={(v) => set({ lens: v })} />}
                  <Slider label="Mon visage visible" value={s.realMe} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ realMe: v })} />
                  <Slider label="Fondu des bords" value={s.feather} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ feather: v })} />
                  <Slider label="Profondeur" value={s.depth} min={0} max={4} step={0.01} format={(v) => DEPTHS[Math.round(v)][1]} onChange={(v) => set({ depth: v })} />
                </Section>}
                <Section title="Image">
                  <Slider label="Luminosité" value={s.brightness} min={0.3} max={2.5} step={0.01} format={pct} onChange={(v) => set({ brightness: v })} />
                </Section>
                <Section title="Son">
                  <Toggle label="Son" hint="Interface et ambiance" checked={s.sound} onChange={(v) => set({ sound: v })} />
                  <Toggle label="Voix" hint="Lit les fiches et la plongée" checked={s.voice} onChange={(v) => set({ voice: v })} />
                </Section>
                {!explore && <Section title="Ajuster à ma tête">
                  <p className="hint">Passe en Solide, règle « Mon visage visible » vers 50 %, puis aligne le crâne sur ton visage.</p>
                  {FIT_ROWS.map(([k, l, a, b, st, u]) => (
                    <Slider key={k} label={l} value={s.fit[k]} min={a} max={b} step={st} format={(v) => (u === '%' ? pct(v) : `${v.toFixed(1)} cm`)} onChange={(v) => setS((o) => ({ ...o, fit: { ...o.fit, [k]: v } }))} />
                  ))}
                  <button className="btn ghost sm" onClick={() => { set({ fit: { ...DEFAULT_FIT } }); notify('info', 'Ajustement réinitialisé'); }}>Réinitialiser</button>
                </Section>}
                {!explore && <Section title="Suivi">
                  <Toggle label="Points de suivi" hint="Affiche les 478 points du visage" checked={s.tracking} onChange={(v) => set({ tracking: v })} />
                  {stats && (
                    <dl className="stats">
                      <dt>Visage</dt><dd>{stats.face ? `${stats.points} points` : '…'}</dd>
                      <dt>Distance</dt><dd>{stats.face ? `${stats.distance.toFixed(0)} cm` : '…'}</dd>
                      <dt>Rotation</dt><dd>{stats.yaw.toFixed(0)}° · {stats.pitch.toFixed(0)}° · {stats.roll.toFixed(0)}°</dd>
                      <dt>Mâchoire</dt><dd>{pct(stats.jaw)}</dd>
                      <dt>Mains</dt><dd>{stats.hands}</dd>
                      <dt>Images / s</dt><dd>{stats.fps.toFixed(0)}</dd>
                    </dl>
                  )}
                </Section>}
                <Section title="Raccourcis">
                  <dl className="keys">
                    <dt><kbd>M</kbd></dt><dd>Changer de mode</dd><dt><kbd>X</kbd></dt><dd>Rayons X / Solide</dd>
                    <dt><kbd>L</kbd></dt><dd>Légendes</dd><dt><kbd>B</kbd></dt><dd>Tête / Corps (exploration)</dd><dt><kbd>1</kbd>–<kbd>5</kbd></dt><dd>Profondeur (exploration)</dd>
                    <dt><kbd>Échap</kbd></dt><dd>Fermer</dd>
                  </dl>
                </Section>
                <Section title="À propos">
                  <p className="hint">L’anatomie vient d’un vrai jeu de données 3D d’un adulte, mis à l’échelle et épinglé sur ta tête. Elle montre où les structures se trouvent en général. Ce n’est ni un scan de toi, ni un outil médical.</p>
                  <p className="hint">Modèles : <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" target="_blank" rel="noreferrer">BodyParts3D</a>, © The Database Center for Life Science, CC BY-SA 2.1 Japon.</p>
                </Section>
              </div>
            </aside>

            {!explore && (
              <VitalsPanel v={stats?.vitals ?? null} open={s.vitals} onToggle={() => set({ vitals: !s.vitals })} onCalibrate={calibrate}
                autoFit={s.autoFit} onAutoFit={(b) => set({ autoFit: b })} hearPulse={s.hearPulse} onHear={(b) => set({ hearPulse: b })} />
            )}
            {!explore && s.twin && (
              <div className="glass twin-card" aria-label="Jumeau 3D : glisse pour tourner, molette pour zoomer"
                onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { const d = drag.current; if (!d) return; engine.current?.orbitTwin(e.clientX - d.x, e.clientY - d.y); drag.current = { x: e.clientX, y: e.clientY }; }}
                onPointerUp={() => { drag.current = null; }} onWheel={(e) => engine.current?.zoomTwin(e.deltaY)}>
                <div className="twin-head"><span className="eyebrow">Jumeau 3D</span><span className="twin-hint">Glisse pour tourner</span></div>
                <canvas id="twin-canvas" />
                {!stats?.face && <p className="twin-empty">En attente de ton visage…</p>}
                <label className="twin-skin" onPointerDown={(e) => e.stopPropagation()}>
                  <span>Peau</span>
                  <input type="range" min={0} max={1} step={0.01} value={s.skin} aria-label="Opacité de la peau" style={{ ['--p' as string]: `${s.skin * 100}%` }} onChange={(e) => set({ skin: +e.target.value })} />
                </label>
              </div>
            )}
            {!explore && stats?.vitals.calib != null && (
              <div className="glass calib-overlay" role="status">
                <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="20" className="ring-bg" /><circle cx="24" cy="24" r="20" className="ring" style={{ strokeDashoffset: 125.6 * (1 - stats.vitals.calib) }} /></svg>
                <strong>Calibration</strong><span>Regarde l’écran, visage détendu, bouche fermée.</span>
              </div>
            )}
            {onBody && engine.current && (
              <PhysioPanel physio={engine.current.physio} activity={s.activity} systems={s.systems} open={s.physio}
                onToggle={() => set({ physio: !s.physio })} onActivity={(a) => set({ activity: a })}
                onSystem={(k, v) => setS((o) => ({ ...o, systems: { ...o.systems, [k]: v } }))} />
            )}
            {onBody && !bodyReady && !engine.current?.body && <div className="glass loading-chip"><span className="spinner light" />Chargement du corps…</div>}
            {explore && !part && !tour && <p className="explore-hint">Fais glisser pour tourner · Molette pour plonger · Clique une structure</p>}
          </>}
          <Toaster />
        </div>
      </div>
    </div>
  );
}

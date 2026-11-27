# Underskin

*Voir sous la peau.* **Real-time mixed-reality anatomy in the browser.** Point a webcam at your face and see the skull, brain and facial muscles inside your head, tracked as you move. Or explore a complete human body in 3D, layer by layer, with animated physiology: a beating heart, breathing lungs, a travelling pulse wave and live vital signs.

Built by [Xcept Health](https://github.com/Xcept-Health). User interface in French; code and documentation in English.

> **Not a medical device.** This is an educational tool. The anatomy is a generic adult dataset fitted to the user; camera-based vital signs are estimates. Do not use for diagnosis or treatment.

![Mirror mode: real-time anatomy, 3D face twin and camera vital signs](docs/media/mirror.gif)

*Mirror mode (demo recording with a simulated face and hand): anatomy pinned to the head, expression-driven muscles, the 3D face twin and the pulse measured on the skin.*

## Demo

| Animated physiology | Head, X-ray | Peeling the body |
|---|---|---|
| ![Heart beating, lungs breathing, live ECG](docs/media/physio.gif) | ![Rotating around the skull and brain](docs/media/head.gif) | ![From skin to circulation, layer by layer](docs/media/peel.gif) |
| Heart contraction, breathing, pulse wave and live vital signs while walking. | Orbit around the real skull and brain from the BodyParts3D dataset. | Skin, muscles, skeleton, organs, circulation: one layer at a time. |

## Screenshots

| | |
|---|---|
| ![Intro screen](docs/screenshots/intro.jpg) | ![Mirror mode](docs/screenshots/mirror.jpg) |
| **Intro.** The model loads while the real skull turns. | **Mirror.** Labels, vital signs panel and 3D twin. |
| ![Whole body](docs/screenshots/body-overview.jpg) | ![Physiology panel](docs/screenshots/body-physiology.jpg) |
| **Whole body.** 800+ structures with labels. | **Physiology.** ECG, lung volume and vitals follow the activity level. |
| ![Guided tour, median section](docs/screenshots/head-tour-section.jpg) | ![Structure card](docs/screenshots/body-heart-card.jpg) |
| **Guided tour.** Narrated dive with sections. | **Structure card.** Click any structure for its name and role. |

> Recordings and screenshots were produced with the built-in demo and capture modes (`?demo`, `?capture`) in a headless browser, so the face and hand are simulated.

## Features

### Mirror (webcam)
- **Face and hand tracking** with MediaPipe Face Landmarker (478 points, 3D head pose, 52 blendshapes) and Hand Landmarker (21 points per hand).
- **Anatomy overlay**: real BodyParts3D skull, brain, eyes and ~40 facial muscles pinned to the head; the jaw opens with your mouth and the eyes follow your gaze. Hand bones follow your fingers.
- **3D face twin**: the user's skin is rebuilt every frame from the landmarks and textured with the live video, shown in an orbitable *Jumeau 3D* view; optional wireframe overlay.
- **Face-fitted skull** (estimate): after a 3-second neutral-face calibration, skull, muscles and brain are warped to the measured face proportions (bounded Shepard interpolation over 48 landmarks, done in the vertex shader).
- **Expression → muscle mapping (FACS)**: blendshapes drive 16 facial muscle groups that light up and swell in real time.
- **Camera vital signs** (estimates): pulse by remote photoplethysmography (POS method), breathing rate from head micro-motion, blink rate; optional audible heartbeat paced on the measured pulse.
- Reveal modes (whole head, lens following the index finger or pointer, full screen), X-ray and solid looks, labels, manual fit sliders.

### Explore (no camera needed)
- **Head**: orbit and zoom into the head; peel layers (skin → muscles → bone → brain → deep structures); sagittal, coronal and axial sections; click any structure for a French name and an educational note (with optional voice).
- **Whole body**: 800+ BodyParts3D structures (skin, ~460 muscles, full skeleton, heart and valves, trunk vessels, lungs, diaphragm, digestive and urinary systems, brain, reconstructed spinal cord).
- **Animated physiology**: atrial then ventricular contraction, lung inflation with diaphragm descent and rib expansion, arterial pulse wave from the aortic root, venous return, descending neural impulses, peristalsis.
- **Activity model** (sleep, rest, walk, run): heart rate, blood pressure, cardiac output, respiratory rate, minute ventilation and SpO₂ follow the activity with realistic time constants; synthetic lead-II ECG and lung-volume traces; synced heartbeat sound.
- **Guided tours** with narration: a 7-step dive into the head and an 8-step journey through the body.

### Experience
- Premium dark, monochrome interface (colour is reserved for anatomy), keyboard shortcuts, accessible custom pickers and toasts, `prefers-reduced-motion` support.
- Fully synthesized audio (Web Audio): UI feedback, ambient drone, heartbeat, breath. French narration through on-device speech synthesis when available (works offline).
- HDR rendering with tone mapping so additive X-ray layers never clip to white.

## Quick start

Requirements: Node.js 20+.

```bash
npm install          # also copies the MediaPipe WASM runtime into public/mediapipe/
npm run dev          # http://localhost:5173
```

The camera only works on `localhost` or over `https`. Explore mode works without a camera. Append `?demo` to the URL to simulate a face, a hand and a pulse (useful for development and tests). Add `?capture` to render frames on demand at fixed timestamps (`window.__usk.frame(ms)`), which is how the README animations were recorded.

### Production build

```bash
npm run build        # static site in dist/
npx serve dist       # or any static web server
```

### Single-file build

```bash
npm run bundle       # build + underskin.html (~9 MB, everything inlined)
```

The resulting HTML file opens with a double click in Chrome or Edge. Explore mode works fully offline.

### Fully offline mirror
The face and hand tracking models are fetched from Google's model storage on first use. To run fully offline, download them and place them in `public/mediapipe/`:

- [`face_landmarker.task`](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
- [`hand_landmarker.task`](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)

## Keyboard shortcuts

| Key | Action |
|---|---|
| `M` | Switch Mirror / Explore |
| `B` | Switch Head / Body (Explore) |
| `X` | X-ray / Solid |
| `L` | Labels |
| `1`–`5` | Peel depth (Explore) |
| `Space` | Pause the guided tour |
| `Esc` | Close panel / card / tour |

## Architecture

```
src/
  engine/
    engine.ts        Frame loop, tracking, smoothing, HDR pipeline, explore camera, picking, labels, twin view, demo mode
    anatomy.ts       Head model loading, jaw/eye rig weights, FACS ids
    body.ts          Whole-body loading, per-vertex physiology attributes, spinal cord reconstruction
    hands.ts         Hand bones driven by MediaPipe hand landmarks
    materials.ts     X-ray and solid shaders: rig, skull warp, physiology animation, muscle activation, sections
    physio.ts        Physiology model (rates, activity response, synthetic ECG, lung volume)
    twin.ts          Real-time 3D skin, calibration, skull warp control points
    vitals.ts        rPPG pulse (POS), breathing and blink estimation
    facs.ts          Blendshape → muscle mapping
    anatomyInfo.ts   French names and educational notes
    audio.ts         Synthesized audio and speech
    faceTopology.ts  MediaPipe canonical face model (vertices, triangles)
  ui/                React components (App, kit, PhysioPanel, VitalsPanel)
  tour.ts            Guided tour scripts
  settings.ts        Persisted settings
tools/
  prepare_models.py  BodyParts3D STL → head/hand GLB + manifest (alignment to the MediaPipe face frame)
  prepare_body.py    BodyParts3D STL → whole-body GLB per system + manifest
  body_categories.py Structure → organ system rules
  compress.mjs       meshopt compression of GLB files
  bundle.py          Single-file build
public/models/       Prepared, compressed models (BodyParts3D derivatives, CC BY-SA 2.1 JP)
```

**Stack:** Vite, React 18, TypeScript, three.js 0.170, `@mediapipe/tasks-vision` 0.10.21, glTF with meshopt compression.

## How it works

**Head alignment.** BodyParts3D meshes (millimetres) are mapped into MediaPipe's canonical face model frame (centimetres) by a per-axis least-squares fit on ten bony landmarks (eye centres, menton, incisors, nasion, gonions, zygions, glabella). MediaPipe's facial transformation matrix then places this frame in the image, rendered with a virtual camera matching MediaPipe's 63° vertical field of view. The `object-fit: cover` crop of the video is reproduced with `setViewOffset`.

**Rig.** There is no skeleton: each vertex stores a rig index (jaw, left eye, right eye) and a weight; the vertex shader blends the corresponding rotation, so lower-face muscles follow the mandible smoothly.

**3D twin and skull warp.** Each face landmark is placed on its camera ray at a depth that blends MediaPipe's relative depth with the canonical model depth, then transformed back into the head frame. A neutral-face calibration averages these positions; the offsets of 48 control landmarks drive a bounded Shepard interpolation applied in the vertex shader to the skull, muscles, brain, eyes and outline (depth offsets attenuated by 40 % since soft tissue is not bone). Monocular video cannot recover absolute head size, only proportions.

**Vital signs.** Pulse uses the POS algorithm (Wang et al., 2017) on forehead and cheek pixels: 1.6 s windows, temporal normalization, projection orthogonal to skin tone, overlap-add, Hann-windowed FFT peak in 0.7–3.5 Hz with parabolic interpolation, a quality index from the spectral signal-to-noise ratio and a median over recent estimates. On synthetic noisy signals the error is below 0.5 bpm; real-world accuracy depends on lighting, motion, skin tone and camera, and has not been clinically validated. Breathing is the 0.12–0.7 Hz spectral peak of vertical head motion.

**Physiology.** A small state model approaches activity-dependent targets with a ~4 s time constant, includes respiratory sinus arrhythmia, and derives atrial/ventricular contraction, lung volume and pulse-wave timing that drive the shaders. The ECG is a sum of Gaussians (P, Q, R, S, T) with a heart-rate-dependent QT.

## Privacy

All video processing happens locally in the browser. No image, landmark or measurement leaves the device, and calibration data is kept in memory only. Network access is limited to loading the MediaPipe runtime and models (unless served locally) and the optional browser speech voices.

## Known limitations

- The anatomy comes from a single adult dataset, scaled and warped: it shows where structures usually are, not the user's own anatomy.
- BodyParts3D only contains the large trunk vessels (no limb arteries) and no peripheral nerves; the spinal cord is reconstructed along the vertebral canal.
- Camera vital signs are sensitive to motion and lighting and are not validated measurements.
- Mirror mode has not yet been tested across a wide range of devices; performance on low-end hardware is unknown.

## Regenerating the models

```bash
pip install trimesh fast-simplification numpy
git clone --depth 1 https://github.com/Kevin-Mattheus-Moerman/BodyParts3D
ln -s BodyParts3D/assets/BodyParts3D_data bodyparts3d
npm run models
```

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md). Please report security or privacy issues as described in [SECURITY.md](SECURITY.md).

## License

- **Source code:** [Apache License 2.0](LICENSE).
- **Anatomical models** in `public/models/` are derived from BodyParts3D, © The Database Center for Life Science, licensed under [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). Redistributed or modified models must keep this attribution and license. See [public/models/LICENSE.md](public/models/LICENSE.md).
- Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## References

- Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K. *BodyParts3D: 3D structure database for anatomical concepts.* Nucleic Acids Research, 2009;37(Database issue):D782–D785.
- Wang W, den Brinker AC, Stuijk S, de Haan G. *Algorithmic principles of remote PPG.* IEEE Transactions on Biomedical Engineering, 2017;64(7):1479–1491.
- Ekman P, Friesen WV. *Facial Action Coding System.* Consulting Psychologists Press, 1978.
- Google AI Edge. *MediaPipe Face Landmarker and Hand Landmarker.*

## Acknowledgements

Inspired by the "X-Ray Mirror" demonstration shared by Hashem Al-Ghaili. This project is an independent implementation.

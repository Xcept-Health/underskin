# Third-party notices

| Component | Use | License |
|---|---|---|
| [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/) © The Database Center for Life Science (DBCLS) | Anatomical meshes (decimated, aligned, compressed) in `public/models/` | [CC BY-SA 2.1 JP](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en) |
| [BodyParts3D STL mirror](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D) by Kevin M. Moerman | Source of the STL files used by `tools/` | Same as BodyParts3D |
| [MediaPipe](https://github.com/google-ai-edge/mediapipe) © Google LLC | Canonical face model (`src/engine/faceTopology.ts`); Face and Hand Landmarker runtime and models (`@mediapipe/tasks-vision`, downloaded at runtime) | Apache-2.0 |
| [three.js](https://github.com/mrdoob/three.js) | 3D rendering, glTF loader, meshopt decoder | MIT |
| [React](https://github.com/facebook/react) | User interface | MIT |
| [Inter](https://github.com/rsms/inter) via [@fontsource-variable/inter](https://fontsource.org/fonts/inter) | Typeface | SIL Open Font License 1.1 |
| [glTF Transform](https://github.com/donmccurdy/glTF-Transform) | Model compression (build tool) | MIT |
| [trimesh](https://github.com/mikedh/trimesh), [fast-simplification](https://github.com/pyvista/fast-simplification), [NumPy](https://numpy.org) | Model preparation scripts (not distributed) | MIT / MIT / BSD-3-Clause |
| [Vite](https://github.com/vitejs/vite), [TypeScript](https://github.com/microsoft/TypeScript) | Build tooling (not distributed) | MIT / Apache-2.0 |

## Methods

- Pulse estimation implements the POS algorithm described in: Wang W, den Brinker AC, Stuijk S, de Haan G. *Algorithmic principles of remote PPG.* IEEE TBME, 2017.
- Expression-to-muscle mapping follows the Facial Action Coding System (Ekman & Friesen).

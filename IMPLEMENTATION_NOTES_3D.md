# IRONX 3D revision handoff

## Product changes

### Anatomy Lab
- Replaced the former primitive ellipsoid body with the Écorché anatomical model: 634 individually named meshes, including 198 bones, 42 cartilages, 28 teeth/eye structures, 159 deep-muscle structures and 203 superficial-muscle structures plus fascia.
- Includes latissimus dorsi, rectus abdominis, internal/external obliques, quadratus lumborum, multifidus and facial/jaw muscles that are absent from several other open models.
- Front/back camera presets, drag rotation, two-finger pinch zoom, mesh ray-picking, per-structure selection/highlighting, independent skeleton/deep/superficial layers and X-ray fading.
- Muscle selection shows a mapped function, related exercise examples and supporting muscles where the selected structure maps to a guide. Every mesh also exposes its name, side, layer, tissue/source and FMA identifier where supplied.
- The model is one adult male reference anatomy. It is an educational visualization, not a clinical diagnostic model, and does not represent an individual user's body.
- The GLB and structure catalog are fetched from a pinned upstream Git commit by `scripts/fetch-anatomy-model.mjs` during `npm install` / EAS dependency installation. The downloader verifies the exact byte sizes, GLB signature and 634-entry structure catalog. The meshopt-compressed model is about 5.7 MB.
- Attribution is displayed in the Anatomy Lab screen. Model license: CC BY-SA 4.0. If the model geometry is adapted and redistributed, the adapted model must remain under CC BY-SA 4.0.

### Gym Model
- Replaced the former sphere-stack/pixel-looking body with a separate shaped 3D game character: continuous tapered torso and shorts, visible neck/head/face landmarks, distinct arms/forearms/hands/fingers, legs, ankles and shoes, with a sports outfit and PBR-style lighting.
- Added Idle, Train, Rest and Win companion poses/animations. Training-set progression changes cosmetic accents/effects only, never body size or proportions.
- Existing nickname, points, public opt-in, ranking, battles and server-issued achievements remain connected to their existing Supabase workflows.

### Exercise videos
- Fixed the player flow to explicitly call `player.play()` after a source is loaded.
- Added a raw GitHub fallback when the jsDelivr catalog URL cannot be loaded, and retry now cycles through available sources.
- Kept the exercise catalog and database URL precedence. Unknown exercises still do not receive fabricated video URLs.

## Other project work retained
- The existing AI Edge Function, security migrations, atomic workout completion, food search, membership/payment, community and daily tools are retained from the supplied final source archive.
- `.env.example` contains placeholders only. No real secrets are included.
- No production Supabase changes were made in this revision.

## Verification performed in this workspace
- `npm test`: **108 passed, 0 failed**.
- TypeScript/TSX syntax transpilation: **16 files checked, 0 syntax diagnostics**.
- `package.json`, `app.json`, `.env.example` and the pinned anatomy downloader were statically reviewed.
- The upstream Écorché model source was verified at commit `320805e06aee51e2e6f6b22533eb2a59d43f2d4d`; the pinned files are 6,004,016 bytes for the meshopt GLB and 96,243 bytes for the structure catalog.

## Release checks still required
- This workspace has no installed project `node_modules` and outbound npm/model download timed out. Therefore a full `tsc --noEmit`, Expo Doctor, EAS APK build and device test of the final anatomy asset could not be run here.
- The next `npm install` (or EAS install) runs the postinstall downloader and places the model under `assets/anatomy/` before Metro bundles the app. The download must succeed for the new Anatomy Lab to bundle.
- Install the resulting preview APK on the target Android phone and verify GLTF loading, touch selection, pinch zoom, front/back, layer visibility, video playback and all existing core flows. This is not yet a device-certified release.
- No Production Supabase migration, Edge Function deployment, role change, store publication or production setting was performed.

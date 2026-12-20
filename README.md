# IRONX 3D runtime fix

This patch updates only the 3D runtime screens and the Anatomy Lab regression test.

## Changes
- Gives Three.js an Expo-GL-compatible canvas shim with explicit client dimensions.
- Passes the resolved local asset directory to GLTFLoader instead of an empty resource path.
- Verifies the parsed GLTF contains a scene and logs the full parser stack on failure.
- Centers the Gym Model camera on the companion and shows a readable runtime error instead of a blank overlay.

## Apply
Extract this archive into the IRONX project root, allowing the listed files to overwrite their existing copies. It does not replace project configuration, environment files, Supabase migrations, or the downloaded anatomy model assets.

## Verification in this workspace
- `node --test tests/*.test.cjs`: 108 passed, 0 failed.
- TypeScript TSX transpilation for both changed screens: 0 syntax diagnostics.
- A full dependency-backed typecheck, EAS build, and Android device test were not available in this workspace. Rebuild and test the preview APK on the target phone before release.

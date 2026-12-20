import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, StyleSheet, Text, View } from 'react-native';
import { Asset } from 'expo-asset';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
// @ts-ignore Three.js addon declarations are supplied by @types/three in development tooling.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// @ts-ignore Three.js addon declarations are supplied by @types/three in development tooling.
// @ts-ignore Three.js currently ships without bundled declarations.
import * as THREE from 'three';

type Layer = 'skeleton' | 'deep muscles' | 'superficial muscles';
export type AnatomyStructure = { name: string; layer: Layer; side?: string; source?: string; fma?: string; group?: string; tissue?: string };
type Props = {
  height: number;
  selectedKey: string;
  visibleLayers: Layer[];
  xray: boolean;
  view: 'front' | 'back';
  onSelect: (part: AnatomyStructure) => void;
};
type Runtime = { renderer: any; scene: any; camera: any; subject: any; gl: ExpoWebGLRenderingContext; width: number; height: number; raycaster: any };
const MODEL_ASSET = require('../../assets/anatomy/ecorche.uncompressed.glb');

function createExpoCanvas(gl: ExpoWebGLRenderingContext, width: number, height: number) {
  // Three.js expects the small DOM-canvas surface that Expo GL does not provide.
  return {
    width, height, clientWidth: width, clientHeight: height,
    style: { width: `${width}px`, height: `${height}px` },
    addEventListener: () => {}, removeEventListener: () => {},
    getContext: () => gl,
  };
}

function structureKey(data: any) {
  return `${data?.fma || data?.name || ''}:${data?.side || 'midline'}:${data?.name || ''}`;
}

function applyAppearance(subject: any, selectedKey: string, visibleLayers: Layer[], xray: boolean) {
  subject.traverse((object: any) => {
    if (!object.isMesh) return;
    const layer = object.userData?.layer as Layer;
    object.visible = visibleLayers.includes(layer);
    if (!object.userData.ironxBaseMaterial) {
      object.userData.ironxBaseMaterial = object.material;
      object.material = Array.isArray(object.material) ? object.material.map((item: any) => item.clone()) : object.material.clone();
    }
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const selected = structureKey(object.userData) === selectedKey;
    for (const mat of materials) {
      mat.emissive?.set(selected ? 0x36ff9c : 0x000000);
      if (mat.emissive) mat.emissiveIntensity = selected ? 0.8 : 0;
      mat.transparent = xray && layer === 'superficial muscles' && !selected;
      mat.opacity = mat.transparent ? 0.2 : 1;
      mat.depthWrite = !mat.transparent;
      mat.needsUpdate = true;
    }
  });
}

export function AnatomyModelViewport({ height, selectedKey, visibleLayers, xray, view, onSelect }: Props) {
  const runtime = useRef<Runtime | null>(null);
  const frame = useRef<number | null>(null);
  const rotation = useRef({ x: 0.02, y: 0 });
  const pinch = useRef<number | null>(null);
  const zoom = useRef(1);
  const start = useRef({ x: 0, y: 0 });
  const viewportSize = useRef({ width: 1, height: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [failedStage, setFailedStage] = useState('');
  const latest = useRef({ selectedKey, visibleLayers, xray, view, onSelect });
  latest.current = { selectedKey, visibleLayers, xray, view, onSelect };

  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event, gesture) => {
      start.current = { x: gesture.x0, y: gesture.y0 };
      const touches = event.nativeEvent.touches || [];
      if (touches.length >= 2) pinch.current = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
    },
    onPanResponderMove: (event, gesture) => {
      const touches = event.nativeEvent.touches || [];
      if (touches.length >= 2) {
        const distance = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
        if (pinch.current !== null) zoom.current = Math.max(0.7, Math.min(2.4, zoom.current * (distance / Math.max(1, pinch.current))));
        pinch.current = distance;
        return;
      }
      rotation.current.y = (latest.current.view === 'back' ? Math.PI : 0) + (gesture.moveX - start.current.x) * 0.008;
      rotation.current.x = Math.max(-0.45, Math.min(0.45, 0.02 + (gesture.moveY - start.current.y) * 0.005));
    },
    onPanResponderRelease: (event, gesture) => {
      pinch.current = null;
      if (Math.hypot(gesture.dx, gesture.dy) > 9) return;
      const current = runtime.current;
      if (!current) return;
      const { width, height } = viewportSize.current;
      const touchX = event.nativeEvent.locationX;
      const touchY = event.nativeEvent.locationY;
      if (
        width <= 0 || height <= 0 ||
        !Number.isFinite(touchX) || !Number.isFinite(touchY)
      ) return;

      const x = (touchX / width) * 2 - 1;
      const y = 1 - (touchY / height) * 2;

      current.scene.updateMatrixWorld(true);
      current.camera.updateMatrixWorld(true);
      current.raycaster.setFromCamera(new THREE.Vector2(x, y), current.camera);

      const hit = current.raycaster
        .intersectObject(current.subject, true)
        .find((item: any) =>
          item.object?.isMesh &&
          item.object.visible &&
          item.object.userData?.name
        );

      if (hit?.object?.userData?.name) {
        latest.current.onSelect(hit.object.userData as AnatomyStructure);
      }
    },
  })).current;

  useEffect(() => {
    const current = runtime.current;
    if (!current) return;
    current.subject.rotation.y = view === 'back' ? Math.PI : 0;
    rotation.current = { x: 0.02, y: view === 'back' ? Math.PI : 0 };
  }, [view]);

  useEffect(() => {
    if (runtime.current) applyAppearance(runtime.current.subject, selectedKey, visibleLayers, xray);
  }, [selectedKey, visibleLayers.join('|'), xray]);

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    const current = runtime.current;
    try {
      current?.subject?.traverse?.((object: any) => {
        object.geometry?.dispose?.();
        if (Array.isArray(object.material)) object.material.forEach((mat: any) => mat.dispose?.());
        else object.material?.dispose?.();
        if (object.userData?.ironxBaseMaterial) {
          const base = object.userData.ironxBaseMaterial;
          if (Array.isArray(base)) base.forEach((mat: any) => mat.dispose?.());
          else base.dispose?.();
        }
      });
      current?.renderer?.dispose?.();
      current?.renderer?.forceContextLoss?.();
    } catch { /* GL context teardown */ }
    runtime.current = null;
  }, []);

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    let stage = 'Starting GL context';
    try {
      setLoading(true);
      setError('');
      setFailedStage('');
      const width = Math.max(1, gl.drawingBufferWidth);
      const bufferHeight = Math.max(1, gl.drawingBufferHeight);
      const canvas = createExpoCanvas(gl, width, bufferHeight);
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
      renderer.setSize(width, bufferHeight, false);
      renderer.setPixelRatio(1);
      renderer.setClearColor(0x080e0b, 1);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080e0b);
      const camera = new THREE.PerspectiveCamera(38, width / bufferHeight, 0.01, 100);
      camera.position.set(0, 0.88, 3.3);
      camera.lookAt(0, 0.88, 0);
      scene.add(new THREE.HemisphereLight(0xf4fff8, 0x29352e, 1.45));
      const key = new THREE.DirectionalLight(0xfff0e8, 1.9); key.position.set(3, 4, 5); scene.add(key);
      const rim = new THREE.DirectionalLight(0x79dca9, 1.0); rim.position.set(-3, 1, -4); scene.add(rim);
      stage = 'Preparing model asset';
      const asset = await Asset.fromModule(MODEL_ASSET).downloadAsync();
      if (!asset.localUri) throw new Error('The anatomy model file could not be prepared.');
      const response = await fetch(asset.localUri);
      if (!response.ok) throw new Error(`Could not read anatomy model (${response.status}).`);
      const buffer = await response.arrayBuffer();
      stage = 'Parsing uncompressed GLB';
      const loader = new GLTFLoader();
      // GLTFLoader uses the resource path when resolving embedded/external resources.
      // An explicit base path avoids an undefined URI/path inside its Android parser path.
      const resourcePath = asset.localUri.slice(0, asset.localUri.lastIndexOf('/') + 1);
      if (!resourcePath) throw new Error('The anatomy model resource path is invalid.');
      stage = 'Parsing uncompressed GLB';
      const gltf = await new Promise<any>((resolve, reject) => {
        loader.parse(buffer, resourcePath, resolve, reject);
      });
      if (!gltf?.scene) throw new Error('The anatomy file parsed, but it contains no 3D scene.');
      const subject = gltf.scene;
      subject.rotation.y = latest.current.view === 'back' ? Math.PI : 0;

      const cameraTarget = new THREE.Vector3(0, 0.88, 0);
      let cameraBaseDistance = 3.3;

      scene.add(subject);

      const modelBounds = new THREE.Box3().setFromObject(subject);
      const modelSize = modelBounds.getSize(new THREE.Vector3());
      const modelCenter = modelBounds.getCenter(new THREE.Vector3());

      if (
        Number.isFinite(modelSize.x) &&
        Number.isFinite(modelSize.y) &&
        Number.isFinite(modelSize.z) &&
        Math.max(modelSize.x, modelSize.y, modelSize.z) > 0
      ) {
        cameraTarget.copy(modelCenter);

        const verticalFov = THREE.MathUtils.degToRad(camera.fov);
        const fitHeight = modelSize.y / (2 * Math.tan(verticalFov / 2));
        const fitWidth = modelSize.x / (
          2 * Math.tan(verticalFov / 2) * camera.aspect
        );

        cameraBaseDistance = Math.max(
          fitHeight,
          fitWidth,
          modelSize.z
        ) * 1.25;

        camera.near = Math.max(0.01, cameraBaseDistance / 100);
        camera.far = Math.max(100, cameraBaseDistance * 100);
        camera.position.set(
          cameraTarget.x,
          cameraTarget.y,
          cameraTarget.z + cameraBaseDistance
        );
        camera.lookAt(cameraTarget);
        camera.updateProjectionMatrix();
      }
      applyAppearance(subject, latest.current.selectedKey, latest.current.visibleLayers, latest.current.xray);
      runtime.current = { renderer, scene, camera, subject, gl, width, height: bufferHeight, raycaster: new THREE.Raycaster() };
      setLoading(false);
      const draw = () => {
        const r = runtime.current;
        if (!r) return;
        r.subject.rotation.x = rotation.current.x;
        r.subject.rotation.y = rotation.current.y;
        r.camera.position.set(
          cameraTarget.x,
          cameraTarget.y,
          cameraTarget.z + cameraBaseDistance / zoom.current
        );
        r.camera.lookAt(cameraTarget);
        r.renderer.render(r.scene, r.camera);
        r.gl.endFrameEXP();
        frame.current = requestAnimationFrame(draw);
      };
      draw();
    } catch (reason: any) {
      console.error('IRONX Anatomy Lab model load:', { stage, reason: reason?.stack || reason });
      setFailedStage(stage);
      setError(String(reason?.message || 'Could not load the anatomical model.'));
      setLoading(false);
    }
  };

  return <View
    style={[styles.frame, { height }]}
    onLayout={(event) => {
      const { width, height: layoutHeight } = event.nativeEvent.layout;
      viewportSize.current = { width, height: layoutHeight };
    }}
    {...responder.panHandlers}
  >
    <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
    {loading ? <View style={styles.overlay}><ActivityIndicator color="#a5f36b" size="large"/><Text style={styles.overlayText}>Loading 634 anatomical structures…</Text></View> : null}
    {error ? <View style={styles.overlay}><Text style={styles.error}>{'Failed stage: ' + failedStage + '\n' + error}</Text></View> : null}
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: '100%', overflow: 'hidden', borderRadius: 16, backgroundColor: '#080e0b' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8,14,11,0.92)', alignItems: 'center', justifyContent: 'center', padding: 18, gap: 12 },
  overlayText: { color: '#b7c9bd', fontSize: 10, textAlign: 'center' },
  error: { color: '#ff8d8d', fontSize: 11, textAlign: 'center' },
});

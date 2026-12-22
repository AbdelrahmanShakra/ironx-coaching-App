import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, PanResponder, Text } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
// @ts-ignore Three.js declarations are supplied by the package version selected in package.json.
import * as THREE from 'three';

type Props = { mode: 'avatar'; height?: number; stage?: number; zoom?: number; gender?: 'male' | 'female'; action?: 'idle' | 'training' | 'rest' | 'celebrate' };
type Runtime = { renderer: any; scene: any; camera: any; subject: any; gl: ExpoWebGLRenderingContext; width: number; height: number; alive: boolean };

function createExpoCanvas(gl: ExpoWebGLRenderingContext, width: number, height: number) {
  // Three.js needs canvas dimensions and event methods even though Expo GL is not a DOM canvas.
  return {
    width, height, clientWidth: width, clientHeight: height,
    style: { width: `${width}px`, height: `${height}px` },
    addEventListener: () => {}, removeEventListener: () => {},
    getContext: () => gl,
  };
}

function disposeObject3D(root: any) {
  const geometries = new Set<any>();
  const materials = new Set<any>();

  root?.traverse?.((object: any) => {
    if (object.geometry) geometries.add(object.geometry);

    if (Array.isArray(object.material)) {
      object.material.forEach((item: any) => {
        if (item) materials.add(item);
      });
    } else if (object.material) {
      materials.add(object.material);
    }
  });

  geometries.forEach((geometry) => geometry.dispose?.());
  materials.forEach((item) => item.dispose?.());
}

function disposeRuntime(current: Runtime | null) {
  if (!current) return;
  current.alive = false;

  try {
    disposeObject3D(current.subject);
    current.scene?.clear?.();
    current.renderer?.renderLists?.dispose?.();
    current.renderer?.dispose?.();
  } catch (error) {
    console.warn('IRONX Gym Model cleanup:', error);
  }
}

function material(color: number, roughness = 0.72, metalness = 0.02) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addMesh(group: any, geometry: any, mat: any, position: [number, number, number], scale?: [number, number, number]) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addSegment(group: any, start: THREE.Vector3, end: THREE.Vector3, radiusStart: number, radiusEnd: number, mat: any, radial = 14) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusEnd, radiusStart, length, radial, 1, false), mat);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addLathe(group: any, profile: Array<[number, number]>, mat: any, position: [number, number, number]) {
  const points = profile.map(([radius, y]) => new THREE.Vector2(radius, y));
  return addMesh(group, new THREE.LatheGeometry(points, 32), mat, position);
}

function buildAvatar(stage: number, gender: 'male' | 'female' = 'male') {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const female = gender === 'female';
  const skin = material(0xb98261, 0.78);
  const skinLight = material(0xc99170, 0.76);
  const shirt = material(stage >= 6 ? 0x203f36 : 0x18372e, 0.56);
  const shorts = material(0x101b19, 0.68);
  const trim = material(stage >= 8 ? 0xd4b36a : stage >= 4 ? 0x75d6a0 : 0x6caa85, 0.5, 0.12);
  const shoe = material(0xdce8df, 0.5);
  const sole = material(0x15201b, 0.7);
  const hair = material(female ? 0x2b1b18 : 0x211c19, 0.9);
  const eye = material(0x171614, 0.35);
  const shoulder = female ? 0.30 : 0.35;
  const waist = female ? 0.185 : 0.22;
  const hip = female ? 0.315 : 0.285;
  const torsoProfile: Array<[number, number]> = female
    ? [[0.18,-0.02],[0.22,0.08],[0.185,0.26],[0.22,0.46],[0.285,0.66],[0.30,0.82],[0.25,0.91],[0.13,0.98]]
    : [[0.17,-0.02],[0.23,0.08],[0.22,0.26],[0.27,0.46],[0.32,0.66],[0.35,0.82],[0.28,0.91],[0.13,0.98]];
  addLathe(rig, torsoProfile, shirt, [0, 0.13, 0]);
  addLathe(rig, [[0.15,-0.36],[0.20,-0.31],[hip,-0.13],[hip,0.02],[waist+0.06,0.08]], shorts, [0,0.12,0]);
  addMesh(rig, new THREE.TorusGeometry(waist + 0.045, 0.012, 8, 36), trim, [0,0.25,0]).rotation.x = Math.PI / 2;
  addMesh(rig, new THREE.TorusGeometry(0.145,0.018,8,28), skin, [0,1.13,0]).rotation.x = Math.PI / 2;
  addSegment(rig,new THREE.Vector3(0,0.98,0),new THREE.Vector3(0,1.16,0),0.115,0.10,skinLight);

  // Neutral, friendly face; hairstyle is the automatic gender-specific visual cue.
  addMesh(rig,new THREE.SphereGeometry(0.205,28,22),skinLight,[0,1.40,0.005],[0.84,1.08,0.82]);
  addMesh(rig,new THREE.SphereGeometry(0.18,24,16,0,Math.PI*2,0,Math.PI*0.52),hair,[0,1.48,-0.015],[0.91,0.83,0.9]);
  if (female) {
    addMesh(rig,new THREE.SphereGeometry(0.16,20,16),hair,[0,1.28,-0.075],[1.0,1.15,0.72]);
    [-1,1].forEach(side=>addMesh(rig,new THREE.CapsuleGeometry(0.055,0.25,5,10),hair,[side*0.17,1.30,-0.015],[0.92,1.0,0.85]));
  } else {
    addMesh(rig,new THREE.SphereGeometry(0.12,18,12),hair,[0,1.52,-0.035],[0.86,0.35,0.82]);
  }
  [-1,1].forEach(side=>{
    addMesh(rig,new THREE.SphereGeometry(0.035,12,10),skin,[side*0.17,1.39,0.005],[0.6,1.1,0.55]);
    addMesh(rig,new THREE.SphereGeometry(0.018,12,10),eye,[side*0.071,1.425,0.166],[0.72,0.62,0.5]);
    addMesh(rig,new THREE.SphereGeometry(0.012,10,8),skin,[side*0.071,1.455,0.17],[1.2,0.3,0.4]);
  });
  addMesh(rig,new THREE.ConeGeometry(0.025,0.07,10),skin,[0,1.385,0.178]).rotation.x=Math.PI/2;

  // Shoulder and elbow pivots: the curl animation now bends at the elbow instead of swinging whole arms.
  const arms:any[]=[]; const elbows:any[]=[];
  [-1,1].forEach(side=>{
    const arm=new THREE.Group();
    arm.position.set(side*shoulder,0.88,0); arm.userData.side=side; rig.add(arm);
    const elbowPoint=new THREE.Vector3(side*0.10,-0.25,0.015);
    addSegment(arm,new THREE.Vector3(0,0,0),elbowPoint,0.095,0.075,shirt);
    addMesh(arm,new THREE.SphereGeometry(0.058,14,10),skinLight,[elbowPoint.x,elbowPoint.y,elbowPoint.z]);
    const elbow=new THREE.Group(); elbow.position.copy(elbowPoint); elbow.userData.side=side; arm.add(elbow);
    addSegment(elbow,new THREE.Vector3(0,0,0),new THREE.Vector3(side*0.06,-0.23,0.02),0.073,0.058,skinLight);
    addMesh(elbow,new THREE.SphereGeometry(0.052,14,10),skinLight,[side*0.06,-0.23,0.02]);
    addSegment(elbow,new THREE.Vector3(side*0.06,-0.23,0.02),new THREE.Vector3(side*0.075,-0.34,0.045),0.05,0.042,skin);
    addMesh(elbow,new THREE.BoxGeometry(0.085,0.11,0.035),skinLight,[side*0.075,-0.39,0.05]);
    for(let finger=0;finger<4;finger++){
      const fx=side*(0.045+finger*0.02);
      addSegment(elbow,new THREE.Vector3(fx,-0.43,0.052),new THREE.Vector3(fx+side*0.005,-0.49+Math.abs(1.5-finger)*0.012,0.055),0.011,0.008,skinLight,8);
    }
    arms.push(arm); elbows.push(elbow);
  });

  [-1,1].forEach(side=>{
    const hipPoint=new THREE.Vector3(side*(female?0.17:0.145),-0.20,0);
    const knee=new THREE.Vector3(side*(female?0.19:0.17),-0.69,0.015);
    const ankle=new THREE.Vector3(side*(female?0.195:0.18),-1.13,0.02);
    addSegment(rig,hipPoint,knee,female?0.10:0.105,0.078,skinLight,18);
    addMesh(rig,new THREE.SphereGeometry(0.073,16,12),skin,[knee.x,knee.y,knee.z]);
    addSegment(rig,knee,ankle,0.074,0.048,skinLight,18);
    addMesh(rig,new THREE.SphereGeometry(0.05,14,10),skin,[ankle.x,ankle.y,ankle.z]);
    addMesh(rig,new THREE.SphereGeometry(0.105,20,14),shoe,[ankle.x,-1.19,0.105],[0.88,0.52,1.42]);
    addMesh(rig,new THREE.BoxGeometry(0.17,0.035,0.27),sole,[ankle.x,-1.245,0.11]);
    addMesh(rig,new THREE.BoxGeometry(0.12,0.012,0.10),trim,[ankle.x,-1.145,0.20]);
  });
  const collar=addMesh(rig,new THREE.TorusGeometry(0.12,0.012,8,32),trim,[0,1.085,0]); collar.rotation.x=Math.PI/2;
  addMesh(rig,new THREE.BoxGeometry(0.025,0.22,0.012),trim,[0,0.72,0.286]);
  root.userData.rig=rig; root.userData.arms=arms; root.userData.elbows=elbows;
  return root;
}

export function ThreeDViewport({ height = 280, stage = 0, zoom = 1, gender = 'male', action = 'idle' }: Props) {
  const runtime = useRef<Runtime | null>(null);
  const frame = useRef<number | null>(null);
  const rotation = useRef({ x: 0.02, y: 0.25 });
  const start = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const [failed, setFailed] = useState(false);
  const [failureMessage, setFailureMessage] = useState('');
  const actionRef = useRef(action);
  const stageRef = useRef(stage);
  const genderRef = useRef(gender);
  actionRef.current = action;
  stageRef.current = stage;
  genderRef.current = gender;
  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (_, g) => { start.current = { x: g.x0, y: g.y0 }; },
    onPanResponderMove: (_, g) => {
      rotation.current.y = 0.25 + (g.moveX - start.current.x) * 0.008;
      rotation.current.x = Math.max(-0.35, Math.min(0.35, 0.02 + (g.moveY - start.current.y) * 0.004));
    },
  })).current;

  useEffect(() => {
    const current = runtime.current;
    if (!current?.alive) return;

    current.scene.remove(current.subject);
    disposeObject3D(current.subject);
    current.subject = buildAvatar(stageRef.current, genderRef.current);
    current.scene.add(current.subject);
  }, [stage, gender]);

  useEffect(() => {
    const current = runtime.current;
    if (!current?.alive) return;

    const nextZoom = Math.max(0.8, Math.min(1.35, zoom));
    current.camera.position.z = 5.35 / nextZoom;
    current.camera.lookAt(0, 0.18, 0);
  }, [zoom]);

  useEffect(() => {
    const current = runtime.current;
    if (!current?.alive) return;

    const width = Math.max(1, current.gl.drawingBufferWidth);
    const bufferHeight = Math.max(1, current.gl.drawingBufferHeight);
    current.width = width;
    current.height = bufferHeight;
    current.renderer.setSize(width, bufferHeight, false);
    current.camera.aspect = width / bufferHeight;
    current.camera.updateProjectionMatrix();
  }, [height]);

  useEffect(() => () => {
    const current = runtime.current;
    runtime.current = null;

    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }

    disposeRuntime(current);
  }, []);

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    // Prevent duplicate renderers and animation loops for the same viewport.
    if (runtime.current?.alive) return;

    let renderer: any = null;

    try {
      setFailed(false);
      setFailureMessage('');

      const width = Math.max(1, gl.drawingBufferWidth);
      const bufferHeight = Math.max(1, gl.drawingBufferHeight);
      const canvas = createExpoCanvas(gl, width, bufferHeight);

      renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl,
        antialias: true,
        alpha: true,
      });

      renderer.setSize(width, bufferHeight, false);
      renderer.setPixelRatio(1);
      renderer.setClearColor(0x080e0b, 1);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080e0b);

      const camera = new THREE.PerspectiveCamera(
        34,
        width / bufferHeight,
        0.1,
        100
      );

      camera.position.set(
        0,
        0.18,
        5.35 / Math.max(0.8, Math.min(1.35, zoomRef.current))
      );
      camera.lookAt(0, 0.18, 0);

      scene.add(new THREE.HemisphereLight(0xe4fff0, 0x17251e, 1.65));

      const key = new THREE.DirectionalLight(0xffeadb, 2.0);
      key.position.set(3, 4, 5);
      scene.add(key);

      const rim = new THREE.DirectionalLight(0x70dca8, 1.25);
      rim.position.set(-3, 1, -4);
      scene.add(rim);

      const fill = new THREE.DirectionalLight(0x9fc4ff, 0.35);
      fill.position.set(-2, -2, 3);
      scene.add(fill);

      const subject = buildAvatar(stageRef.current, genderRef.current);
      scene.add(subject);

      const activeRuntime: Runtime = {
        renderer,
        scene,
        camera,
        subject,
        gl,
        width,
        height: bufferHeight,
        alive: true,
      };

      runtime.current = activeRuntime;

      const failRuntime = (error: any) => {
        if (!activeRuntime.alive) return;

        activeRuntime.alive = false;

        if (frame.current !== null) {
          cancelAnimationFrame(frame.current);
          frame.current = null;
        }

        console.error(
          'IRONX Gym Model animation:',
          error?.stack || error
        );

        setFailureMessage(
          String(error?.message || '3D preview is unavailable on this device.')
        );
        setFailed(true);
      };

      const draw = () => {
        const r = runtime.current;

        if (!activeRuntime.alive || r !== activeRuntime) return;

        try {
          const t = Date.now() / 1000;

          r.subject.rotation.x =
            rotation.current.x + Math.sin(t * 1.1) * 0.008;

          r.subject.rotation.y =
            rotation.current.y + Math.sin(t * 0.65) * 0.018;

          r.subject.position.y = Math.sin(t * 1.8) * 0.018;

          const arms = r.subject.userData.arms || [];
          const elbows = r.subject.userData.elbows || [];
          const trainingPhase = (Math.sin(t * 1.65) + 1) / 2;
          arms.forEach((arm: any, index: number) => {
            const side = Number(arm.userData.side || (index === 0 ? -1 : 1));
            if (actionRef.current === 'training') {
              arm.rotation.z = -side * 0.035;
              if (elbows[index]) elbows[index].rotation.z = -side * (0.08 + trainingPhase * 0.92);
            } else if (actionRef.current === 'celebrate') {
              arm.rotation.z = -side * 1.02;
              if (elbows[index]) elbows[index].rotation.z = -side * 0.12;
            } else if (actionRef.current === 'rest') {
              arm.rotation.z = side * 0.015;
              if (elbows[index]) elbows[index].rotation.z = -side * 0.04;
            } else {
              arm.rotation.z = side * Math.sin(t * 0.7 + index * Math.PI) * 0.008;
              if (elbows[index]) elbows[index].rotation.z = -side * 0.025;
            }
          });
          r.subject.userData.rig.rotation.x = actionRef.current === 'rest' ? 0.008 : 0;
          r.subject.userData.rig.scale.y = 1 + Math.sin(t * 1.1) * 0.0025;

          r.camera.position.z =
            5.35 / Math.max(0.8, Math.min(1.35, zoomRef.current));

          r.camera.lookAt(0, 0.18, 0);
          r.renderer.render(r.scene, r.camera);
          r.gl.endFrameEXP();

          if (activeRuntime.alive && runtime.current === activeRuntime) {
            frame.current = requestAnimationFrame(draw);
          }
        } catch (error) {
          failRuntime(error);
        }
      };

      draw();
    } catch (error: any) {
      console.error('IRONX Gym Model renderer:', error?.stack || error);

      try {
        renderer?.dispose?.();
      } catch {
        // Renderer creation may have failed before initialization completed.
      }

      setFailureMessage(
        String(error?.message || '3D preview is unavailable on this device.')
      );
      setFailed(true);
    }
  };

  return <View style={[styles.frame, { height }]} {...responder.panHandlers}>
    <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
    {failed ? <View style={styles.fallback}><Text style={styles.fallbackText}>{failureMessage || '3D preview unavailable'}</Text></View> : null}
  </View>;
}

const styles = StyleSheet.create({ frame: { width: '100%', overflow: 'hidden', borderRadius: 20, backgroundColor: '#080e0b' }, fallback: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(16,24,18,0.96)', alignItems: 'center', justifyContent: 'center', padding: 16 }, fallbackText: { color: '#b7c9bd', fontSize: 11, textAlign: 'center' } });

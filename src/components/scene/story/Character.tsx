"use client";

import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { AnimationMixer, Mesh, Quaternion, Vector3, type AnimationAction, type Group, type Object3D } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { blendPoses, BODY, type Blend, type Limb } from "@/lib/story/poses";
import type { Frame, Outfit, Pose } from "@/lib/story/timeline";
import { improveAppearance } from "./appearance";
import { Prop } from "./Prop";

/**
 * The rigged character from public/models/developer.glb (CC0, Quaternius).
 *
 * Standing, walking and waving play the model's own clips. The model has no
 * sitting, typing, brushing or lifting clips, so those are solved on its rig:
 * the hips go to the seat height and two-bone inverse kinematics puts the hands
 * and feet on the contact points in lib/story/poses.ts, blended with the clips
 * by the story's pose weights.
 */
const HIP = BODY.hip;
/** Distance covered by one full walk cycle (two steps). */
const STRIDE = 1.24;

/** Bone names as three.js sanitises them (dots are dropped). */
const SIDES = ["L", "R"] as const;
type Side = (typeof SIDES)[number];
const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;
const BONES = [
  "Root", "Abdomen", "Head",
  ...SIDES.flatMap((s) => [`UpperArm${s}`, `LowerArm${s}`, `Wrist${s}`, `UpperLeg${s}`, `LowerLeg${s}`, `Foot${s}`, `Middle4${s}`] as const),
  ...SIDES.flatMap((s) => FINGERS.flatMap((f) => [1, 2, 3].map((n) => `${f}${n as 1 | 2 | 3}${s}` as const))),
] as const;
type BoneName = (typeof BONES)[number];

/** Which way the middle joint of a limb bends, in the character's own space. */
const ELBOW: Record<Side, Vector3> = { L: new Vector3(1, -0.6, -0.6).normalize(), R: new Vector3(-1, -0.6, -0.6).normalize() };
const KNEE = new Vector3(0, 0.3, 1).normalize();

type Rig = {
  mixer: AnimationMixer;
  idle: AnimationAction;
  walk: AnimationAction;
  wave: AnimationAction;
  bones: Record<BoneName, Object3D>;
  /** Ankle position in each lower leg's own space: the feet are not children of the legs. */
  ankle: Record<"L" | "R", Vector3>;
  /** The mixer's last pose, put back before each update so our changes never pile up. */
  saved: Array<{ bone: Object3D; q: Quaternion; p: Vector3 }>;
  outfits: Array<{ object: Object3D; outfit: Outfit }>;
};

// The loaded model is cached, so the rig is read once, while it is still in its rest pose.
const rigs = new WeakMap<GLTF, Rig>();

function rigFor(gltf: GLTF): Rig {
  const known = rigs.get(gltf);
  if (known) return known;
  const { scene, animations } = gltf;
  improveAppearance(scene, scene.getObjectByName("Head")!);
  const bones = Object.fromEntries(BONES.map((name) => [name, scene.getObjectByName(name)!])) as Record<BoneName, Object3D>;
  const ankle = {
    L: bones.LowerLegL.worldToLocal(bones.FootL.getWorldPosition(new Vector3())),
    R: bones.LowerLegR.worldToLocal(bones.FootR.getWorldPosition(new Vector3())),
  };
  const outfits: Rig["outfits"] = [];
  scene.traverse((object) => {
    const match = /^Outfit_(Casual|Formal|Gym)_/.exec(object.name);
    if (match) outfits.push({ object, outfit: match[1]!.toLowerCase() as Outfit });
    if (object instanceof Mesh) { object.castShadow = true; object.frustumCulled = false; }
  });
  const mixer = new AnimationMixer(scene);
  const clip = (name: string) => {
    const action = mixer.clipAction(animations.find((a) => a.name === name)!)!;
    action.setEffectiveWeight(0).play();
    return action;
  };
  const walk = clip("Walk");
  walk.paused = true; // its time follows the distance walked, so feet do not slide
  const rig: Rig = { mixer, idle: clip("Idle_Neutral"), walk, wave: clip("Wave"), bones, ankle, saved: [], outfits };
  rigs.set(gltf, rig);
  return rig;
}

const v = {
  a: new Vector3(), b: new Vector3(), c: new Vector3(), target: new Vector3(), pole: new Vector3(), joint: new Vector3(),
  u: new Vector3(), bend: new Vector3(), from: new Vector3(), to: new Vector3(), want: new Vector3(), axis: new Vector3(), lateral: new Vector3(),
};
const q = { delta: new Quaternion(), world: new Quaternion(), parent: new Quaternion(), body: new Quaternion(), none: new Quaternion() };

/** Applies a world-space rotation to a bone and refreshes everything below it. */
function rotateWorld(bone: Object3D, delta: Quaternion) {
  bone.getWorldQuaternion(q.world);
  bone.parent!.getWorldQuaternion(q.parent);
  bone.quaternion.copy(q.parent.invert().multiply(q.world.premultiply(delta)));
  bone.updateMatrixWorld(true);
}

/** Turns `bone` by `amount` (0 to 1) so that the line from `from` to `to` points along `want`. */
function aim(bone: Object3D, from: Vector3, to: Vector3, want: Vector3, amount: number) {
  q.delta.setFromUnitVectors(to.sub(from).normalize(), want.normalize());
  q.delta.slerp(q.none.identity(), 1 - amount);
  rotateWorld(bone, q.delta);
}

/**
 * Two-bone inverse kinematics: bends `upper` and `lower` so that `end` (a point
 * in `lower`'s space) reaches `target`, with the middle joint pushed towards `pole`.
 */
function reach(upper: Object3D, lower: Object3D, end: Vector3, target: Vector3, pole: Vector3, amount: number) {
  upper.getWorldPosition(v.a);
  lower.getWorldPosition(v.b);
  lower.localToWorld(v.c.copy(end));
  const l1 = v.a.distanceTo(v.b), l2 = v.b.distanceTo(v.c);
  v.u.subVectors(target, v.a);
  const d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, v.u.length()));
  v.u.normalize();
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  v.bend.copy(pole).addScaledVector(v.u, -pole.dot(v.u)).normalize();
  v.joint.copy(v.a).addScaledVector(v.u, l1 * cos).addScaledVector(v.bend, l1 * Math.sqrt(Math.max(0, 1 - cos * cos)));
  aim(upper, v.from.copy(v.a), v.to.copy(v.b), v.want.subVectors(v.joint, v.a), amount);
  lower.getWorldPosition(v.from);
  lower.localToWorld(v.to.copy(end));
  aim(lower, v.from, v.to, v.want.copy(v.a).addScaledVector(v.u, d).sub(v.from), amount);
}

function Sparkles({ group }: { group: RefObject<Group | null> }) {
  return (
    <group ref={group} visible={false}>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i}>
          <octahedronGeometry args={[0.035]} />
          <meshBasicMaterial color={i % 2 ? "#fff2b8" : "#9fe8ff"} />
        </mesh>
      ))}
    </group>
  );
}

export function Character({ frameRef }: { frameRef: RefObject<Frame> }) {
  const gltf = useLoader(GLTFLoader, "/models/developer.glb");
  const root = useRef<Group>(null);
  const pivot = useRef<Group>(null);
  const held = useRef<Group>(null);
  const sparkles = useRef<Group>(null);
  const shown = useRef<Blend | null>(null);
  const shownSet = useRef("");
  const outfit = useRef<Outfit | null>(null);
  const changedAt = useRef(-10);
  const still = useRef(false);

  useEffect(() => { still.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches; }, []);

  useFrame(({ clock }, rawDelta) => {
    const frame = frameRef.current;
    const body = root.current, hips = pivot.current, items = held.current;
    if (!body || !hips || !items) return;
    const t = clock.elapsedTime, delta = Math.min(rawDelta, 0.1);
    const w = (pose: Pose) => frame.weights[pose] ?? 0;

    // Ease toward the frame's pose so switching never snaps; a change of set is a cut, so no easing there.
    const want = blendPoses(frame.weights, still.current ? 0 : t, frame.props.curtains);
    if (!shown.current || shownSet.current !== frame.set) shown.current = want;
    shownSet.current = frame.set;
    const pose = shown.current;
    const k = 1 - Math.exp(-14 * delta);
    for (const key of ["hip", "lie", "torso", "head", "palms", "grip"] as const) pose[key] += (want[key] - pose[key]) * k;
    for (const name of Object.keys(want.limbs) as Limb[]) {
      const now = pose.limbs[name], next = want.limbs[name];
      // A limb that is being released keeps its last target while it fades back to the clip.
      if (next.weight > 0) for (const i of [0, 1, 2] as const) now.at[i] += (next.at[i] - now.at[i]) * (now.weight < 0.01 ? 1 : k);
      now.weight += (next.weight - now.weight) * k;
    }
    // Nodding along to the music in the earphones.
    const nod = still.current ? 0 : Math.sin(t * 6.5) * 0.06 * (w("ride") + w("phone"));

    body.position.set(frame.x, frame.y, frame.z);
    body.rotation.set(0, frame.yaw, 0);
    hips.position.y = pose.hip;
    hips.rotation.x = (-Math.PI / 2) * pose.lie;

    // Clips.
    const rig = rigFor(gltf); // cached after the first frame
    const { mixer, idle, walk, wave, bones, ankle, saved } = rig;
    for (const s of saved) { s.bone.quaternion.copy(s.q); s.bone.position.copy(s.p); }
    walk.time = ((frame.walked / STRIDE) % 1) * walk.getClip().duration;
    walk.setEffectiveWeight(w("walk"));
    wave.setEffectiveWeight(w("wave"));
    idle.setEffectiveWeight(Math.max(0, 1 - w("walk") - w("wave")));
    mixer.update(delta);
    if (saved.length === 0) for (const bone of Object.values(bones)) saved.push({ bone, q: new Quaternion(), p: new Vector3() });
    for (const s of saved) { s.q.copy(s.bone.quaternion); s.p.copy(s.bone.position); }

    // Poses on top of the clips.
    body.updateMatrixWorld(true);
    hips.getWorldQuaternion(q.body);
    v.axis.set(1, 0, 0).applyQuaternion(q.body);
    rotateWorld(bones.Abdomen, q.delta.setFromAxisAngle(v.axis, pose.torso));
    rotateWorld(bones.Head, q.delta.setFromAxisAngle(v.axis, pose.head + nod));

    for (const side of SIDES) {
      const hand = pose.limbs[`hand${side}`];
      const wrist = bones[`Wrist${side}`], fore = bones[`LowerArm${side}`];
      if (hand.weight > 0.001) {
        body.localToWorld(v.target.set(...hand.at));
        v.pole.copy(ELBOW[side]).applyQuaternion(q.body);
        reach(bones[`UpperArm${side}`], fore, wrist.position, v.target, v.pole, hand.weight);
      }
      const outward = side === "L" ? 1 : -1;
      const flat = pose.palms * hand.weight;
      if (flat > 0.001) {
        // Fingers forward and slightly down, then roll until the knuckles are level.
        aim(wrist, wrist.getWorldPosition(v.from), bones[`Middle4${side}`].getWorldPosition(v.to), v.want.set(0, -0.22, 1).applyQuaternion(q.body), flat);
        wrist.getWorldPosition(v.from);
        v.axis.copy(bones[`Middle4${side}`].getWorldPosition(v.to)).sub(v.from).normalize();
        v.lateral.copy(bones[`Pinky1${side}`].getWorldPosition(v.a)).sub(bones[`Index1${side}`].getWorldPosition(v.b)).projectOnPlane(v.axis).normalize();
        v.want.set(outward, 0, 0).applyQuaternion(q.body).projectOnPlane(v.axis).normalize();
        const angle = Math.atan2(v.c.crossVectors(v.lateral, v.want).dot(v.axis), v.lateral.dot(v.want));
        rotateWorld(wrist, q.delta.setFromAxisAngle(v.axis, angle * flat));
      }
      const grip = pose.grip * hand.weight;
      if (grip > 0.001) {
        v.axis.copy(bones[`Pinky1${side}`].getWorldPosition(v.a)).sub(bones[`Index1${side}`].getWorldPosition(v.b)).normalize().multiplyScalar(outward);
        for (const finger of FINGERS) for (const n of [1, 2, 3] as const) rotateWorld(bones[`${finger}${n}${side}`], q.delta.setFromAxisAngle(v.axis, grip * 0.55));
      }

      const leg = pose.limbs[`foot${side}`];
      if (leg.weight > 0.001) {
        const shin = bones[`LowerLeg${side}`], foot = bones[`Foot${side}`];
        body.localToWorld(v.target.set(...leg.at));
        v.pole.copy(KNEE).applyQuaternion(q.body);
        reach(bones[`UpperLeg${side}`], shin, ankle[side], v.target, v.pole, leg.weight);
        // The feet hang off the root, not the shins, so they are moved to the ankles.
        foot.getWorldPosition(v.from).lerp(shin.localToWorld(v.to.copy(ankle[side])), leg.weight);
        foot.position.copy(bones.Root.worldToLocal(v.from));
      } else if (pose.hip < HIP - 0.01 || pose.lie > 0.01) {
        const shin = bones[`LowerLeg${side}`];
        bones[`Foot${side}`].position.copy(bones.Root.worldToLocal(shin.localToWorld(v.to.copy(ankle[side]))));
      }
    }
    body.updateMatrixWorld(true);

    // Change of clothes: swap the meshes and sparkle.
    if (frame.outfit !== outfit.current) {
      if (outfit.current !== null) changedAt.current = t;
      outfit.current = frame.outfit;
      for (const part of rig.outfits) part.object.visible = part.outfit === frame.outfit;
    }
    const since = t - changedAt.current;
    if (sparkles.current) {
      sparkles.current.visible = since < 0.8 && !still.current;
      sparkles.current.position.set(frame.x, 0, frame.z);
      sparkles.current.children.forEach((s, i) => {
        const angle = (i / 10) * Math.PI * 2 + since * 4;
        s.position.set(Math.cos(angle) * 0.45, 0.25 + (i / 10) * 1.3 + since * 0.5, Math.sin(angle) * 0.45);
        s.scale.setScalar(Math.max(0.001, Math.sin((since / 0.8) * Math.PI)));
      });
    }

    // Things that follow a hand, the head or the back.
    const travelling = frame.set === "metro" || frame.set === "bus";
    /** Puts a held item in a hand (between wrist and fingertips), or on a bone. */
    const place = (name: string, side: Side | Object3D, show: boolean, up = 0, ahead = 0, across = 0) => {
      const item = items.getObjectByName(name);
      if (!item) return;
      item.visible = show;
      if (!show) return;
      if (side === "L" || side === "R") bones[`Wrist${side}`].getWorldPosition(item.position).lerp(bones[`Middle4${side}`].getWorldPosition(v.to), 0.45);
      else side.getWorldPosition(item.position);
      item.position.x += Math.sin(frame.yaw) * ahead + Math.cos(frame.yaw) * across;
      item.position.z += Math.cos(frame.yaw) * ahead - Math.sin(frame.yaw) * across;
      item.position.y += up;
      item.rotation.set(0, frame.yaw, 0);
    };
    place("dumbbellL", "L", w("lift") > 0.5);
    place("dumbbellR", "R", w("lift") > 0.5);
    place("toothbrush", "R", w("brush") > 0.5, 0, 0.01, 0.07);
    place("mug", "R", w("sip") > 0.5, -0.04, 0.03);
    place("phone", "R", travelling, -0.03, 0.02, w("phone") * 0.05);
    place("headphones", bones.Head, travelling || frame.set === "gym", 0.085, 0.02);
    place("backpack", bones.Abdomen, frame.set === "metro", -0.02, -0.2);
  });

  return (
    <>
      <group ref={root}>
        <group ref={pivot} position={[0, HIP, 0]}>
          <primitive object={gltf.scene} position={[0, -HIP, 0]} />
        </group>
      </group>
      <group ref={held}>
        {(["L", "R"] as const).map((side) => (
          <group key={side} name={`dumbbell${side}`} visible={false}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.022, 0.022, 0.28, 10]} />
              <meshStandardMaterial color="#c9c5cf" />
            </mesh>
            {[-0.13, 0.13].map((x) => (
              <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.075, 0.075, 0.055, 14]} />
                <meshStandardMaterial color="#201d25" />
              </mesh>
            ))}
          </group>
        ))}
        <group name="toothbrush" visible={false}>
          <mesh><boxGeometry args={[0.16, 0.018, 0.018]} /><meshStandardMaterial color="#4cc3ff" /></mesh>
          <mesh position={[0.075, 0.018, 0]}><boxGeometry args={[0.03, 0.02, 0.022]} /><meshStandardMaterial color="#ffffff" /></mesh>
        </group>
        <group name="mug" visible={false}><Prop name="mug" size={{ height: 0.1 }} /></group>
        <group name="phone" visible={false}><Prop name="phone" size={{ height: 0.16 }} /></group>
        <group name="headphones" visible={false}><Prop name="headphones" size={{ width: 0.3 }} /></group>
        <group name="backpack" visible={false}><Prop name="backpack" size={{ height: 0.42 }} /></group>
      </group>
      <Sparkles group={sparkles} />
    </>
  );
}

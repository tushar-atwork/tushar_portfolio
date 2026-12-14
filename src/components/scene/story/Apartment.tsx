"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { Color, type Group, type Mesh, type MeshBasicMaterial, type PointLight } from "three";
import { storyStore } from "@/lib/story/store";
import type { Frame } from "@/lib/story/timeline";
import { Prop } from "./Prop";
import { WallClock } from "./WallClock";

/**
 * The home and, for office hours, the office. Both share the desk, whiteboard,
 * table and projects; the rooms around them are swapped by the frame's set.
 */
const WALL = "#b3adb8", FLOOR = "#7d6d66", SOFT = "#c9c5cf", DARK = "#34323d";
const SCREENS = ["#5ad1c8", "#f2b155", "#9a8cff", "#ff8a80", "#7fd179", "#64a8ff"];

type Vec = [number, number, number];
function Box({ size, at, color, shadow = true }: { size: Vec; at: Vec; color: string; shadow?: boolean }) {
  return (
    <mesh position={at} castShadow={shadow} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  );
}

/** A window on the back wall; its pane takes the colour of the sky. */
function SkyWindow({ x, pane }: { x: number; pane: (el: Mesh | null) => void }) {
  return (
    <group position={[x, 1.55, -3.93]}>
      <Box size={[1.45, 1.15, 0.05]} at={[0, 0, -0.02]} color={SOFT} shadow={false} />
      <mesh ref={pane} position={[0, 0, 0.02]}>
        <planeGeometry args={[1.3, 1]} />
        <meshBasicMaterial color="#1b2350" />
      </mesh>
      <Box size={[0.04, 1, 0.03]} at={[0, 0, 0.03]} color={SOFT} shadow={false} />
    </group>
  );
}

export function Apartment({ frameRef, projectCount }: { frameRef: RefObject<Frame>; projectCount: number }) {
  const root = useRef<Group>(null);
  const panes = useRef<Array<Mesh | null>>([]);
  const lamp = useRef<PointLight>(null);
  const screen = useRef<Mesh>(null);
  const phone = useRef<Mesh>(null);
  const frames = useRef<Array<Group | null>>([]);
  const colour = useRef({ sky: new Color(), other: new Color() });

  useFrame(({ clock }) => {
    const { props, light } = frameRef.current;
    const set = root.current;
    if (!set) return;
    const part = (name: string) => set.getObjectByName(name);
    const t = clock.elapsedTime;

    const office = frameRef.current.set === "office";
    const home = part("homeRooms"), work = part("officeRooms");
    if (home) home.visible = !office;
    if (work) work.visible = office;

    const { sky, other } = colour.current;
    sky.set(light.from.sky).lerp(other.set(light.to.sky), light.mix);
    for (const pane of panes.current) (pane?.material as MeshBasicMaterial | undefined)?.color.copy(sky);
    part("curtainL")?.position.setX(-3.4 - props.curtains * 0.55);
    part("curtainR")?.position.setX(-2.6 + props.curtains * 0.55);
    part("duvet")?.scale.set(1, 0.25 + 0.75 * props.duvet, 1);
    part("duvet")?.position.setX(-4.05 + (1 - props.duvet) * 0.45);
    part("lid")?.rotation.set(1.57 - props.lid * 1.9, 0, 0);
    part("board")?.scale.set(Math.max(0.001, props.board), 1, 1);
    if (lamp.current) lamp.current.intensity = props.lamp * 3.5;
    (phone.current?.material as MeshBasicMaterial | undefined)?.color.set(props.phone > 0.5 && Math.sin(t * 9) > 0 ? "#ffffff" : "#20202a");
    (screen.current?.material as MeshBasicMaterial | undefined)?.color.set(SCREENS[storyStore.project % SCREENS.length]!);

    const holo = part("holo");
    if (holo) {
      holo.visible = props.holo > 0.02;
      holo.scale.setScalar(Math.max(0.001, props.holo));
      holo.rotation.y = t * 0.3;
    }
    const gallery = part("gallery");
    if (gallery) {
      gallery.visible = props.gallery > 0.02;
      gallery.scale.setScalar(0.4 + 0.6 * props.gallery);
    }
    frames.current.forEach((f, i) => f?.scale.setScalar(i === storyStore.project ? 1.18 : 0.9));
  });

  return (
    <group ref={root}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1]} receiveShadow>
        <planeGeometry args={[12, 6]} />
        <meshStandardMaterial color={FLOOR} />
      </mesh>
      <Box size={[12.2, 2.6, 0.1]} at={[0, 1.3, -4.02]} color={WALL} shadow={false} />
      {/* Skirting board, and a rug under the desk. */}
      <Box size={[12, 0.09, 0.03]} at={[0, 0.045, -3.955]} color={SOFT} shadow={false} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0.7]} receiveShadow>
        <planeGeometry args={[2.6, 1.9]} />
        <meshStandardMaterial color="#4d4a6b" roughness={1} />
      </mesh>
      {/* One clock for home and office, clear of both rooms' windows. */}
      <WallClock frameRef={frameRef} position={[-4.75, 1.45, -3.97]} />
      <Box size={[0.1, 2.6, 6]} at={[-6.02, 1.3, -1]} color={WALL} shadow={false} />
      <Box size={[0.1, 1.2, 6]} at={[6.02, 0.6, -1]} color={WALL} shadow={false} />
      <Box size={[0.08, 1.15, 2.4]} at={[-2, 0.575, -2.8]} color={WALL} />
      <Box size={[0.08, 1.15, 2.4]} at={[1, 0.575, -2.8]} color={WALL} />

      <group name="homeRooms">
        {/* Bedroom. The bed lies along x with its head at the left wall. */}
        <Prop name="bed" size={[1.3, 0.8, 2.3]} at={[-4.6, 0, -2.75]} turn={-Math.PI / 2} />
        <group name="duvet" position={[-4.05, 0.66, -2.75]}>
          <Box size={[1.15, 0.24, 1.2]} at={[0, 0, 0]} color="#56698f" />
        </group>
        <Prop name="nightstand" size={[0.45, 0.5, 0.4]} at={[-5.45, 0, -1.8]} />
        <Prop name="clock" size={{ height: 0.17 }} at={[-5.55, 0.5, -1.85]} turn={0.7} />
        <mesh ref={phone} position={[-5.3, 0.52, -1.75]}>
          <boxGeometry args={[0.09, 0.025, 0.17]} />
          <meshBasicMaterial color="#20202a" />
        </mesh>
        <SkyWindow x={-3} pane={(el) => { panes.current[0] = el; }} />
        {(["curtainL", "curtainR"] as const).map((name) => (
          <group key={name} name={name} position={[-3, 1.55, -3.82]}>
            <Box size={[0.75, 1.35, 0.06]} at={[0, 0, 0]} color="#5d5578" />
          </group>
        ))}

        {/* Bathroom */}
        <Prop name="sink" size={[0.65, 0.95, 0.5]} at={[-0.7, 0, -3.68]} />
        <Prop name="mirror" size={[0.65, 0.9, 0.12]} at={[-0.7, 1.1, -3.9]} />
        <Prop name="towel" size={[0.6, 0.55, 0.16]} at={[-1.55, 0.75, -3.86]} />

        {/* Kitchen */}
        {[1.5, 1.98, 2.46, 2.94].map((x) => <Prop key={x} name="counter" size={[0.48, 0.9, 0.55]} at={[x, 0, -3.68]} />)}
        <Prop name="coffee" size={[0.38, 0.44, 0.34]} at={[2.0, 0.9, -3.7]} />
        <Prop name="mug" size={{ height: 0.11 }} at={[2.45, 0.9, -3.55]} />
        <Prop name="fridge" size={[0.8, 1.75, 0.62]} at={[3.65, 0, -3.65]} />
        <SkyWindow x={4.8} pane={(el) => { panes.current[1] = el; }} />
      </group>

      {/* The office: big windows, other desks, plants. */}
      <group name="officeRooms" visible={false}>
        <SkyWindow x={-3.6} pane={(el) => { panes.current[2] = el; }} />
        <SkyWindow x={-2} pane={(el) => { panes.current[3] = el; }} />
        <SkyWindow x={3.4} pane={(el) => { panes.current[4] = el; }} />
        {[-4.3, -0.5, 2.4].map((x) => (
          <group key={x}>
            <Prop name="desk" size={[1.4, 0.74, 0.65]} at={[x, 0, -3.45]} />
            <Prop name="monitor" size={[0.55, 0.42, 0.14]} at={[x, 0.74, -3.55]} />
            <Prop name="keyboard" size={{ width: 0.42 }} at={[x, 0.74, -3.3]} />
            <Prop name="officechair" size={[0.55, 0.95, 0.55]} at={[x + 0.15, 0, -2.85]} turn={Math.PI + 0.35} />
            <Box size={[1.5, 0.5, 0.05]} at={[x, 0.95, -3.82]} color="#5b7a8c" />
          </group>
        ))}
        <Prop name="plant" size={{ height: 0.9 }} at={[-5.4, 0, -3.3]} />
        <Prop name="plant" size={{ height: 0.7 }} at={[5.2, 0, -3.4]} />
      </group>

      {/* Lunch table */}
      <Prop name="table" size={[1.15, 0.75, 0.8]} at={[4.3, 0, -2.65]} />
      <mesh position={[4.3, 0.765, -2.42]}>
        <cylinderGeometry args={[0.17, 0.17, 0.02, 20]} />
        <meshStandardMaterial color="#eeecf2" />
      </mesh>
      <Prop name="chair" size={{ height: 0.95 }} at={[4.3, 0, -1.9]} turn={Math.PI} />

      {/* Desk */}
      <Prop name="desk" size={[1.8, 0.75, 0.8]} at={[0, 0, 0.25]} />
      <Prop name="officechair" size={[0.6, 1.0, 0.6]} at={[0, 0, 0.94]} turn={Math.PI} />
      <Prop name="books" size={{ height: 0.18 }} at={[0.65, 0.75, 0.12]} />
      <Box size={[0.5, 0.025, 0.3]} at={[0, 0.765, 0.47]} color={DARK} />
      <group name="lid" position={[0, 0.78, 0.32]}>
        <Box size={[0.5, 0.34, 0.02]} at={[0, 0.17, 0]} color={DARK} />
        <mesh name="deskScreen" ref={screen} position={[0, 0.17, 0.012]}>
          <planeGeometry args={[0.45, 0.29]} />
          <meshBasicMaterial color={SCREENS[0]} />
        </mesh>
      </group>
      <Box size={[0.05, 0.4, 0.05]} at={[-0.7, 0.95, 0.1]} color={DARK} />
      <Box size={[0.22, 0.12, 0.22]} at={[-0.66, 1.18, 0.14]} color="#f2d7a0" />
      <pointLight ref={lamp} position={[-0.62, 1.05, 0.25]} color="#ffc47a" distance={4} intensity={0} />

      {/* Whiteboard */}
      <group position={[-4.15, 0, -0.15]} rotation={[0, 0.45, 0]}>
        <Box size={[1.4, 0.95, 0.05]} at={[0, 1.35, 0]} color="#f4f3f7" />
        <Box size={[0.06, 0.9, 0.06]} at={[-0.62, 0.45, 0]} color={DARK} />
        <Box size={[0.06, 0.9, 0.06]} at={[0.62, 0.45, 0]} color={DARK} />
        <group name="board" position={[-0.55, 1.35, 0.03]}>
          {[0.22, 0.02, -0.2].map((y, i) => (<Box key={y} size={[0.9 - i * 0.2, 0.03, 0.01]} at={[0.45 - i * 0.1, y, 0]} color="#56618a" shadow={false} />))}
        </group>
      </group>

      {/* AI learning: a small floating node graph */}
      <group name="holo" position={[0, 1.65, 0.1]} visible={false}>
        {([[0, 0.28, 0], [-0.5, 0, 0.1], [0.5, 0.05, -0.1], [-0.2, -0.22, -0.3], [0.25, -0.2, 0.32]] as const).map((p, i) => (
          <mesh key={i} position={[...p]}>
            <icosahedronGeometry args={[0.09, 1]} />
            <meshBasicMaterial color="#7fe3ff" wireframe />
          </mesh>
        ))}
        <mesh>
          <torusGeometry args={[0.55, 0.006, 6, 48]} />
          <meshBasicMaterial color="#7fe3ff" />
        </mesh>
      </group>

      {/* Project gallery: one panel per published project; the details are in the HTML. */}
      <group name="gallery" position={[2.35, 1.45, -0.35]} visible={false}>
        {Array.from({ length: projectCount }, (_, i) => (
          <group key={i} ref={(el) => { frames.current[i] = el; }} position={[(i % 2) * 0.78 - 0.39, 0.55 - Math.floor(i / 2) * 0.55, 0]}>
            <Box size={[0.68, 0.45, 0.04]} at={[0, 0, 0]} color={DARK} shadow={false} />
            <mesh position={[0, 0, 0.025]}>
              <planeGeometry args={[0.6, 0.37]} />
              <meshBasicMaterial color={SCREENS[i % SCREENS.length]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

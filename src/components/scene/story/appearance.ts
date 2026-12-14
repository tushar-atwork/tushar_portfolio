/**
 * The look of public/models/developer.glb, adjusted once after loading so the
 * model file, its rig and its clips stay exactly as they are.
 */
import {
  Box3, BoxGeometry, Color, Mesh, MeshStandardMaterial, PlaneGeometry, Raycaster, Vector3,
  type Object3D, type SkinnedMesh,
} from "three";

/** Colour and roughness by the model's material names. */
const LOOK: Record<string, [color: string, roughness: number]> = {
  Skin: ["#e0ae90", 0.72],
  Skin_Darker: ["#cd9678", 0.72],
  Hair: ["#241915", 0.82],
  Eyebrows: ["#33241d", 0.9],
  Eye: ["#2a1b14", 0.35],
  // Casual: slate t-shirt and dark denim.
  Outfit_Casual_Body_LightBrown: ["#3f5f86", 0.88],
  Outfit_Casual_Legs_LightBlue: ["#2b3448", 0.92],
  Outfit_Casual_Feet_White: ["#eeeae4", 0.6],
  Outfit_Casual_Feet_Red_Dark: ["#4a3b34", 0.7],
  Outfit_Formal_Body_Suit: ["#232f4b", 0.78],
};

/** Welded connected parts of a mesh, as triangle index lists with their bounds in the rest pose. */
function parts(mesh: SkinnedMesh) {
  const index = mesh.geometry.index!;
  const count = mesh.geometry.attributes.position!.count;
  const points = Array.from({ length: count }, (_, i) => mesh.localToWorld(mesh.getVertexPosition(i, new Vector3())));
  const keys = points.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`);
  const parent = new Map(keys.map((k) => [k, k]));
  const find = (k: string): string => { while (parent.get(k) !== k) k = parent.get(k)!; return k; };
  for (let i = 0; i < index.count; i += 3) {
    const root = find(keys[index.getX(i)]!);
    for (const j of [1, 2]) parent.set(find(keys[index.getX(i + j)]!), root);
  }
  const found = new Map<string, { triangles: number[]; box: Box3 }>();
  for (let i = 0; i < index.count; i += 3) {
    const key = find(keys[index.getX(i)]!);
    const part = found.get(key) ?? { triangles: [], box: new Box3() };
    found.set(key, part);
    for (const j of [0, 1, 2]) {
      part.triangles.push(index.getX(i + j));
      part.box.expandByPoint(points[index.getX(i + j)]!);
    }
  }
  return [...found.values()];
}

/** A short cut: the ponytail (the parts hanging behind the head) is left out. */
function shortenHair(scene: Object3D) {
  scene.traverse((object) => {
    const mesh = object as SkinnedMesh;
    if (!mesh.isSkinnedMesh || (mesh.material as MeshStandardMaterial).name !== "Hair") return;
    const keep = parts(mesh).filter((p) => !(p.box.max.z < 0.03 && p.box.max.y < 1.69));
    mesh.geometry.setIndex(keep.flatMap((p) => p.triangles));
  });
}

/** Whites behind the pupils and a mouth, which the model does not have, carried by the head bone. */
function addFace(scene: Object3D, head: Object3D) {
  const face = scene.getObjectByName("Casual2_Head") as Mesh | undefined;
  if (!face) return;
  const ray = new Raycaster();
  const surface = (x: number, y: number) => {
    ray.set(new Vector3(x, y, 1), new Vector3(0, 0, -1));
    return ray.intersectObject(face, false)[0]?.point.z;
  };
  const add = (mesh: Mesh, x: number, y: number, lift: number) => {
    const z = surface(x, y);
    if (z === undefined) return;
    mesh.position.set(x, y, z + lift);
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    head.attach(mesh);
  };
  const white = new MeshStandardMaterial({ color: "#f3efea", roughness: 0.4 });
  for (const x of [-0.041, 0.048]) add(new Mesh(new PlaneGeometry(0.04, 0.019), white), x, 1.653, 0.0015);
  add(new Mesh(new BoxGeometry(0.046, 0.009, 0.006), new MeshStandardMaterial({ color: "#a5645a", roughness: 0.6 })), 0.003, 1.548, 0.001);
}

export function improveAppearance(scene: Object3D, head: Object3D) {
  // The hair and face are placed by where they are on the model, so measure it on its own, not where it stands.
  const parent = scene.parent;
  const at = scene.position.clone();
  parent?.remove(scene);
  scene.position.set(0, 0, 0);
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of [object.material].flat() as MeshStandardMaterial[]) {
      const look = LOOK[material.name];
      if (!look) continue;
      material.color = new Color(look[0]);
      material.roughness = look[1];
      material.metalness = 0;
    }
  });
  shortenHair(scene);
  addFace(scene, head);
  scene.position.copy(at);
  parent?.add(scene);
  scene.updateMatrixWorld(true);
}

"use client";
import { Canvas, useLoader, useThree } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import * as T from "three";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  Suspense,
  Component,
  type ReactNode,
} from "react";
import { muscle } from "./muscles";

export type AtlasProps = {
  name: string;
  secondary?: string[];
  part?: string;
  choose?: (name: string, part: string) => void;
  compact?: boolean;
};
type Controls = { view: string; reset: number; zoom: number; layer: string };
function Figure({
  name,
  secondary = [],
  part,
  choose,
  layer,
  ready,
  report,
}: AtlasProps & {
  layer: string;
  ready: () => void;
  report: (s: string) => void;
}) {
  const gltf = useLoader(GLTFLoader, "/api/v1/membership/anatomy.glb", (loader) =>
    loader.setMeshoptDecoder(MeshoptDecoder),
  );
  const invalidate = useThree((s) => s.invalidate);
  const { body, meshes, materials } = useMemo(() => {
    const body = gltf.scene.clone(true);
    const meshes: T.Mesh[] = [];
    const materials = [
      new T.MeshStandardMaterial({ color: 0xb6bec9, roughness: 0.72 }),
      new T.MeshStandardMaterial({ color: 0x6b7380, roughness: 0.75 }),
      new T.MeshStandardMaterial({
        color: 0xff6917,
        emissive: 0x8a2203,
        roughness: 0.51,
      }),
      new T.MeshStandardMaterial({ color: 0xbeff4f, emissive: 0x37500b }),
      new T.MeshStandardMaterial({ color: 0xffbf85 }),
      new T.MeshStandardMaterial({ color: 0x323844, roughness: 0.68 }),
    ];
    body.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const bone = o.userData.layer === "skeleton";
      Object.assign(
        o.userData,
        bone ? { group: "", part: "" } : muscle(o.userData.name || o.name),
        { bone },
      );
      meshes.push(o);
    });
    const bounds = new T.Box3().setFromObject(body),
      height = bounds.max.y - bounds.min.y;
    body.scale.multiplyScalar(1.8 / height);
    body.position
      .copy(bounds.getCenter(new T.Vector3()))
      .multiplyScalar(-1.8 / height);
    return { body, meshes, materials };
  }, [gltf]);
  const hovered = useRef<T.Mesh | null>(null);
  useEffect(() => {
    ready();
    return () => materials.forEach((m) => m.dispose());
  }, [materials, ready]);
  useEffect(() => {
    for (const mesh of meshes) {
      const d = mesh.userData;
      const main =
        d.group &&
        (name === "Full body" ||
          (d.group === name && (!part || d.part === part)));
      const supporting = secondary.includes(d.group) && !!d.group;
      const deep = d.layer === "deep muscles";
      mesh.visible =
        d.bone ||
        layer === "All" ||
        (main && name !== "Full body") ||
        supporting ||
        (layer === "Deep" ? deep : layer === "Surface" && !deep);
      const i = main
        ? 2
        : supporting
          ? 3
          : d.bone
            ? 0
            : layer === "Focus"
              ? 5
              : 1;
      mesh.material = materials[i];
      d.style = i;
    }
    invalidate();
  }, [meshes, name, part, layer, secondary, materials, invalidate]);
  function hover(mesh: T.Mesh | null) {
    if (hovered.current === mesh) return;
    if (hovered.current)
      hovered.current.material = materials[hovered.current.userData.style];
    hovered.current = mesh;
    if (mesh) mesh.material = materials[4];
    report(mesh?.userData.name || "");
    invalidate();
  }
  return (
    <primitive
      object={body}
      dispose={null}
      onPointerOut={() => hover(null)}
      onPointerMove={(
        e: import("@react-three/fiber").ThreeEvent<PointerEvent>,
      ) => {
        if (!e.object.visible || e.buttons) return;
        e.stopPropagation();
        hover(e.object.userData.group ? (e.object as T.Mesh) : null);
      }}
      onClick={(e: import("@react-three/fiber").ThreeEvent<MouseEvent>) => {
        if (!e.object.visible || e.delta > 5) return;
        e.stopPropagation();
        const { group, part } = e.object.userData;
        if (group && choose) {
          hover(null);
          choose(group, part);
        }
      }}
    />
  );
}
function Orbit({ view, zoom, reset }: Controls) {
  const { camera, gl, invalidate, size } = useThree();
  const controls = useRef<OrbitControls | null>(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    controls.current = c;
    c.enableDamping = false;
    c.minZoom = 0.65;
    c.maxZoom = 7;
    c.minPolarAngle = 0.25;
    c.maxPolarAngle = Math.PI - 0.25;
    const redraw = () => invalidate();
    c.addEventListener("change", redraw);
    return () => {
      c.dispose();
      c.removeEventListener("change", redraw);
    };
  }, [camera, gl, invalidate]);
  useEffect(() => {
    const a = view === "Back" ? Math.PI : view === "Side" ? Math.PI / 2 : 0;
    camera.position.set(4 * Math.sin(a), 0, 4 * Math.cos(a));
    controls.current?.target.set(0, 0, 0);
    controls.current?.update();
    invalidate();
  }, [view, reset, camera, invalidate]);
  useEffect(() => {
    if (camera instanceof T.OrthographicCamera) {
      camera.zoom = Math.min(size.height / 1.98, size.width / 0.97) * zoom;
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [camera, zoom, size, invalidate, reset]);
  return null;
}
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">3D unavailable. Choose a muscle from the list.</p>
    ) : (
      this.props.children
    );
  }
}
export default function BodyScene(props: AtlasProps) {
  const [view, turn] = useState(
      [
        "Back",
        "Glutes",
        "Hamstrings",
        "Triceps",
        "Calves",
        "Lats",
        "Traps",
        "Lower back",
      ].includes(props.name)
        ? "Back"
        : "Front",
    ),
    [zoom, scale] = useState(1),
    [reset, restart] = useState(0),
    [layer, mode] = useState("Surface"),
    [label, report] = useState(""),
    [loaded, ready] = useState(false);
  useEffect(() => {
    if (
      [
        "Back",
        "Glutes",
        "Hamstrings",
        "Triceps",
        "Calves",
        "Lats",
        "Traps",
        "Lower back",
      ].includes(props.name) ||
      props.part === "Rear deltoid"
    )
      turn("Back");
    else if (
      [
        "Chest",
        "Core",
        "Quadriceps",
        "Biceps",
        "Shins",
        "Hip flexors",
      ].includes(props.name) ||
      props.part === "Front deltoid"
    )
      turn("Front");
    else if (props.part === "Side deltoid") turn("Side");
  }, [props.name, props.part]);
  const done = useMemo(() => () => ready(true), []);
  const c = { view, zoom, reset, layer };
  return (
    <div className={"bodyScene" + (props.compact ? " compact" : "")}>
      <div className="viewTools">
        {["Front", "Side", "Back"].map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => {
              turn(v);
              restart((x) => x + 1);
            }}
          >
            {v}
          </button>
        ))}
        <select
          aria-label="Muscle layer"
          value={layer}
          onChange={(e) => mode(e.target.value)}
        >
          {["Surface", "Deep", "All", "Focus"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <div className="bodyStage" data-ready={loaded}>
        <Guard>
          <Canvas
            orthographic
            camera={{ position: [0, 0, 4], near: 0.01, far: 30 }}
            dpr={[1, 1.6]}
            frameloop="demand"
            gl={{ antialias: true }}
            fallback={<p>WebGL unavailable. Use the muscle list.</p>}
          >
            <hemisphereLight args={["#f4f8ff", "#8289a0", 1.35]} />
            <directionalLight position={[3, 4, 4]} intensity={2.05} />
            <directionalLight
              position={[-3, 2, -4]}
              color="#cddfff"
              intensity={2.45}
            />
            <Suspense fallback={null}>
              <Figure {...props} layer={layer} ready={done} report={report} />
            </Suspense>
            <Orbit {...c} />
          </Canvas>
        </Guard>
        {!loaded && <small className="loadBody">Loading model…</small>}
        <div className="magnify">
          {[1, -1, 0].map((x) => (
            <button
              key={x}
              type="button"
              aria-label={
                x === 1 ? "Zoom in" : x === -1 ? "Zoom out" : "Reset view"
              }
              onClick={() => {
                if (x)
                  scale((z) =>
                    Math.min(5, Math.max(0.7, z * (x > 0 ? 1.32 : 1 / 1.32))),
                  );
                else {
                  turn("Front");
                  scale(1);
                  restart((n) => n + 1);
                }
              }}
            >
              {x === 1 ? "+" : x === -1 ? "−" : "↺"}
            </button>
          ))}
        </div>
        <span className="meshLabel">{label || props.part || props.name}</span>
      </div>
      <small>
        Drag to rotate · Pinch or scroll to zoom · Two fingers to pan
      </small>
      <details className="modelCredits">
        <summary>Model credits · Educational use</summary>
        <p>
          <a href="https://github.com/Charleeh/ecorche">Écorché</a> · Adult male
          model · <a href="/anatomy/CC-BY-SA-4.0.txt">CC BY-SA 4.0</a>. Based on
          BodyParts3D, © The Database Center for Life Science, CC BY 4.0, and
          Z-Anatomy by Gauthier Kervyn, CC BY-SA 4.0.{" "}
          <a href="/anatomy/ATTRIBUTION.md">Full credits</a>. For education
          only. No medical diagnosis.
        </p>
      </details>
    </div>
  );
}

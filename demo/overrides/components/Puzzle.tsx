import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { useEffect, useRef, useState } from "react";
import {
  X,
  Undo2,
  RotateCcw,
  Shuffle,
  Play,
  Download,
  Timer,
} from "lucide-react";
import { useApp } from "../lib/App";
import { link, isActive } from "../lib/api";
import "./cube.css";

type Move = { axis: number; level: number; dir: number };
const axes = [
  new T.Vector3(1, 0, 0),
  new T.Vector3(0, 1, 0),
  new T.Vector3(0, 0, 1),
];
const moves: Record<string, Move> = {
  R: { axis: 0, level: 1, dir: -1 },
  L: { axis: 0, level: -1, dir: 1 },
  U: { axis: 1, level: 1, dir: -1 },
  D: { axis: 1, level: -1, dir: 1 },
  F: { axis: 2, level: 1, dir: -1 },
  B: { axis: 2, level: -1, dir: 1 },
};
const inverse = (m: Move) => ({ ...m, dir: -m.dir });
const colors = [
  "#ff765a",
  "#ffb630",
  "#fbf9ff",
  "#ffe15b",
  "#8873ff",
  "#24d3aa",
];
function createCube(
  node: HTMLDivElement,
  update: (n: number, t: number, status: string) => void,
) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.1, 100),
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  node.appendChild(renderer.domElement);
  const cube = new T.Group();
  scene.add(cube, new T.HemisphereLight(0xffffff, 0xd7d4ff, 1.8));
  const key = new T.DirectionalLight(0xfffaff, 2.0);
  key.position.set(5, 9, 6);
  scene.add(key);
  const rim = new T.DirectionalLight(0xb8c5ff, 1.6);
  rim.position.set(-4, 2, -4);
  scene.add(rim);
  const body = new RoundedBoxGeometry(0.978, 0.978, 0.978, 3, 0.105),
    tile = new RoundedBoxGeometry(0.83, 0.83, 0.062, 2, 0.03);
  const base = new T.MeshStandardMaterial({ color: 0x1d1b32, roughness: 0.5 });
  const paints = colors.map(
    (color) =>
      new T.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.04 }),
  );
  const pieces: T.Group[] = [],
    stickers: T.Mesh[] = [];
  for (let x = -1; x < 2; x++)
    for (let y = -1; y < 2; y++)
      for (let z = -1; z < 2; z++) {
        const p = new T.Group();
        p.position.set(x, y, z);
        p.userData.pos = p.position.clone();
        p.add(new T.Mesh(body, base));
        axes.forEach((axis, i) => {
          const sign = p.position.getComponent(i);
          if (!sign) return;
          const normal = axis.clone().multiplyScalar(sign),
            color = i * 2 + (sign < 0 ? 1 : 0);
          const sticker = new T.Mesh(tile, paints[color]);
          sticker.quaternion.setFromUnitVectors(axes[2], normal);
          sticker.position.copy(normal).multiplyScalar(0.49);
          sticker.userData.color = color;
          p.add(sticker);
          stickers.push(sticker);
        });
        cube.add(p);
        pieces.push(p);
      }
  let yaw = 0.63,
    pitch = 0.49;
  function view() {
    camera.position
      .set(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      )
      .multiplyScalar(9.1);
    camera.lookAt(0, 0, 0);
  }
  view();
  const resize = new ResizeObserver(() => {
    const w = node.clientWidth,
      h = node.clientHeight;
    if (w && h) {
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  });
  resize.observe(node);
  let frame = 0,
    history: Move[] = [],
    queue: Move[] = [],
    turn: { group: T.Group; m: Move; t: number } | null = null,
    started = 0,
    elapsed = 0,
    count = 0,
    status = "Ready",
    scrambled = false,
    helped = false;
  function solved() {
    const faces = new Map<string, number>();
    for (const sticker of stickers) {
      const key = sticker.position
        .clone()
        .applyQuaternion(sticker.parent!.quaternion)
        .normalize()
        .round()
        .toArray()
        .join();
      if (faces.has(key) && faces.get(key) !== sticker.userData.color)
        return false;
      faces.set(key, sticker.userData.color);
    }
    return faces.size === 6;
  }
  function reset() {
    turn = null;
    cube.clear();
    queue = [];
    history = [];
    started = 0;
    elapsed = 0;
    count = 0;
    status = "Ready";
    scrambled = false;
    helped = false;
    for (const p of pieces) {
      p.position.copy(p.userData.pos);
      p.quaternion.identity();
      cube.add(p);
    }
    yaw = 0.63;
    pitch = 0.49;
    view();
  }
  function move(m: Move) {
    if (turn || queue.length) return;
    if (!started) started = performance.now();
    status = "Playing";
    history.push(m);
    count++;
    queue.push(m);
  }
  function finish() {
    if (status === "Shuffling") {
      status = "Scrambled";
      scrambled = true;
      return;
    }
    if (solved()) {
      if (started) elapsed = performance.now() - started;
      started = 0;
      if (status !== "Solving" && scrambled && !helped && elapsed > 0) {
        const best = Number(localStorage.getItem("cubeBest")) || Infinity;
        localStorage.setItem("cubeBest", String(Math.min(best, elapsed)));
      }
      status = status === "Solving" ? "Auto-solved" : "Solved!";
      scrambled = false;
    }
  }
  let last = 0;
  function tick(now: number) {
    if (!turn && queue.length) {
      const m = queue.shift()!,
        group = new T.Group();
      cube.add(group);
      for (const p of pieces)
        if (p.position.getComponent(m.axis) === m.level) group.attach(p);
      turn = { group, m, t: now };
    }
    if (turn) {
      const { group, m, t } = turn;
      const f = Math.min(1, (now - t) / (queue.length > 0 ? 95 : 230));
      group.setRotationFromAxisAngle(
        axes[m.axis],
        ((m.dir * Math.PI) / 2) * (0.5 - 0.5 * Math.cos(f * Math.PI)),
      );
      if (f >= 1) {
        for (const p of [...group.children]) {
          cube.attach(p);
          p.position.round();
          const basis = new T.Matrix4().makeRotationFromQuaternion(
            p.quaternion,
          );
          basis.elements.forEach((v, i) => {
            basis.elements[i] = Math.round(v);
          });
          p.quaternion.setFromRotationMatrix(basis).normalize();
        }
        cube.remove(group);
        turn = null;
        if (!queue.length) finish();
      }
    }
    if (now - last > 85) {
      last = now;
      update(count, started ? now - started : elapsed, status);
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  const ray = new T.Raycaster();
  let drag: {
    x: number;
    y: number;
    yaw: number;
    pitch: number;
    hit?: T.Mesh;
  } | null = null;
  node.onpointerdown = (e) => {
    node.setPointerCapture(e.pointerId);
    const rect = node.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    );
    const hit = ray.intersectObjects(stickers, false)[0]?.object as
      T.Mesh | undefined;
    drag = { x: e.clientX, y: e.clientY, yaw, pitch, hit };
  };
  node.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.hit) {
      yaw = drag.yaw - dx * 0.013;
      pitch = T.MathUtils.clamp(drag.pitch + dy * 0.013, -1.52, 1.52);
      view();
      return;
    }
    if (Math.hypot(dx, dy) < 16) return;
    const piece = drag.hit.parent!;
    const n = drag.hit.position
      .clone()
      .normalize()
      .applyQuaternion(piece.quaternion)
      .round();
    const point = piece.position.clone().addScaledVector(n, 0.5);
    let best = 0,
      direction = new T.Vector3();
    for (const v of axes) {
      if (v.dot(n) !== 0) continue;
      const delta = point
        .clone()
        .add(v)
        .project(camera)
        .sub(point.clone().project(camera));
      const score =
        (dx * delta.x - dy * delta.y) / Math.hypot(delta.x, delta.y);
      if (Math.abs(score) > best) {
        best = Math.abs(score);
        direction = v.clone().multiplyScalar(Math.sign(score));
      }
    }
    const spin = n.cross(direction),
      axis = spin.toArray().findIndex((v) => Math.abs(v) > 0.5);
    if (axis >= 0)
      move({
        axis,
        dir: spin.getComponent(axis),
        level: piece.position.getComponent(axis),
      });
    drag = null;
  };
  node.onpointerup = node.onpointercancel = () => {
    drag = null;
  };
  return {
    action(name: string) {
      if (name === "Reset") {
        reset();
        return;
      }
      if (turn || queue.length) return;
      if (name === "Scramble") {
        reset();
        status = "Shuffling";
        for (let i = 0; i < 20; i++) {
          const m = Object.values(moves)[Math.floor(Math.random() * 6)];
          queue.push(Math.random() < 0.5 ? m : inverse(m));
        }
        history = [...queue];
      } else if (name === "Undo" && count && history.length) {
        queue.push(inverse(history.pop()!));
        count--;
        helped = true;
      } else if (name === "Solve" && history.length) {
        queue = history.reverse().map(inverse);
        history = [];
        status = "Solving";
        helped = true;
        started = 0;
      } else if (moves[name[0]])
        move(name.length === 1 ? moves[name] : inverse(moves[name[0]]));
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      node.onpointerdown =
        node.onpointerup =
        node.onpointermove =
        node.onpointercancel =
          null;
      renderer.dispose();
      node.replaceChildren();
      body.dispose();
      tile.dispose();
      base.dispose();
      paints.forEach((p) => p.dispose());
    },
  };
}
const time = (n: number) =>
  Math.floor(n / 60000) + ":" + ((n / 1000) % 60).toFixed(1).padStart(4, "0");
export default function Puzzle() {
  const a = useApp(),
    host = useRef<HTMLDivElement>(null),
    game = useRef<ReturnType<typeof createCube> | null>(null);
  const [stats, set] = useState({ n: 0, t: 0, status: "Ready" }),
    [error, fallback] = useState(false),
    [hide, dismiss] = useState(false);
  useEffect(() => {
    try {
      game.current = createCube(host.current!, (n, t, status) =>
        set({ n, t, status }),
      );
    } catch {
      fallback(true);
    }
    return () => game.current?.dispose();
  }, []);
  const best = Number(localStorage.getItem("cubeBest"));
  const pending = a.jobs.filter(isActive).length;
  const ready = a.jobs[0]?.result.outputs?.[0];
  const action = (n: string) => game.current?.action(n);
  return (
    <div className="modal cube stack">
      <div className="between">
        <h2>Fold cube</h2>
        <button
          className="icon"
          aria-label="Close game"
          onClick={() => a.setModal("")}
        >
          <X />
        </button>
      </div>
      <div className="between small">
        <span>
          {stats.n} {stats.n === 1 ? "move" : "moves"}
        </span>
        <span className="row">
          <Timer size={15} />
          {time(stats.t)}
        </span>
        <span>Best {best ? time(best) : "—"}</span>
      </div>
      <div className="cubeStage" ref={host} />
      {error ? (
        <p>
          WebGL 2 is unavailable in this browser. Enable hardware acceleration
          to play.
        </p>
      ) : (
        <>
          <div className="between small">
            <b>{stats.status}</b>Swipe a tile to turn. Drag outside to orbit.
          </div>
          <div className="turns">
            {Object.keys(moves)
              .flatMap((k) => [k, k + "′"])
              .map((k) => (
                <button key={k} onClick={() => action(k)}>
                  {k}
                </button>
              ))}
          </div>
          <div className="cubeButtons">
            {[
              ["Scramble", Shuffle],
              ["Undo", Undo2],
              ["Solve", Play],
              ["Reset", RotateCcw],
            ].map(([name, Icon]: any) => (
              <button key={name} onClick={() => action(name)}>
                <Icon size={14} />
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {pending ? (
        <div className="small local">
          {pending} task(s) running ·{" "}
          {a.jobs.find(isActive)?.steps.at(-1) || "Queued"}
        </div>
      ) : ready && !hide ? (
        <div className="gameReady stack">
          <strong>Your file is ready.</strong>
          <div className="between">
            <a className="primary" download={ready.name} href={link(ready.id)}>
              <Download size={16} />
              Download file
            </a>
            <button onClick={() => dismiss(true)}>Continue playing</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

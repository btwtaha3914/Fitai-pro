"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import * as T from "three";
const skin = "#bf7950",
  suit = "#303946",
  accent = "#ff681a",
  shoe = "#ced7df",
  steel = "#8795a9";
type V = [number, number, number];
function Form({ p, r, color }: { p: V; r: V; color: string }) {
  return (
    <mesh position={p} scale={r}>
      <sphereGeometry args={[1, 32, 20]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}
function Bar({
  p,
  h,
  r,
  c,
  round = false,
}: {
  p: V;
  h: number;
  r: number;
  c: string;
  round?: boolean;
}) {
  return (
    <mesh position={p}>
      {round ? (
        <capsuleGeometry args={[r, h, 8, 20]} />
      ) : (
        <cylinderGeometry args={[r, r, h, 30]} />
      )}
      <meshStandardMaterial color={c} />
    </mesh>
  );
}
function Athlete({
  id,
  speed,
  run,
  angle,
}: {
  id: number;
  speed: number;
  run: boolean;
  angle: number;
}) {
  const root = useRef<T.Group>(null!),
    body = useRef<T.Group>(null!),
    time = useRef(0);
  const wave = (t: number) => (1 - Math.cos(t * 2 * Math.PI)) / 2;
  useFrame((_, dt) => {
    if (run)
      time.current = (time.current + (Math.min(0.05, dt) * speed) / 4) % 2;
    const t = time.current,
      amount = wave(t);
    root.current.rotation.y = angle;
    body.current.position.y = id === 8 ? 0.075 * amount : 0;
    for (const side of [-1, 1]) {
      const arm = body.current.getObjectByName("arm" + side)!,
        elbow = body.current.getObjectByName("bend" + side)!;
      arm.rotation.z = side * (id === 21 ? 0.16 + 1.38 * amount : 0.1);
      elbow.rotation.x =
        id === 4
          ? -0.14 -
            2.08 * wave(Math.max(0, Math.min(1, t - (side > 0 ? 0 : 1))))
          : -0.18;
      root.current.getObjectByName("foot" + side)!.rotation.x =
        id === 8 ? 0.39 * amount : 0;
    }
  });
  return (
    <group ref={root} position={[0, -0.93, 0]}>
      <group ref={body}>
        <Form p={[0, 0.95, 0]} r={[0.19, 0.135, 0.13]} color={suit} />
        <mesh position={[0, 1.19, 0]} scale={[1, 1, 0.65]}>
          <cylinderGeometry args={[0.224, 0.152, 0.43, 36]} />
          <meshStandardMaterial color={suit} />
        </mesh>
        <Form p={[0, 1.392, 0]} r={[0.24, 0.098, 0.139]} color={suit} />
        <Bar p={[0, 1.486, 0]} h={0.145} r={0.065} c={skin} />
        <Form p={[0, 1.65, 0.018]} r={[0.104, 0.143, 0.111]} color={skin} />
        <Form p={[0, 1.715, -0.006]} r={[0.111, 0.093, 0.12]} color="#29232a" />
        <Form p={[0, 1.63, 0.125]} r={[0.015, 0.022, 0.019]} color={skin} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Form
              p={[s * 0.042, 1.659, 0.121]}
              r={[0.009, 0.005, 0.006]}
              color="#242127"
            />
            <Form
              p={[s * 0.102, 1.63, 0]}
              r={[0.017, 0.032, 0.022]}
              color={skin}
            />
            <group position={[s * 0.218, 1.385, 0]} name={"arm" + s}>
              <Bar p={[0, -0.156, 0]} h={0.298} r={0.06} c={skin} round />
              <Form
                p={[0, -0.012, 0]}
                r={[0.087, 0.104, 0.092]}
                color={id === 21 ? accent : suit}
              />
              <Form
                p={[0, -0.164, 0.035]}
                r={[0.057, 0.102, 0.041]}
                color={id === 4 ? accent : skin}
              />
              <group name={"bend" + s} position={[0, -0.31, 0]}>
                <mesh position={[0, -0.141, 0]}>
                  <cylinderGeometry args={[0.052, 0.031, 0.28, 24]} />
                  <meshStandardMaterial color={skin} />
                </mesh>
                <Form
                  p={[0, -0.31, 0]}
                  r={[0.043, 0.062, 0.047]}
                  color={skin}
                />
                {id !== 8 && (
                  <group
                    position={[0, -0.317, 0]}
                    rotation={
                      id === 4 ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]
                    }
                  >
                    <Bar p={[0, 0, 0]} r={0.015} h={0.23} c={steel} />
                    {[-1, 1].map((k) => (
                      <Bar
                        key={k}
                        p={[0, k * 0.094, 0]}
                        h={0.063}
                        r={0.077}
                        c="#181b24"
                      />
                    ))}
                  </group>
                )}
              </group>
            </group>
            <group position={[s * 0.108, 0, 0]}>
              <Bar p={[0, 0.724, 0]} h={0.356} r={0.086} c={suit} round />
              <Bar p={[0, 0.3, 0]} h={0.39} r={0.053} c={suit} round />
              <Form
                p={[0, 0.37, -0.035]}
                r={[0.064, 0.129, 0.056]}
                color={id === 8 ? accent : suit}
              />
            </group>
          </group>
        ))}
      </group>
      {[-1, 1].map((s) => (
        <group key={s} name={"foot" + s} position={[s * 0.108, 0, 0.18]}>
          <Form p={[0, 0.066, -0.113]} r={[0.068, 0.063, 0.147]} color={shoe} />
          <Form
            p={[0, 0.028, -0.113]}
            r={[0.072, 0.026, 0.152]}
            color={steel}
          />
        </group>
      ))}
    </group>
  );
}
export default function CoachRig({ id, speed }: { id: number; speed: number }) {
  const [view, turn] = useState(id === 8 ? 2 : 0),
    [run, play] = useState(false);
  return (
    <div>
      <div className="viewTools">
        {["Front", "Side", "Rear"].map((v, i) => (
          <button key={v} aria-pressed={i === view} onClick={() => turn(i)}>
            {v}
          </button>
        ))}
        <button onClick={() => play(!run)}>
          {run ? "Pause demo" : "Play demo"}
        </button>
      </div>
      <div className="rigStage">
        <Canvas camera={{ position: [0, 0.03, 3.9], fov: 31 }} dpr={[1, 1.5]}>
          <hemisphereLight args={["white", "#717d94", 1.6]} />
          <directionalLight position={[3, 5, 4]} intensity={2.2} />
          <directionalLight position={[-3, 2, -2]} intensity={2.1} />
          <Athlete
            id={id}
            angle={(view * Math.PI) / 2}
            run={run}
            speed={speed}
          />
          <mesh position={[0, -0.94, 0]}>
            <cylinderGeometry args={[0.55, 0.56, 0.018, 60]} />
            <meshStandardMaterial color="#3d4656" />
          </mesh>
        </Canvas>
      </div>
      <div className="narration">
        <strong>Voice instructions</strong>
        <audio
          aria-label="Instructor cues"
          controls
          preload="none"
          src={"/coach-" + id + ".wav"}
          onPlay={() => play(true)}
        />
        <details>
          <summary>Transcript</summary>
          <p>
            {id === 4
              ? "For the curl, keep your elbows near your sides. Bring the weights up smoothly, then lower them with control."
              : id === 21
                ? "For the lateral raise, keep a soft bend in your elbows. Lift to shoulder height and lower without swinging."
                : "For the calf raise, stand tall. Lift your heels, pause at the top, and slowly bring them back down."}
          </p>
        </details>
      </div>
      <small>
        Orange shows the target region. This is a simplified movement
        illustration.
      </small>
    </div>
  );
}

import { chromium } from "playwright";
import fs from "node:fs";
import { Muxer, ArrayBufferTarget } from "webm-muxer";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage();
  await p.route("http://localhost/**", (r) => {
    const name = new URL(r.request().url()).pathname.slice(1);
    if (!name)
      return r.fulfill({ contentType: "text/html", body: "<canvas></canvas>" });
    if (!["three.module.js", "three.core.js"].includes(name)) return r.abort();
    return r.fulfill({
      path: "node_modules/three/build/" + name,
      contentType: "text/javascript",
    });
  });
  await p.goto("http://localhost/");
  const width = 768,
    height = 480,
    fps = 24;
  const mux = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "V_VP8", width, height, frameRate: fps },
  });
  await p.exposeFunction("sendFrame", (base64, type, time) =>
    mux.addVideoChunkRaw(Buffer.from(base64, "base64"), type, time),
  );
  await p.exposeFunction("preview", (s, i) =>
    fs.writeFileSync(
      ".review/chair" + i + ".jpg",
      Buffer.from(s.split(",")[1], "base64"),
    ),
  );
  await p.evaluate(
    async ({ width: w, height: h, fps, sample }) => {
      const T = await import("/three.module.js"),
        scene = new T.Scene(),
        camera = new T.OrthographicCamera(-2.55, 2.55, 1.59, -1.59, 0.01, 60);
      const renderer = new T.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
      });
      renderer.setSize(w, h);
      renderer.setClearColor(0x13171f);
      const vec = (a) => new T.Vector3(...a);
      const group = (parent, pos) => {
        let g = new T.Group();
        g.position.set(...pos);
        parent.add(g);
        return g;
      };
      const orange = 0xff6b26,
        dark = 0x252d40,
        skin = 0xc8835a,
        white = 0xd7e2e8,
        metal = 0x556375;
      function shape(parent, geo, col, pos, scale = [1, 1, 1]) {
        const m = new T.Mesh(
          geo,
          new T.MeshStandardMaterial({ color: col, roughness: 0.75 }),
        );
        m.position.set(...pos);
        m.scale.set(...scale);
        parent.add(m);
        return m;
      }
      const ball = (p, c, a, s) =>
        shape(p, new T.SphereGeometry(1, 24, 16), c, a, s);
      const box = (p, c, a, s) => shape(p, new T.BoxGeometry(1, 1, 1), c, a, s);
      function limb(p, c, a, b, r, end = r) {
        const d = vec(b).sub(vec(a)),
          m = shape(
            p,
            new T.CylinderGeometry(end, r, d.length(), 24),
            c,
            vec(a).lerp(vec(b), 0.5).toArray(),
          );
        m.quaternion.setFromUnitVectors(vec([0, 1, 0]), d.normalize());
        return m;
      }
      scene.add(new T.HemisphereLight(0xffffff, 0x8b92ad, 1.45));
      for (const [color, pos, intensity] of [
        [0xffede3, [3, 5, 4], 2],
        [0x9bcaff, [-3, 2, -3], 2.5],
      ]) {
        const light = new T.DirectionalLight(color, intensity);
        light.position.set(...pos);
        scene.add(light);
      }
      const root = group(scene, [0, 0, 0]),
        spine = group(root, [0, 1.08, 0.05]),
        body = group(spine, [0, 0, 0]);
      const floor = shape(
        root,
        new T.CylinderGeometry(1.84, 1.87, 0.06, 64),
        0x313b49,
        [0, -0.04, 0.34],
      );
      const ring = shape(
        root,
        new T.TorusGeometry(1.8, 0.008, 6, 72),
        orange,
        [0, 0, 0.34],
      );
      ring.rotation.x = Math.PI / 2;
      ball(root, 0x19212e, [0, 0.001, 0.18], [0.85, 0.004, 0.71]);
      box(root, metal, [0, 0.86, 0], [1.03, 0.1, 0.84]);
      box(root, metal, [0, 1.48, -0.42], [1, 0.32, 0.07]);
      ball(root, dark, [0, 1.06, 0.02], [0.36, 0.21, 0.26]);
      limb(body, orange, [0, 0, 0], [0, 0.76, 0], 0.257, 0.349).scale.z = 0.68;
      ball(body, orange, [0, 0.77, 0], [0.405, 0.232, 0.247]);
      limb(body, skin, [0, 0.93, 0], [0, 1.16, 0], 0.107);
      const head = group(body, [0, 1.12, 0.035]);
      head.rotation.x = 0.2;
      ball(head, skin, [0, 0.116, 0], [0.185, 0.259, 0.205]);
      ball(head, 0x211d22, [0, 0.241, -0.036], [0.197, 0.17, 0.205]);
      ball(head, skin, [0, 0.091, 0.194], [0.032, 0.037, 0.038]);
      for (const s of [-1, 1]) {
        ball(head, skin, [s * 0.176, 0.092, 0], [0.03, 0.048, 0.032]);
        ball(head, 0x2e2021, [s * 0.068, 0.127, 0.186], [0.016, 0.009, 0.009]);
        for (const z of [-0.35, 0.35])
          limb(
            root,
            metal,
            [s * 0.462, 0, z],
            [s * 0.44, z < 0 ? 1.56 : 0.85, z],
            0.033,
          );
        const hip = [s * 0.21, 1.065, 0],
          knee = [s * 0.41, 1.04, 0.88],
          ankle = [s * 0.41, 0.17, 0.92];
        limb(root, dark, hip, knee, 0.177, 0.126);
        ball(root, dark, knee, [0.127, 0.127, 0.129]);
        limb(root, dark, knee, ankle, 0.114, 0.069);
        limb(root, white, [s * 0.41, 0.29, 0.92], ankle, 0.078);
        ball(root, 0x151d29, [s * 0.41, 0.008, 1.02], [0.166, 0.008, 0.32]);
        ball(root, white, [s * 0.41, 0.105, 1.03], [0.119, 0.105, 0.24]);
        ball(root, orange, [s * 0.41, 0.042, 1.03], [0.126, 0.037, 0.252]);
        const shoulder = [s * 0.365, 0.798, 0],
          elbow = [s * 0.762, 1.155, 0.124],
          hand = [s * 0.137, 1.228, -0.177];
        limb(body, skin, shoulder, elbow, 0.118, 0.078);
        ball(body, orange, shoulder, [0.138, 0.136, 0.14]);
        limb(
          body,
          orange,
          shoulder,
          vec(shoulder).lerp(vec(elbow), 0.36).toArray(),
          0.133,
          0.121,
        );
        ball(body, skin, elbow, [0.081, 0.081, 0.081]);
        limb(body, skin, elbow, hand, 0.08, 0.048);
        ball(body, skin, hand, [0.116, 0.074, 0.052]);
      }
      const canvas = document.querySelector("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d"),
        jobs = [];
      const encoder = new VideoEncoder({
        output: (chunk) => {
          let a = new Uint8Array(chunk.byteLength);
          chunk.copyTo(a);
          let bytes = "";
          for (let i = 0; i < a.length; i += 8192)
            bytes += String.fromCharCode(...a.subarray(i, i + 8192));
          jobs.push(window.sendFrame(btoa(bytes), chunk.type, chunk.timestamp));
        },
        error: (e) => {
          throw e;
        },
      });
      encoder.configure({
        codec: "vp8",
        width: w,
        height: h,
        bitrate: 1900000,
        framerate: fps,
      });
      const ease = (t) =>
        0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));
      for (let i = 0; i < fps * 18; i++) {
        if (sample && ![0, 44, 145, 368].includes(i)) continue;
        const t = i / fps,
          u = t % 9,
          s = t < 9 ? 1 : -1;
        const turn =
          u < 5.2
            ? Math.pow(Math.sin(Math.PI * Math.max(0, (u - 0.4) / 1.6)), 2)
            : ease((u - 5.2) / 1.4) - ease((u - 7.1) / 1.55);
        const bend = ease((u - 5.2) / 1.45) - ease((u - 7.1) / 1.5);
        body.rotation.y = -s * (0.81 * turn + 0.44 * bend);
        spine.rotation.x = 0.04 + 1.22 * bend;
        camera.position.set(
          3.8 * Math.cos((Math.PI * t) / 9) * (1 - bend),
          3.15,
          8,
        );
        camera.lookAt(-0.36, 1.24, 0.35);
        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, 0, 0);
        ctx.fillStyle = "#ff7736";
        ctx.font = "bold 14px Arial";
        ctx.fillText("FITAI   /   MOBILITY", 26, 37);
        ctx.fillStyle = "white";
        ctx.font = "bold 26px Arial";
        ctx.fillText("Spinal stretch", 24, 72);
        ctx.font = "16px Arial";
        ctx.fillStyle = "#c4ced8";
        ctx.fillText(
          u < 0.4
            ? "Seated setup"
            : u < 5.2
              ? "Rotate · " +
                Math.min(3, 1 + Math.floor((u - 0.4) / 1.6)) +
                " of 3"
              : u < 7.1
                ? "Forward twist"
                : "Return upright",
          26,
          103,
        );
        ctx.fillText("Side " + (s === 1 ? "1" : "2") + " of 2", 26, 128);
        ctx.fillStyle = "#ff7736";
        ctx.fillRect(0, h - 5, (w * i) / (18 * fps), 5);
        if ([0, 44, 145, 368].includes(i))
          await window.preview(canvas.toDataURL("image/jpeg", 0.9), i);
        if (sample) continue;
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round((i * 1e6) / fps),
        });
        encoder.encode(frame, { keyFrame: i % 48 === 0 });
        frame.close();
        if (i % 16 === 15) await encoder.flush();
      }
      await encoder.flush();
      await Promise.all(jobs);
      encoder.close();
    },
    { width, height, fps, sample: process.argv.includes("--sample") },
  );
  fs.copyFileSync(".review/chair0.jpg", "public/spinal-stretch.jpg");
  if (!process.argv.includes("--sample")) {
    mux.finalize();
    fs.writeFileSync(
      "public/spinal-stretch.webm",
      Buffer.from(mux.target.buffer),
    );
  }
} finally {
  await browser.close();
}

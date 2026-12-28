// Turns take.mjs's pictures into the "See how it works" video: the app full
// frame at 60 frames a second, the pointer drawn over it, and one camera
// move (in on the finished spread).
//
//   node tools/cookbook-demo/compose.mjs public/videos/cookbook-designer.mp4
//
// Also writes its -end.jpg, the still the player rests on, and prints the
// beat times for lib/cookbookDemo.ts.
import { chromium } from "playwright";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const file = resolve(process.argv[2]);
const D = join(tmpdir(), "cookbook-demo", "take"), out = join(tmpdir(), "cookbook-demo", "out");
const { frames, marks, boxes, fades, clean } = JSON.parse(fs.readFileSync(join(D, "take.json"), "utf8"));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const W = 1200, H = 750, FPS = 60, TAIL = 2.2;
const total = frames.length + Math.round(TAIL * FPS), end = marks.done;
const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x ** 3 * (10 - 15 * x + 6 * x * x); };
const s = boxes.spread, fit = Math.min(1.9, .95 * W / s.width, .95 * H / s.height);
const full = [1, W / 2, H / 2], book = [fit, s.x + s.width / 2, s.y + s.height / 2];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const field = boxes.field;
function state(i) {
  const t = i / FPS, f = frames[Math.min(i, frames.length - 1)];
  const cam = mix(full, book, smooth(end, end + .95, t));
  const text = t < marks.pasted && t > 1 && f[1] > field.x && f[1] < field.x + field.width && f[2] > field.y && f[2] < field.y + field.height;
  const fade = fades.find(([from, sec]) => i >= from && i < from + sec * FPS);
  return { from: fade?.[2], left: fade ? 1 - smooth(fade[0] / FPS, fade[0] / FPS + fade[1], t + 1 / FPS) : 0, src: f[0], x: f[1], y: f[2], down: f[3], cam, text, clean: smooth(end, end + .35, t) };
}
const browser = await chromium.launch();
const html = `<style>html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#fff}
#c{position:absolute;inset:0;transform-origin:0 0}#c img{position:absolute;inset:0;width:${W}px;height:${H}px}#p{position:absolute;left:0;top:0}</style>
<div id=c><img id=a><img id=z style="opacity:0"><img id=b src="file://${join(D, clean)}"></div><svg id=p width=30 height=34 style="overflow:visible">
<path id=arrow d="M0 0V17.200L4 13.500L6.600 19.700L9.500 18.500L6.900 12.400H12.300Z" fill="#000" stroke="#fff" stroke-width="1.500" stroke-linejoin="round" style="filter:drop-shadow(0 1px 1.500px rgba(0,0,0,.35))"/>
<path id=beam d="M-4 -9Q0 -9 0 -6V6Q0 9 -4 9M4 -9Q0 -9 0 -6V6Q0 9 4 9" fill="none" stroke="#111" stroke-width="1.400"/></svg>`;
fs.writeFileSync(join(out, "stage.html"), html);
const LANES = 5; let next = 0;
await Promise.all(Array.from({ length: LANES }, async () => {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1.2 });
  await page.goto(`file://${join(out, "stage.html")}`);
  for (let i; (i = next++) < total;) {
    await page.evaluate(async ([st, W, H, dir]) => {
      const $ = (id) => document.getElementById(id), a = $("a"), u = `file://${dir}/${st.src}`;
      if (a.src !== u) a.src = u; await a.decode(); await $("b").decode(); $("b").style.opacity = st.clean;
      if (st.from) { $("z").src = `file://${dir}/${st.from}`; await $("z").decode(); } $("z").style.opacity = st.left;
      const [k, fx, fy] = st.cam, tx = Math.min(0, Math.max(W - W * k, W / 2 - fx * k)), ty = Math.min(0, Math.max(H - H * k, H / 2 - fy * k));
      $("c").style.transform = `translate(${tx}px,${ty}px) scale(${k})`;
      $("p").style.transform = `translate(${st.x * k + tx}px,${st.y * k + ty}px) scale(${st.down ? 1.12 : 1.22})`; $("p").style.transformOrigin = "0 0";
      $("p").style.opacity = 1 - st.clean; $("arrow").style.display = st.text ? "none" : ""; $("beam").style.display = st.text ? "" : "none";
    }, [state(i), W, H, D]);
    await page.screenshot({ path: join(out, `${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 94 });
  }
}));
await browser.close();
const ff = (...a) => execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...a]);
ff("-framerate", String(FPS), "-i", join(out, "%05d.jpg"), "-vf", "scale=1440:900:in_range=pc:out_range=tv:out_color_matrix=bt709", "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p",
  "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", "-an", file);
ff("-i", join(out, `${String(total - 1).padStart(5, "0")}.jpg`), "-q:v", "6", file.replace(/\.mp4$/, "-end.jpg"));
console.log("seconds", (total / FPS).toFixed(1), "beats", ["import", "chapters", "customize", "done"].map((n) => [n, Math.round(marks[n] * 10) / 10]));

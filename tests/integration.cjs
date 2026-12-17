const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  assert = require("node:assert/strict"),
  { JSDOM } = require("jsdom"),
  { execFileSync } = require("node:child_process");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pe-ui-"));
const bin = path.resolve(
  "target/release/practice-english" +
    (process.platform === "win32" ? ".exe" : ""),
);
function mount(clock) {
  const w = new JSDOM(fs.readFileSync("web/index.html", "utf8"), {
    url: "http://localhost",
    runScripts: "outside-only",
  }).window;
  Object.assign(w, {
    TextEncoder,
    TextDecoder,
    Uint8Array,
    __TAURI__: {
      core: {
        invoke: async (_, data, { headers: h }) =>
          execFileSync(bin, [dir, h["x-op"], h["x-key"]], { input: data }),
      },
    },
  });
  w.spoken = [];
  w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  w.speechSynthesis = {cancel(){}, speak(u){w.spoken.push(u)}};
  w.HTMLMediaElement.prototype.pause = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => ({
    clearRect() {},
    beginPath() {},
    roundRect() {},
    fill() {},
  });
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  if (clock) {
    w.Date.now = () => clock.now;
    w.setInterval = fn => { clock.tick = fn; return 1; };
    Object.defineProperty(w.document, "hidden", {get: () => !!clock.hidden});
  }
  w.eval(fs.readFileSync("web/app.js", "utf8"));
  return w;
}
const wait = () => new Promise((y) => setTimeout(y, 35));
async function checkRecording(w, click, q) {
  const played = [], stopped = [], pending = [];
  let n = 0;
  const invoke = w.__TAURI__.core.invoke;
  w.__TAURI__.core.invoke = (cmd, data, opts) =>
    opts.headers["x-op"] === "recognize"
      ? new Promise(resolve => pending.push(resolve))
      : invoke(cmd, data, opts);
  Object.defineProperty(w.navigator, "mediaDevices", {value: {
    getUserMedia: async () => ({getTracks: () => [{stop: () => stopped.push(n)}]})
  }});
  w.Blob = Blob;
  w.URL.createObjectURL = URL.createObjectURL;
  w.URL.revokeObjectURL = URL.revokeObjectURL;
  w.HTMLMediaElement.prototype.play = async function () {
    played.push(new Uint8Array(await (await fetch(this.src)).arrayBuffer())[0]);
  };
  w.AudioContext = class {
    async decodeAudioData() { return {duration:n===1?3:1, getChannelData:()=>[0.5]}; }
    async close() {}
  };
  w.MediaRecorder = class {
    start() { this.state="recording"; n++; }
    stop() {
      this.state="inactive";
      this.ondataavailable({data:new Blob([new Uint8Array(800).fill(n)])});
      this.onstop();
    }
  };
  assert(q("#replay").disabled);
  for (let i=1;i<=3;i++) {
    click("#record");
    await wait();
    assert(!q("#replay").disabled);
    click(i===3?"#record":"#replay");
    await wait();
    assert(!q("#record").disabled);
    if (i === 2) {
      assert.match(q("#dailyTime").textContent,/00:09:59/);
      assert(!q("#dailyBadge").textContent.includes("✓"));
    }
  }
  assert.deepEqual(stopped,[1,2,3]);
  assert.deepEqual(played,[1,2]);
  click("#replay");
  await wait();
  assert.deepEqual(played,[1,2,3]);
  assert.equal(pending.length,3);
  pending.reverse().forEach(resolve=>resolve(new Uint8Array()));
  await wait();
  w.__TAURI__.core.invoke=invoke;
  console.log("PASS: stop and replay latest audio before scoring, retry and save-only");
}
async function run() {
  const clock = {now: new Date(2026,11,16,23,58,59).getTime()};
  const advance = seconds => {
    while (seconds-- > 0) { clock.now += 1000; clock.tick(); }
  };
  execFileSync(bin, [dir, "write", "daily"], {input: JSON.stringify({
    previous: 0, days: {
      "2026-12-15": {ms: 900000, takes: 1},
      "2026-12-16": {recordingMs: 599000, takes: 10},
      "2026-12-17": {recordingMs: 596000, takes: 10}
    }
  })});
  let w = mount(clock),
    q = (s) => w.document.querySelector(s),
    click = (s) => q(s).click();
  await wait();
  assert.match(q("#sentence").textContent, /latte/);
  click("#play");
  advance(63);
  click("#daily");
  assert.match(q("#dayDetail").textContent,/00:09:56/);
  assert.equal(q(".dailySummary b").textContent,"0");
  click('[data-date="2026-12-16"]');
  assert.match(q("#dayDetail").textContent,/00:09:59/);
  click("#calendar .row button");
  assert(q('[data-date="2026-11-01"]'));
  click("#calendar .row button:last-child");
  assert(q('[data-date="2026-12-18"]').disabled);
  click("#close");
  await checkRecording(w, click, q);
  advance(650);
  assert.match(q("#dailyTime").textContent,/00:10:00/);
  click("#daily");
  assert.equal(q(".dailySummary b").textContent,"2");
  assert.deepEqual(q("#dailyCount").textContent.match(/\d+/g),["13","24"]);
  click("#close");
  console.log("PASS: midnight split, legacy time ignored, recording-only 10-minute threshold, streak and retakes");
  click("#modes button:nth-child(3)");  const concealed = () => {
    assert.equal(q("#zhText").textContent,"");
    assert(q("#zhText").hidden);
    assert(q("#editZh").hidden);
  };
  concealed();
  click("#translation");
  assert.match(q("#zhText").textContent,/拿铁/);
  click("#translation");
  concealed();
  click("#translation");
  click("#next");
  concealed();
  click("#prev");
  concealed();
  click("#modes button");
  assert(!q("#sentence").textContent.includes("latte"));
  click("#translation");
  concealed();
  click("#sentence button");
  click("#panel button:last-child");
  click("#add");
  q("textarea").value = "Coffee is ready. Let's go!";
  click("#panel .green");
  await wait();
  const source = "https://youtu.be/example?t=20&lang=en";
  click("#editLink");
  q("#panel input").value = source;
  click("#panel .green");
  assert.equal(q("#speed").previousElementSibling, q("#lessonLink"));
  assert.equal(q("#lessonLink").textContent, source);
  click("#next");
  click("#theme");
  click("#lang");
  await wait();
  w.close();
  w = mount();
  await wait();
  assert.match(q("#sentence").textContent, /go!/);
  assert(q("html").classList.contains("dark"));
  assert.equal(q("#lessonLink").href, source);
  click("#nav button:nth-child(2)");
  assert(q("#panel").textContent.includes("could"));
  click("#close");
  click("#add");
  q("textarea").value =
    "WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nHello!\n\n00:00:01.500 --> 00:00:03.000\nNext.";
  click("#panel .green");
  await wait();
  assert.equal(q("#clock").textContent, "1.5 s");
  assert(q("#lessonLink").hidden);
  assert(!q("#lessonLink").hasAttribute("href"));
  click("#next");
  assert.equal(q("#sentence").textContent, "Next.");
  assert.equal(w.spoken.at(-1)?.text, "Next.");
  assert(q("#next").disabled);
  click("#prev");
  assert.equal(w.spoken.at(-1).text, "Hello!");
  assert(q("#prev").disabled);
  click("#next");
  await wait();
  click("#settings");
  click("#panel button");
  await wait();
  w.confirm=()=>true;
  click("#panel button:last-child");
  await wait();
  assert.match(q("#sentence").textContent,/latte/);
  const invoke = w.__TAURI__.core.invoke;
  w.__TAURI__.core.invoke = async (cmd, data, opts) => {
    if (opts.headers["x-op"] !== "online") return invoke(cmd, data, opts);
    assert.equal(new TextDecoder().decode(data), source);
    const sub = new TextEncoder().encode("WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nHello!\n\n00:00:01.500 --> 00:00:03.000\nNext.");
    const packet = new Uint8Array(4 + sub.length + 1);
    new DataView(packet.buffer).setUint32(0, sub.length, true);
    packet.set(sub, 4);
    return packet;
  };
  const plays = [];
  w.URL.createObjectURL = () => "blob:test";
  w.URL.revokeObjectURL = () => {};
  w.requestAnimationFrame = () => 1;
  w.AudioContext = class { async decodeAudioData(){throw Error("mock")} close(){} };
  w.HTMLMediaElement.prototype.play = async function(){ plays.push(this.currentTime); };
  click("#add");
  q('#panel input[type=url]').value = source;
  click("#panel .green");
  await wait();
  assert.equal(q("#lessonLink").textContent, source);
  assert(!q("#lessonLink").hidden);
  click("#next");
  await wait();
  click("#prev");
  await wait();
  assert.deepEqual(plays, [1.5, 0]);
  click("#next");
  click("#prev");
  click("#next");
  await wait();
  assert.deepEqual(plays, [1.5, 0, 1.5]);
  console.log("PASS: prev/next autoplay, boundaries, rapid navigation and TTS");
  const first = q("#list button").title;
  const second = q("#list button:nth-child(2)").title;
  click("#list button:nth-child(2)");
  await wait();
  assert.equal(q("#list button").title, first);
  assert.equal(q("#list button:nth-child(2)").getAttribute("aria-current"), "true");
  assert.equal(q("#title").textContent, second);
  assert(q("#lessonLink").hidden);
  w.close();
  w = mount();
  await wait();
  assert.equal(q("#title").textContent, second);
  assert(q("#list button:nth-child(2)").classList.contains("active"));
  click("#list button");
  await wait();
  assert.equal(q("#lessonLink").textContent, source);
  assert(q("#list button").classList.contains("active"));
  click("#daily");
  assert.equal(q(".dailySummary div:last-child b").textContent,"24");
  assert.equal(q(".dailySummary div:nth-child(2) b").textContent,"2");
  console.log("PASS: stable sidebar order, selection, reload and link switching");
  w.close();
  console.log(
    "PASS: UI + Rust + SQLite · blind reveal, vocabulary, import, progress, theme, VTT, snapshot recovery",
  );
}
run()
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });

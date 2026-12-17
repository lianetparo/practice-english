"use strict";
(() => {
    const $ = (id) => document.getElementById(id);
    const set = (id, v) => ($(id).textContent = v);
    const el = (tag, s = "") => {
        let n = document.createElement(tag);
        n.textContent = s;
        return n;
    };
    const button = (s, f) => {
        let b = document.createElement("button");
        b.textContent = s;
        b.onclick = f;
        return b;
    };
    const enc = new TextEncoder(), decode = (v) => new TextDecoder().decode(v);
    const tauri = window.__TAURI__?.core;
    const local = !tauri && !location.hash.startsWith("#pe-");
    const token = location.hash.slice(1);
    const uid = () => crypto.randomUUID();
    function fail(e) {
        let msg = String(e);
        if (dialog.open) {
            let err = document.getElementById("error") || el("div");
            err.id = "error";
            err.textContent = msg;
            panel.append(err);
        }
        else
            set("notice", msg);
    }
    window.onunhandledrejection = (e) => fail(e.reason);
    const offlineDB = () => new Promise((ok, bad) => {
        const r = indexedDB.open("practice-english", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("files");
        r.onsuccess = () => ok(r.result);
        r.onerror = () => bad(r.error);
    });
    async function call(op, key = "state", data = new Uint8Array()) {
        if (tauri)
            return new Uint8Array(await tauri.invoke("operate", data, {
                headers: { "x-op": op, "x-key": key },
            }));
        if (!local) {
            let res = await fetch("/operate", {
                method: "POST",
                headers: { "X-Token": token, "X-Op": op, "X-Key": key },
                body: new Blob([data.slice()]),
            });
            if (!res.ok)
                throw Error(await res.text());
            return new Uint8Array(await res.arrayBuffer());
        }
        if (!["get", "put", "read", "write", "delete"].includes(op))
            throw Error(tr("请从启动脚本打开完整版", "Use the launcher for this feature"));
        let db = await offlineDB();
        return new Promise((ok, bad) => {
            let tx = db.transaction("files", "readwrite"), store = tx.objectStore("files");
            let r = op === "get" || op === "read"
                ? store.get(key)
                : op === "delete"
                    ? store.delete(key)
                    : store.put(data, key);
            tx.oncomplete = () => {
                db.close();
                ok(r.result instanceof Uint8Array ? r.result : new Uint8Array());
            };
            tx.onabort = () => bad(tx.error);
        });
    }
    const demo = {
        id: "coffee",
        title: "At the Coffee Shop",
        pos: 1,
        lines: [
            ["What can I get for you?", "想喝点什么？"],
            ["Could I get a latte to go, please?", "请给我一杯拿铁，打包带走。"],
            ["Sure. What size would you like?", "好的，要多大杯？"],
            ["A medium, please.", "中杯，谢谢。"],
            ["Would you like anything else?", "还需要别的吗？"],
            ["That's all, thank you.", "就这些，谢谢。"],
        ].map(([s, zh]) => ({ s, zh })),
    };
    let state = {
        lessons: [demo],
        words: [],
        en: !navigator.language.startsWith("zh"),
        dark: false,
    };
    let chain = Promise.resolve();
    let snapshotTime = 0;
    function save() {
        const d = enc.encode(JSON.stringify(state));
        chain = chain
            .then(async () => {
            await call("write", "state", d);
            if (Date.now() - snapshotTime > 600000) {
                snapshotTime = Date.now();
                const history = await snapshots();
                const id = "backup-" + snapshotTime;
                await call("write", id, d);
                const list = [id, ...history].slice(0, 10);
                await call("write", "backups", enc.encode(JSON.stringify(list)));
                for (const old of history.slice(9))
                    await call("write", old, enc.encode(""));
            }
        })
            .catch(fail);
        return chain;
    }
    async function snapshots() {
        return JSON.parse(decode(await call("read", "backups")).trim() || "[]");
    }
    async function backups() {
        await chain;
        const ids = await snapshots();
        openPanel(tr("恢复学习记录", "Restore progress"), el("small", tr("每十分钟内首次保存时生成快照，最多保留十份。仅恢复记录，录音以最新版本为准。", "Up to ten snapshots, at most one per ten minutes. Recordings keep the latest take.")), ...ids.map((id) => button(new Date(Number(id.slice(7))).toLocaleString(), async () => {
            if (!confirm(tr("恢复到这个时间点？", "Restore this snapshot?")))
                return;
            let next = JSON.parse(decode(await call("read", id)));
            for (const l of next.lessons) {
                const curr = state.lessons.find((a) => a.id === l.id);
                if (curr)
                    l.lines.forEach((x, i) => {
                        x.rec = curr.lines[i]?.rec;
                        x.heard = curr.lines[i]?.heard;
                    });
            }
            state = next;
            dialog.close();
            await save();
            render();
        })));
    }
    const tr = (zh, en) => (state.en ? en : zh);
    const lesson = () => state.lessons.find(l => l.id === state.activeLessonId) ?? state.lessons[0], cue = () => lesson().lines[lesson().pos];
    const dialog = document.querySelector("dialog"), panel = $("panel");
    function openPanel(title, ...nodes) {
        stop();
        pauseTimer();
        dialog.querySelector("h3").textContent = title;
        panel.replaceChildren(...nodes);
        dialog.showModal();
    }
    $("close").onclick = () => dialog.close();
    function row(...items) {
        let n = el("div");
        n.className = "row";
        n.append(...items);
        return n;
    }
    function words(s) {
        return (s
            .toLowerCase()
            .replaceAll("’", "'")
            .match(/[a-z0-9]+(?:'[a-z]+)*/g) || []);
    }
    function matches(a, b) {
        const m = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
        for (let i = 1; i <= a.length; i++)
            for (let j = 1; j <= b.length; j++)
                m[i][j] =
                    a[i - 1] === b[j - 1]
                        ? 1 + m[i - 1][j - 1]
                        : Math.max(m[i - 1][j], m[i][j - 1]);
        let hits = new Set(), i = a.length, j = b.length;
        while (i && j) {
            if (a[i - 1] === b[j - 1]) {
                hits.add(--i);
                j--;
            }
            else if (m[i - 1][j] >= m[i][j - 1])
                i--;
            else
                j--;
        }
        return hits;
    }
    function split(s) {
        let out = [];
        for (let part of s.replace(/\r/g, "").split(/\n+|(?<=[.!?。！？])\s+/)) {
            let a = part.trim().split(/\s+/).filter(Boolean);
            while (a.length) {
                let k = a.length;
                if (k > 17) {
                    k = 14;
                    for (let i = 15; i >= 6; i--)
                        if (/[,;:]$/.test(a[i - 1]) ||
                            /^(but|because|which|and|when|that)$/i.test(a[i])) {
                            k = i;
                            break;
                        }
                }
                out.push({ s: a.splice(0, k).join(" ") });
            }
        }
        return out;
    }
    function subtitles(raw) {
        const seconds = (s) => s
            .replace(",", ".")
            .split(":")
            .reduce((v, x) => v * 60 + Number(x), 0);
        let out = [], last = "";
        for (let block of raw.replace(/\r/g, "").split(/\n\s*\n/)) {
            let m = block.match(/([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/);
            if (!m)
                continue;
            let lines = m[3]
                .replace(/<[^>]+>/g, "")
                .replaceAll("&amp;", "&")
                .split("\n")
                .map((x) => x.trim())
                .filter(Boolean);
            let s = lines.filter((x) => x !== last).join(" ");
            last = lines.at(-1) || last;
            let t = seconds(m[1]), end = seconds(m[2]);
            if (!s || !(end > t))
                continue;
            let pieces = split(s), size = pieces.reduce((a, x) => a + x.s.length, 0), at = t;
            for (let x of pieces) {
                let next = at + ((end - t) * x.s.length) / size;
                out.push({ ...x, t: at, end: next });
                at = next;
            }
        }
        return out;
    }
    let mode = 2, blind = true, loop = false, playing = false, seq = 0, objectURL = "", loaded = "", finishRecording, busy = false;
    let audio = new Audio(), take = new Audio(), peaks = [];
    const seek = $("seek"), speed = $("speed");
    const rate = () => parseFloat(speed.value);
    function draw(p = 0) {
        let canvas = $("wave"), c = canvas.getContext("2d");
        c.clearRect(0, 0, 1000, 220);
        for (let i = 0; i < 100; i++) {
            let h = peaks.length
                ? Math.max(6, peaks[i] * 204)
                : 10 +
                    Math.pow(Math.sin(i * 0.26), 2) *
                        (65 + 100 * Math.pow(Math.sin(i * 7.81), 2));
            c.fillStyle = i < 100 * p ? "#a5ffc9" : "#54b496";
            c.beginPath();
            c.roundRect(i * 10, 110 - h / 2, 5, h, 3);
            c.fill();
        }
        seek.value = String(p * 1000);
    }
    function stop() {
        seq++;
        audio.pause();
        take.pause();
        window.speechSynthesis?.cancel();
        playing = false;
        set("listen", "▶");
        set("play", tr("▷ 听原音", "▷ Listen"));
    }
    function choose(n, autoplay = false) {
        if (busy || n < 0 || n >= lesson().lines.length)
            return;
        stop();
        lesson().pos = n;
        blind = true;
        shown = loading = undefined;
        translationEpoch++;
        save();
        render();
        if (autoplay)
            void play();
    }
    function select(l) {
        if (busy)
            return;
        if (!state.lessons.some(item => item.id === l.id))
            state.lessons.unshift(l);
        state.activeLessonId = l.id;
        dialog.close();
        choose(l.pos);
    }
    async function loadMedia(l) {
        if (!l.media || loaded === l.media)
            return;
        let v = await call("get", l.media);
        if (l !== lesson() || loaded === l.media)
            return;
        if (!v.length)
            throw Error("Audio missing");
        URL.revokeObjectURL(objectURL);
        objectURL = URL.createObjectURL(new Blob([v.slice()], { type: "audio/mpeg" }));
        audio.src = objectURL;
        loaded = l.media;
        peaks = [];
        if (v.length < 14000000) {
            let ctx = new AudioContext();
            ctx
                .decodeAudioData(v.slice().buffer)
                .then((b) => {
                if (l !== lesson())
                    return;
                let x = b.getChannelData(0);
                peaks = Array.from({ length: 100 }, (_, i) => {
                    let max = 0;
                    for (let j = Math.floor((i * x.length) / 100); j < ((i + 1) * x.length) / 100; j += 24)
                        max = Math.max(max, Math.abs(x[j]));
                    return Math.sqrt(max);
                });
                draw();
            })
                .catch(() => { })
                .finally(() => ctx.close());
        }
    }
    async function play(from = 0) {
        if (busy)
            return;
        if (playing && from === 0) {
            stop();
            return;
        }
        stop();
        let id = seq, l = lesson(), x = cue();
        playing = true;
        set("listen", "Ⅱ");
        set("play", tr("Ⅱ 停止", "Ⅱ Stop"));
        function done() {
            if (id !== seq || !playing)
                return;
            stop();
            if (loop)
                play();
            else if (mode === 3 && l.pos + 1 < l.lines.length) {
                choose(l.pos + 1, true);
            }
        }
        if (l.media && x.t != null) {
            try {
                await loadMedia(l);
                if (id !== seq)
                    return;
                audio.currentTime = x.t + from * (x.end - x.t);
                audio.playbackRate = rate();
                audio.onended = done;
                await audio.play();
                practiceActivity();
                function tick() {
                    if (id !== seq)
                        return;
                    let p = (audio.currentTime - x.t) / (x.end - x.t);
                    draw(Math.max(0, Math.min(p, 1)));
                    if (p >= 1)
                        done();
                    else
                        requestAnimationFrame(tick);
                }
                tick();
            }
            catch (e) {
                if (seq === id) {
                    stop();
                    fail(e);
                }
            }
        }
        else {
            if (!window.speechSynthesis) {
                stop();
                return fail(tr("系统语音不可用", "Speech unavailable"));
            }
            let u = new SpeechSynthesisUtterance(x.s);
            u.lang = "en-US";
            u.rate = rate();
            practiceActivity();
            u.onend = done;
            u.onboundary = (e) => {
                if (seq === id)
                    draw(e.charIndex / x.s.length);
            };
            u.onerror = (e) => {
                if (seq === id) {
                    stop();
                    fail(e.error);
                }
            };
            speechSynthesis.speak(u);
        }
    }
    seek.oninput = () => {
        if (lesson().media)
            play(Number(seek.value) / 1000);
    };
    speed.onchange = () => (audio.playbackRate = rate());
    $("listen").onclick = $("play").onclick = () => play();
    $("loop").onclick = () => {
        loop = !loop;
        render();
    };
    $("prev").onclick = () => choose(lesson().pos - 1, true);
    $("next").onclick = () => choose(lesson().pos + 1, true);
    $("theme").onclick = () => {
        state.dark = !state.dark;
        save();
        render();
    };
    $("lang").onclick = () => {
        state.en = !state.en;
        save();
        render();
    };
    async function recognize(bytes) {
        return subtitles(decode(await call("recognize", "voice", bytes)));
    }
    $("record").onclick = async () => {
        if (finishRecording) {
            finishRecording(false);
            return;
        }
        if (busy)
            return;
        stop();
        busy = true;
        const x = cue();
        $("record").disabled = $("replay").disabled = true;
        set("record", tr("正在打开麦克风…", "Starting mic…"));
        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            let r = new MediaRecorder(stream), listen = false, chunks = [];
            r.ondataavailable = (e) => chunks.push(e.data);
            const finish = (play) => {
                if (r.state !== "recording")
                    return;
                listen = play;
                $("record").disabled = $("replay").disabled = true;
                r.stop();
            };
            r.onstop = async () => {
                const completedAt = Date.now();
                clearTimeout(timer);
                finishRecording = undefined;
                $("record").disabled = $("replay").disabled = true;
                stream?.getTracks().forEach((t) => t.stop());
                $("record").classList.remove("live");
                set("record", tr("处理中…", "Processing…"));
                try {
                    let b = new Blob(chunks, { type: r.mimeType }), bytes = new Uint8Array(await b.arrayBuffer());
                    if (bytes.length < 500)
                        throw Error(tr("录音过短", "Too short"));
                    const ctx = new AudioContext();
                    try {
                        let buf = await ctx.decodeAudioData(bytes.slice().buffer);
                        if (buf.duration < 0.28 ||
                            !buf.getChannelData(0).some((v) => Math.abs(v) > 0.012))
                            throw Error(tr("录音太短或静音", "Too short or silent"));
                    }
                    finally {
                        await ctx.close();
                    }
                    if (listen)
                        playTake(b).catch(fail);
                    let old = x.rec, id = uid();
                    await call("put", id, bytes);
                    if (journalReady) {
                        entry(completedAt).takes++;
                        dirty = true;
                        updateDaily();
                        await flushJournal();
                    }
                    x.rec = id;
                    delete x.heard;
                    await save();
                    if (old)
                        await call("delete", old);
                    if (!local)
                        scoreTake(x, id, bytes).catch((e) => {
                            if (cue() === x && x.rec === id && !busy)
                                fail(e);
                        });
                }
                catch (e) {
                    fail(e);
                }
                finally {
                    busy = false;
                    document
                        .querySelectorAll("button")
                        .forEach((b) => (b.disabled = false));
                    render();
                }
            };
            r.start();
            practiceActivity();
            finishRecording = finish;
            $("record").disabled = $("replay").disabled = false;
            set("replay", tr("▷ 听录音", "▷ Replay"));
            $("replay").title = tr("停止并播放本次录音", "Stop and play this take");
            document
                .querySelectorAll("button:not(#record):not(#replay)")
                .forEach((b) => (b.disabled = true));
            $("record").classList.add("live");
            set("record", tr("■ 停止录音", "■ Stop"));
            const timer = setTimeout(() => finish(false), 90000);
        }
        catch (e) {
            stream?.getTracks().forEach((t) => t.stop());
            busy = false;
            $("record").disabled = false;
            render();
            fail(e);
        }
    };
    async function scoreTake(x, id, bytes) {
        const transcript = await recognize(bytes);
        if (x.rec !== id)
            return;
        x.heard = transcript.map((a) => a.s).join(" ");
        await save();
        if (cue() === x && x.rec === id && !busy && !playing)
            render();
    }
    let takeURL = "";
    async function playTake(blob) {
        if (takeURL)
            URL.revokeObjectURL(takeURL);
        const url = takeURL = URL.createObjectURL(blob);
        take.src = url;
        take.onended = take.onerror = () => {
            URL.revokeObjectURL(url);
            if (takeURL === url)
                takeURL = "";
        };
        await take.play();
        practiceActivity();
    }
    async function replay(x) {
        if (!x.rec || busy)
            return;
        stop();
        let id = seq;
        let bytes = await call("get", x.rec);
        if (id !== seq)
            return;
        await playTake(new Blob([bytes.slice()], {
            type: bytes[0] === 26 ? "audio/webm" : "audio/mp4",
        }));
    }
    $("replay").onclick = () => {
        if (finishRecording)
            finishRecording(true);
        else
            replay(cue()).catch(fail);
    };
    async function translate(x) {
        if (x.zh)
            return x.zh;
        let cached = state.lessons
            .flatMap((l) => l.lines)
            .find((y) => y.s === x.s && y.zh)?.zh;
        if (cached)
            return cached;
        if (local)
            throw Error(tr("预览版请手动填写翻译", "Enter translation manually in preview"));
        for (const op of ["microsoft", "fallback", "translate"])
            try {
                let j = JSON.parse(decode(await call(op, "text", enc.encode(x.s))));
                let s = op === "translate"
                    ? j[0].map((a) => a[0]).join("")
                    : op === "microsoft"
                        ? j[0]?.translations?.[0]?.text
                        : j.responseStatus == 200
                            ? j.responseData.translatedText
                            : "";
                if (typeof s === "string" && s.trim())
                    return s.trim();
            }
            catch { }
        throw Error(tr("服务不可用，可手动填写", "Unavailable. Enter manually."));
    }
    let shown, loading, translationEpoch = 0;
    function updateTranslation() {
        const x = cue(), reveal = mode === 0 && blind;
        const visible = !reveal && shown === x && !!x.zh;
        $("zhText").hidden = $("editZh").hidden = !visible;
        set("zhText", visible ? x.zh : "");
        set("editZh", tr("编辑译文", "Edit"));
        $("translation").disabled = loading === x;
        $("translation").setAttribute("aria-expanded", String(visible));
        set("translation", reveal ? tr("显示原文", "Reveal English")
            : loading === x ? tr("翻译中…", "Translating…")
                : visible ? tr("隐藏中文", "Hide Chinese") : tr("显示中文", "Show Chinese"));
    }
    function editChinese() {
        const x = cue();
        const value = prompt(tr("中文翻译", "Chinese translation"), x.zh || "");
        if (value === null)
            return;
        x.zh = value.trim();
        shown = x.zh ? x : undefined;
        save();
        updateTranslation();
    }
    $("editZh").onclick = editChinese;
    $("translation").onclick = async () => {
        practiceActivity();
        if (mode === 0 && blind) {
            blind = false;
            render();
            return;
        }
        const x = cue(), epoch = translationEpoch;
        if (shown === x || x.zh) {
            shown = shown === x ? undefined : x;
            updateTranslation();
            return;
        }
        if (local) {
            editChinese();
            return;
        }
        loading = x;
        updateTranslation();
        try {
            const value = await translate(x);
            if (value) {
                x.zh = value;
                save();
                if (epoch === translationEpoch && cue() === x)
                    shown = x;
            }
        }
        catch (e) {
            if (epoch === translationEpoch && cue() === x) {
                fail(e);
                editChinese();
            }
        }
        finally {
            if (epoch === translationEpoch) {
                loading = undefined;
                updateTranslation();
            }
        }
    };
    function vocab() {
        openPanel(tr("生词本", "Vocabulary"), button(tr("导出 TXT", "Export TXT"), () => {
            let a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([state.words.join("\n")]));
            a.download = "vocabulary.txt";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }), ...state.words.map((w) => row(button("▷ " + w, () => speakWord(w)), button("×", () => {
            state.words = state.words.filter((v) => v !== w);
            save();
            vocab();
        }))));
    }
    function speakWord(w) {
        practiceActivity();
        speechSynthesis.cancel();
        let u = new SpeechSynthesisUtterance(w);
        u.lang = "en-US";
        speechSynthesis.speak(u);
    }
    function word(w) {
        openPanel(w, button(tr("▷ 听发音", "▷ Pronounce"), () => speakWord(w)), button(state.words.includes(w)
            ? tr("移出生词本", "Remove")
            : tr("＋ 加入生词本", "＋ Save word"), () => {
            state.words = state.words.includes(w)
                ? state.words.filter((v) => v !== w)
                : [w, ...state.words];
            save();
            dialog.close();
        }));
    }
    function recordings() {
        let all = state.lessons.flatMap((l) => l.lines.filter((x) => x.rec));
        openPanel(tr("我的录音", "Recordings"), el("small", String(all.length)), ...all.map((x) => row(el("span", x.s), button("▷", () => replay(x)))));
    }
    let journal = { days: {}, previous: 0 };
    const pad = (n) => String(n).padStart(2, "0");
    function dayKey(t) {
        const d = new Date(t);
        return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
    }
    function duration(ms) {
        const s = Math.floor(ms / 1000);
        return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(pad).join(":");
    }
    const earned = (d) => !!d && (d.takes > 0 || d.ms >= 60000);
    function entry(t) {
        return journal.days[dayKey(t)] ??= { ms: 0, takes: 0 };
    }
    function totals() {
        const days = Object.values(journal.days);
        return {
            count: days.reduce((sum, d) => sum + d.takes, journal.previous),
            days: days.filter(earned).length
        };
    }
    // Keep practice statistics independent of restorable lesson snapshots.
    let lastTick = 0, until = 0, lastWrite = 0, dirty = false, journalReady = false;
    let writes = Promise.resolve();
    function flushJournal() {
        if (!dirty || !journalReady)
            return writes;
        const data = enc.encode(JSON.stringify(journal));
        dirty = false;
        lastWrite = Date.now();
        writes = writes.then(async () => { await call("write", "daily", data); })
            .catch(e => { dirty = true; fail(e); });
        return writes;
    }
    function advance(now) {
        const end = Math.min(until, now);
        // Skip suspended intervals and split active time at local midnight.
        if (now >= lastTick && now - lastTick < 10000) {
            while (lastTick < end) {
                const midnight = new Date(lastTick);
                midnight.setHours(24, 0, 0, 0);
                const next = Math.min(end, midnight.getTime());
                entry(lastTick).ms += next - lastTick;
                lastTick = next;
                dirty = true;
            }
        }
        else
            until = 0;
        lastTick = now;
    }
    let background = false;
    function practiceActivity() {
        if (!journalReady || document.hidden || background)
            return;
        const now = Date.now();
        advance(now);
        until = now + 45000;
    }
    function pauseTimer() {
        advance(Date.now());
        until = 0;
        flushJournal();
        updateDaily();
    }
    function updateDaily() {
        const d = journal.days[dayKey(Date.now())];
        set("dailyTitle", tr("每日打卡", "Daily practice"));
        set("dailyBadge", earned(d) ? tr("✓ 已打卡", "✓ Done") : tr("待打卡", "Pending"));
        set("dailyTime", tr("今日学习 ", "Today ") + duration(d?.ms ?? 0));
        set("dailyCount", tr("今日跟读 ", "Takes today ") + (d?.takes ?? 0) +
            tr(" 次 · 累计 ", " · Total ") + totals().count + tr(" 次", ""));
    }
    async function initJournal() {
        const raw = decode(await call("read", "daily")).trim();
        if (raw)
            journal = JSON.parse(raw);
        else {
            journal.previous = new Set(state.lessons.flatMap(l => l.lines.map(x => x.rec)).filter(Boolean)).size;
            dirty = journal.previous > 0;
        }
        journalReady = true;
        lastTick = Date.now();
        flushJournal();
        document.addEventListener("visibilitychange", () => {
            if (document.hidden)
                pauseTimer();
            else {
                if (playing || finishRecording || !take.paused)
                    practiceActivity();
                updateDaily();
            }
        });
        window.addEventListener("pagehide", pauseTimer);
        window.addEventListener("blur", () => { background = true; pauseTimer(); });
        window.addEventListener("focus", () => {
            background = false;
            if (playing || finishRecording || !take.paused)
                practiceActivity();
        });
        let today = dayKey(lastTick);
        window.setInterval(() => {
            const now = Date.now();
            const changed = today !== dayKey(now);
            today = dayKey(now);
            if (until || changed) {
                advance(now);
                if (!document.hidden && until && (playing || finishRecording || !take.paused))
                    until = now + 45000;
                if (now >= until)
                    until = 0;
                updateDaily();
                if (changed && dialog.open && document.getElementById("calendar"))
                    showCalendar();
            }
            if (dirty && (!until || changed || now - lastWrite >= 5000))
                flushJournal();
        }, 1000);
    }
    function showCalendar() {
        advance(Date.now());
        const now = new Date(Date.now()), today = dayKey(now.getTime());
        const cursor = new Date(now);
        if (!earned(journal.days[today]))
            cursor.setDate(cursor.getDate() - 1);
        let streak = 0;
        while (earned(journal.days[dayKey(cursor.getTime())])) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
        }
        const { days, count } = totals();
        const summary = el("div");
        summary.className = "dailySummary";
        for (const [label, num] of [
            [tr("连续打卡天数", "Streak"), streak],
            [tr("累计打卡天数", "Days"), days],
            [tr("累计跟读次数", "Takes"), count]
        ]) {
            const box = el("div");
            box.append(el("b", String(num)), el("small", label));
            summary.append(box);
        }
        const cal = el("div"), detail = el("div");
        cal.id = "calendar";
        detail.id = "dayDetail";
        detail.setAttribute("aria-live", "polite");
        const month = new Date(now.getFullYear(), now.getMonth(), 1);
        function drawMonth(selected) {
            const y = month.getFullYear(), m = month.getMonth();
            const prev = button("‹", () => { month.setMonth(m - 1); drawMonth(dayKey(month.getTime())); });
            const next = button("›", () => { month.setMonth(m + 1); drawMonth(dayKey(month.getTime())); });
            prev.setAttribute("aria-label", tr("上个月", "Previous month"));
            next.setAttribute("aria-label", tr("下个月", "Next month"));
            next.disabled = month.getTime() >= new Date(now.getFullYear(), now.getMonth(), 1).getTime();
            const grid = el("div");
            grid.className = "dayGrid";
            for (const day of tr("一 二 三 四 五 六 日", "Mo Tu We Th Fr Sa Su").split(" "))
                grid.append(el("small", day));
            for (let i = 0; i < (month.getDay() + 6) % 7; i++)
                grid.append(el("span"));
            for (let i = 1; i <= new Date(y, m + 1, 0).getDate(); i++) {
                const key = dayKey(new Date(y, m, i).getTime()), d = journal.days[key];
                const b = button(String(i), () => pick(key));
                b.dataset.date = key;
                b.disabled = key > today;
                b.classList.toggle("checkedDay", earned(d));
                b.setAttribute("aria-label", key + (earned(d) ? tr(" 已打卡", " completed") : ""));
                if (key === today)
                    b.setAttribute("aria-current", "date");
                grid.append(b);
            }
            function pick(key) {
                const d = journal.days[key];
                grid.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.date === key)));
                detail.replaceChildren(el("b", key + (earned(d) ? tr("  ✓ 已打卡", "  ✓ Done") : "")), el("span", tr("学习 ", "Study ") + duration(d?.ms ?? 0) + tr(" · 跟读 ", " · Takes ") + (d?.takes ?? 0) + tr(" 次", "")));
            }
            cal.replaceChildren(row(prev, el("b", month.toLocaleDateString(state.en ? "en-US" : "zh-CN", { year: "numeric", month: "long" })), next), grid);
            pick(selected);
        }
        drawMonth(today);
        const note = el("small", tr("每天学习满 1 分钟或保存一次有效跟读，自动打卡。重复跟读计次，回放不计。暂停练习 45 秒后停止计时。", "Study for 1 minute or save a valid take to check in. Retakes count, replays do not. Timing pauses after 45 seconds of inactivity."));
        if (journal.previous)
            note.append(tr(" 累计含升级前保留的录音 ", " Total includes ") + journal.previous + tr(" 条，不计入每日打卡。", " earlier recordings without dates."));
        openPanel(tr("每日打卡", "Daily practice"), summary, cal, detail, note);
    }
    $("daily").onclick = showCalendar;
    function historyPanel() {
        openPanel(tr("学习记录", "History"), ...state.lessons.map((l) => row(button(l.title, () => select(l)), el("small", l.pos + 1 + " / " + l.lines.length))));
    }
    function validLink(value) {
        try {
            const u = new URL(value);
            return u.protocol === "https:" && !u.username && !u.password;
        }
        catch {
            return false;
        }
    }
    function renderLink(l) {
        const link = document.querySelector("#lessonLink");
        const url = l.sourceUrl && validLink(l.sourceUrl) ? l.sourceUrl : "";
        link.hidden = !url;
        link.textContent = link.title = url;
        if (url)
            link.href = url;
        else
            link.removeAttribute("href");
        const edit = $("editLink");
        edit.hidden = !url && l.id === demo.id;
        edit.textContent = url ? tr("编辑", "Edit") : tr("补填链接", "Add link");
        edit.title = tr("编辑原始链接", "Edit source link");
        edit.onclick = () => {
            const field = document.createElement("input");
            field.type = "url";
            field.value = url;
            field.placeholder = "https://…";
            field.setAttribute("aria-label", edit.title);
            const apply = button(tr("保存", "Save"), () => {
                const value = field.value.trim();
                if (value && !validLink(value)) {
                    fail(tr("请填写有效的 HTTPS 链接", "Enter a valid HTTPS link"));
                    return;
                }
                l.sourceUrl = value || undefined;
                save();
                dialog.close();
                renderLink(l);
            });
            apply.className = "green";
            openPanel(edit.title, field, el("small", tr("清空后保存可移除链接，学习记录不变。", "Clear and save to remove the link without changing progress.")), apply);
            field.focus();
            field.select();
        };
    }
    function render() {
        const l = lesson(), x = cue(), hidden = mode === 0 && blind;
        document.documentElement.classList.toggle("dark", state.dark);
        document.documentElement.lang = state.en ? "en" : "zh-CN";
        set("lang", state.en ? "中文" : "English");
        updateDaily();
        set("title", l.title);
        renderLink(l);
        set("add", tr("＋ 导入素材", "＋ Import"));
        set("recent", tr("最近练习", "RECENT"));
        set("settings", tr("⚙  设置", "⚙  Settings"));
        $("nav").replaceChildren(button(tr("◷　学习记录", "◷  History"), historyPanel), button(tr("◇　生词本", "◇  Vocabulary"), vocab), button(tr("♬　我的录音", "♬  Recordings"), recordings));
        $("list").replaceChildren(...state.lessons.map((y) => {
            let b = button((l === y ? "▶  " : "") + y.title, () => select(y));
            b.title = y.title;
            b.classList.toggle("active", l === y);
            if (l === y)
                b.setAttribute("aria-current", "true");
            const progress = (y.pos + 1) + " / " + y.lines.length;
            b.append(el("small", tr("第 " + progress + " 句", "Sentence " + progress)));
            return b;
        }));
        let modes = [
            tr("盲听", "Blind"),
            tr("精听", "Listen"),
            tr("跟读", "Shadow"),
            tr("连读", "Continuous"),
        ];
        $("modes").replaceChildren(...modes.map((m, i) => {
            let b = button(m, () => {
                mode = i;
                loop = false;
                choose(l.pos);
            });
            b.disabled = busy;
            b.classList.toggle("active", i === mode);
            return b;
        }));
        set("mode", modes[mode]);
        set("subs", tr("逐句字幕", "Transcript"));
        set("number", l.pos + 1 + " / " + l.lines.length);
        set("source", l.media
            ? tr("原声音频", "Original audio")
            : tr("系统朗读", "System voice"));
        set("clock", x.end != null
            ? (x.end - x.t).toFixed(1) + " s"
            : words(x.s).length + tr(" 词", " words"));
        seek.disabled = !l.media;
        let lines = $("lines");
        lines.replaceChildren(...l.lines.map((v, i) => {
            let b = button(hidden ? "• • •" : v.s, () => {
                choose(i, true);
            });
            b.prepend(el("small", String(i + 1).padStart(2, "0")));
            b.classList.toggle("active", i === l.pos);
            return b;
        }));
        const current = lines.children[l.pos];
        lines.scrollTop =
            current.offsetTop -
                lines.offsetTop -
                lines.clientHeight / 2 +
                current.clientHeight / 2;
        const sentence = $("sentence"), target = words(x.s), hits = matches(target, words(x.heard || ""));
        sentence.replaceChildren();
        if (hidden)
            sentence.textContent = "• • •   • • •";
        else {
            let i = 0;
            for (const part of x.s.split(/([a-z0-9]+(?:['’][a-z]+)*)/gi)) {
                if (!words(part).length) {
                    sentence.append(part);
                    continue;
                }
                let b = button(part, () => word(part.toLowerCase()));
                if (x.heard != null && !hits.has(i))
                    b.className = "miss";
                sentence.append(b);
                i++;
            }
        }
        updateTranslation();
        set("prev", tr("‹ 上一句", "‹ Prev"));
        set("next", tr("下一句 ›", "Next ›"));
        set("play", playing ? tr("Ⅱ 停止", "Ⅱ Stop") : tr("▷ 听原音", "▷ Listen"));
        set("record", x.rec ? tr("● 重新录音", "● Retry") : tr("● 开始录音", "● Record"));
        set("replay", tr("▷ 听录音", "▷ Replay"));
        $("record").hidden = $("replay").hidden = mode !== 2;
        $("replay").title = "";
        $("replay").disabled = !x.rec;
        $("prev").disabled = l.pos === 0;
        $("next").disabled = l.pos === l.lines.length - 1;
        set("loop", loop ? tr("↻ 循环中", "↻ Loop on") : tr("↻ 单句循环", "↻ Loop"));
        $("loop").classList.toggle("active", loop);
        set("score", hidden
            ? tr("听完再揭晓原文", "Listen before revealing")
            : x.heard != null
                ? tr("匹配 ", "Matched ") +
                    hits.size +
                    " / " +
                    target.length +
                    " · " +
                    x.heard
                : x.rec
                    ? tr("录音已保存，暂无评分", "Recording saved · no score")
                    : tr("点击单词，听发音或加入生词本", "Select a word to hear or save it"));
        if (loaded !== l.media)
            peaks = [];
        draw();
        if (l.media && loaded !== l.media)
            loadMedia(l).catch(fail);
    }
    $("settings").onclick = () => openPanel(tr("设置", "Settings"), el("p", local
        ? tr("浏览器预览 · 数据仅存本浏览器", "Browser preview · local browser storage")
        : tr("本机存储 · SQLite · Whisper", "Local storage · SQLite · Whisper")), button(tr("恢复学习记录", "Restore progress"), backups), button(tr("切换语言", "Change language"), () => {
        $("lang").click();
        dialog.close();
    }), button(tr("切换外观", "Toggle theme"), () => {
        $("theme").click();
        dialog.close();
    }));
    $("add").onclick = () => {
        if (busy)
            return;
        const title = document.createElement("input"), body = document.createElement("textarea"), file = document.createElement("input"), url = document.createElement("input"), status = el("small");
        title.placeholder = tr("标题（选填）", "Title (optional)");
        body.placeholder = tr("粘贴英文段落或带时间轴的字幕", "Paste text or timed captions");
        url.placeholder = "https://…  YouTube / Bilibili / X";
        url.type = "url";
        url.hidden = local;
        file.type = "file";
        file.multiple = true;
        file.accept = local
            ? ".txt,.vtt,.srt"
            : ".txt,.vtt,.srt,.pdf,.docx,.doc,audio/*,video/*";
        const go = button(tr("开始练习", "Start practice"), async () => {
            if (busy)
                return;
            go.disabled = busy = true;
            status.textContent = tr("正在处理，请稍候…", "Working…");
            try {
                let raw = body.value, media, files = Array.from(file.files || []), source = url.value.trim();
                if (source && files.length)
                    throw Error(tr("请选择链接或本地文件", "Choose a link or files"));
                if (source) {
                    let bytes = await call("online", "url", enc.encode(source)), n = new DataView(bytes.buffer).getUint32(0, true);
                    raw = raw || decode(bytes.slice(4, n + 4));
                    media = bytes.slice(n + 4);
                }
                for (const f of files) {
                    if (f.size > 150 * 1024 * 1024)
                        throw Error("150 MB max");
                    let ext = f.name.toLowerCase().split(".").pop();
                    if (["txt", "vtt", "srt"].includes(ext))
                        raw = await f.text();
                    else {
                        let data = new Uint8Array(await f.arrayBuffer());
                        if (["pdf", "doc", "docx"].includes(ext)) {
                            raw = decode(await call(ext, "doc", data));
                            if (ext === "docx") {
                                let doc = new DOMParser().parseFromString(raw, "application/xml");
                                raw = Array.from(doc.getElementsByTagNameNS("*", "p"))
                                    .map((p) => p.textContent)
                                    .join("\n");
                            }
                        }
                        else {
                            if (media)
                                throw Error(tr("每次仅一个音视频文件", "One media file per lesson"));
                            media = await call("audio", "clip", data);
                        }
                    }
                }
                let lines = subtitles(raw);
                if (!lines.length)
                    lines = media ? await recognize(media) : split(raw);
                if (!lines.length)
                    throw Error(tr("没有找到可练习的句子", "No sentences found"));
                let l = {
                    id: uid(),
                    sourceUrl: source || undefined,
                    title: title.value.trim() || files[0]?.name || lines[0].s.slice(0, 50),
                    lines,
                    pos: 0,
                };
                if (media) {
                    l.media = uid();
                    await call("put", l.media, media);
                }
                busy = false;
                select(l);
                set("notice", "");
            }
            catch (e) {
                status.textContent = String(e);
            }
            finally {
                busy = go.disabled = false;
            }
        });
        go.className = "green";
        openPanel(tr("导入素材", "Import"), title, body, url, file, el("small", local
            ? tr("预览版支持 TXT、VTT、SRT。音视频请用启动脚本。", "Preview: TXT, VTT, SRT. Use launcher for media.")
            : tr("请选择有权使用的素材。可同时选择音视频和对应字幕。", "Use permitted material. Pair one media file with its captions.")), status, go);
    };
    async function init() {
        try {
            let d = decode(await call("read"));
            if (d.trim())
                state = JSON.parse(d);
            await initJournal();
        }
        catch (e) {
            fail(e);
        }
        render();
        if (local && !$("notice").textContent)
            set("notice", tr("浏览器预览 · 完整导入和识别请使用启动脚本", "Browser preview · use launcher for full import and scoring"));
    }
    init();
})();

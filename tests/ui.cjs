const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { pathToFileURL } = require("url");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });
  try {
    const p = await b.newPage({
      locale: "zh-CN",
      viewport: { width: 1280, height: 820 },
    });
    p.setDefaultTimeout(3500);
    p.on("pageerror", console.error);
    await p.goto(pathToFileURL(process.cwd() + "/web/index.html").href);
    await p.waitForSelector("#sentence button");
    await p.evaluate(() => {
      window.takes = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = async function () {
        await play.call(this);
        if (this.src.startsWith("blob:")) window.takes.push(this.src);
      };
    });
    assert(await p.isDisabled("#replay"));
    for (let i = 1; i <= 2; i++) {
      await p.click("#record");
      await p.waitForSelector("#record.live");
      assert(await p.isEnabled("#replay"));
      await p.waitForTimeout(900);
      await p.click("#replay");
      await p.waitForFunction(n => window.takes.length === n, i);
      await p.waitForSelector("#record:not(.live):enabled");
    }
    await p.click("#record");
    await p.waitForSelector("#record.live");
    await p.waitForTimeout(900);
    await p.click("#record");
    await p.waitForSelector("#record:not(.live):enabled");
    assert.equal(await p.evaluate(() => window.takes.length), 2);
    await p.click("#replay");
    await p.waitForFunction(() => window.takes.length === 3);
    console.log("Record, stop-and-play, retry, save-only and replay PASS");
    await p.click("#modes button:first-child");
    assert(!(await p.innerText("#sentence")).includes("latte"));
    await p.click("#translation");
    assert((await p.innerText("#sentence")).includes("latte"));
    await p.click("#sentence button");
    await p.click("#panel button:last-child");
    await p.click("#add");
    await p.fill("textarea", "It is sunny today. Let's go for a walk!");
    await p.click("#panel .green");
    await p.click("#next");
    await p.click("#theme");
    await p.click("#lang");
    await p.waitForTimeout(300);
    await p.reload();
    await p.waitForSelector("#sentence button");
    assert((await p.innerText("#sentence")).includes("walk"));
    assert.equal(await p.getAttribute("html", "lang"), "en");
    await p.click("#nav button:nth-child(2)");
    assert((await p.innerText("#panel")).includes("could"));
    await p.click("#close");
    await p.click("#add");
    await p.fill(
      "textarea",
      "WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nHello world.\n\n00:00:01.500 --> 00:00:03.000\nReady?",
    );
    await p.click("#panel .green");
    await p.waitForSelector('#sentence button:text("Hello")');
    assert.equal(await p.innerText("#clock"), "1.5 s");
    console.log("UI PASS");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

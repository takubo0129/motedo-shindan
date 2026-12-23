import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page, baseURL }) => {
  page.on("pageerror", error => { throw error; });
  page.on("requestfailed", request => {
    if (request.resourceType() === "script") throw Error(request.url() + " " + request.failure().errorText);
  });
  // 外部へのアクセスをテストでも禁止する。
  await page.route("**/*", route => {
    const url = route.request().url();
    if (new URL(url).origin !== baseURL) throw Error("外部リクエスト " + url);
    return route.continue();
  });
});

async function diagnose(page, mode = "normal", name = "ミナト") {
  await page.locator("#first").fill(name);
  await page.locator("." + mode + " input").check();
  await page.locator(".launch").click();
  await expect(page.locator("#results")).toBeVisible();
}

test("入力検証、キーボード、モード変更、再診断、異議、トップ", async ({ page }) => {
  await page.goto("/");
  const first = page.locator("#first");
  const ids = await page.locator("[id]").evaluateAll(list => list.map(el => el.id));
  expect(new Set(ids).size).toBe(ids.length);
  await page.locator("#help-button").press("Enter");
  await expect(page.locator("#help")).toBeVisible();
  await page.keyboard.press("Escape");
  await first.fill("　 ");
  await first.press("Enter");
  await expect(first).toBeFocused();
  await expect(page.locator("#error1")).toBeVisible();
  await first.fill("あ".repeat(21));
  await first.press("Enter");
  await expect(page.locator("#error1")).toContainText("20");
  await first.fill("<b>リカ</b>");
  await first.press("Enter");
  await expect(page.locator(".player")).toContainText("<b>リカ</b>");
  await expect(page.locator(".player b")).toHaveCount(0);
  await page.locator("#appeal").click();
  await page.locator("#again").click();
  await page.locator("#again").click();
  await expect(page.locator("#excuse-title")).toContainText("緊急会見");
  await page.keyboard.press("Escape");
  await page.locator("#back").click();
  await page.keyboard.press("ArrowRight");
  await page.locator(".launch").press("Enter");
  await expect(page.locator(".score")).toHaveText("120%");
  await page.locator("#retry").click();
  await diagnose(page, "insult", "たくぼ");
  await expect(page.locator(".score")).toHaveText("−120%");
  await expect(page.locator("#headline")).toContainText("製作者");
  await expect(page.locator("#effects i")).toHaveCount(0);
  await page.locator("#home").click();
  await expect(first).toHaveValue("");
  await expect(page.locator(".normal input")).toBeChecked();
});

test("モテ度対決、同点、モード復帰", async ({ page }) => {
  await page.goto("/");
  await page.locator("#duel").click();
  await page.fill("#first", "ミナト");
  await page.locator(".launch").click();
  await expect(page.locator("#error2")).toBeVisible();
  await page.fill("#second", "ソラ");
  await page.locator(".launch").click();
  await expect(page.locator(".score")).toHaveText(["91%", "41%"]);
  await expect(page.locator(".winner .player")).toContainText("ミナト");
  await page.locator("#retry").click();
  await page.fill("#first", "ｿﾗ");
  await page.locator(".launch").click();
  await expect(page.locator("#headline")).toHaveText("引き分け！");
  await page.locator("#back").click();
  await expect(page.locator("#modes")).toBeVisible();
});

test("匿名・記名のSNSと標準共有、URL復元、PNGダウンロード", async ({ page }) => {
  // 送信・クリップボード書き換えはせず、各APIの引数を検査する。
  await page.addInitScript(() => {
    window.sent = [];
    window.open = url => window.sent.push(url);
    Object.defineProperty(navigator, "share", { value: async data => window.sent.push(data) });
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async url => { window.copied = url; }
    } });
  });
  await page.goto("/");
  await diagnose(page, "normal", "ミナト");
  await page.locator("#share-button").click();
  await expect(page.locator("#include")).not.toBeChecked();
  const cards = [];
  for (const named of [false, true]) {
    await page.locator("#include").setChecked(named);
    for (const id of ["x", "line", "native", "copy"]) await page.locator("#" + id).click();
    const [x, line, native] = await page.evaluate(() => window.sent.splice(0));
    const url = await page.evaluate(() => window.copied);
    const post = new URL(x);
    expect(post.hostname).toBe("twitter.com");
    expect(post.searchParams.get("url")).toBe(url);
    expect(new URL(line).hostname).toBe("line.me");
    expect(decodeURIComponent(new URL(line).search.slice(1))).toBe(native.text + "\n" + url);
    expect(native.url).toBe(url);
    expect(post.searchParams.get("text")).toBe(native.text);
    expect(native.text.includes("ミナト")).toBe(named);
    expect(decodeURIComponent(url).includes("ミナト")).toBe(named);
    const pending = page.waitForEvent("download");
    await page.locator("#save").click();
    const download = await pending;
    const png = await readFile(await download.path());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
    cards.push(png);
  }
  expect(cards[0].equals(cards[1])).toBe(false);
  await page.locator("#share .close").click();
  await page.locator("#share-button").click();
  await expect(page.locator("#include")).not.toBeChecked();
  const link = await page.evaluate(() => window.copied);
  // 同じタブでフラグメントだけが変化する場合も共有画面から復帰する。
  await page.goto(link);
  await expect(page.locator("#share")).not.toBeVisible();
  await expect(page.locator(".player")).toContainText("ミナト");
  await expect(page.locator(".score")).toHaveText("91%");
  await expect(page).not.toHaveURL(/name=/);
  await page.goto("/index.html#v2=normal&score=100");
  await expect(page.locator(".player")).toContainText("ゲスト");
  await expect(page.locator(".score")).toHaveText("100%");
});

test("共有やサウンドが利用できない環境でも診断とコピーが可能", async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = undefined;
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  await page.goto("/");
  await page.locator("#audio-button").click();
  await expect(page.locator("#audio-button")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#status")).toContainText("消音");
  await diagnose(page, "praise");
  await page.locator("#share-button").click();
  await expect(page.locator("#native")).toBeHidden();
  await page.locator("#copy").click();
  await expect(page.locator("#manual")).toHaveValue(/#v2=praise&score=120/);
});

test("音声の初期状態、BGM、音量変更、審査とファンファーレ、消音", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    window.notes = [];
    const Base = window.AudioContext;
    window.AudioContext = class extends Base {
      constructor() {
        super();
        window.audio = this;
      }
      createGain() {
        const gain = super.createGain();
        if (!window.master) {
          window.master = gain;
          window.analyser = this.createAnalyser();
          gain.connect(window.analyser);
        }
        return gain;
      }
      createOscillator() {
        const oscillator = super.createOscillator();
        window.notes.push(oscillator);
        return oscillator;
      }
    };
  });
  await page.goto("/");
  const button = page.locator("#audio-button");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.notes.length)).toBe(0);
  await button.click();
  await expect.poll(() => page.evaluate(() => window.audio.state)).toBe("running");
  await expect.poll(() => page.evaluate(() => {
    const samples = new Float32Array(window.analyser.fftSize);
    window.analyser.getFloatTimeDomainData(samples);
    return samples.some(value => Math.abs(value) > .0001);
  })).toBe(true);
  await page.locator("#volume").fill("12");
  await expect.poll(() => page.evaluate(() => window.master.gain.value)).toBeCloseTo(.12);
  for (const [mode, type] of [["normal", "triangle"], ["insult", "square"], ["praise", "sine"]]) {
    await page.locator("." + mode + " input").check();
    await page.evaluate(() => { window.notes.length = 0; });
    await expect.poll(() => page.evaluate(() => window.notes.map(n => n.type))).toContain(type);
  }
  await page.locator("#first").fill("みずき");
  await page.locator(".launch").click();
  await expect(page.locator("#waiting")).toBeVisible();
  await expect(page.locator("#effects i").first()).toBeAttached();
  await expect(page.locator(".score")).toHaveText("120%");
  expect(await page.evaluate(() => window.notes.some(n => n.type === "sawtooth"))).toBe(true);
  await page.locator("#volume-button").click();
  await expect(page.locator("#volume")).toBeVisible();
  await button.click();
  await expect.poll(() => page.evaluate(() => window.audio.state)).toBe("closed");
});

test("スマホとPCで長い名前や両極端の得点に横スクロールが出ない", async ({ page }) => {
  await page.goto("/");
  async function fits() {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  for (const width of [320, 375, 430, 700, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await fits();
    await diagnose(page, width % 3 ? "insult" : "praise", "Ｗ".repeat(20));
    await fits();
    await page.locator("#home").click();
  }
});

test("各モードと対決で別テイクした台詞・称号が投稿文、カード、URLに一致", async ({ page }) => {
  await page.addInitScript(() => {
    window.captions = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      window.captions.push(text);
      return original.call(this, text, ...rest);
    };
    Object.defineProperty(navigator, "share", { value: async data => { window.sent = data; } });
  });
  await page.goto("/");
  const line = page.locator(".comment p");
  const titles = page.locator("#scores .title span");
  for (const mode of ["normal", "praise", "insult", "duel"]) {
    if (mode === "duel") {
      await page.locator("#duel").click();
      await page.fill("#first", "試験太郎");
      await page.fill("#second", "試験次郎");
      await page.locator(".launch").click();
    } else await diagnose(page, mode, "試験太郎");
    await expect(page.locator("#results")).toBeVisible();
    const scores = await page.locator(".score").evaluateAll(nodes =>
      nodes.map(node => node.getAttribute("aria-label").replace("モテ度 ", "").replace("-", "−")));
    await expect(page.locator(".score")).toHaveText(scores);
    const first = await line.innerText();
    const initial = await titles.allTextContents();
    await page.locator("#retake").click();
    const recorded = await line.innerText();
    const current = await titles.allTextContents();
    expect(recorded).not.toBe(first);
    current.forEach((value, i) => expect(value).not.toBe(initial[i]));
    await expect(page.locator(".score")).toHaveText(scores);
    await page.locator("#appeal").click();
    const reply = page.locator("#excuse p");
    const original = await reply.innerText();
    await page.locator("#again").click();
    await expect(reply).not.toHaveText(original);
    await page.locator("#excuse .close").click();
    await page.evaluate(() => { window.captions = []; });
    await page.locator("#share-button").click();
    await page.locator("#native").click();
    const { sent, captions } = await page.evaluate(() => ({ sent: window.sent, captions: window.captions }));
    expect(decodeURIComponent(sent.url) + sent.text + captions).not.toContain("試験太郎");
    expect(sent.text).toContain(recorded);
    expect(captions.join("")).toContain(recorded);
    for (const value of current) {
      expect(sent.text).toContain(value);
      expect(captions).toContain("「" + value + "」");
    }
    await page.goto(sent.url);
    await expect(page.locator("#share")).toBeHidden();
    await expect(line).toHaveText(recorded);
    await expect(titles).toHaveText(current);
    await expect(page.locator(".score")).toHaveText(scores);
    await page.locator("#home").click();
  }
});


test("長い称号が片側だけ折り返す対決でもゲージを同じ高さにする", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/#v2=normal&score=100,72&take=ss.1,a.2&line=1");
  await expect(page.locator(".score")).toHaveText(["100%", "72%"]);
  const positions = await page.locator(".gauge").evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().top));
  expect(positions[0]).toBeCloseTo(positions[1]);
});

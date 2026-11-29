import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

const appUrl = new URL("../index.html", import.meta.url).href;
let browser;

before(async () => {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
});
after(async () => {
  await browser?.close();
});

async function openHelper(t, options = {}) {
  const context = await browser.newContext(options);
  t.after(() => context.close());
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  t.after(() => assert.deepEqual(requests, [], "the helper must not request network assets"));
  await page.goto(appUrl);
  return page;
}

const copy = (page) => page.getByRole("button", { name: "Copy for OneNote" });

test("language buttons load colored samples offline; paste replaces a sample and undo restores drafts", async (t) => {
  const page = await openHelper(t, { offline: true });
  const code = page.getByRole("textbox", { name: "Your code" });
  const preview = page.getByRole("region", { name: "Formatted code" });
  const samples = new Set();
  for (const language of ["C#", "Java", "Python", "JavaScript", "JSON", "XML", "YAML"]) {
    const button = page.getByRole("button", { name: language, exact: true });
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    const sample = await code.inputValue();
    samples.add(sample);
    assert.equal(await preview.locator("code").innerText(), sample);
    assert.ok(await preview.locator('code span[style*="color:"]').count());
  }
  assert.equal(samples.size, 7);
  await code.focus();
  const ownCode = 'title: "My notes"\nreviewed: true';
  await code.evaluate((element, value) => {
    element.setSelectionRange(3, 3);
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", value);
    element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  }, ownCode);
  assert.equal(await code.inputValue(), ownCode);
  assert.equal(await preview.locator("code").innerText(), ownCode);
  assert.equal(await code.evaluate((element) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "additional text");
    return element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  }), true, "normal pastes into drafts should not be intercepted");
  await page.getByRole("button", { name: "JavaScript" }).click();
  assert.notEqual(await code.inputValue(), ownCode);
  await page.getByRole("button", { name: "Undo" }).click();
  assert.equal(await page.getByRole("button", { name: "YAML" }).getAttribute("aria-pressed"), "true");
  assert.equal(await code.inputValue(), ownCode);

  await page.getByRole("button", { name: "Clear", exact: true }).click();
  assert.equal(await code.inputValue(), "");
  assert.equal(await copy(page).isDisabled(), true);
  assert.equal(await page.getByText("Your formatted code will appear here.").isVisible(), true);
  await page.getByRole("button", { name: "Undo" }).click();
  assert.equal(await code.inputValue(), ownCode);
  await page.getByRole("button", { name: "Load sample" }).click();
  assert.equal(samples.has(await code.inputValue()), true);
});

test("each formatting combination copies the exact preview and keeps multiline tokens and literal HTML", async (t) => {
  const page = await openHelper(t, { offline: true });
  await page.evaluate(() => {
    window.clipboardWrites = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async write([item]) {
          window.clipboardWrites.push({
            html: await (await item.getType("text/html")).text(),
            plain: await (await item.getType("text/plain")).text(),
          });
        },
      },
    });
  });
  await page.getByRole("button", { name: "JavaScript" }).click();
  const input = '\n/* across\n\ttwo lines */\nconst html = "<img src=x>";\n';
  await page.getByRole("textbox", { name: "Your code" }).fill(input);
  assert.equal(await page.locator("#line-count").textContent(), "5 lines");
  const region = page.getByRole("region", { name: "Formatted code" });

  for (const numbers of [false, true]) {
    await page.getByRole("checkbox", { name: "Line numbers" }).setChecked(numbers);
    for (const tint of [false, true]) {
      await page.getByRole("checkbox", { name: "Tinted background" }).setChecked(tint);
      const expected = await region.innerHTML();
      await copy(page).click();
      await page.getByText("Copied with formatting.").waitFor();
      const { html, plain } = await page.evaluate(() => window.clipboardWrites.at(-1));
      assert.equal(html, expected);
      assert.equal(plain, numbers ? input.split("\n").map((line, i) => `${i + 1}  ${line}`).join("\n") : input);
      assert.equal(await region.locator("td[bgcolor]").count(), tint ? 1 : 0);
      assert.equal(await region.locator("img, [class]").count(), 0);
      assert.match(html, /&lt;img src=x&gt;/);
      const commentColors = await region.locator("span").evaluateAll((spans) =>
        spans.filter((span) => /across|two lines/.test(span.textContent)).map((span) => span.style.color));
      assert.deepEqual(commentColors, ["rgb(101, 94, 116)", "rgb(101, 94, 116)"]);
    }
  }
});

test("rich clipboard HTML can be read back and pasted from a local file", async (t) => {
  const page = await openHelper(t, { permissions: ["clipboard-read", "clipboard-write"] });
  await page.getByRole("checkbox", { name: "Line numbers" }).check();
  await page.getByRole("checkbox", { name: "Tinted background" }).check();
  await page.getByRole("textbox", { name: "Your code" }).press("Control+Enter");
  await page.getByText("Copied with formatting.").waitFor();
  const { html, plain } = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return {
      html: await (await item.getType("text/html")).text(),
      plain: await (await item.getType("text/plain")).text(),
    };
  });
  assert.match(html, /color:\s*rgb\(18,\s*93,\s*140\)/);
  assert.match(html, /background-color:\s*(#f0ebf9|rgb\(240,\s*235,\s*249\))/);
  assert.match(plain, /^1  # Quick start notes\n2  title:/);

  await page.evaluate(() => {
    const pasteTarget = document.createElement("div");
    pasteTarget.id = "paste-target";
    pasteTarget.contentEditable = "true";
    document.body.prepend(pasteTarget);
  });
  const target = page.locator("#paste-target");
  await target.press(process.platform === "darwin" ? "Meta+v" : "Control+v");
  await target.getByText(/^title:$/).waitFor({ timeout: 3000 });
  assert.match(await target.innerHTML(), /color:\s*rgb\(18,\s*93,\s*140\)/);
});

test("a rejected async copy tries rich clipboard events, then offers manual selection if blocked", async (t) => {
  const page = await openHelper(t);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { async write() { throw new DOMException("Clipboard blocked", "NotAllowedError"); } },
    });
    document.execCommand = (command) => {
      if (command !== "copy") return false;
      const clipboardData = new DataTransfer();
      const event = new ClipboardEvent("copy", { cancelable: true, clipboardData });
      document.dispatchEvent(event);
      window.fallbackClipboard = { html: clipboardData.getData("text/html"), plain: clipboardData.getData("text/plain") };
      return event.defaultPrevented;
    };
  });
  await copy(page).click();
  await page.getByText("Copied with formatting.").waitFor();
  const formats = await page.evaluate(() => window.fallbackClipboard);
  assert.equal(formats.html, await page.locator("#preview").innerHTML());
  assert.equal(formats.plain, await page.getByRole("textbox", { name: "Your code" }).inputValue());

  await page.evaluate(() => { document.execCommand = () => false; });
  await copy(page).click();
  await page.getByText("Couldn't copy automatically.", { exact: false }).waitFor();
  await page.getByRole("button", { name: "Select preview" }).click();
  assert.match(await page.evaluate(() => window.getSelection().toString()), /Quick start notes/);
  assert.equal(await page.getByText("Copied with formatting.").count(), 0);
});

test("the editor and preview fit a narrow viewport even for long code", async (t) => {
  const page = await openHelper(t, { viewport: { width: 360, height: 800 }, offline: true });
  const source = page.getByRole("textbox", { name: "Your code" });
  await source.fill(`title: "${"long".repeat(160)}"`);
  const layout = await page.evaluate(() => {
    const preview = document.querySelector("#preview");
    return {
      pageWidth: document.documentElement.scrollWidth,
      windowWidth: window.innerWidth,
      localScroll: preview.scrollWidth > preview.clientWidth,
      stacked: document.querySelector(".source").getBoundingClientRect().bottom
        <= document.querySelector(".output").getBoundingClientRect().top,
    };
  });
  assert.equal(layout.pageWidth, layout.windowWidth);
  assert.equal(layout.localScroll, true);
  assert.equal(layout.stacked, true);
});

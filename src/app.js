import hljs from "highlight.js/lib/core";
import csharp from "highlight.js/lib/languages/csharp";
import java from "highlight.js/lib/languages/java";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

const languages = {
  csharp: ["C#", csharp, `// Keep only the notes that need a review.
var pending = notes.Where(note => !note.Reviewed);

foreach (var note in pending)
{
    Console.WriteLine(note.Title);
}`],
  java: ["Java", java, `// Print a friendly label for each note.
var titles = List.of("Setup", "Quick start", "Reference");

for (String title : titles) {
    System.out.println("Note: " + title);
}`],
  python: ["Python", python, `def format_note(title, line_count):
    """Make a short label for a code note."""
    return f"{title} · {line_count} lines"


print(format_note("Quick start", 12))`],
  javascript: ["JavaScript", javascript, `const notes = ["Setup", "Quick start", "Reference"];

/* Build a checklist for the next review. */
const checklist = notes.map((title, index) => {
  return \`\${index + 1}. \${title}\`;
});

console.log(checklist.join("\\n"));`],
  json: ["JSON", json, `{
  "title": "Quick start",
  "tags": ["notes", "code"],
  "reviewed": false,
  "lineCount": 12
}`],
  xml: ["XML", xml, `<!-- A plain-text note export -->
<notes>
  <note id="quick-start" reviewed="false">
    <title>Setup &amp; examples</title>
  </note>
</notes>`],
  yaml: ["YAML", yaml, `# Quick start notes
title: "Code snippets"
reviewed: false
lineCount: 12
tags:
  - notes
  - code`],
};

const keywordColor = "#5934a2";
const stringColor = "#146447";
const numberColor = "#96431e";
const nameColor = "#125d8c";
const accentColor = "#9c315f";
const tokenColors = {
  addition: stringColor,
  attr: nameColor,
  attribute: nameColor,
  "built_in": nameColor,
  bullet: numberColor,
  comment: "#655e74",
  deletion: accentColor,
  doctag: "#655e74",
  keyword: keywordColor,
  literal: keywordColor,
  meta: "#655e74",
  name: nameColor,
  number: numberColor,
  operator: accentColor,
  property: accentColor,
  regexp: stringColor,
  section: nameColor,
  selector: nameColor,
  string: stringColor,
  subst: "#232036",
  symbol: accentColor,
  tag: nameColor,
  "template-variable": accentColor,
  title: nameColor,
  type: nameColor,
  variable: accentColor,
};

for (const [id, [, grammar]] of Object.entries(languages)) hljs.registerLanguage(id, grammar);

const byId = (id) => document.getElementById(id);
const languageBar = byId("languages");
const source = byId("source-code");
const mode = byId("mode");
const loadSampleButton = byId("load-sample");
const clearButton = byId("clear");
const undoButton = byId("undo");
const numberOption = byId("line-numbers");
const backgroundOption = byId("background");
const copyButton = byId("copy");
const preview = byId("preview");
const emptyPreview = byId("empty-preview");
const selectButton = byId("select-preview");
const copyStatus = byId("copy-status");
const editStatus = byId("edit-status");

let language = "yaml";
let isSample = true;
let previousEdit = null;
let output = null;
let copying = false;

function highlightedLines(value) {
  const parsed = document.createElement("template");
  parsed.innerHTML = hljs.highlight(value, { language, ignoreIllegals: true }).value;
  const lines = [document.createDocumentFragment()];

  function appendTokens(node, color) {
    if (node.nodeType === Node.TEXT_NODE) {
      for (const [index, part] of node.data.split("\n").entries()) {
        if (index) lines.push(document.createDocumentFragment());
        if (!part) continue;
        const line = lines.at(-1);
        if (color) {
          const span = document.createElement("span");
          span.style.color = color;
          span.textContent = part;
          line.append(span);
        } else {
          line.append(part);
        }
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const token = [...node.classList].find((name) => name.startsWith("hljs-"));
      for (const child of node.childNodes) appendTokens(child, tokenColors[token?.slice(5)] ?? color);
    }
  }

  for (const node of parsed.content.childNodes) appendTokens(node);
  return lines;
}

function formatCode(value, lines) {
  const pre = document.createElement("pre");
  pre.setAttribute("style", "margin:0;color:#232036;font-family:Menlo,Consolas,monospace;font-size:10pt;line-height:1.65;white-space:pre;tab-size:4;");
  const code = document.createElement("code");
  code.setAttribute("style", "font:inherit;white-space:inherit;");
  pre.append(code);

  const numbered = numberOption.checked;
  const width = String(lines.length).length;
  const lineLabel = (index) => String(index + 1).padStart(width);
  for (const [index, line] of lines.entries()) {
    if (index) code.append(document.createElement("br"));
    if (numbered) {
      const number = document.createElement("span");
      number.style.color = "#655e74";
      number.textContent = `${lineLabel(index)}  `.replaceAll(" ", "\u00a0");
      code.append(number);
    }
    code.append(line);
  }

  const plain = numbered
    ? value.split("\n").map((line, index) => `${lineLabel(index)}  ${line}`).join("\n")
    : value;

  if (!backgroundOption.checked) return { element: pre, plain };

  // Some rich-text importers keep cell shading but strip a background on <pre>.
  const table = document.createElement("table");
  table.setAttribute("style", "border-collapse:collapse;width:100%;");
  const cell = table.createTBody().insertRow().insertCell();
  cell.setAttribute("bgcolor", "#f0ebf9");
  cell.setAttribute("style", "background-color:#f0ebf9;padding:12px;border:0;");
  cell.append(pre);
  return { element: table, plain };
}

function setCopyStatus(message = "", state = "") {
  copyStatus.textContent = message;
  copyStatus.dataset.state = state;
  selectButton.hidden = state !== "error";
}

function render() {
  const value = source.value;
  const lines = value ? highlightedLines(value) : [];
  output = value ? formatCode(value, lines) : null;
  preview.replaceChildren(...(output ? [output.element] : []));
  preview.tabIndex = output ? 0 : -1;
  emptyPreview.hidden = Boolean(output);
  copyButton.disabled = clearButton.disabled = !output;
  loadSampleButton.disabled = isSample;
  undoButton.hidden = !previousEdit;
  setCopyStatus();

  mode.textContent = isSample ? "Sample" : value ? "Draft" : "Empty";
  byId("source-hint").textContent = isSample
    ? "Pasting replaces the sample."
    : value ? "Changes appear in the preview." : "Paste or type to get started.";
  byId("line-count").textContent = `${lines.length} ${lines.length === 1 ? "line" : "lines"}`;
  for (const button of languageBar.children) {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  }
}

function replaceCode(value, nextLanguage, sample, message) {
  if (value === source.value && language === nextLanguage && isSample === sample) return;
  previousEdit = { value: source.value, language, isSample };
  source.value = value;
  language = nextLanguage;
  isSample = sample;
  render();
  editStatus.textContent = message;
}

function loadSample(id) {
  const [name, , value] = languages[id];
  replaceCode(value, id, true, `${name} sample loaded. Choose Undo to restore the previous editor contents.`);
}

function selectPreview(selection) {
  if (!selection || !output) return false;
  const range = document.createRange();
  range.selectNode(output.element);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

function copyWithEvent(html, plain) {
  const selection = window.getSelection();
  const ranges = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange())
    : [];
  if (!selectPreview(selection)) return false;
  let wroteFormats = false;
  const writeFormats = (event) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData("text/html", html);
    event.clipboardData.setData("text/plain", plain);
    event.preventDefault();
    wroteFormats = true;
  };
  try {
    document.addEventListener("copy", writeFormats, { once: true });
    return document.execCommand("copy") && wroteFormats;
  } finally {
    document.removeEventListener("copy", writeFormats);
    selection.removeAllRanges();
    for (const range of ranges) selection.addRange(range);
  }
}

async function copyRichText() {
  if (!output || copying) return;
  const snapshot = output;
  const { element, plain } = snapshot;
  const html = element.outerHTML;
  let copied = false;
  copying = true;

  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      })]);
      copied = true;
    }
  } catch {
    // Permission and local-file behavior vary by browser. Try a rich copy event before manual selection.
  }

  if (!copied && output === snapshot) {
    try {
      copied = copyWithEvent(html, plain);
    } catch {
      // Some browsers disable the legacy clipboard command as well.
    }
  }

  copying = false;
  if (output !== snapshot) return;
  if (copied) {
    setCopyStatus("Copied with formatting.", "copied");
  } else {
    setCopyStatus("Couldn't copy automatically. Select the preview and copy it manually.", "error");
  }
}

for (const [id, [label]] of Object.entries(languages)) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.language = id;
  button.textContent = label;
  button.addEventListener("click", () => loadSample(id));
  languageBar.append(button);
}

source.addEventListener("paste", (event) => {
  if (!isSample) return;
  const value = event.clipboardData?.getData("text/plain");
  if (!value) return;
  event.preventDefault();
  replaceCode(value, language, false, "Pasted code replaced the sample.");
  source.setSelectionRange(source.value.length, source.value.length);
});
source.addEventListener("input", () => {
  isSample = false;
  previousEdit = null;
  render();
});
loadSampleButton.addEventListener("click", () => {
  loadSample(language);
  source.focus();
});
clearButton.addEventListener("click", () => {
  replaceCode("", language, false, "Editor cleared. Choose Undo to restore the previous editor contents.");
  source.focus();
});
undoButton.addEventListener("click", () => {
  if (!previousEdit) return;
  ({ language, isSample } = previousEdit);
  source.value = previousEdit.value;
  previousEdit = null;
  render();
  source.focus();
  editStatus.textContent = "Previous editor contents restored.";
});
for (const option of [numberOption, backgroundOption]) option.addEventListener("change", render);
copyButton.addEventListener("click", copyRichText);
selectButton.addEventListener("click", () => {
  preview.focus();
  if (selectPreview(window.getSelection())) {
    copyStatus.textContent = "Preview selected. Press ⌘C (or Ctrl+C) to copy, then paste in OneNote.";
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing || !(event.metaKey || event.ctrlKey) || !output) return;
  event.preventDefault();
  void copyRichText();
});

source.value = languages[language][2];
render();

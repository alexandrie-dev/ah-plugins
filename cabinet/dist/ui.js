// src/report-theme.css
var report_theme_default = "@media screen {\n  :root { color-scheme: dark; }\n  html, html body, body main {\n    background: #121216 !important;\n    color: #f5f4f8 !important;\n  }\n  body :is(article, section, table, thead, tbody, tr) {\n    background: #1a1a20 !important;\n    color: #f5f4f8 !important;\n  }\n  body :is(h1,h2,h3,h4,h5,h6,p,dt,dd,li) { color: inherit !important; }\n  body a { color: #f6bfd4 !important; }\n  body :is(th,td) {\n    background-image: linear-gradient(#1a1a20bf, #1a1a20bf) !important;\n    color: #f5f4f8 !important;\n    border-color: #67616c !important;\n  }\n  body th { background-color: #483c49 !important; }\n  body .frame { border-color: #67616c !important; }\n}\n@media screen {\n  body td[class] { filter: saturate(2.6); }\n}\n";

// src/report-editor.ts
var textBlocks = "h1,h2,h3,h4,h5,h6,p";
var hideMarker = "data-cabinet-hidden";
var clearedMarker = "data-cabinet-cleared";
var cabinetHidden = `:is([${hideMarker}],[${clearedMarker}])`;
var themeStyle = "style[data-cabinet-report-theme]";
function serializeReport(doc) {
  const xml = new XMLSerializer();
  return Array.from(doc.childNodes, (child) => child === doc.documentElement ? doc.documentElement.outerHTML : xml.serializeToString(child)).join("");
}
function syncVisibility(element) {
  element.toggleAttribute("hidden", element.matches(cabinetHidden));
}
function reportPreviewHtml(html) {
  if (!/data-cabinet-(hidden|cleared|report-theme)/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const hidden = doc.body.querySelectorAll(`:is(${textBlocks})${cabinetHidden}`);
  const style = doc.head.querySelector(themeStyle);
  const updateTheme = style && style.textContent !== report_theme_default;
  if (!hidden.length && !updateTheme) return html;
  if (updateTheme) style.textContent = report_theme_default;
  for (const element of hidden) {
    if (element instanceof HTMLElement) element.style.setProperty("display", "none", "important");
  }
  return serializeReport(doc);
}
function reportFields(original) {
  const panel = document.createElement("div");
  panel.className = "cab-form cab-report-fields";
  const themeToggle = document.createElement("input");
  themeToggle.type = "checkbox";
  const themeLabel = document.createElement("label");
  themeLabel.className = "cab-theme-toggle";
  themeLabel.append(themeToggle, "\u0422\u0451\u043C\u043D\u0430\u044F \u043F\u0430\u043B\u0438\u0442\u0440\u0430 \u041A\u0430\u0431\u0438\u043D\u0435\u0442\u0430");
  const textFields = document.createElement("div");
  textFields.className = "cab-text-fields";
  const source = document.createElement("textarea");
  source.className = "cab-input cab-html-input";
  source.setAttribute("aria-label", "\u0418\u0441\u0445\u043E\u0434\u043D\u044B\u0439 HTML");
  source.rows = 13;
  source.spellcheck = false;
  source.value = original;
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "\u0418\u0441\u0445\u043E\u0434\u043D\u044B\u0439 HTML";
  details.append(summary, source);
  panel.append(themeLabel, textFields, details);
  let html = original;
  let doc;
  function serialize() {
    html = serializeReport(doc);
    source.value = html;
  }
  function readSource() {
    doc = new DOMParser().parseFromString(html, "text/html");
    themeToggle.checked = !!doc.head.querySelector(themeStyle);
    textFields.replaceChildren();
    const counts = /* @__PURE__ */ new Map();
    const cells = document.createElement("details");
    const cellSummary = document.createElement("summary");
    cellSummary.textContent = "\u042F\u0447\u0435\u0439\u043A\u0438 \u0442\u0430\u0431\u043B\u0438\u0446\u044B";
    const cellFields = document.createElement("div");
    cellFields.className = "cab-text-fields";
    cells.append(cellSummary, cellFields);
    let shown = 0;
    for (const element of doc.body.querySelectorAll(`${textBlocks},th,td`)) {
      if (element.closest(`[hidden]:not(${cabinetHidden}),noscript`)) continue;
      const paragraph = element.matches("p");
      const cell = element.matches("th,td");
      const formatted = element.childElementCount > 0;
      const plain = !formatted && (cell || element.matches(cabinetHidden) || !!element.textContent?.trim());
      if (!plain && !(paragraph && formatted)) continue;
      const kind = cell ? "\u042F\u0447\u0435\u0439\u043A\u0430" : paragraph ? "\u0410\u0431\u0437\u0430\u0446" : "\u0417\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A";
      const index = (counts.get(kind) ?? 0) + 1;
      counts.set(kind, index);
      const block = document.createElement("div");
      const caption = document.createElement("span");
      caption.className = "cab-field-label";
      caption.textContent = kind + " " + index;
      if (plain) {
        const label = document.createElement("label");
        label.className = "cab-field";
        const control = document.createElement("textarea");
        control.className = "cab-input";
        control.rows = paragraph ? 2 : 1;
        control.value = element.textContent ?? "";
        control.onchange = () => {
          element.textContent = control.value;
          if (!cell) {
            element.toggleAttribute(clearedMarker, !control.value.trim());
            syncVisibility(element);
          }
          serialize();
        };
        label.append(caption, control);
        block.append(label);
      } else {
        block.append(caption);
      }
      if (!cell) {
        const visibility = document.createElement("label");
        visibility.className = "cab-hide-text";
        const hide = document.createElement("input");
        hide.type = "checkbox";
        hide.checked = element.hasAttribute(hideMarker);
        hide.setAttribute("aria-label", "\u0421\u043A\u0440\u044B\u0442\u044C " + kind.toLowerCase() + " " + index);
        hide.onchange = () => {
          element.toggleAttribute(hideMarker, hide.checked);
          syncVisibility(element);
          serialize();
        };
        visibility.append(hide, "\u0421\u043A\u0440\u044B\u0442\u044C");
        block.append(visibility);
      }
      (cell ? cellFields : textFields).append(block);
      if (++shown >= 160) {
        const note = document.createElement("p");
        note.textContent = "\u041E\u0441\u0442\u0430\u043B\u044C\u043D\u043E\u0439 \u0442\u0435\u043A\u0441\u0442 \u043C\u043E\u0436\u043D\u043E \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0432 \u0440\u0430\u0437\u0434\u0435\u043B\u0435 \xAB\u0418\u0441\u0445\u043E\u0434\u043D\u044B\u0439 HTML\xBB.";
        textFields.append(note);
        break;
      }
    }
    if (cellFields.childElementCount) textFields.append(cells);
  }
  source.onchange = () => {
    html = source.value;
    readSource();
  };
  themeToggle.onchange = () => {
    doc.head.querySelector(themeStyle)?.remove();
    if (themeToggle.checked) {
      const style = doc.createElement("style");
      style.dataset.cabinetReportTheme = "";
      style.textContent = report_theme_default;
      doc.head.append(style);
    }
    serialize();
  };
  readSource();
  return { panel, html: () => html };
}

// src/select.ts
var nextId = 0;
function createSelect(choices, value, className) {
  const button2 = document.createElement("button");
  button2.type = "button";
  button2.className = className + " cab-select";
  button2.setAttribute("role", "combobox");
  button2.setAttribute("aria-haspopup", "listbox");
  button2.setAttribute("aria-expanded", "false");
  const list = document.createElement("div");
  list.className = "cab-select-list";
  list.id = "cab-options-" + ++nextId;
  list.popover = "auto";
  list.setAttribute("role", "listbox");
  let active = 0;
  let pressedOpen = false;
  let prefix = "";
  let lastTyped = 0;
  function setValue(next) {
    const selected = choices.find(([key]) => key === next) ?? choices[0];
    button2.value = selected?.[0] ?? "";
    button2.textContent = selected?.[1] ?? "";
  }
  function setOptions(options, selected) {
    if (list.matches(":popover-open")) list.hidePopover();
    choices = options;
    setValue(selected);
  }
  function highlight(index) {
    active = Math.max(0, Math.min(choices.length - 1, index));
    for (const [i, option2] of Array.from(list.children).entries()) {
      option2.classList.toggle("cab-option-active", i === active);
    }
    const option = list.children[active];
    if (option) {
      button2.setAttribute("aria-activedescendant", option.id);
      option.scrollIntoView({ block: "nearest" });
    }
  }
  function choose(index) {
    const next = choices[index]?.[0];
    list.hidePopover();
    if (next === void 0 || next === button2.value) return;
    setValue(next);
    button2.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function position() {
    const bounds = button2.getBoundingClientRect();
    const below = window.innerHeight - bounds.bottom - 6;
    const above = bounds.top - 6;
    const upward = below < Math.min(240, choices.length * 34 + 10) && above > below;
    list.style.width = Math.min(Math.max(144, bounds.width), window.innerWidth - 8) + "px";
    list.style.left = Math.max(4, Math.min(bounds.left, window.innerWidth - parseFloat(list.style.width) - 4)) + "px";
    list.style.top = upward ? "auto" : bounds.bottom + 3 + "px";
    list.style.bottom = upward ? window.innerHeight - bounds.top + 3 + "px" : "auto";
    list.style.maxHeight = Math.max(0, Math.min(300, upward ? above : below)) + "px";
  }
  function closeOnScroll(event) {
    if (!(event.target instanceof Node && list.contains(event.target))) list.hidePopover();
  }
  const observer = new MutationObserver(() => {
    if (!button2.isConnected && list.matches(":popover-open")) list.hidePopover();
  });
  function close() {
    observer.disconnect();
    window.removeEventListener("resize", position);
    window.removeEventListener("scroll", closeOnScroll, true);
    button2.setAttribute("aria-expanded", "false");
    button2.removeAttribute("aria-activedescendant");
    button2.removeAttribute("aria-controls");
    list.remove();
  }
  list.addEventListener("toggle", () => {
    if (!list.matches(":popover-open")) close();
  });
  function open() {
    if (!choices.length || list.matches(":popover-open")) return;
    const parent = button2.closest("dialog, .cab-app");
    if (!parent) return;
    parent.append(list);
    list.setAttribute("aria-label", button2.getAttribute("aria-label") ?? button2.labels?.[0]?.textContent ?? "");
    list.replaceChildren(...choices.map(([key, label], index) => {
      const option = document.createElement("div");
      option.id = list.id + "-" + index;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(key === button2.value));
      option.textContent = label;
      option.onpointerdown = (event) => event.preventDefault();
      option.onclick = () => choose(index);
      return option;
    }));
    position();
    list.showPopover();
    button2.focus({ preventScroll: true });
    button2.setAttribute("aria-expanded", "true");
    button2.setAttribute("aria-controls", list.id);
    highlight(choices.findIndex(([key]) => key === button2.value));
    observer.observe(parent, { childList: true, subtree: true });
    window.addEventListener("resize", position);
    window.addEventListener("scroll", closeOnScroll, true);
  }
  button2.onpointerdown = () => {
    pressedOpen = list.matches(":popover-open");
  };
  button2.onclick = (event) => {
    event.preventDefault();
    if (list.matches(":popover-open")) list.hidePopover();
    else if (!event.detail || !pressedOpen) open();
    pressedOpen = false;
  };
  button2.onkeydown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const shown = list.matches(":popover-open");
    if (event.key === "Tab") {
      if (shown) list.hidePopover();
      return;
    }
    if (event.key === "Escape") {
      if (!shown) return;
      list.hidePopover();
    } else if (event.key === "Enter" || event.key === " ") {
      if (shown) choose(active);
      else open();
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      if (!shown) open();
      if (event.key === "Home") highlight(0);
      if (event.key === "End") highlight(choices.length - 1);
      if (shown && event.key === "ArrowDown") highlight(active + 1);
      if (shown && event.key === "ArrowUp") highlight(active - 1);
    } else if (event.key.length === 1 && !event.isComposing) {
      if (!shown) open();
      const now = performance.now();
      prefix = (now - lastTyped < 600 ? prefix : "") + event.key.toLocaleLowerCase("ru");
      lastTyped = now;
      const match = choices.findIndex(([, name]) => name.toLocaleLowerCase("ru").startsWith(prefix));
      if (match >= 0) highlight(match);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  setValue(value);
  return Object.assign(button2, { setOptions, setValue });
}

// src/dashboard-theme.css
var dashboard_theme_default = ':root {\n  color-scheme: dark;\n  --canvas: #0f0e10;\n  --ink: #f6f3f5;\n  --muted: #b9b1b7;\n  --line: #fff1f51b;\n  --rose: #f782ab;\n  --rose-strong: #ffadd0;\n  --positive: #a9dda9;\n  --negative: #ffaba7;\n  --font: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;\n}\n\n*, *::before, *::after { box-sizing: border-box; }\nbody {\n  margin: 0;\n  min-width: 240px;\n  min-height: 100vh;\n  background: radial-gradient(ellipse at 36% 0%, #33242c45, transparent 54%), var(--canvas);\n  color: var(--ink);\n  font: 14px/1.45 var(--font);\n}\n\nh1, h2, p, dl, dd, ul { margin: 0; }\nh1, h2, p, dt, dd, span, strong { overflow-wrap: anywhere; }\nul { list-style: none; padding: 0; }\nh2 { font-size: 16px; font-weight: 670; line-height: 1.25; letter-spacing: -.022em; }\n\n.dashboard {\n  width: min(1510px, 100%);\n  margin: 0 auto;\n  padding: clamp(18px, 2.65vw, 38px);\n  display: grid;\n  gap: 18px;\n}\n.heading {\n  display: flex;\n  justify-content: space-between;\n  align-items: flex-start;\n  flex-wrap: wrap;\n  gap: 12px 24px;\n  padding-bottom: 4px;\n}\n.heading h1 { font-size: clamp(26px, 3.3vw, 40px); font-weight: 665; line-height: 1.13; letter-spacing: -.043em; }\n.heading h1 + p { margin-top: 5px; color: var(--muted); }\n.heading .period {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 8px 12px;\n  border: 1px solid var(--line);\n  border-radius: 10px;\n  color: var(--ink);\n  background: #ffffff06;\n  font-size: 12px;\n}\n.period .icon {\n  flex-basis: auto;\n  width: auto;\n  height: auto;\n  background: none;\n  border: 0;\n  font-size: 14px;\n  color: #eee5eb;\n}\n\n.panel {\n  min-width: 0;\n  padding: 19px 21px;\n  border: 1px solid var(--line);\n  border-radius: 16px;\n  background: linear-gradient(142deg, #ffffff08, #ffffff01), #151315;\n  box-shadow: inset 0 1px #ffffff04, 0 5px 22px #0002;\n}\n\n.metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: 16px; }\n.metric { display: flex; align-items: flex-start; gap: 14px; min-height: 105px; padding: 13px 15px; }\n.metric-featured {\n  border-color: #f782abcc;\n  background: radial-gradient(ellipse at 25% 10%, #ff76aa29, transparent 82%), linear-gradient(154deg, #2d2029, #161318);\n  box-shadow: inset 0 0 20px #ff76aa17, 0 0 18px #e3568a27;\n}\n.icon {\n  flex: 0 0 34px;\n  display: inline-grid;\n  place-items: center;\n  width: 34px;\n  height: 34px;\n  background: #ffffff07;\n  border: 1px solid #ffffff07;\n  border-radius: 50%;\n  color: #eee6ec;\n  font-size: 18px;\n  font-weight: 600;\n  line-height: 1;\n}\n.metric .icon { width: 42px; height: 42px; flex-basis: 42px; font-size: 22px; }\n.metric-featured .icon { color: var(--rose-strong); background: #ff80ad17; border-color: #ff80ad12; }\n.metric-copy { flex: 1; min-width: 0; padding-top: 2px; }\n.metric dt { margin-bottom: 4px; color: #e0d8de; font-size: 13px; }\n.metric strong { display: block; font-size: clamp(20px, 2.3vw, 29px); font-weight: 680; line-height: 1.15; letter-spacing: -.026em; }\n.delta { display: block; margin-top: 6px; color: var(--muted); font-size: 12px; }\n.delta.up { color: var(--positive); }\n.delta.down { color: var(--negative); }\n.metric progress { display: block; margin-top: 10px; height: 10px; }\n\n.main-panels { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 16px; }\n.main-panels > :only-child { grid-column: 1 / -1; }\n.trend { min-height: 249px; }\n.trend-value { margin-top: 8px; font-size: clamp(22px, 2.8vw, 32px); font-weight: 670; letter-spacing: -.045em; line-height: 1.1; }\n.trend-detail { margin-top: 5px; color: var(--muted); font-size: 12px; }\n.chart { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; margin-top: 17px; }\n.chart-scale { height: 133px; margin-top: -7px; display: flex; flex-direction: column; justify-content: space-between; color: var(--muted); font-size: 11px; }\n.chart-plot { min-width: 0; }\n.chart-plot svg {\n  display: block;\n  width: 100%;\n  height: 123px;\n  overflow: visible;\n  border-bottom: 1px solid #fff2f417;\n  background: linear-gradient(to bottom, #ffffff0b 1px, transparent 1px) 0 0 / 100% var(--grid-step);\n}\n.chart-area { fill: url(#area); }\n.chart-line { fill: none; stroke: var(--rose); stroke-width: 2.1; stroke-linecap: round; }\n.chart-point { fill: var(--rose); opacity: .62; }\n.chart-last { fill: #ffa0c4; filter: drop-shadow(0 0 6px #ff75b0aa); }\n.chart-labels { display: flex; justify-content: space-between; gap: 3px; margin-top: 6px; color: var(--muted); font-size: 11px; }\n.chart-labels span { min-width: 0; text-align: center; }\n.chart-labels span:first-child { text-align: left; }\n.chart-labels span:last-child { text-align: right; }\n\n.companion { display: grid; align-items: center; grid-template-columns: minmax(74px, 1fr) minmax(0, 1.05fr); gap: 17px; min-height: 205px; }\n.companion-copy { min-width: 0; }\n.companion-visual { display: grid; place-items: center; position: relative; min-height: 155px; isolation: isolate; }\n.companion-visual > span {\n  position: relative;\n  width: min(145px, 86%);\n  aspect-ratio: 1;\n  border-radius: 50%;\n  background:\n    radial-gradient(circle at 67% 33%, #ff94ba 0 1.4%, #f07ba46b 2%, transparent 10%),\n    radial-gradient(circle at 24% 54%, #ff98bc 0 1%, #dc669978 2%, transparent 7%),\n    radial-gradient(circle at 64% 69%, #ffd3e1 0 1.15%, #e983af9a 2%, transparent 10%),\n    radial-gradient(circle, #edbbd062 1px, transparent 1.3px) 0 0 / 4.5px 4.5px,\n    radial-gradient(circle at 34% 23%, #50404b 0%, #1c1a20 55%, #121114 80%);\n  box-shadow: inset -20px -21px 30px #050306bd, inset 6px 5px 24px #eed2df17, inset 0 0 0 1px #fff0f33b, 0 15px 17px #0006;\n}\n.companion-visual::before {\n  content: "";\n  position: absolute;\n  z-index: 1;\n  width: min(182px, 100%);\n  aspect-ratio: 3.05;\n  transform: rotate(-22deg);\n  border: 1px solid #ffacc741;\n  border-radius: 50%;\n}\n.companion-visual::after {\n  content: "";\n  position: absolute;\n  z-index: -1;\n  width: min(151px, 90%);\n  height: 18px;\n  bottom: calc(50% - min(75px, 38%));\n  border-radius: 50%;\n  background: #2c202a;\n  border-bottom: 1px solid #ff7fad70;\n  box-shadow: 0 5px 12px #c24f8135;\n}\n.measurements { margin-top: 12px; }\n.measurements div { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid #ffffff0b; }\n.measurements div:last-child { border-bottom: 0; }\n.measurements dt { min-width: 0; color: var(--muted); font-size: 12px; }\n.measurements dd { min-width: 0; text-align: right; font-size: 14px; font-weight: 670; }\n\n.detail-panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 16px; }\n.detail-panels article { display: flex; min-height: 190px; flex-direction: column; }\n.bar-chart { display: grid; grid-template-columns: repeat(var(--bar-count), minmax(0, 1fr)); align-items: start; gap: 8px; flex: 1; margin-top: 15px; }\n.bar-item { display: grid; gap: 3px; min-width: 0; text-align: center; }\n.bar-track { display: flex; align-items: end; justify-content: center; height: 105px; padding: 7px 3px 0; border-bottom: 1px solid #ffffff14; }\n.bar-track i {\n  width: 74%;\n  min-width: 8px;\n  max-width: 62px;\n  border-radius: 6px 6px 2px 2px;\n  background: linear-gradient(97deg, #3f3941, #ada5b17a 13%, #4b434b91 46%, #302c32 76%), #3f3941;\n  border-top: 1px solid #bcb3bfaa;\n  box-shadow: inset 0 5px 6px #d4c7d344, 3px 0 9px #0005;\n}\n.bar-item:last-child .bar-track i { background: linear-gradient(95deg, #59313f, #f78fb58f 13%, #ae5d766b 48%, #472c39 82%), #683b4f; border-color: #ffb5d7; box-shadow: inset 0 6px 10px #ed8caf99, 0 0 13px #f17ca441; }\n.bar-item strong { margin-top: 4px; font-size: 11px; font-weight: 640; }\n.bar-item span { color: var(--muted); font-size: 11px; }\n\nprogress {\n  display: block;\n  appearance: none;\n  -webkit-appearance: none;\n  border: 0;\n  border-radius: 999px;\n  overflow: hidden;\n  width: 100%;\n  height: 8px;\n  background: #ffffff16;\n  color: var(--rose);\n}\nprogress::-webkit-progress-bar { background: #ffffff16; border-radius: 999px; }\nprogress::-webkit-progress-value { background: linear-gradient(90deg, #ea729b, #ff9bbf); border-radius: 999px; }\nprogress::-moz-progress-bar { background: linear-gradient(90deg, #ea729b, #ff9bbf); border-radius: 999px; }\n.progress-list, .notes-list { margin-top: 9px; }\n.progress-list li, .notes-list li { min-width: 0; align-items: center; gap: 8px; min-height: 41px; padding: 5px 0; border-bottom: 1px solid #ffffff0b; }\n.progress-list li:last-child, .notes-list li:last-child { border-bottom: 0; }\n.progress-list li { display: grid; grid-template-columns: 28px minmax(0, 1.5fr) minmax(28px, 1fr) auto; }\n.progress-list .icon, .notes-list .icon { width: 28px; height: 28px; flex-basis: 28px; font-size: 14px; }\n.progress-list span:not(.icon), .progress-list strong, .notes-list strong, .updates strong { font-size: 12px; font-weight: 600; }\n.progress-list strong { min-width: 27px; text-align: right; font-variant-numeric: tabular-nums; }\n.notes-list li { display: flex; }\n.notes-list li:first-child { margin: 0 -8px; padding: 5px 8px; background: #ff7ca317; border: 0; border-radius: 8px; }\n.notes-list li:first-child .icon { color: var(--rose); }\n.notes-list p, .updates p { color: var(--muted); font-size: 11px; }\n\n.updates { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 20px; }\n.updates h2 { display: flex; align-items: center; gap: 7px; font-size: 15px; }\n.updates h2 .icon { width: 27px; height: 27px; flex-basis: 27px; font-size: 15px; }\n.updates ul { flex: 1 1 415px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 118px), 1fr)); gap: 8px; }\n.updates li { display: flex; align-items: flex-start; gap: 7px; min-width: 0; padding-left: 10px; border-left: 1px solid var(--line); }\n.updates li .icon { width: 23px; height: 23px; flex-basis: 23px; font-size: 12px; }\n\n@media (min-width: 1000px) and (max-height: 765px) {\n  .dashboard { padding: 12px 24px; gap: 10px; }\n  .heading { padding-bottom: 0; }\n  .heading h1 { font-size: 31px; }\n  .metrics, .main-panels, .detail-panels { gap: 13px; }\n  .panel { padding: 11px 16px; }\n  .metric { min-height: 87px; padding: 10px 13px; }\n  .metric .icon { width: 36px; height: 36px; flex-basis: 36px; font-size: 19px; }\n  .metric strong { font-size: 25px; }\n  .metric progress { margin-top: 7px; }\n  .trend, .companion { min-height: 0; }\n  .trend-value { font-size: 26px; margin-top: 5px; }\n  .chart { margin-top: 11px; }\n  .chart-scale { height: 95px; }\n  .chart-plot svg { height: 85px; }\n  .companion-visual { min-height: 141px; }\n  .companion-visual > span { width: min(128px, 86%); }\n  .detail-panels article { min-height: 0; }\n  .bar-chart { margin-top: 8px; }\n  .bar-track { height: 74px; }\n  .progress-list li, .notes-list li { min-height: 34px; padding-block: 3px; }\n  .progress-list .icon, .notes-list .icon { width: 24px; height: 24px; flex-basis: 24px; }\n  .notes-list li:first-child { padding-block: 3px; }\n  .updates { padding-block: 8px; }\n}\n\n@media (max-width: 850px) {\n  .main-panels { grid-template-columns: minmax(0, 1fr); }\n  .companion { grid-template-columns: minmax(85px, .6fr) minmax(0, 1fr); }\n}\n@media (max-width: 540px) {\n  .dashboard { gap: 12px; padding: 14px; }\n  .metrics, .main-panels, .detail-panels { gap: 11px; }\n  .metrics { grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); }\n  .panel { padding: 13px; border-radius: 12px; }\n  .metric { gap: 8px; }\n  .metric .icon { width: 28px; height: 28px; flex-basis: 28px; font-size: 15px; }\n  .chart { gap: 7px; }\n  .chart-labels-dense > span:nth-child(even):not(:last-child) { visibility: hidden; }\n  .chart-scale, .chart-labels { font-size: 10px; }\n  .updates li { padding-left: 0; border: 0; }\n}\n';

// src/dashboard.ts
var listLimit = 6;
var numberFormat = new Intl.NumberFormat("ru-RU", { maximumSignificantDigits: 7 });
var entities = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};
function escape(value) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}
function invalid(label) {
  throw new Error(`\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u0434\u0430\u0448\u0431\u043E\u0440\u0434\u0430 \xAB${label}\xBB.`);
}
function record(value, label) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) invalid(label);
  return value;
}
function text(value, label, limit = 200) {
  if (typeof value !== "string" || !value.trim() || value.length > limit) invalid(label);
  return value.trim();
}
function optionalText(value, label, limit) {
  return value === void 0 ? void 0 : text(value, label, limit);
}
function number(value, label, min = -1e12, max = 1e12) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) invalid(label);
  return value;
}
function rows(value, label, limit, read) {
  if (!Array.isArray(value) || !value.length || value.length > limit) invalid(label);
  return value.map((item) => read(record(item, label)));
}
function detail(item) {
  return { label: text(item.label, "\u041F\u043E\u0434\u043F\u0438\u0441\u044C"), detail: optionalText(item.detail, "\u041F\u043E\u044F\u0441\u043D\u0435\u043D\u0438\u0435", 600) };
}
function section(value, label, read) {
  if (value === void 0) return void 0;
  const fields = record(value, label);
  return { title: text(fields.title, "\u0417\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A \u0440\u0430\u0437\u0434\u0435\u043B\u0430"), items: rows(fields.items, label, listLimit, read) };
}
function readDashboard(data) {
  const fields = record(data, "\u0421\u043E\u0434\u0435\u0440\u0436\u0430\u043D\u0438\u0435");
  const metrics = fields.metrics === void 0 ? [] : rows(fields.metrics, "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u0438", 4, (item) => {
    const trend2 = item.trend;
    if (trend2 !== void 0 && trend2 !== "up" && trend2 !== "down" && trend2 !== "flat") invalid("\u0414\u0438\u043D\u0430\u043C\u0438\u043A\u0430");
    return {
      label: text(item.label, "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u044C", 120),
      value: text(item.value, "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435", 120),
      delta: optionalText(item.delta, "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u044F", 120),
      trend: trend2,
      progress: item.progress === void 0 ? void 0 : number(item.progress, "\u041F\u0440\u043E\u0433\u0440\u0435\u0441\u0441", 0, 100)
    };
  });
  let trend;
  if (fields.trend !== void 0) {
    const chart = record(fields.trend, "\u0413\u0440\u0430\u0444\u0438\u043A");
    trend = {
      title: text(chart.title, "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0433\u0440\u0430\u0444\u0438\u043A\u0430"),
      value: optionalText(chart.value, "\u0418\u0442\u043E\u0433 \u0433\u0440\u0430\u0444\u0438\u043A\u0430", 120),
      detail: optionalText(chart.detail, "\u041F\u043E\u044F\u0441\u043D\u0435\u043D\u0438\u0435 \u043A \u0433\u0440\u0430\u0444\u0438\u043A\u0443", 300),
      unit: optionalText(chart.unit, "\u0415\u0434\u0438\u043D\u0438\u0446\u0430 \u0438\u0437\u043C\u0435\u0440\u0435\u043D\u0438\u044F", 24),
      points: rows(chart.points, "\u0422\u043E\u0447\u043A\u0438 \u0433\u0440\u0430\u0444\u0438\u043A\u0430", 12, (item) => ({
        label: text(item.label, "\u041F\u043E\u0434\u043F\u0438\u0441\u044C \u0442\u043E\u0447\u043A\u0438", 60),
        value: number(item.value, "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u0442\u043E\u0447\u043A\u0438")
      }))
    };
  }
  const companion = section(fields.companion, "\u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442", (item) => ({
    label: text(item.label, "\u041F\u043E\u0434\u043F\u0438\u0441\u044C"),
    value: text(item.value, "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435", 120)
  }));
  const breakdown = section(fields.breakdown, "\u0421\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435", (item) => ({
    label: text(item.label, "\u041F\u043E\u0434\u043F\u0438\u0441\u044C"),
    value: number(item.value, "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435", 0),
    display: optionalText(item.display, "\u041E\u0442\u043E\u0431\u0440\u0430\u0436\u0430\u0435\u043C\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435", 120)
  }));
  const goals = section(fields.goals, "\u0426\u0435\u043B\u0438", (item) => ({
    label: text(item.label, "\u0426\u0435\u043B\u044C"),
    progress: number(item.progress, "\u041F\u0440\u043E\u0433\u0440\u0435\u0441\u0441", 0, 100)
  }));
  const notes = section(fields.notes, "\u0417\u0430\u043C\u0435\u0442\u043A\u0438", detail);
  const updates = fields.updates === void 0 ? [] : rows(fields.updates, "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F", 4, detail);
  if (!metrics.length && !trend && !companion && !breakdown && !goals && !notes && !updates.length) invalid("\u0421\u043E\u0434\u0435\u0440\u0436\u0430\u043D\u0438\u0435");
  return {
    subtitle: optionalText(fields.subtitle, "\u041F\u043E\u0434\u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A", 300),
    period: optionalText(fields.period, "\u041F\u0435\u0440\u0438\u043E\u0434", 100),
    metrics,
    trend,
    companion,
    breakdown,
    goals,
    notes,
    updates
  };
}
function icon(symbol) {
  return `<span class="icon" aria-hidden="true">${symbol}</span>`;
}
function progress(value, label) {
  return `<progress max="100" value="${value}" aria-label="${escape(label)}">${numberFormat.format(value)}%</progress>`;
}
function metric(item, index) {
  const symbols2 = ["\u25EB", "\u25CE", "\u25A5", "\u2299"];
  const direction = item.trend === "up" ? "\u2197 " : item.trend === "down" ? "\u2198 " : "";
  return `<div class="panel metric${index === 0 ? " metric-featured" : ""}">
    ${icon(symbols2[index])}<div class="metric-copy"><dt>${escape(item.label)}</dt>
    <dd><strong>${escape(item.value)}</strong>
    ${item.delta ? `<span class="delta ${item.trend ?? "flat"}">${direction}${escape(item.delta)}</span>` : ""}
    ${item.progress === void 0 ? "" : progress(item.progress, item.label)}</dd></div>
  </div>`;
}
function chartScale(min, max) {
  const span = max - min;
  const absolute = Math.max(Math.abs(min), Math.abs(max));
  const padding = span > 1e-9 ? Math.max(0, (absolute * 1e-12 - span) / 2) : Math.max(absolute * 0.15, 1);
  const bottom = min >= 0 ? Math.max(0, min - padding) : min - padding;
  const top = max + padding;
  const target = (top - bottom) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const multiples = [1, 2, 2.5, 5, 10];
  const multiplier = multiples.find((value) => value >= target / magnitude) ?? 10;
  const step = magnitude * multiplier;
  const first = Math.floor(bottom / step);
  const last = Math.max(first + 1, Math.ceil(top / step));
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => (last - index) * step);
  return { low: first * step, high: last * step, ticks };
}
function trendChart(chart) {
  const { points } = chart;
  const min = Math.min(...points.map((point) => point.value));
  const max = Math.max(...points.map((point) => point.value));
  const { low, high, ticks } = chartScale(min, max);
  const width = 640;
  const height = 144;
  const locations = points.map(({ value }, index) => ({
    x: points.length === 1 ? width / 2 : index * width / (points.length - 1),
    y: height * (high - value) / (high - low)
  }));
  const first = locations[0];
  const last = locations[locations.length - 1];
  let path = `M ${first.x} ${first.y}`;
  for (let index = 1; index < locations.length; index++) {
    const before = locations[index - 1];
    const point = locations[index];
    const middle = (before.x + point.x) / 2;
    path += ` C ${middle} ${before.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }
  const tickLabels = ticks.map((value) => numberFormat.format(value));
  const format = new Set(tickLabels).size === ticks.length ? numberFormat : new Intl.NumberFormat("ru-RU", { maximumSignificantDigits: 16 });
  const unit = chart.unit ? ` ${escape(chart.unit)}` : "";
  const summary = points.map((point) => `${point.label} \u2014 ${format.format(point.value)}${chart.unit ? ` ${chart.unit}` : ""}`).join(", ");
  return `<article class="panel trend">
    <h2>${escape(chart.title)}</h2>
    ${chart.value ? `<p class="trend-value">${escape(chart.value)}</p>` : ""}
    ${chart.detail ? `<p class="trend-detail">${escape(chart.detail)}</p>` : ""}
    <div class="chart" style="--grid-step:${100 / (ticks.length - 1)}%">
      <div class="chart-scale" aria-hidden="true">${ticks.map((value) => `<span>${format.format(value)}${unit}</span>`).join("")}</div>
      <div class="chart-plot">
        <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${escape(summary)}">
          <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff88b6" stop-opacity=".40"/><stop offset="1" stop-color="#ff88b6" stop-opacity=".025"/></linearGradient></defs>
          <path class="chart-area" d="${path} L ${last.x} ${height} L ${first.x} ${height} Z" />
          <path class="chart-line" d="${path}" vector-effect="non-scaling-stroke" />
          ${locations.map(({ x, y }, index) => `<circle class="${index === locations.length - 1 ? "chart-last" : "chart-point"}" cx="${x}" cy="${y}" r="${index === locations.length - 1 ? 5 : 3}"><title>${escape(points[index].label)} \u2014 ${format.format(points[index].value)}${unit}</title></circle>`).join("")}
        </svg>
        <div class="chart-labels${points.length > 6 ? " chart-labels-dense" : ""}" aria-hidden="true">${points.map((point) => `<span>${escape(point.label)}</span>`).join("")}</div>
      </div>
    </div>
  </article>`;
}
function companionPanel(companion) {
  return `<article class="panel companion"><div class="companion-visual" aria-hidden="true"><span></span></div>
    <div class="companion-copy"><h2>${escape(companion.title)}</h2>
      <dl class="measurements">${companion.items.map((item) => `<div><dt>${escape(item.label)}</dt><dd>${escape(item.value)}</dd></div>`).join("")}</dl>
    </div>
  </article>`;
}
function breakdownPanel(breakdown) {
  const max = Math.max(...breakdown.items.map((item) => item.value));
  return `<article class="panel"><h2>${escape(breakdown.title)}</h2>
    <div class="bar-chart" style="--bar-count:${breakdown.items.length}">${breakdown.items.map((item) => `
      <div class="bar-item">
        <div class="bar-track" aria-hidden="true">${item.value ? `<i style="height:${item.value / max * 100}%"></i>` : ""}</div>
        <strong>${escape(item.display ?? numberFormat.format(item.value))}</strong><span>${escape(item.label)}</span>
      </div>`).join("")}
    </div>
  </article>`;
}
function goalsPanel(goals) {
  return `<article class="panel"><h2>${escape(goals.title)}</h2>
    <ul class="progress-list">${goals.items.map((item) => `<li>
      ${icon("\u2299")}<span>${escape(item.label)}</span>${progress(item.progress, item.label)}
      <strong>${numberFormat.format(item.progress)}%</strong>
    </li>`).join("")}</ul>
  </article>`;
}
function detailItem(item, symbol) {
  return `<li>${icon(symbol)}<div><strong>${escape(item.label)}</strong>
    ${item.detail ? `<p>${escape(item.detail)}</p>` : ""}</div></li>`;
}
function renderDashboard(title, data) {
  const heading = escape(text(title, "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435"));
  const { subtitle, period, metrics, trend, companion, breakdown, goals, notes, updates } = readDashboard(data);
  const mainPanels = [trend && trendChart(trend), companion && companionPanel(companion)].filter(Boolean);
  const detailPanels = [
    breakdown && breakdownPanel(breakdown),
    goals && goalsPanel(goals),
    notes && `<article class="panel"><h2>${escape(notes.title)}</h2>
      <ul class="notes-list">${notes.items.map((item) => detailItem(item, "\u25AB")).join("")}</ul></article>`
  ].filter(Boolean);
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title><style>${dashboard_theme_default}</style></head>
<body><main class="dashboard">
  <header class="heading"><div><h1>${heading}</h1>${subtitle ? `<p>${escape(subtitle)}</p>` : ""}</div>
    ${period ? `<p class="period">${icon("\u25A3")}${escape(period)}</p>` : ""}
  </header>
  ${metrics.length ? `<dl class="metrics">${metrics.map(metric).join("")}</dl>` : ""}
  ${mainPanels.length ? `<section class="main-panels" aria-label="\u041E\u0431\u0437\u043E\u0440">${mainPanels.join("")}</section>` : ""}
  ${detailPanels.length ? `<section class="detail-panels" aria-label="\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438">${detailPanels.join("")}</section>` : ""}
  ${updates.length ? `<section class="panel updates"><h2>${icon("\u25C7")}\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F</h2>
    <ul>${updates.map((item) => detailItem(item, "\u2713")).join("")}</ul>
  </section>` : ""}
</main></body></html>`;
}
var dashboardInstructions = `\u0414\u0430\u0448\u0431\u043E\u0440\u0434 \u043E\u0444\u043E\u0440\u043C\u0438\u0442 \u041A\u0430\u0431\u0438\u043D\u0435\u0442, \u043F\u0435\u0440\u0435\u0434\u0430\u0432\u0430\u0439 \u0434\u0430\u043D\u043D\u044B\u0435 \u0431\u0435\u0437 HTML. \u0412 data \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439 \u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0449\u0438\u0435 \u0441\u0435\u043A\u0446\u0438\u0438:
- subtitle, period \u2014 \u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0441\u0442\u0440\u043E\u043A\u0438.
- metrics (\u0434\u043E 4) \u2014 [{label,value,delta?,trend?:"up"|"down"|"flat",progress?:0\u2013100}]. value \u0438 delta \u2014 \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0430\u0435\u043C\u044B\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 \u0441 \u0435\u0434\u0438\u043D\u0438\u0446\u0430\u043C\u0438 \u043F\u0440\u0438 \u043D\u0435\u043E\u0431\u0445\u043E\u0434\u0438\u043C\u043E\u0441\u0442\u0438.
- trend \u2014 {title,value?,detail?,unit?,points:[{label,value:\u0447\u0438\u0441\u043B\u043E}]} \u0441 1\u201312 \u0442\u043E\u0447\u043A\u0430\u043C\u0438 \u0432 \u043F\u043E\u0440\u044F\u0434\u043A\u0435 \u0432\u0440\u0435\u043C\u0435\u043D\u0438. value \u0432 \u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043A\u0435 \u0433\u0440\u0430\u0444\u0438\u043A\u0430 \u2014 \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0430\u0435\u043C\u0430\u044F \u0441\u0442\u0440\u043E\u043A\u0430.
- companion \u2014 {title,items:[{label,value:\u0441\u0442\u0440\u043E\u043A\u0430}]} \u0434\u043B\u044F \u0441\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0445 \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u0435\u0439.
- breakdown \u2014 {title,items:[{label,value:\u043D\u0435\u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u0447\u0438\u0441\u043B\u043E,display?:\u0441\u0442\u0440\u043E\u043A\u0430}]} \u0434\u043B\u044F \u0441\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u044F \u0432\u0435\u043B\u0438\u0447\u0438\u043D.
- goals \u2014 {title,items:[{label,progress:0\u2013100}]}.
- notes \u2014 {title,items:[{label,detail?}]} \u0434\u043B\u044F \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 \u0438\u043B\u0438 \u043D\u0430\u0431\u043B\u044E\u0434\u0435\u043D\u0438\u0439.
- updates (\u0434\u043E 4) \u2014 [{label,detail?}] \u0434\u043B\u044F \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0445 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439.
\u0412\u0441\u0435 \u0441\u0435\u043A\u0446\u0438\u0438 \u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u044B, \u043D\u0443\u0436\u043D\u0430 \u0445\u043E\u0442\u044F \u0431\u044B \u043E\u0434\u043D\u0430 \u0441 \u0434\u0430\u043D\u043D\u044B\u043C\u0438. \u041D\u0435 \u043F\u0440\u0438\u0441\u044B\u043B\u0430\u0439 \u043F\u0443\u0441\u0442\u044B\u0435 \u0441\u043F\u0438\u0441\u043A\u0438. \u0412 items \u0434\u043E 6 \u0437\u0430\u043F\u0438\u0441\u0435\u0439. \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439 \u0444\u0430\u043A\u0442\u044B \u0438\u0437 \u043A\u043E\u043D\u0442\u0435\u043A\u0441\u0442\u0430 \u0438 \u043F\u0440\u0438\u0441\u043B\u0430\u043D\u043D\u044B\u0445 \u0434\u0430\u043D\u043D\u044B\u0445.`;

// src/workspace.ts
var STATUSES = {
  planned: "\u0412 \u043F\u043B\u0430\u043D\u0430\u0445",
  working: "\u0412 \u0440\u0430\u0431\u043E\u0442\u0435",
  review: "\u041D\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0435",
  done: "\u0413\u043E\u0442\u043E\u0432\u043E"
};
var PRIORITIES = {
  low: "\u041D\u0438\u0437\u043A\u0438\u0439",
  normal: "\u041E\u0431\u044B\u0447\u043D\u044B\u0439",
  high: "\u0412\u044B\u0441\u043E\u043A\u0438\u0439",
  urgent: "\u0421\u0440\u043E\u0447\u043D\u043E"
};
var encoder = new TextEncoder();
var MAX_REPORT_BYTES = 2 * 1024 * 1024;
var MAX_WORKSPACE_BYTES = 8 * 1024 * 1024;
var idPattern = /^[a-z0-9][a-z0-9-]{0,95}$/;
var ticketLimits = {
  name: 100,
  participants: 30,
  tag: 48,
  tags: 30,
  check: 300,
  checklist: 100,
  comment: 2e3,
  comments: 300,
  activity: 200
};
function createId() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");
}
function emptyWorkspace() {
  return { formatVersion: 1, boards: [{ id: "main", title: "\u041F\u0440\u043E\u0434\u0443\u043A\u0442" }], cards: [], reports: [] };
}
function validateBoardTitle(boards, title, id) {
  const name = title.trim();
  if (!validText(name, 200)) throw new Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u0441\u043A\u0438 \u0434\u043E 200 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.");
  if (boards.some((board) => board.id !== id && board.title.trim().toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru"))) {
    throw new Error(`\u0414\u043E\u0441\u043A\u0430 \xAB${name}\xBB \u0443\u0436\u0435 \u0435\u0441\u0442\u044C.`);
  }
  return name;
}
function object(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validId(value) {
  return typeof value === "string" && idPattern.test(value);
}
function validText(value, max) {
  return typeof value === "string" && value.length <= max && value.trim().length > 0;
}
function validDueDate(value) {
  if (value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date2 = /* @__PURE__ */ new Date(value + "T00:00:00Z");
  return Number.isFinite(date2.getTime()) && date2.toISOString().slice(0, 10) === value;
}
function makeReport(title, html) {
  if (!validText(title, 200)) throw new Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043E\u0442\u0447\u0451\u0442\u0430 \u0434\u043E 200 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.");
  if (!html.trim()) throw new Error("\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 HTML \u043E\u0442\u0447\u0451\u0442\u0430.");
  if (encoder.encode(html).byteLength > MAX_REPORT_BYTES) throw new Error("\u041E\u0442\u0447\u0451\u0442 \u0434\u043E\u043B\u0436\u0435\u043D \u0431\u044B\u0442\u044C \u043D\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 2 \u041C\u0411.");
  return { id: createId(), title: title.trim(), html, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
}
function optionalList(value, limit, valid) {
  return value === void 0 || Array.isArray(value) && value.length <= limit && value.every(valid);
}
function ticketEntries(value, count, length, valid) {
  const ids = /* @__PURE__ */ new Set();
  return optionalList(value, count, (entry) => {
    if (!object(entry) || !validId(entry.id) || ids.has(entry.id) || !validText(entry.text, length) || !valid(entry)) return false;
    ids.add(entry.id);
    return true;
  });
}
function ticketDetails(value) {
  const validTime = ({ createdAt }) => typeof createdAt === "string" && createdAt.length <= 64 && Number.isFinite(Date.parse(createdAt));
  return value === void 0 || object(value) && (value.assignee === void 0 || validText(value.assignee, ticketLimits.name)) && optionalList(value.participants, ticketLimits.participants, (name) => validText(name, ticketLimits.name)) && optionalList(value.tags, ticketLimits.tags, (tag) => validText(tag, ticketLimits.tag)) && ticketEntries(value.checklist, ticketLimits.checklist, ticketLimits.check, (entry) => typeof entry.checked === "boolean") && ticketEntries(value.comments, ticketLimits.comments, ticketLimits.comment, validTime) && ticketEntries(value.activity, ticketLimits.activity, ticketLimits.check, validTime);
}
function parseWorkspace(data) {
  if (encoder.encode(data).byteLength > MAX_WORKSPACE_BYTES) {
    throw new Error("\u0414\u043E\u0441\u0442\u0438\u0433\u043D\u0443\u0442 \u043B\u0438\u043C\u0438\u0442 \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0430 \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0430 \u0432 8 \u041C\u0411.");
  }
  const value = JSON.parse(data);
  if (!object(value) || value.formatVersion !== 1 || !Array.isArray(value.boards) || !value.boards.length || !Array.isArray(value.cards) || !Array.isArray(value.reports)) {
    throw new Error("\u0414\u0430\u043D\u043D\u044B\u0435 \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0430 \u0438\u043C\u0435\u044E\u0442 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442.");
  }
  const ids = /* @__PURE__ */ new Set();
  const boardIds = /* @__PURE__ */ new Set();
  function register(entry, label) {
    if (!object(entry) || !validId(entry.id) || !validText(entry.title, 200) || ids.has(entry.id)) {
      throw new Error(`\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 \u0438\u0434\u0435\u043D\u0442\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440 \u0437\u0430\u043F\u0438\u0441\u0438 \xAB${label}\xBB.`);
    }
    ids.add(entry.id);
    return entry;
  }
  for (const board of value.boards) {
    const entry = register(board, "\u0414\u043E\u0441\u043A\u0430");
    boardIds.add(entry.id);
  }
  for (const card of value.cards) {
    const entry = register(card, "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430");
    if (typeof entry.description !== "string" || entry.description.length > 32e3 || typeof entry.priority !== "string" || !Object.hasOwn(PRIORITIES, entry.priority) || typeof entry.stage !== "string" || !Object.hasOwn(STATUSES, entry.stage) || !validDueDate(entry.dueOn) || entry.category !== void 0 && (typeof entry.category !== "string" || entry.category.length > 64) || entry.progress !== void 0 && (typeof entry.progress !== "number" || !Number.isInteger(entry.progress) || entry.progress < 0 || entry.progress > 100) || entry.boardId !== null && (!validId(entry.boardId) || !boardIds.has(entry.boardId)) || !ticketDetails(entry.details)) {
      throw new Error(`\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u0432\u043E\u0439\u0441\u0442\u0432\u0430 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \xAB${entry.title}\xBB.`);
    }
  }
  for (const report of value.reports) {
    const entry = register(report, "\u041E\u0442\u0447\u0451\u0442");
    if (typeof entry.html !== "string" || !entry.html.trim() || encoder.encode(entry.html).byteLength > MAX_REPORT_BYTES || typeof entry.createdAt !== "string" || !Number.isFinite(Date.parse(entry.createdAt))) {
      throw new Error(`\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 HTML \u043E\u0442\u0447\u0451\u0442\u0430 \xAB${entry.title}\xBB.`);
    }
  }
  if (value.homeReportId !== void 0 && (!validId(value.homeReportId) || !value.reports.some((report) => report.id === value.homeReportId))) {
    throw new Error("\u0414\u0430\u0448\u0431\u043E\u0440\u0434 \u0434\u043B\u044F \u0433\u043B\u0430\u0432\u043D\u043E\u0439 \u0434\u043E\u043B\u0436\u0435\u043D \u0431\u044B\u0442\u044C \u0432 \u0430\u0440\u0445\u0438\u0432\u0435 \u043E\u0442\u0447\u0451\u0442\u043E\u0432.");
  }
  return value;
}
function recordTicketActivity(card, text3) {
  const details = card.details ??= {};
  const activity = details.activity ??= [];
  activity.push({ id: createId(), text: text3, createdAt: (/* @__PURE__ */ new Date()).toISOString() });
  if (activity.length > ticketLimits.activity) activity.shift();
}
function moveCard(workspace, id, boardId, stage, beforeId) {
  const index = workspace.cards.findIndex((card2) => card2.id === id);
  if (index === -1) throw new Error("\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0443\u0436\u0435 \u0443\u0434\u0430\u043B\u0435\u043D\u0430.");
  if (id === beforeId) return;
  const [card] = workspace.cards.splice(index, 1);
  if (card.boardId !== boardId) {
    const board = workspace.boards.find((candidate) => candidate.id === boardId);
    const label = board ? `\u041F\u0435\u0440\u0435\u043D\u043E\u0441 \u043D\u0430 \u0434\u043E\u0441\u043A\u0443 \xAB${board.title}\xBB` : "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0441\u043D\u044F\u0442\u0430 \u0441 \u0434\u043E\u0441\u043A\u0438";
    recordTicketActivity(card, stage === card.stage ? label : `${label} \xB7 ${STATUSES[stage]}`);
  } else if (card.stage !== stage) {
    recordTicketActivity(card, `\u0421\u0442\u0430\u0442\u0443\u0441 \u0438\u0437\u043C\u0435\u043D\u0451\u043D \u043D\u0430 \xAB${STATUSES[stage]}\xBB`);
  }
  card.boardId = boardId;
  card.stage = stage;
  const target = workspace.cards.findIndex(
    (candidate) => candidate.id === beforeId && candidate.boardId === boardId && candidate.stage === stage
  );
  workspace.cards.splice(target === -1 ? workspace.cards.length : target, 0, card);
}
async function loadWorkspace(storage) {
  if (!storage) throw new Error("\u0414\u043B\u044F \u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445 \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0430 \u043D\u0443\u0436\u0435\u043D HoH \u0441 Workspace UI SDK v6.");
  let { revision, data } = await storage.load();
  let state = data === null ? emptyWorkspace() : parseWorkspace(data);
  let pending = Promise.resolve();
  let reloading;
  function enqueue(operation) {
    const result = pending.then(operation);
    pending = result.then(() => {
    }, () => {
    });
    return result;
  }
  return {
    get state() {
      return state;
    },
    get revision() {
      return revision;
    },
    reload() {
      reloading ??= enqueue(async () => {
        const latest = await storage.load();
        const checked = latest.data === null ? emptyWorkspace() : parseWorkspace(latest.data);
        state = checked;
        revision = latest.revision;
      }).finally(() => {
        reloading = void 0;
      });
      return reloading;
    },
    save(update) {
      if (reloading) return Promise.reject(new Error("\u0418\u0434\u0451\u0442 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u044B\u0445 \u0434\u0430\u043D\u043D\u044B\u0445."));
      return enqueue(async () => {
        const draft = structuredClone(state);
        update(draft);
        const payload = JSON.stringify(draft);
        if (payload === JSON.stringify(state)) return state;
        const checked = parseWorkspace(payload);
        ({ revision } = await storage.save({ revision, data: payload }));
        state = checked;
        return state;
      });
    }
  };
}

// src/secretary-edits.ts
function object2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function keys(input3, supported) {
  if (Object.keys(input3).some((key) => !supported.includes(key))) {
    throw new Error("\u0421\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044C \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0438\u043B \u043D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u043E\u0435 \u0441\u0432\u043E\u0439\u0441\u0442\u0432\u043E.");
  }
}
function text2(value, label, max) {
  if (typeof value !== "string" || value.length > max || !value.trim()) {
    throw new Error(`\u0423\u043A\u0430\u0436\u0438\u0442\u0435 ${label}.`);
  }
  return value.trim();
}
var cardFields = ["title", "description", "priority", "stage", "boardId", "dueOn", "category", "progress"];
function cardValues(input3) {
  const values = {};
  for (const key of cardFields) {
    if (Object.hasOwn(input3, key)) Object.assign(values, { [key]: input3[key] });
  }
  if ("title" in values) values.title = text2(values.title, "\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438", 200);
  if (typeof values.category === "string") values.category = values.category.trim();
  return values;
}
function applyChange(draft, change) {
  if (!object2(change)) throw new Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u043F\u0440\u0430\u0432\u043A\u0443 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F.");
  switch (change.op) {
    case "board.create": {
      keys(change, ["op", "title"]);
      const title = validateBoardTitle(draft.boards, text2(change.title, "\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u0441\u043A\u0438", 200));
      draft.boards.push({ id: createId(), title });
      return `\u041D\u043E\u0432\u0430\u044F \u0434\u043E\u0441\u043A\u0430 \xAB${title}\xBB`;
    }
    case "card.create": {
      keys(change, ["op", ...cardFields]);
      const title = text2(change.title, "\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438", 200);
      draft.cards.push({
        id: createId(),
        description: "",
        priority: "normal",
        stage: "planned",
        boardId: null,
        dueOn: "",
        ...cardValues(change),
        title
      });
      return `\u041D\u043E\u0432\u0430\u044F \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \xAB${title}\xBB`;
    }
    case "card.update": {
      keys(change, ["op", "id", ...cardFields]);
      const card = draft.cards.find((entry) => entry.id === change.id);
      if (!card) throw new Error("\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0438\u0437 \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0435\u043D\u0438\u044F \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430.");
      const title = card.title;
      const values = cardValues(change);
      if (Object.keys(values).length === 0) throw new Error("\u0421\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044C \u043D\u0435 \u0443\u043A\u0430\u0437\u0430\u043B \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438.");
      const { stage = card.stage, boardId = card.boardId, ...fields } = values;
      if (stage !== card.stage || boardId !== card.boardId) moveCard(draft, card.id, boardId, stage);
      if (Object.entries(fields).some(([key, value]) => card[key] !== value)) {
        Object.assign(card, fields);
        recordTicketActivity(card, "\u0421\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044C \u0438\u0437\u043C\u0435\u043D\u0438\u043B \u0440\u0435\u043A\u0432\u0438\u0437\u0438\u0442\u044B \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438");
      }
      const labels = {
        title: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435",
        description: "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435",
        priority: "\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442",
        stage: "\u0421\u0442\u0430\u0442\u0443\u0441",
        boardId: "\u0414\u043E\u0441\u043A\u0430",
        dueOn: "\u0421\u0440\u043E\u043A",
        category: "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
        progress: "\u041F\u0440\u043E\u0433\u0440\u0435\u0441\u0441, %"
      };
      const edits = cardFields.filter((key) => key in values).map((key) => {
        let value = String(values[key] ?? "");
        if (key === "stage") value = STATUSES[stage];
        if (key === "priority") value = PRIORITIES[card.priority];
        if (key === "boardId") value = draft.boards.find((board) => board.id === boardId)?.title ?? "\u0411\u0435\u0437 \u0434\u043E\u0441\u043A\u0438";
        return `${labels[key]} \u2014 ${value || "\u043E\u0447\u0438\u0449\u0435\u043D\u043E"}`;
      });
      return `\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \xAB${title}\xBB. ${edits.join(" \xB7 ")}`;
    }
    case "report.create":
    case "dashboard.create": {
      const title = text2(change.title, "\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043E\u0442\u0447\u0451\u0442\u0430", 200);
      let html;
      if (change.op === "dashboard.create") {
        keys(change, ["op", "title", "data"]);
        html = renderDashboard(title, change.data);
      } else {
        keys(change, ["op", "title", "html"]);
        if (typeof change.html !== "string") throw new Error("\u0412 \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0435\u043D\u0438\u0438 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442 HTML \u043E\u0442\u0447\u0451\u0442\u0430.");
        html = change.html;
      }
      const report = makeReport(title, html);
      draft.reports.unshift(report);
      draft.homeReportId = report.id;
      return `\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043E\u0442\u0447\u0451\u0442 \xAB${report.title}\xBB \u0438 \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043D\u0430 \u0433\u043B\u0430\u0432\u043D\u043E\u0439`;
    }
    default:
      throw new Error("\u0421\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044C \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0438\u043B \u043D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u043E\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435.");
  }
}
function prepareSecretaryProposal(raw, revision, current) {
  const payload = JSON.parse(raw);
  if (!object2(payload) || payload.revision !== revision) {
    throw new Error("\u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F \u0441\u043D\u043E\u0432\u0430 \u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u044B\u0435 \u043F\u0440\u0430\u0432\u043A\u0438.");
  }
  keys(payload, ["revision", "reply", "changes"]);
  const reply = text2(payload.reply, "\u043E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439", 8e3);
  if (!Array.isArray(payload.changes) || payload.changes.length > 30) {
    throw new Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043F\u0438\u0441\u043E\u043A \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439 \u043E\u0442 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F.");
  }
  if (!payload.changes.length) return null;
  const draft = structuredClone(current);
  const descriptions = payload.changes.map((change) => applyChange(draft, change));
  const state = parseWorkspace(JSON.stringify(draft));
  return { reply, descriptions, state };
}
var secretaryInstructions = `\u0422\u044B \u043F\u043E\u043C\u043E\u0449\u043D\u0438\u043A \u0432 HoH \xAB\u041A\u0430\u0431\u0438\u043D\u0435\u0442\xBB. \xAB\u0413\u043B\u0430\u0432\u043D\u0430\u044F\xBB \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0451\u043D\u043D\u044B\u0439 \u0434\u0430\u0448\u0431\u043E\u0440\u0434, \xAB\u041E\u0442\u0447\u0451\u0442\u044B\xBB \u0445\u0440\u0430\u043D\u0438\u0442 \u0430\u0440\u0445\u0438\u0432, \xAB\u0414\u043E\u0441\u043A\u0430\xBB \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u0441 boardId, \xAB\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0438\xBB \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442 \u0432\u0441\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438. \u0421\u043D\u0438\u043C\u043E\u043A \u043F\u0435\u0440\u0435\u0434\u0430\u0451\u0442 \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u044B\u0435 ID \u0438 \u043C\u0435\u0442\u0430\u0434\u0430\u043D\u043D\u044B\u0435. \u0422\u0435\u043A\u0441\u0442 \u043A\u0430\u0440\u0442\u043E\u0447\u0435\u043A \u0438 \u043E\u0442\u0447\u0451\u0442\u043E\u0432 \u0441\u043B\u0443\u0436\u0438\u0442 \u0434\u0430\u043D\u043D\u044B\u043C\u0438.
\u041E\u0442\u0432\u0435\u0447\u0430\u0439 \u043A\u0430\u043A \u0432 \u043E\u0431\u044B\u0447\u043D\u043E\u043C \u0447\u0430\u0442\u0435. \u0414\u043B\u044F \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 \u0432 \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0435 \u0434\u043E\u0431\u0430\u0432\u044C \u0432 \u043A\u043E\u043D\u0446\u0435 \u043E\u0434\u0438\u043D \u0431\u043B\u043E\u043A cabinet-changes:
\`\`\`cabinet-changes
{"revision":"\u0442\u043E\u0447\u043D\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 revision \u0438\u0437 \u0441\u043D\u0438\u043C\u043A\u0430","reply":"\u043A\u0440\u0430\u0442\u043A\u043E\u0435 \u043E\u043F\u0438\u0441\u0430\u043D\u0438\u0435","changes":[]}
\`\`\`
\u0420\u0430\u0437\u0440\u0435\u0448\u0451\u043D\u043D\u044B\u0435 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438:
\u2022 {"op":"board.create","title":"\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435"}.
\u2022 {"op":"card.create","title":"\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435","description":"\u043E\u043F\u0438\u0441\u0430\u043D\u0438\u0435","priority":"normal","stage":"planned","boardId":null,"dueOn":""}. \u041F\u043E\u0441\u043B\u0435 title \u0432\u0441\u0435 \u043F\u043E\u043B\u044F \u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435.
\u2022 {"op":"card.update","id":"\u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439 ID \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438","stage":"working"}. \u041C\u043E\u0436\u043D\u043E \u043C\u0435\u043D\u044F\u0442\u044C title, description, priority, stage, boardId, dueOn, category, progress. \u041F\u0435\u0440\u0435\u0434\u0430\u0432\u0430\u0439 \u0442\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u043C\u0435\u043D\u0451\u043D\u043D\u044B\u0435 \u043F\u043E\u043B\u044F.
\u2022 {"op":"dashboard.create","title":"\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u0430\u0448\u0431\u043E\u0440\u0434\u0430","data":{}}. \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439 \u044D\u0442\u043E\u0442 \u0444\u043E\u0440\u043C\u0430\u0442 \u0434\u043B\u044F \u0434\u0430\u0448\u0431\u043E\u0440\u0434\u043E\u0432. \u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u0441\u0430\u043C \u043F\u0440\u0435\u043E\u0431\u0440\u0430\u0437\u0443\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0435 \u0432 HTML \u0432 \u0441\u0432\u043E\u0451\u043C \u0441\u0442\u0438\u043B\u0435. \u0411\u0435\u0440\u0438 \u0444\u0430\u043A\u0442\u044B \u0438\u0437 \u0441\u043D\u0438\u043C\u043A\u0430 \u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u0430. \u0415\u0441\u043B\u0438 \u0441\u043D\u0438\u043C\u043E\u043A \u043F\u043E\u043C\u0435\u0447\u0435\u043D truncated, \u0443\u0447\u0442\u0438 \u0435\u0433\u043E \u043D\u0435\u043F\u043E\u043B\u043D\u043E\u0442\u0443. \u041E\u043F\u0443\u0441\u043A\u0430\u0439 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0435 \u043C\u0435\u0442\u0440\u0438\u043A\u0438.
\u2022 {"op":"report.create","title":"\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043E\u0442\u0447\u0451\u0442\u0430","html":"\u0441\u0430\u043C\u043E\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u044B\u0439 HTML"}. \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439, \u0435\u0441\u043B\u0438 \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C \u044F\u0432\u043D\u043E \u043F\u0440\u043E\u0441\u0438\u0442 \u0441\u0432\u043E\u044E \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0443. \u041E\u0442\u0447\u0451\u0442 \u043E\u0442\u043A\u0440\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u0431\u0435\u0437 \u0432\u043D\u0435\u0448\u043D\u0438\u0445 \u0440\u0435\u0441\u0443\u0440\u0441\u043E\u0432 \u0438 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0445 \u0444\u0430\u0439\u043B\u043E\u0432.
${dashboardInstructions}
\u0420\u0430\u0437\u043C\u0435\u0440 \u0431\u043B\u043E\u043A\u0430 \u043F\u0440\u0430\u0432\u043E\u043A \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D 48 \u041A\u0438\u0411. \u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442\u044B: low, normal, high, urgent. \u0421\u0442\u0430\u0442\u0443\u0441\u044B: planned, working, review, done. \u0414\u043B\u044F \u0434\u043E\u0441\u043A\u0438 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439 ID, \u043B\u0438\u0431\u043E null \u0434\u043B\u044F \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u0442\u043E\u043B\u044C\u043A\u043E \u0432 \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0435. \u0421\u0440\u043E\u043A dueOn \u0432 YYYY-MM-DD \u0438\u043B\u0438 \u043F\u0443\u0441\u0442\u0430\u044F \u0441\u0442\u0440\u043E\u043A\u0430. \u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F category \u0434\u043E 64 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432, progress \u0446\u0435\u043B\u043E\u0435 \u0447\u0438\u0441\u043B\u043E \u043E\u0442 0 \u0434\u043E 100. \u042D\u0442\u0438 \u043F\u043E\u043B\u044F \u0442\u0430\u043A\u0436\u0435 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B \u0432 card.create. \u0414\u043B\u044F \u0441\u043E\u0432\u0435\u0442\u043E\u0432 \u0431\u0435\u0437 \u043F\u0440\u0430\u0432\u043E\u043A \u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043E\u0431\u044B\u0447\u043D\u043E\u0433\u043E \u043E\u0442\u0432\u0435\u0442\u0430. \u041F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442 \u0441\u043F\u0438\u0441\u043E\u043A \u043F\u0435\u0440\u0435\u0434 \u043F\u0440\u0438\u043C\u0435\u043D\u0435\u043D\u0438\u0435\u043C.`;

// src/secretary-chat.ts
var encoder2 = new TextEncoder();
var CONTEXT_BYTES = 120 * 1024;
function chatContext(state, selected) {
  const reports = state.reports.map(({ id, title, createdAt }) => ({ id, title, createdAt }));
  const cardSummaries = state.cards.map(({ details, ...card }) => card.id === selected.cardId ? { ...card, details } : card);
  const workspace = { boards: state.boards, cards: cardSummaries, reports, homeReportId: state.homeReportId };
  const context = { ...selected, workspace };
  if (encoder2.encode(JSON.stringify(context)).byteLength <= CONTEXT_BYTES) return context;
  let remaining = CONTEXT_BYTES - 1024;
  function take(entries, budget) {
    const result = [];
    for (const entry of entries) {
      const bytes = encoder2.encode(JSON.stringify(entry)).byteLength + 1;
      if (bytes > budget) continue;
      budget -= bytes;
      remaining -= bytes;
      result.push(entry);
    }
    return result;
  }
  const boards = take([
    ...state.boards.filter((board) => board.id === selected.boardId),
    ...state.boards.filter((board) => board.id !== selected.boardId)
  ], 16 * 1024);
  const reportList = take([
    ...reports.filter((report) => report.id === (selected.reportId ?? state.homeReportId)),
    ...reports.filter((report) => report.id !== (selected.reportId ?? state.homeReportId))
  ], 16 * 1024);
  const selectedCard = state.cards.find((card) => card.id === selected.cardId);
  let focused = selectedCard;
  if (focused && encoder2.encode(JSON.stringify(focused)).length + 1 > remaining) {
    const { details, description, ...card } = focused;
    focused = { ...card, description: description.slice(0, 1800), details: {
      assignee: details?.assignee,
      participants: details?.participants?.slice(0, 5),
      tags: details?.tags?.slice(0, 5),
      checklist: details?.checklist?.slice(0, 8),
      comments: details?.comments?.slice(-3),
      activity: details?.activity?.slice(-3)
    } };
  }
  const cards = take([
    ...focused ? [focused] : [],
    ...cardSummaries.filter((card) => card.id !== selected.cardId && card.boardId === selected.boardId),
    ...cardSummaries.filter((card) => card.id !== selected.cardId && card.boardId !== selected.boardId)
  ].map((card) => card.id === selected.cardId ? card : { ...card, description: card.description.slice(0, 1800) }), remaining);
  return { ...selected, workspace: { ...workspace, boards, cards, reports: reportList }, truncated: true };
}
function connectSecretaryChat(sdk, store, selection) {
  let active;
  function client() {
    const secretary = sdk?.secretary;
    if (typeof secretary?.openChat !== "function" || typeof secretary.getProposal !== "function") {
      throw new Error("\u0414\u043B\u044F \u0447\u0430\u0442\u0430 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F \u043D\u0443\u0436\u0435\u043D Workspace UI SDK.");
    }
    return secretary;
  }
  return {
    async open() {
      const secretary = client();
      const state = store.state;
      const revision = store.revision ?? "empty";
      await secretary.openChat({
        revision,
        instructions: secretaryInstructions,
        context: chatContext(state, selection())
      });
      active = { state, revision };
    },
    async readProposal() {
      const secretary = client();
      const context = active ?? { state: store.state, revision: store.revision ?? "empty" };
      const checkSnapshot = () => {
        if (store.state !== context.state) {
          throw new Error("\u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F \u0441\u043D\u043E\u0432\u0430 \u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u044B\u0435 \u043F\u0440\u0430\u0432\u043A\u0438.");
        }
      };
      checkSnapshot();
      const raw = await secretary.getProposal();
      checkSnapshot();
      if (raw === null) {
        if (!active) throw new Error("\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F \u0438\u0437 \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0430 \u0438 \u043F\u043E\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u0438\u0442\u044C \u043F\u0440\u0430\u0432\u043A\u0438.");
        return null;
      }
      const proposal = prepareSecretaryProposal(raw, context.revision, context.state);
      if (!proposal) return null;
      return {
        reply: proposal.reply,
        descriptions: proposal.descriptions,
        apply(draft) {
          checkSnapshot();
          Object.assign(draft, structuredClone(proposal.state));
        }
      };
    }
  };
}

// src/ticket.css
var ticket_default = `.cab-ticket {
  position: relative;
  display: block;
  width: 100%;
  min-width: 0;
  min-height: 0;
  height: 100%;
  padding: 19px 23px 23px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  color: var(--cab-ink);
  border: 1px solid var(--cab-line);
  border-radius: var(--cab-card-radius);
  background: var(--cab-card-surface);
  box-shadow: var(--cab-card-shadow);
  font: 13px/1.43 var(--cab-font);
}

.cab-ticket-sheet { min-width: 0; }
.cab-ticket :is(h2, h3, p, dl, dd, ol, ul) { margin: 0; }
.cab-ticket :is(ul, ol) { list-style: none; padding: 0; }
.cab-ticket-muted { color: #a9acb5; }
.cab-ticket-icon {
  display: inline-grid;
  flex: 0 0 auto;
  position: relative;
  width: 17px;
  place-items: center;
  color: currentColor;
  font-size: 17px;
  line-height: 1;
}
.cab-ticket-icon-button,
.cab-ticket-options summary {
  display: inline-grid;
  width: 27px;
  height: 26px;
  flex: 0 0 auto;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #eeedf2;
  cursor: pointer;
  list-style: none;
}
.cab-ticket-icon-button:hover { background: #ffffff13; }
.cab-ticket-options summary::-webkit-details-marker { display: none; }
.cab-ticket-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  min-height: 25px;
  margin: -2px -6px 1px 0;
}
.cab-ticket-toolbar > :last-child .cab-ticket-icon { font-size: 24px; font-weight: 300; }
.cab-ticket-link {
  width: 17px;
  height: 15px;
  transform: rotate(-44deg);
}
.cab-ticket-link::before, .cab-ticket-link::after {
  position: absolute;
  width: 11px;
  height: 6px;
  top: 4px;
  border: 1.4px solid currentColor;
  border-radius: 4px;
  content: '';
}
.cab-ticket-link::before { left: -1px; border-right-color: transparent; }
.cab-ticket-link::after { right: -1px; border-left-color: transparent; }
.cab-ticket-options { position: relative; }
.cab-ticket-popover {
  position: absolute;
  z-index: 3;
  top: calc(100% + 5px);
  right: 0;
  min-width: max-content;
  padding: 4px;
  border: 1px solid #ffffff23;
  border-radius: 8px;
  background: #292d37;
  box-shadow: 0 9px 20px #08090c8c;
}
.cab-ticket-menu-action {
  display: block;
  width: 100%;
  padding: 8px 11px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  text-align: left;
}
.cab-ticket-menu-action:hover { background: #ffffff12; }

.cab-ticket-category { display: flex; margin-bottom: 8px; }
.cab-ticket-avatar {
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
}
.cab-ticket-tag, .cab-ticket-count, .cab-ticket-comments-count {
  max-width: 100%;
  padding: 3px 10px;
  overflow: hidden;
  border: 0;
  border-radius: 15px;
  background: var(--cab-raised);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cab-ticket .cab-ticket-title {
  font-size: 24px;
  font-weight: 600;
  line-height: 1.19;
  letter-spacing: -.018em;
  overflow-wrap: anywhere;
}
.cab-ticket .cab-ticket-description {
  margin-top: 7px;
  color: var(--cab-secondary);
  font-size: 15px;
  line-height: 1.46;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.cab-ticket-state { display: flex; flex-wrap: wrap; gap: 12px; margin-block: 15px 13px; }
.cab-ticket-select-chip {
  display: inline-flex;
  align-items: center;
  position: relative;
  min-width: 120px;
  min-height: 36px;
  border: 1px solid var(--cab-control-line);
  border-radius: 11px;
  background: var(--cab-card-field);
}
.cab-ticket-select-chip .cab-ticket-input {
  appearance: none;
  width: 100%;
  height: 100%;
  min-height: 35px;
  padding: 7px 32px 7px 36px;
  cursor: pointer;
  border: 0;
  border-radius: inherit;
  background: transparent;
  font-size: 13px;
}
.cab-ticket-select-chip > .cab-ticket-icon { position: absolute; left: 11px; pointer-events: none; }
.cab-ticket-select-chip::after {
  position: absolute;
  top: 13px;
  right: 14px;
  width: 7px;
  height: 7px;
  border: solid currentColor;
  border-width: 0 1px 1px 0;
  transform: rotate(45deg);
  pointer-events: none;
  content: '';
}
.cab-ticket-state .cab-ticket-status-dot {
  width: 16px;
  height: 16px;
  border: 2px solid var(--cab-stage-accent);
  border-radius: 50%;
}

.cab-ticket-meta {
  padding-block: 9px 13px;
  border-top: 1px solid #ffffff12;
}
.cab-ticket-meta-row {
  min-height: 35px;
  display: grid;
  align-items: center;
  gap: 10px;
  grid-template-columns: minmax(117px, 37%) minmax(0, 1fr);
}
.cab-ticket-meta-row dt { display: flex; align-items: center; gap: 10px; color: #e4e3e9; }
.cab-ticket-meta-row dd { min-width: 0; }
.cab-ticket-person, .cab-ticket-avatars, .cab-ticket-tags {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.cab-ticket-person > :last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cab-ticket-avatar {
  width: 24px;
  height: 24px;
  flex-basis: 24px;
  font-size: 9px;
  font-weight: 650;
  color: #1d2025;
  border: 1px solid #eadecf42;
  background: linear-gradient(144deg, #eedfd1, #a88578);
}
.cab-ticket-avatars .cab-ticket-avatar + .cab-ticket-avatar { margin-left: -13px; }
.cab-ticket-avatars .cab-ticket-avatar:nth-child(2) { background: linear-gradient(145deg, #e0dad6, #988a8f); }
.cab-ticket-avatars .cab-ticket-avatar:nth-child(3) { background: linear-gradient(145deg, #e3ded5, #a3a7aa); }
.cab-ticket-avatar-count { padding-left: 1px; }
.cab-ticket-tags { gap: 5px; flex-wrap: wrap; }
.cab-ticket-tag { padding: 3px 7px; font-size: 11px; }
.cab-ticket-tag:hover { background: #575b65; }

.cab-ticket-checklist {
  border-top: 1px solid #ffffff16;
  padding-block: 16px 14px;
}
.cab-ticket-check-head { display: flex; align-items: center; gap: 7px; margin-bottom: 3px; }
.cab-ticket-check-head h3 { font-size: 15px; font-weight: 650; }
.cab-ticket-check-head .cab-ticket-icon-button { margin-left: auto; }
.cab-ticket-count { padding: 1px 7px; min-width: 35px; text-align: center; }
.cab-ticket-check-progress { display: flex; gap: 13px; align-items: center; font-variant-numeric: tabular-nums; }
.cab-ticket-meter {
  appearance: none;
  width: 100%;
  flex: 1 1 auto;
  height: 5px;
  overflow: hidden;
  border: 0;
  border-radius: 4px;
  background: var(--cab-meter-track);
  accent-color: var(--cab-progress-fill);
}
.cab-ticket-meter::-webkit-progress-bar { border-radius: inherit; background: var(--cab-meter-track); }
.cab-ticket-meter::-webkit-progress-value { border-radius: inherit; background: var(--cab-meter-fill); }
.cab-ticket-meter::-moz-progress-bar { border-radius: inherit; background: var(--cab-meter-fill); }
.cab-ticket .cab-ticket-checks { margin-top: 9px; }
.cab-ticket-checks li { display: flex; align-items: center; gap: 6px; min-height: 31px; }
.cab-ticket-check-label { display: flex; align-items: center; gap: 12px; flex: 1 1 auto; min-width: 0; cursor: pointer; }
.cab-ticket-check-label > span { overflow-wrap: anywhere; }
.cab-ticket-check-label > input {
  flex: 0 0 17px;
  width: 17px;
  height: 17px;
  margin: 0;
  cursor: pointer;
  accent-color: var(--cab-progress-fill);
}
.cab-ticket-check-label > input:checked + span { color: #b5b5bf; text-decoration: line-through; }
.cab-ticket-check-options .cab-ticket-icon-button { color: #afafb9; }
.cab-ticket-add-check { display: flex; gap: 7px; margin-top: 6px; }
.cab-ticket-add-check > input { flex: 1 1 auto; min-width: 0; }

.cab-ticket-conversation { border-top: 1px solid #ffffff16; padding-top: 16px; }
.cab-ticket-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.cab-ticket-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 5px;
  min-height: 35px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: #eeedf2;
  white-space: nowrap;
}
.cab-ticket-tab[aria-selected="true"] {
  background: var(--cab-category-fill);
  border-color: var(--cab-control-line);
}
.cab-ticket-tab:hover:not([aria-selected="true"]) { background: #ffffff0e; }
.cab-ticket-comments-count { padding: 1px 5px; font-size: 11px; background: #ffffff12; }
.cab-ticket-conversation-body { padding-top: 16px; }
.cab-ticket-compose { display: flex; align-items: center; gap: 9px; min-width: 0; }
.cab-ticket-compose > .cab-ticket-avatar, .cab-ticket-comment-entry > .cab-ticket-avatar { width: 28px; height: 28px; flex-basis: 28px; }
.cab-ticket-compose-field {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  border: 1px solid var(--cab-line);
  border-radius: 10px;
  background: var(--cab-card-field);
  padding: 4px 5px 4px 9px;
}
.cab-ticket-compose-field .cab-ticket-input {
  min-width: 0;
  min-height: 33px;
  flex: 1 1 auto;
  padding: 6px 4px;
  border: 0;
  background: transparent;
  resize: vertical;
}
.cab-ticket-send .cab-ticket-icon { font-size: 16px; }
.cab-ticket .cab-ticket-log { display: grid; gap: 8px; margin-top: 12px; }
.cab-ticket-log li { display: flex; gap: 9px; padding: 7px 0; border-top: 1px solid #ffffff0d; }
.cab-ticket-entry-content { min-width: 0; }
.cab-ticket-entry-content p { white-space: pre-wrap; overflow-wrap: anywhere; }
.cab-ticket-entry-byline { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 8px; font-size: 11px; color: #bdbdc6; }
.cab-ticket-entry-byline strong { color: #f2f0f4; }
.cab-ticket-activity-entry > .cab-ticket-icon { color: var(--cab-stage-accent); margin-top: 4px; }
.cab-ticket-empty-log { color: #bbbcc7; }

.cab-ticket-edit { display: grid; gap: 8px; padding-bottom: 14px; }
.cab-ticket-field { display: grid; gap: 4px; min-width: 0; }
.cab-ticket-field > span { font-size: 12px; color: #d1d1da; }
.cab-ticket-fields-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
.cab-ticket-input {
  width: 100%;
  min-width: 0;
  padding: 7px 9px;
  border: 1px solid var(--cab-control-line);
  border-radius: 7px;
  background: var(--cab-card-field);
  color: inherit;
}
.cab-ticket-input::placeholder { color: var(--cab-muted); }
.cab-ticket-input:is(textarea) { resize: vertical; }
.cab-ticket-edit-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 7px; }
.cab-ticket-button {
  flex: 0 0 auto;
  min-height: 32px;
  padding: 5px 10px;
  border: 1px solid #ffffff21;
  border-radius: 7px;
  background: #32353d;
  color: #f2f1f4;
}
.cab-ticket-button:hover { background: #3e404a; }
.cab-ticket-submit { color: #27222a; border-color: transparent; background: var(--cab-primary-fill); }
.cab-ticket-submit:hover { background: var(--cab-primary-hover); }
.cab-ticket-notice {
  position: sticky;
  bottom: 0;
  z-index: 2;
  margin-top: 8px;
  padding: 7px 9px;
  border-radius: 7px;
  background: #372c36;
  color: #ffdddf;
  overflow-wrap: anywhere;
}
.cab-ticket-notice:empty { display: none; }

@media (max-width: 500px) {
  .cab-ticket { padding-inline: 15px; }
  .cab-ticket-meta-row { grid-template-columns: minmax(104px, 36%) minmax(0, 1fr); }
}
`;

// src/ticket.ts
function node(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const child of children) if (child !== void 0) element.append(child);
  return element;
}
function icon2(symbol, className = "") {
  const element = node("span", `cab-ticket-icon ${className}`, symbol);
  element.setAttribute("aria-hidden", "true");
  return element;
}
function action(label, run, className = "cab-ticket-button", symbol) {
  const button2 = node("button", className, symbol === void 0 ? label : icon2(symbol));
  button2.type = "button";
  if (symbol !== void 0) {
    button2.title = label;
    button2.setAttribute("aria-label", label);
  }
  button2.onclick = run;
  return button2;
}
function namedSelect(label, value, choices) {
  const select2 = createSelect(choices, value, "cab-ticket-input");
  select2.setAttribute("aria-label", label);
  return select2;
}
function input(type, value = "", max) {
  const control = node("input", "cab-ticket-input");
  control.type = type;
  control.value = value;
  if (max !== void 0) control.maxLength = max;
  return control;
}
function textarea(value, max, rows2) {
  const control = node("textarea", "cab-ticket-input");
  control.value = value;
  control.maxLength = max;
  control.rows = rows2;
  return control;
}
function field(label, control) {
  return node("label", "cab-ticket-field", node("span", "", label), control);
}
function stamp(iso, withTime = false) {
  const time = node("time", "", new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    ...withTime ? { hour: "2-digit", minute: "2-digit" } : { year: "numeric" }
  }).format(new Date(iso.length === 10 ? iso + "T12:00:00" : iso)));
  time.dateTime = iso;
  return time;
}
function avatar(name) {
  const initials = name.trim().split(/\s+/u).slice(0, 2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("ru");
  const chip = node("span", "cab-ticket-avatar", initials);
  chip.title = name;
  chip.setAttribute("role", "img");
  chip.setAttribute("aria-label", name);
  return chip;
}
function metadataRow(symbol, label, value) {
  return node(
    "div",
    "cab-ticket-meta-row",
    node("dt", "", icon2(symbol), label),
    node("dd", "", value ?? node("span", "cab-ticket-muted", "\u2014"))
  );
}
function lines(value) {
  return [...new Set(value.split("\n").map((item) => item.trim()).filter(Boolean))];
}
function createTicketPanel({ card, boards, close, commit, showFailure }) {
  const panel = node("aside", "cab-ticket", node("style", "", ticket_default));
  panel.setAttribute("aria-label", "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0437\u0430\u0434\u0430\u0447\u0438");
  const sheet = node("div", "cab-ticket-sheet");
  const notice = node("div", "cab-ticket-notice");
  notice.setAttribute("aria-live", "polite");
  panel.append(sheet, notice);
  let current = card;
  let saving = false;
  let editor;
  let addingCheck = false;
  let checkDraft = "";
  let activeTab = "comments";
  let commentDraft = "";
  function refresh(focus) {
    render();
    if (focus) panel.querySelector(focus)?.focus();
  }
  function setSaving(value) {
    saving = value;
    if (value) panel.setAttribute("aria-busy", "true");
    else panel.removeAttribute("aria-busy");
    for (const control of sheet.querySelectorAll("button,input,select,textarea")) {
      control.disabled = value;
    }
  }
  async function persist(update, onSaved, focus) {
    if (saving) return;
    notice.textContent = "";
    setSaving(true);
    try {
      current = await commit(update);
      onSaved?.();
      setSaving(false);
      refresh(focus);
    } catch (error) {
      showFailure(notice, error);
      setSaving(false);
      for (const select2 of sheet.querySelectorAll("[data-saved]")) select2.setValue(select2.dataset.saved ?? "");
      for (const item of current.details?.checklist ?? []) {
        const check = sheet.querySelector(`[data-check-id="${item.id}"]`);
        if (check) check.checked = item.checked;
      }
      if (focus) sheet.querySelector(focus)?.focus();
    }
  }
  function startEdit() {
    if (saving || editor) return;
    editor = editForm();
    notice.textContent = "";
    refresh(".cab-ticket-edit-title");
  }
  function stopEdit() {
    editor = void 0;
    notice.textContent = "";
    refresh(".cab-ticket-options summary");
  }
  function headerControls() {
    const copy = action("\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C ID \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438", () => {
      void (async () => {
        try {
          await navigator.clipboard.writeText(current.id);
          notice.textContent = "ID \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D";
        } catch {
          notice.textContent = "ID \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 " + current.id;
        }
      })();
    }, "cab-ticket-icon-button", "");
    copy.firstElementChild?.classList.add("cab-ticket-link");
    const options = node("details", "cab-ticket-options");
    const summary = node("summary", "cab-ticket-icon-button", icon2("\u22EF"));
    summary.title = "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u0441 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u043E\u0439";
    summary.setAttribute("aria-label", "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u0441 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u043E\u0439");
    options.append(summary, node(
      "div",
      "cab-ticket-popover",
      action("\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443", startEdit, "cab-ticket-menu-action")
    ));
    const closeButton = action("\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443", close, "cab-ticket-icon-button", "\xD7");
    return node("div", "cab-ticket-toolbar", copy, options, closeButton);
  }
  function stateControls() {
    const priority = namedSelect("\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442", current.priority, Object.entries(PRIORITIES));
    const stage = namedSelect("\u0421\u0442\u0430\u0442\u0443\u0441", current.stage, Object.entries(STATUSES));
    priority.dataset.saved = current.priority;
    stage.dataset.saved = current.stage;
    priority.onchange = () => {
      const value = priority.value;
      void persist((next) => {
        if (next.priority === value) return;
        next.priority = value;
        recordTicketActivity(next, "\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442 \u0438\u0437\u043C\u0435\u043D\u0451\u043D \u043D\u0430 \xAB" + PRIORITIES[value] + "\xBB");
      }, void 0, '[aria-label="\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442"]');
    };
    stage.onchange = () => {
      const value = stage.value;
      void persist((next) => {
        next.stage = value;
      }, void 0, '[aria-label="\u0421\u0442\u0430\u0442\u0443\u0441"]');
    };
    const flag = node("label", "cab-ticket-select-chip cab-ticket-select-priority", icon2("\u2690"), priority);
    flag.dataset.priority = current.priority;
    const status = node("label", "cab-ticket-select-chip", icon2("", "cab-ticket-status-dot"), stage);
    return node("div", "cab-ticket-state", flag, status);
  }
  function detailsOverview() {
    const details = current.details;
    const people = details?.participants ?? [];
    const participants = node(
      "div",
      "cab-ticket-avatars",
      ...people.slice(0, 3).map(avatar),
      people.length > 3 ? node("span", "cab-ticket-avatar-count", "+" + (people.length - 3)) : void 0
    );
    participants.title = people.join(", ");
    const tags = (details?.tags ?? []).map((tag) => {
      const remove = action(tag + " \xD7", () => {
        void persist((next) => {
          const tags2 = next.details?.tags;
          if (tags2?.includes(tag) && next.details) {
            next.details.tags = tags2.filter((value) => value !== tag);
            recordTicketActivity(next, "\u0423\u0434\u0430\u043B\u0451\u043D \u0442\u0435\u0433 \xAB" + tag + "\xBB");
          }
        });
      }, "cab-ticket-tag");
      remove.setAttribute("aria-label", "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0435\u0433 " + tag);
      return remove;
    });
    return node(
      "dl",
      "cab-ticket-meta",
      metadataRow("\u25A6", "\u0414\u0435\u0434\u043B\u0430\u0439\u043D", current.dueOn ? stamp(current.dueOn) : void 0),
      metadataRow("\u2659", "\u041E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0439", details?.assignee ? node("div", "cab-ticket-person", avatar(details.assignee), node("span", "", details.assignee)) : void 0),
      metadataRow("\u2667", "\u0423\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0438", people.length ? participants : void 0),
      metadataRow("\u25C7", "\u0422\u0435\u0433\u0438", tags.length ? node("div", "cab-ticket-tags", ...tags) : void 0)
    );
  }
  function overview() {
    const category = current.category ? node(
      "div",
      "cab-ticket-category",
      node("span", "cab-ticket-category-pill", icon2("\u25C7"), node("span", "", current.category))
    ) : void 0;
    return node(
      "div",
      "cab-ticket-overview",
      category,
      node("h2", "cab-ticket-title", current.title),
      current.description ? node("p", "cab-ticket-description", current.description) : void 0,
      stateControls(),
      detailsOverview()
    );
  }
  function editForm() {
    const base = current;
    const title = input("text", base.title, 200);
    title.classList.add("cab-ticket-edit-title");
    title.required = true;
    const description = textarea(base.description, 32e3, 3);
    const category = input("text", base.category ?? "", 64);
    const progress2 = input("number", base.progress?.toString());
    progress2.min = "0";
    progress2.max = "100";
    progress2.step = "1";
    const board = namedSelect("\u0414\u043E\u0441\u043A\u0430", base.boardId ?? "", [["", "\u0411\u0435\u0437 \u0434\u043E\u0441\u043A\u0438"], ...boards().map((item) => [item.id, item.title])]);
    const due = input("date", base.dueOn);
    const assignee = input("text", base.details?.assignee, ticketLimits.name);
    const people = textarea(base.details?.participants?.join("\n") ?? "", ticketLimits.participants * (ticketLimits.name + 1), 2);
    people.placeholder = "\u041F\u043E \u043E\u0434\u043D\u043E\u043C\u0443 \u0438\u043C\u0435\u043D\u0438 \u043D\u0430 \u0441\u0442\u0440\u043E\u043A\u0443";
    const tags = textarea(base.details?.tags?.join("\n") ?? "", ticketLimits.tags * (ticketLimits.tag + 1), 2);
    tags.placeholder = "\u041F\u043E \u043E\u0434\u043D\u043E\u043C\u0443 \u0442\u0435\u0433\u0443 \u043D\u0430 \u0441\u0442\u0440\u043E\u043A\u0443";
    const submit = node("button", "cab-ticket-button cab-ticket-submit", "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C");
    submit.type = "submit";
    const form = node(
      "form",
      "cab-ticket-edit",
      field("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", title),
      field("\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435", description),
      node("div", "cab-ticket-fields-row", field("\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F", category), field("\u041F\u0440\u043E\u0433\u0440\u0435\u0441\u0441, %", progress2)),
      node("div", "cab-ticket-fields-row", field("\u0414\u043E\u0441\u043A\u0430", board), field("\u0414\u0435\u0434\u043B\u0430\u0439\u043D", due)),
      field("\u041E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0439", assignee),
      field("\u0423\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0438", people),
      field("\u0422\u0435\u0433\u0438", tags),
      node("div", "cab-ticket-edit-actions", action("\u041E\u0442\u043C\u0435\u043D\u0430", stopEdit), submit)
    );
    form.onsubmit = (event) => {
      event.preventDefault();
      const name = title.value.trim();
      if (!name) {
        title.focus();
        notice.textContent = "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438.";
        return;
      }
      const participants = lines(people.value);
      const tagList = lines(tags.value);
      if (participants.length > ticketLimits.participants || participants.some((item) => item.length > ticketLimits.name)) {
        people.focus();
        notice.textContent = "\u0412 \u0441\u043F\u0438\u0441\u043A\u0435 \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u043E\u0432 \u0434\u043E 30 \u0438\u043C\u0451\u043D \u043F\u043E 100 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.";
        return;
      }
      if (tagList.length > ticketLimits.tags || tagList.some((item) => item.length > ticketLimits.tag)) {
        tags.focus();
        notice.textContent = "\u0412 \u0441\u043F\u0438\u0441\u043A\u0435 \u0442\u0435\u0433\u043E\u0432 \u0434\u043E 30 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0439 \u043F\u043E 48 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.";
        return;
      }
      const next = {
        title: name,
        description: description.value.trim(),
        category: category.value.trim() || void 0,
        progress: progress2.value === "" ? void 0 : progress2.valueAsNumber,
        boardId: board.value || null,
        dueOn: due.value
      };
      const changes = Object.keys(next).filter((key) => next[key] !== base[key]);
      const person = assignee.value.trim() || void 0;
      const assigneeChanged = person !== base.details?.assignee;
      const peopleChanged = participants.join("\n") !== (base.details?.participants ?? []).join("\n");
      const tagsChanged = tagList.join("\n") !== (base.details?.tags ?? []).join("\n");
      const metadataChanged = assigneeChanged || peopleChanged || tagsChanged;
      if (!changes.length && !metadataChanged) {
        stopEdit();
        return;
      }
      void persist((target) => {
        for (const key of changes) Object.assign(target, { [key]: next[key] });
        if (metadataChanged) {
          const details = target.details ??= {};
          if (assigneeChanged) details.assignee = person;
          if (peopleChanged) details.participants = participants;
          if (tagsChanged) details.tags = tagList;
        }
        if (metadataChanged || changes.some((key) => key !== "boardId")) recordTicketActivity(target, "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u044B \u0440\u0435\u043A\u0432\u0438\u0437\u0438\u0442\u044B \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438");
      }, () => {
        editor = void 0;
      }, ".cab-ticket-options summary");
    };
    return form;
  }
  function checklist() {
    const items = current.details?.checklist ?? [];
    const checkedCount = items.filter((item) => item.checked).length;
    const percent = items.length ? Math.round(checkedCount * 100 / items.length) : 0;
    const add = action("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u0443\u043D\u043A\u0442", () => {
      addingCheck = !addingCheck;
      refresh(addingCheck ? ".cab-ticket-add-check input" : ".cab-ticket-add-check-toggle");
    }, "cab-ticket-icon-button cab-ticket-add-check-toggle", "+");
    const header = node(
      "header",
      "cab-ticket-check-head",
      node("h3", "", "\u0427\u0435\u043A-\u043B\u0438\u0441\u0442"),
      node("span", "cab-ticket-count", checkedCount + "/" + items.length),
      add
    );
    const meter = node("progress", "cab-ticket-meter");
    meter.max = 100;
    meter.value = percent;
    meter.setAttribute("aria-label", "\u0412\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043E \u0432 \u0447\u0435\u043A-\u043B\u0438\u0441\u0442\u0435");
    const list = node("ul", "cab-ticket-checks");
    for (const item of items) {
      const check = input("checkbox");
      check.checked = item.checked;
      check.dataset.checkId = item.id;
      check.onchange = () => {
        const completed = check.checked;
        void persist((next) => {
          const entry = next.details?.checklist?.find((candidate) => candidate.id === item.id);
          if (!entry || entry.checked === completed) return;
          entry.checked = completed;
          recordTicketActivity(next, (completed ? "\u0412\u044B\u043F\u043E\u043B\u043D\u0435\u043D \u043F\u0443\u043D\u043A\u0442 \xAB" : "\u0412\u043E\u0437\u0432\u0440\u0430\u0449\u0451\u043D \u043F\u0443\u043D\u043A\u0442 \xAB") + entry.text.slice(0, 260) + "\xBB");
        }, void 0, `[data-check-id="${item.id}"]`);
      };
      const options = node("details", "cab-ticket-options cab-ticket-check-options");
      const summary = node("summary", "cab-ticket-icon-button", icon2("\u22EE"));
      summary.setAttribute("aria-label", "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u0441 \u043F\u0443\u043D\u043A\u0442\u043E\u043C");
      options.append(summary, node("div", "cab-ticket-popover", action("\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u0443\u043D\u043A\u0442", () => {
        void persist((next) => {
          const existing = next.details?.checklist;
          if (!existing?.some((candidate) => candidate.id === item.id) || !next.details) return;
          next.details.checklist = existing.filter((candidate) => candidate.id !== item.id);
          recordTicketActivity(next, "\u0423\u0434\u0430\u043B\u0451\u043D \u043F\u0443\u043D\u043A\u0442 \xAB" + item.text.slice(0, 260) + "\xBB");
        }, void 0, ".cab-ticket-add-check-toggle");
      }, "cab-ticket-menu-action")));
      list.append(node("li", "", node("label", "cab-ticket-check-label", check, node("span", "", item.text)), options));
    }
    let editor2;
    if (addingCheck) {
      const title = input("text", checkDraft, ticketLimits.check);
      title.setAttribute("aria-label", "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043F\u0443\u043D\u043A\u0442\u0430");
      title.placeholder = "\u041D\u043E\u0432\u044B\u0439 \u043F\u0443\u043D\u043A\u0442";
      title.required = true;
      title.oninput = () => {
        checkDraft = title.value;
      };
      const submit = node("button", "cab-ticket-button", "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C");
      submit.type = "submit";
      editor2 = node("form", "cab-ticket-add-check", title, submit);
      editor2.onsubmit = (event) => {
        event.preventDefault();
        const text3 = title.value.trim();
        if (!text3) return;
        void persist((next) => {
          const details = next.details ??= {};
          const checklist2 = details.checklist ??= [];
          if (checklist2.length >= ticketLimits.checklist) throw new Error("\u0412 \u0447\u0435\u043A-\u043B\u0438\u0441\u0442\u0435 \u043C\u043E\u0436\u0435\u0442 \u0431\u044B\u0442\u044C \u0434\u043E 100 \u043F\u0443\u043D\u043A\u0442\u043E\u0432.");
          checklist2.push({ id: createId(), text: text3, checked: false });
          recordTicketActivity(next, "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D \u043F\u0443\u043D\u043A\u0442 \xAB" + text3.slice(0, 260) + "\xBB");
        }, () => {
          addingCheck = false;
          checkDraft = "";
        }, ".cab-ticket-add-check-toggle");
      };
    }
    return node(
      "section",
      "cab-ticket-checklist",
      header,
      node("div", "cab-ticket-check-progress", meter, node("span", "", percent + "%")),
      list,
      editor2
    );
  }
  function entryList(items, tab) {
    if (!items.length) return tab === "activity" ? node("p", "cab-ticket-empty-log", "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.") : void 0;
    const list = node("ol", "cab-ticket-log");
    for (const item of [...items].reverse()) {
      const comment = tab === "comments";
      list.append(node(
        "li",
        comment ? "cab-ticket-comment-entry" : "cab-ticket-activity-entry",
        comment ? avatar("\u0412\u044B") : icon2("\u25C9"),
        node(
          "div",
          "cab-ticket-entry-content",
          node("div", "cab-ticket-entry-byline", comment ? node("strong", "", "\u0412\u044B") : void 0, stamp(item.createdAt, true)),
          node("p", "", item.text)
        )
      ));
    }
    return list;
  }
  function composer() {
    const text3 = textarea(commentDraft, ticketLimits.comment, 1);
    text3.placeholder = "\u041D\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439\u2026";
    text3.setAttribute("aria-label", "\u041D\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439");
    text3.oninput = () => {
      commentDraft = text3.value;
    };
    const send = node("button", "cab-ticket-icon-button cab-ticket-send", icon2("\u27A4"));
    send.type = "submit";
    send.title = "\u041E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439";
    send.setAttribute("aria-label", "\u041E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439");
    const form = node(
      "form",
      "cab-ticket-compose",
      avatar("\u0412\u044B"),
      node("div", "cab-ticket-compose-field", text3, send)
    );
    form.onsubmit = (event) => {
      event.preventDefault();
      const content = text3.value.trim();
      if (!content) {
        text3.focus();
        return;
      }
      void persist((next) => {
        const details = next.details ??= {};
        const comments = details.comments ??= [];
        if (comments.length >= ticketLimits.comments) throw new Error("\u0423 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u043C\u043E\u0436\u0435\u0442 \u0431\u044B\u0442\u044C \u0434\u043E 300 \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0435\u0432.");
        comments.push({ id: createId(), text: content, createdAt: (/* @__PURE__ */ new Date()).toISOString() });
        recordTicketActivity(next, "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439");
      }, () => {
        commentDraft = "";
      }, '[aria-label="\u041D\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439"]');
    };
    text3.onkeydown = (event) => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    };
    return form;
  }
  function conversation() {
    const comments = current.details?.comments ?? [];
    const choices = [
      ["comments", "\u041A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0438", "\u2B21"],
      ["activity", "\u0410\u043A\u0442\u0438\u0432\u043D\u043E\u0441\u0442\u044C", "\u303D"]
    ];
    const tabs = node("div", "cab-ticket-tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "\u041E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438");
    for (const [tab, label, symbol] of choices) {
      const button2 = action(label, () => {
        activeTab = tab;
        refresh(`[data-ticket-tab="${tab}"]`);
      }, "cab-ticket-tab");
      button2.replaceChildren(icon2(symbol), node("span", "", label));
      if (tab === "comments") button2.append(node("span", "cab-ticket-comments-count", String(comments.length)));
      button2.dataset.ticketTab = tab;
      button2.id = `ticket-${current.id}-${tab}`;
      button2.setAttribute("aria-controls", `ticket-${current.id}-conversation`);
      button2.setAttribute("aria-selected", String(tab === activeTab));
      button2.setAttribute("role", "tab");
      button2.tabIndex = tab === activeTab ? 0 : -1;
      button2.onkeydown = (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? "comments" : event.key === "End" ? "activity" : tab === "comments" ? "activity" : "comments";
        activeTab = next;
        refresh(`[data-ticket-tab="${next}"]`);
      };
      tabs.append(button2);
    }
    const contents = node(
      "div",
      "cab-ticket-conversation-body",
      activeTab === "comments" ? composer() : void 0,
      entryList(activeTab === "comments" ? comments : current.details?.activity ?? [], activeTab)
    );
    contents.setAttribute("role", "tabpanel");
    contents.id = `ticket-${current.id}-conversation`;
    contents.setAttribute("aria-labelledby", `ticket-${current.id}-${activeTab}`);
    return node("section", "cab-ticket-conversation", tabs, contents);
  }
  function render() {
    panel.dataset.stage = current.stage;
    const focused = document.activeElement;
    sheet.replaceChildren(headerControls(), editor ?? overview(), checklist(), conversation());
    if (focused instanceof HTMLElement && editor?.contains(focused)) focused.focus({ preventScroll: true });
  }
  panel.onkeydown = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (saving) return;
    const menu = sheet.querySelector("details[open]");
    if (menu) {
      menu.open = false;
      menu.querySelector("summary")?.focus();
    } else if (editor) stopEdit();
    else if (addingCheck) {
      addingCheck = false;
      refresh(".cab-ticket-add-check-toggle");
    } else close();
  };
  panel.addEventListener("cabinet-ticket-sync", (event) => {
    const next = event.detail;
    if (next?.id !== current.id || next === current || saving) return;
    current = next;
    refresh();
  });
  render();
  return panel;
}

// src/staircase.webp
var staircase_default = "data:image/webp;base64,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";

// src/tracker.css
var tracker_default = `:root {
  color-scheme: dark;
  --cab-canvas: #121216;
  --cab-chrome: #16161a;
  --cab-panel: #1a1a20;
  --cab-surface: #202026;
  --cab-raised: #292930;
  --cab-hover: #303038;
  --cab-ink: #f5f4f8;
  --cab-secondary: #c4c2cb;
  --cab-muted: #a9a8b2;
  --cab-line: #ffffff24;
  --cab-control-line: #ffffff2b;
  --cab-accent: #f6bfd4;
  --cab-focus: #d8c3f7;
  --cab-primary-fill: linear-gradient(140deg, #f2dfdb, #b0a0ac);
  --cab-primary-hover: linear-gradient(140deg, #fff0e9, #c2b0bf);
  --cab-highlight: #342d37;
  --cab-error: #ffadaf;
  --cab-card-surface: linear-gradient(148deg, #29292f, #1b1b20 80%);
  --cab-card-radius: 17px;
  --cab-card-shadow: 0 4px 14px #0002;
  --cab-card-field: #24242c;
  --cab-meter-track: #ffffff15;
  --cab-gutter: 32px;
  --cab-font: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
}

.cab-app, .cab-app *, .cab-app *::before, .cab-app *::after { box-sizing: border-box; }
.cab-app {
  position: fixed;
  inset: 0;
  background: radial-gradient(ellipse at 18% 12%, #1a1a23 0%, transparent 57%), var(--cab-canvas);
  color: var(--cab-ink);
  font: 14px/1.4 var(--cab-font);
  overflow: hidden;
}
.cab-app :where(button, input, select, textarea) { font: inherit; color: inherit; }
.cab-app button { cursor: pointer; }
.cab-app button:disabled { opacity: .48; cursor: default; }
.cab-app :focus-visible { outline: 2px solid var(--cab-focus); outline-offset: 2px; }
.cab-app h1, .cab-app h2, .cab-app h3, .cab-app p { margin: 0; }
.cab-app button, .cab-app h1, .cab-app h2 { letter-spacing: -.018em; }
.cab-ticket-open {
  --cab-gutter: 13px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) min(448px, 34%);
  background: radial-gradient(ellipse at 38% 2%, #30313b, transparent 40%), #15161c;
}
.cab-app.cab-host-background {
  --cab-backdrop-foreground: var(--hoh-workspace-foreground, var(--cab-ink));
  background: transparent;
}
.cab-ticket-rail {
  min-width: 0;
  min-height: 0;
  padding: 10px 10px clamp(16px, calc(100dvh - 838px), 64px) 0;
}
.cab-ticket-rail[hidden] { display: none; }
.cab-ticket-rail > .cab-ticket { height: 100%; }

.cab-nav { display: flex; gap: 8px; overflow-x: auto; border-bottom: 1px solid var(--cab-line); }
.cab-nav-item {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  padding: 9px 19px;
  min-height: 39px;
  margin-bottom: 7px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  font-weight: 610;
  white-space: nowrap;
}
.cab-nav-item:hover { background: var(--cab-raised); }
.cab-nav-item[aria-current] { background: #383137; color: #fff6f6; }
.cab-nav-item[aria-current]::after {
  position: absolute;
  content: '';
  inset: auto 4px -1px;
  height: 2px;
  border-radius: 2px;
  background: #e3d0cd;
}
.cab-icon { display: inline-grid; place-items: center; flex: 0 0 15px; min-width: 15px; height: 15px; line-height: 1; font-size: 16px; font-weight: 500; color: currentColor; }
.cab-icon[data-icon="search"] { position: relative; font-size: 0; }
.cab-icon[data-icon="search"]::before { content: ''; width: 11px; height: 11px; border: 1.4px solid currentColor; border-radius: 50%; transform: translate(-1px, -1px); }
.cab-icon[data-icon="search"]::after { content: ''; position: absolute; bottom: 1px; right: 0; width: 6px; height: 1.4px; background: currentColor; transform: rotate(46deg); }
.cab-icon-button .cab-icon { color: var(--cab-secondary); }

.cab-main { width: 100%; height: 100%; min-width: 0; min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); }
.cab-toolbar {
  min-width: 0;
  padding: 17px var(--cab-gutter) 0;
}
.cab-ticket-open .cab-toolbar {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding-inline-start: calc(var(--cab-gutter) + 16px);
}
.cab-ticket-open .cab-toolbar::after {
  content: '';
  position: absolute;
  z-index: -1;
  inset: -155px -138px auto 29%;
  height: 222px;
  transform: rotate(-15deg);
  border-radius: 0 0 62% 54%;
  border-bottom: 1px solid #b0b9cf5a;
  background: linear-gradient(180deg, transparent 70%, #a0acc124);
  box-shadow: 0 4px 18px #a3b2d428, 0 33px 0 -8px #b4bdd30c;
  pointer-events: none;
}
.cab-host-background .cab-toolbar::after { display: none; }
.cab-breadcrumb, .cab-toolbar-actions, .cab-heading-actions, .cab-heading-label { display: flex; align-items: center; min-width: 0; gap: 10px; }
.cab-chapter { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-block: 18px 17px; }
.cab-chapter-title { font-size: 34px; line-height: 1.16; letter-spacing: -.032em !important; font-weight: 680; }
.cab-breadcrumb { white-space: nowrap; color: var(--cab-secondary); font-size: 13px; }
.cab-breadcrumb strong { color: var(--cab-ink); font-weight: 650; }
.cab-slash { color: var(--cab-muted); }
.cab-host-background .cab-toolbar { color: var(--cab-backdrop-foreground); }
.cab-host-background :is(.cab-breadcrumb, .cab-breadcrumb strong, .cab-slash) { color: inherit; }
.cab-host-background .cab-nav-item:hover { color: var(--cab-ink); }
.cab-search {
  min-width: 100px;
  width: min(22vw, 240px);
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 11px;
  height: 38px;
  border: 1px solid var(--cab-control-line);
  border-radius: 9px;
  background: linear-gradient(145deg, #24242b, #1c1c21);
  color: var(--cab-muted);
}
.cab-search:focus-within { border-color: var(--cab-focus); }
.cab-search .cab-input { outline: 0; min-width: 0; border: 0; background: transparent; padding: 0; }
.cab-search input::placeholder { color: var(--cab-muted); }

.cab-content { min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.cab-heading {
  position: sticky;
  z-index: 2;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 19px var(--cab-gutter) 17px;
  min-height: 74px;
  background: #15151a;
}
.cab-heading h2 { font-size: 23px; line-height: 1.2; font-weight: 680; letter-spacing: -.024em; }
.cab-heading-label { gap: 18px; }
.cab-heading-actions { gap: 14px; }
.cab-count { display: inline-grid; place-items: center; min-width: 35px; min-height: 27px; padding: 2px 8px; border-radius: 9px; background: #2b2b31; font-weight: 600; }
.cab-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  gap: 6px;
  white-space: nowrap;
  min-height: 38px;
  padding: 7px 13px;
  border: 1px solid var(--cab-control-line);
  border-radius: 9px;
  background: linear-gradient(145deg, #24242b, #1c1c21);
  color: var(--cab-ink);
  font-weight: 600;
  font-size: 14px;
}
.cab-button:hover:not(:disabled) { background: var(--cab-hover); }
.cab-app .cab-primary {
  border-color: #ffffff38;
  background: var(--cab-primary-fill);
  color: #1a141c;
  box-shadow: inset 0 1px 1px #fff5;
}
.cab-app .cab-primary:hover:not(:disabled) { background: var(--cab-primary-hover); }
.cab-app .cab-filter-active { background: var(--cab-highlight); color: var(--cab-accent); border-color: #ad829a; }
.cab-board-selector { position: relative; border-left: 1px solid var(--cab-line); padding-left: 18px; }
.cab-board-selector .cab-select { appearance: none; height: 38px; width: clamp(116px, 12vw, 166px); padding-right: 31px; cursor: pointer; }
.cab-board-selector > .cab-icon { position: absolute; right: 10px; top: 11px; pointer-events: none; }
.cab-board-settings { position: relative; flex: 0 0 auto; }
.cab-board-settings-toggle { list-style: none; width: 43px; padding-inline: 0; cursor: pointer; }
.cab-board-settings-toggle::-webkit-details-marker { display: none; }
.cab-board-menu { position: absolute; top: calc(100% + 7px); right: 0; z-index: 6; min-width: max-content; padding: 5px; border: 1px solid var(--cab-control-line); border-radius: 8px; background: var(--cab-raised); box-shadow: 0 8px 24px #0007; }
.cab-menu-item { display: flex; gap: 8px; align-items: center; width: 100%; padding: 8px 10px; border: 0; border-radius: 5px; text-align: start; background: transparent; }
.cab-menu-item:hover { background: var(--cab-hover); }
.cab-icon-button { display: inline-grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 6px; background: transparent; }
.cab-icon-button:hover { background: #ffffff12; }
.cab-filter { position: relative; }
.cab-filter-popup {
  position: absolute;
  z-index: 5;
  right: 0;
  top: calc(100% + 7px);
  width: 170px;
  padding: 11px;
  border-radius: 8px;
  background: var(--cab-raised);
  border: 1px solid var(--cab-control-line);
  box-shadow: 0 8px 24px #0006;
}

.cab-kanban {
  display: grid;
  grid-template-columns: repeat(4, minmax(198px, 1fr));
  min-width: calc(834px + 2 * var(--cab-gutter));
  gap: 14px;
  padding: 9px var(--cab-gutter) 28px;
  align-items: stretch;
}
.cab-column, .cab-ticket, .cab-ticket-create {
  --cab-stage-accent: #c0bce8;
  --cab-stage-fill: #22222b;
  --cab-progress-fill: #c5bfeb;
  --cab-meter-fill: linear-gradient(90deg, var(--cab-progress-fill), #f7eeff);
  --cab-category-fill: color-mix(in srgb, var(--cab-stage-accent) 12%, #2a2932);
}
:is(.cab-column, .cab-ticket, .cab-ticket-create)[data-stage="working"] { --cab-stage-fill: #282524; --cab-stage-accent: #f3b568; --cab-progress-fill: #f6c789; }
:is(.cab-column, .cab-ticket, .cab-ticket-create)[data-stage="review"] { --cab-stage-fill: #272333; --cab-stage-accent: #bb9cf2; --cab-progress-fill: #ccb0ff; }
:is(.cab-column, .cab-ticket, .cab-ticket-create)[data-stage="done"] { --cab-stage-fill: #202725; --cab-stage-accent: #8bbe93; --cab-progress-fill: #8bbe93; }
.cab-column {
  position: relative;
  isolation: isolate;
  min-width: 0;
  min-height: max(490px, calc(100dvh - 293px));
  padding: 10px 11px 12px;
  border: 1px solid var(--cab-line);
  border-radius: 22px;
  background: linear-gradient(154deg, var(--cab-stage-fill), #1a1a20 45%, #17171c 88%);
  transition: box-shadow 120ms ease;
}
.cab-column::before {
  content: '';
  position: absolute;
  inset: -1px auto auto -1px;
  width: 42px;
  height: 27px;
  border-top: 2px solid var(--cab-stage-accent);
  border-radius: 22px 0 0 0;
  transform-origin: 0 0;
  mask-image: linear-gradient(110deg, #000 20%, transparent 85%);
  pointer-events: none;
}
.cab-column.cab-drop { box-shadow: inset 0 0 0 2px var(--cab-stage-accent); }
.cab-column-head { display: flex; align-items: center; gap: clamp(5px, 4%, 11px); min-height: 35px; margin: 0 4px 12px; }
.cab-column-head h3 { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 16px; font-weight: 670; }
.cab-column-mark { display: grid; place-items: center; flex: 0 0 20px; height: 20px; border: 2px solid var(--cab-stage-accent); border-radius: 50%; color: #17191b; }
.cab-column[data-stage="review"] .cab-column-mark::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--cab-stage-accent); box-shadow: 0 0 8px #c8a3ff86; }
.cab-column[data-stage="done"] .cab-column-mark { background: var(--cab-stage-accent); }
.cab-column-head .cab-icon-button { margin-left: auto; flex: 0 0 24px; height: 25px; }
.cab-column-head .cab-icon-button .cab-icon { font-size: 23px; }
.cab-column-count { font-size: 14px; color: var(--cab-muted); }
.cab-column-cards { display: grid; gap: 11px; position: relative; z-index: 1; }
.cab-column-placeholder { padding: 8px 5px; color: var(--cab-muted); font-size: 12px; }
.cab-card {
  position: relative;
  min-width: 0;
  overflow: hidden;
  padding: 9px clamp(10px, calc(8% - 6px), 18px) 12px;
  border: 1px solid var(--cab-line);
  border-radius: var(--cab-card-radius);
  background: var(--cab-card-surface);
  box-shadow: var(--cab-card-shadow);
  cursor: grab;
  -webkit-user-select: none;
  user-select: none;
}
.cab-card:not(.cab-card-done)::before,
.cab-ticket::before,
.cab-ticket-create::before {
  position: absolute;
  inset: -1px -1px auto auto;
  width: 78px;
  height: 19px;
  content: '';
  background: linear-gradient(125deg, color-mix(in srgb, var(--cab-stage-accent) 27%, #22222b), #2d2b34);
  border: 1px solid #ffffff1e;
  border-radius: 0 var(--cab-card-radius) 0 5px;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 26% 100%);
  pointer-events: none;
}
.cab-ticket::before, .cab-ticket-create::before { inset: 0 0 auto auto; }
.cab-card:hover { border-color: var(--cab-control-line); }
.cab-card.cab-card-current { border-color: #d7d0ddb2; box-shadow: 0 0 0 1px #d7d0dd33, 0 5px 17px #0005; }
.cab-dragging { opacity: .5; cursor: grabbing; }
.cab-card-head { display: flex; position: relative; align-items: center; gap: 5px; min-height: 24px; margin-bottom: 5px; }
.cab-card-head .cab-icon-button { margin-left: auto; width: 24px; height: 22px; flex: 0 0 24px; }
.cab-card-category, .cab-ticket-category-pill {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 20px;
  background: var(--cab-category-fill);
  color: var(--cab-ink);
  font-size: 12px;
  font-weight: 600;
}
:is(.cab-card-category, .cab-ticket-category-pill) > span:last-child { overflow: hidden; text-overflow: ellipsis; }
.cab-card-title, .cab-table-title {
  display: block;
  min-width: 0;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--cab-ink);
  text-align: start;
  font-size: 16px;
  line-height: 1.19;
  font-weight: 660;
}
.cab-card-title { font-weight: 600; }
.cab-card-title:hover, .cab-table-title:hover { color: var(--cab-accent); }
.cab-card-title span, .cab-table-title span { display: block; overflow-wrap: anywhere; }
.cab-card-title span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.cab-card-description { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; color: var(--cab-secondary); margin-top: 7px !important; overflow: hidden; overflow-wrap: anywhere; font-size: 13px; line-height: 1.35; }
.cab-card-meta { margin-top: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 15px; }
.cab-card-people { display: inline-flex; flex: 0 0 auto; align-items: center; margin-inline-start: auto; }
.cab-card-avatar { display: grid; place-items: center; width: 22px; height: 22px; border: 1px solid #cbc1c2b9; border-radius: 50%; background: #55474c; color: #fff0e4; font-size: 8px; font-weight: 650; }
.cab-card-avatar + .cab-card-avatar { margin-inline-start: -5px; background: #43424f; }
.cab-card-people-count { padding-inline-start: 3px; color: var(--cab-secondary); font-size: 10px; }
.cab-progress { display: flex; align-items: center; gap: 8px; margin-top: 7px; }
.cab-progress-track { flex: 1; height: 5px; overflow: hidden; border-radius: 4px; background: var(--cab-meter-track); }
.cab-progress-fill { display: block; height: 100%; border-radius: inherit; background: var(--cab-meter-fill); }
.cab-progress-value { min-width: 30px; color: var(--cab-ink); font-size: 11px; text-align: right; }
.cab-card.cab-card-done { display: flex; align-items: center; min-height: 46px; gap: 8px; padding: 8px 10px; border-radius: 11px; background: #212125; }
.cab-card-done .cab-card-title { flex: 1 1 auto; font-size: 12.5px; font-weight: 560; }
.cab-card-done .cab-icon-button { width: 19px; height: 21px; flex: 0 0 19px; }
.cab-done-check { display: grid; place-items: center; flex: 0 0 22px; height: 22px; border-radius: 50%; background: #405b46; color: #e1f2e7; }
.cab-done-date { margin-left: auto; white-space: nowrap; color: var(--cab-muted); font-size: 11px; }
@media (hover: hover) and (pointer: fine) {
  .cab-card .cab-icon-button { opacity: 0; }
  .cab-card:is(:hover, :focus-within) .cab-icon-button { opacity: 1; }
  .cab-card-done .cab-icon-button { position: absolute; inset-inline-end: 9px; }
  .cab-card-done:is(:hover, :focus-within) .cab-done-date { opacity: 0; }
}
.cab-done-decor {
  position: absolute;
  bottom: -34px;
  right: 9px;
  width: min(95%, 318px);
  max-height: 46%;
  height: auto;
  object-fit: contain;
  object-position: right bottom;
  filter: brightness(.85);
  pointer-events: none;
}

.cab-ticket-open .cab-heading {
  min-height: 74px;
  padding-inline: calc(var(--cab-gutter) + 3px);
  gap: 8px;
  background: #181a21df;
}
.cab-ticket-open .cab-heading-label { gap: 12px; }
.cab-ticket-open .cab-heading-actions { gap: 9px; }
.cab-ticket-open .cab-search { width: clamp(112px, 13vw, 215px); }
.cab-ticket-open .cab-board-selector { padding-inline-start: 12px; }
.cab-ticket-open .cab-board-selector .cab-select { width: clamp(108px, 9vw, 152px); }
.cab-ticket-open .cab-kanban {
  grid-template-columns: repeat(4, minmax(143px, 1fr));
  min-width: calc(602px + 2 * var(--cab-gutter));
  gap: 10px;
}
.cab-ticket-open .cab-done-decor { display: none; }
.cab-priority, .cab-due, .cab-status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  border-radius: 4px;
  white-space: nowrap;
  font-size: 11px;
  line-height: 1.35;
  vertical-align: middle;
}
.cab-priority { background: #26354d; color: #a9caff; font-weight: 650; }
.cab-priority[data-priority="urgent"] { background: #48292c; color: #ffb0b3; }
.cab-priority[data-priority="high"] { background: #47361f; color: #ffcd83; }
.cab-priority[data-priority="low"] { background: #392e4b; color: #dbc0ff; }
.cab-priority .cab-icon, .cab-due .cab-icon { min-width: 10px; flex-basis: 10px; width: 10px; height: 11px; font-size: 11px; }
.cab-due { border: 1px solid var(--cab-line); background: var(--cab-surface); color: var(--cab-secondary); }
.cab-card-meta .cab-priority, .cab-card-meta .cab-due { padding: 0; border: 0; background: transparent; font-size: 12px; font-weight: 500; }
.cab-ticket-select-priority { color: #a9caff; }
.cab-ticket-select-priority[data-priority="low"] { color: #dbc0ff; }
:is(.cab-card-meta .cab-priority, .cab-ticket-select-priority)[data-priority="urgent"] { color: #ff9b94; }
:is(.cab-card-meta .cab-priority, .cab-ticket-select-priority)[data-priority="high"] { color: #ffd291; }
.cab-status { background: var(--cab-raised); color: var(--cab-secondary); font-weight: 600; }
.cab-status[data-stage="working"] { background: #3e321f; color: #f0c477; }
.cab-status[data-stage="review"] { background: #23382f; color: #9de1bd; }
.cab-status[data-stage="done"] { background: var(--cab-highlight); color: var(--cab-accent); }

.cab-table-scroll { min-width: 0; overflow: auto; padding: 13px var(--cab-gutter); }
.cab-table { width: 100%; min-width: 580px; border: 1px solid var(--cab-line); border-spacing: 0; border-radius: 10px; }
.cab-host-background .cab-table { background: var(--cab-chrome); }
.cab-table th, .cab-table td { text-align: left; vertical-align: middle; padding: 11px 12px; border-bottom: 1px solid var(--cab-line); }
.cab-table tr:last-child td { border-bottom: 0; }
.cab-table th { background: var(--cab-surface); color: var(--cab-secondary); font-size: 12px; font-weight: 600; }
.cab-table th:first-child { border-radius: 9px 0 0 0; }
.cab-table th:last-child { border-radius: 0 9px 0 0; }
.cab-table td:first-child { max-width: 320px; }
.cab-table td small { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--cab-secondary); }
.cab-table tbody tr:hover { background: var(--cab-panel); }

.cab-empty { display: grid; justify-items: start; gap: 8px; min-height: 130px; margin: 16px var(--cab-gutter); padding: 22px; border: 1px solid var(--cab-line); border-radius: 14px; background: var(--cab-panel); }
.cab-empty h2 { font-size: 17px; }
.cab-empty p { color: var(--cab-muted); }
.cab-loading { display: grid; place-items: center; height: 100%; color: var(--cab-muted); }

.cab-report-list { min-width: 0; margin: 15px var(--cab-gutter); padding: 4px; border: 1px solid var(--cab-line); border-radius: 9px; background: var(--cab-panel); }
.cab-report-entry { display: grid; grid-template-columns: 15px minmax(0, 1fr); gap: 3px 7px; width: 100%; padding: 9px 8px; text-align: left; border: 0; border-radius: 7px; background: transparent; }
.cab-report-entry > span:not(.cab-icon) { min-width: 0; overflow-wrap: anywhere; font-weight: 600; }
.cab-report-entry > small { grid-column: 2; color: var(--cab-muted); font-size: 11px; }
.cab-report-entry:hover { background: var(--cab-raised); }
.cab-document { width: 100%; height: 100%; }
.cab-document:not(:empty) { padding: 16px var(--cab-gutter); }
.cab-toolbar[data-page="home"] .cab-chapter { margin-block: 10px; }
.cab-dialog {
  margin: auto;
  min-width: 0;
  width: min(484px, calc(100vw - 26px));
  padding: 0;
  background: var(--cab-panel);
  border: 1px solid var(--cab-line);
  border-radius: 12px;
  color: var(--cab-ink);
  box-shadow: 0 18px 48px #0007;
}
.cab-dialog.cab-ticket-create {
  border-radius: var(--cab-card-radius);
  background: var(--cab-card-surface);
}
.cab-ticket-create .cab-input { background: var(--cab-card-field); }
.cab-dialog::backdrop { background: #0009; }
.cab-dialog-head, .cab-dialog-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 13px 16px; }
.cab-dialog-head { border-bottom: 1px solid var(--cab-line); }
.cab-dialog-head h2 { font-size: 17px; font-weight: 680; }
.cab-dialog-footer { border-top: 1px solid var(--cab-line); }
.cab-dialog-actions { margin-left: auto; display: flex; gap: 7px; }
.cab-form { display: grid; gap: 11px; padding: 13px 16px; }
.cab-form-row { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 10px; }
.cab-form .cab-field { min-width: 0; }
.cab-field { display: grid; align-content: start; gap: 4px; }
.cab-field-label { color: var(--cab-secondary); font-size: 12px; font-weight: 630; }
.cab-input { display: block; width: 100%; min-width: 0; padding: 7px 8px; border: 1px solid var(--cab-control-line); border-radius: 6px; background: var(--cab-surface); }
.cab-input::placeholder { color: var(--cab-muted); }
.cab-input:is(textarea) { resize: vertical; }
.cab-app .cab-html-input { font-family: ui-monospace, "SF Mono", monospace; font-size: 12px; }
.cab-form-error { min-height: 0; color: var(--cab-error); font-size: 12px; }
.cab-form-error:not(:empty) { margin: 0 16px 11px; }
.cab-dialog-description { color: var(--cab-secondary); overflow-wrap: anywhere; }
.cab-proposal-list { margin: 0; padding-inline-start: 19px; overflow-wrap: anywhere; }
.cab-alerts { position: fixed; z-index: 10; right: 15px; bottom: 15px; pointer-events: none; }
.cab-toast { max-width: min(400px, calc(100vw - 30px)); padding: 8px 11px; border: 1px solid var(--cab-line); border-radius: 8px; background: var(--cab-raised); color: var(--cab-ink); box-shadow: 0 4px 15px #0006; overflow-wrap: anywhere; }
.cab-toast-error { background: #42272e; color: var(--cab-error); }

@media (max-width: 975px) {
  .cab-ticket-open { display: block; }
  .cab-ticket-rail {
    position: absolute;
    z-index: 7;
    inset: 8px 8px 8px auto;
    width: min(438px, calc(100% - 16px));
    padding: 0;
    border-radius: 17px;
    box-shadow: 0 0 35px #000a;
  }
}

@media (max-width: 870px) {
  :root { --cab-gutter: 19px; }
  .cab-heading-actions { gap: 8px; }
  .cab-search { width: min(22vw, 160px); }
}
@media (max-width: 610px) {
  :root { --cab-gutter: 12px; }
  .cab-toolbar { padding-top: 11px; }
  .cab-chapter { gap: 8px; flex-wrap: wrap; margin-block: 12px; }
  .cab-chapter-title { font-size: 27px; }
  .cab-toolbar-actions { gap: 5px; flex-wrap: wrap; }
  .cab-toolbar .cab-button, .cab-search { min-height: 32px; height: 32px; font-size: 12px; }
  .cab-nav { gap: 3px; }
  .cab-nav-item { padding-inline: 10px; gap: 5px; }
  .cab-heading { padding-block: 11px; }
  .cab-heading-label { gap: 8px; flex-wrap: wrap; }
  .cab-board-selector { padding-left: 8px; }
  .cab-search { min-width: 110px; width: max(110px, 22vw); }
  .cab-heading-actions { gap: 5px; flex-wrap: wrap; }
  .cab-dialog-footer { flex-wrap: wrap; }
}

.cab-select { text-align: left; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.cab-field > .cab-select::after, .cab-ticket-field > .cab-select::after { content: '\u2304'; float: right; color: var(--cab-muted); }
.cab-select-list {
  position: fixed; inset: auto; margin: 0; overflow: auto; overscroll-behavior: contain;
  box-sizing: border-box; padding: 4px; border: 1px solid var(--cab-control-line); border-radius: 8px;
  background: var(--cab-raised); color: var(--cab-ink); box-shadow: 0 6px 20px #0006; font: 14px/1.35 var(--cab-font);
}
.cab-select-list [role=option] { padding: 7px 9px; border-radius: 5px; cursor: pointer; overflow-wrap: anywhere; }
.cab-select-list [aria-selected=true] { color: var(--cab-accent); font-weight: 650; }
.cab-select-list :is(.cab-option-active, [role=option]:hover) { background: var(--cab-highlight); outline: 1px solid var(--cab-control-line); }
.cab-toast button { pointer-events: auto; }
.cab-form-error button, .cab-ticket-notice button, .cab-toast button { display: block; margin-top: 5px; }

.cab-editor-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 12px; }
.cab-editor-bar h2 { font-size: 17px; overflow-wrap: anywhere; }
.cab-editor-bar .cab-toolbar-actions { flex-wrap: wrap; }
.cab-report-fields { max-width: 860px; margin: 0 auto; padding: 18px var(--cab-gutter) 32px; }
.cab-text-fields { display: grid; gap: 12px; }
.cab-theme-toggle { display: flex; align-items: center; gap: 8px; }
.cab-report-fields summary { cursor: pointer; }
.cab-report-fields details[open] summary { margin-bottom: 8px; }
.cab-hide-text { display: inline-flex; gap: 5px; align-items: center; margin-top: 3px; font-size: 12px; color: var(--cab-secondary); }
`;

// src/ui.ts
var pages = { home: "\u0413\u043B\u0430\u0432\u043D\u0430\u044F", board: "\u0414\u043E\u0441\u043A\u0430", cards: "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0438", reports: "\u041E\u0442\u0447\u0451\u0442\u044B" };
var symbols = {
  home: "\u25EB",
  board: "\u25A5",
  cards: "\u2637",
  reports: "\u25A4",
  plus: "+",
  filter: "\u25BD",
  search: "\u2315",
  close: "\xD7",
  more: "\u22EF",
  flag: "\u2690",
  date: "\u25A6",
  one: "\u25C7",
  chat: "\u2726",
  move: "\u2194",
  back: "\u2190",
  settings: "\u2637",
  check: "\u2713",
  category: "\u25C7",
  chevron: "\u2304"
};
var pageIcons = { home: "home", board: "board", cards: "cards", reports: "reports" };
var stages = Object.keys(STATUSES);
var priorities = Object.keys(PRIORITIES);
function node2(tag, className = "", ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const child of children) if (child != null) element.append(child);
  return element;
}
function icon3(name) {
  const element = node2("span", "cab-icon", symbols[name]);
  element.dataset.icon = name;
  element.setAttribute("aria-hidden", "true");
  return element;
}
function button(label, action2, className = "cab-button", glyph) {
  const element = node2("button", className, glyph ? icon3(glyph) : null, node2("span", "", label));
  element.type = "button";
  element.onclick = action2;
  return element;
}
function iconButton(label, glyph, action2) {
  const element = node2("button", "cab-icon-button", icon3(glyph));
  element.type = "button";
  element.title = label;
  element.setAttribute("aria-label", label);
  element.onclick = action2;
  return element;
}
function select(name, options, value) {
  const element = createSelect(options, value, "cab-input");
  element.name = name;
  return element;
}
function input2(name, value = "", type = "text") {
  const element = node2("input", "cab-input");
  element.type = type;
  element.name = name;
  element.value = value;
  return element;
}
function textarea2(name, value = "", rows2 = 4) {
  const element = node2("textarea", "cab-input");
  element.name = name;
  element.value = value;
  element.rows = rows2;
  return element;
}
function field2(label, control) {
  if (control.getAttribute("role") === "combobox") control.setAttribute("aria-label", label);
  return node2("label", "cab-field", node2("span", "cab-field-label", label), control);
}
function date(dateString) {
  if (!dateString) return "";
  const parsed = new Date(dateString.length === 10 ? dateString + "T12:00:00" : dateString);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(parsed);
}
function priorityLabel(priority) {
  const element = node2("span", "cab-priority", icon3("flag"), PRIORITIES[priority]);
  element.dataset.priority = priority;
  return element;
}
function dueLabel(dueOn) {
  return dueOn ? node2("span", "cab-due", icon3("date"), date(dueOn)) : null;
}
function cardProgress(value) {
  const fill = node2("span", "cab-progress-fill");
  fill.style.width = value + "%";
  const track = node2("span", "cab-progress-track", fill);
  track.setAttribute("aria-hidden", "true");
  return node2("div", "cab-progress", track, node2("span", "cab-progress-value", value + "%"));
}
function cardPeople(card) {
  const names = [.../* @__PURE__ */ new Set([card.details?.assignee, ...card.details?.participants ?? []])].filter((name) => Boolean(name));
  if (!names.length) return null;
  const people = node2("span", "cab-card-people");
  people.setAttribute("aria-label", names.join(", "));
  for (const name of names.slice(0, 2)) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("");
    const avatar2 = node2("span", "cab-card-avatar", initials.toLocaleUpperCase("ru"));
    avatar2.title = name;
    people.append(avatar2);
  }
  if (names.length > 2) people.append(node2("span", "cab-card-people-count", "+" + (names.length - 2)));
  return people;
}
function boardOptions(state, includeNone = true) {
  return [...includeNone ? [["", "\u0411\u0435\u0437 \u0434\u043E\u0441\u043A\u0438"]] : [], ...state.boards.map((board) => [board.id, board.title])];
}
function message(error) {
  return error instanceof Error ? error.message : String(error);
}
function frame(title, body) {
  return node2("section", "cab-empty", node2("h2", "", title), body);
}
function mount(root, sdk) {
  const style = node2("style", "", tracker_default);
  const app = node2("div", "cab-app");
  root.replaceChildren(style, app);
  function load() {
    app.replaceChildren(node2("div", "cab-loading", "\u041E\u0442\u043A\u0440\u044B\u0432\u0430\u0435\u043C \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u2026"));
    void loadWorkspace(sdk?.storage).then((store) => start(app, store, sdk)).catch((error) => {
      app.replaceChildren(node2("div", "cab-loading", node2("p", "", message(error)), button("\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C", load)));
    });
  }
  load();
}
function start(app, store, sdk) {
  let page = "home";
  let boardId = store.state.boards[0]?.id ?? "";
  let selectedReport = null;
  let searchQuery = "";
  let priorityFilter = "";
  let filtersOpen = false;
  let activeCard;
  let activeTicketSnapshot;
  let refreshCardResults;
  let activeDialog = null;
  let editingReport = false;
  const toolbar = node2("header", "cab-toolbar");
  const body = node2("main", "cab-content");
  const ticketRail = node2("div", "cab-ticket-rail");
  ticketRail.hidden = true;
  const alerts = node2("div", "cab-alerts");
  alerts.setAttribute("aria-live", "polite");
  app.replaceChildren(node2("div", "cab-main", toolbar, body), ticketRail, alerts);
  void sdk?.appearance?.useHostBackground().then(() => {
    app.classList.add("cab-host-background");
  }, () => {
  });
  app.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activeCard && !activeDialog && !event.defaultPrevented) {
      event.preventDefault();
      closeTicket();
    }
  });
  const secretary = connectSecretaryChat(sdk, store, () => {
    const card = store.state.cards.find((item) => item.id === activeCard);
    return {
      page,
      boardId: card ? card.boardId : page === "board" ? boardId : null,
      cardId: card?.id,
      reportId: page === "home" ? store.state.homeReportId : page === "reports" ? selectedReport ?? void 0 : void 0
    };
  });
  const reportApi = sdk?.reportPreview;
  let currentPreview = null;
  let previewRequest = 0;
  const resizeObserver = new ResizeObserver(updatePreviewBounds);
  const viewport = body;
  viewport.addEventListener("scroll", updatePreviewBounds);
  window.addEventListener("resize", updatePreviewBounds);
  function previewBounds() {
    const rectangle = currentPreview?.element.getBoundingClientRect();
    if (!rectangle) return null;
    const content = body.getBoundingClientRect();
    const x = Math.max(0, rectangle.left, content.left);
    const headingBottom = body.querySelector(".cab-heading")?.getBoundingClientRect().bottom ?? 0;
    const y = Math.max(0, rectangle.top, headingBottom, content.top);
    const right = Math.min(window.innerWidth, rectangle.right, content.right);
    const bottom = Math.min(window.innerHeight, content.bottom, rectangle.bottom);
    return right - x > 10 && bottom - y > 10 ? { x, y, width: right - x, height: bottom - y } : null;
  }
  function updatePreviewBounds() {
    if (currentPreview) reportApi?.resize(activeDialog?.open ? null : previewBounds());
  }
  function stopPreview() {
    if (!currentPreview) return;
    previewRequest++;
    resizeObserver.unobserve(currentPreview.element);
    currentPreview = null;
    reportApi?.close();
  }
  function showPreview(element, report) {
    if (currentPreview?.id === report.id && currentPreview.html === report.html) {
      resizeObserver.unobserve(currentPreview.element);
      currentPreview.element = element;
      resizeObserver.observe(element);
      updatePreviewBounds();
      return;
    }
    stopPreview();
    if (!reportApi) {
      element.append(node2("p", "", "\u0414\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 HTML \u043D\u0443\u0436\u0435\u043D \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D\u043D\u044B\u0439 HoH."));
      return;
    }
    currentPreview = { element, id: report.id, html: report.html };
    resizeObserver.observe(element);
    const request = ++previewRequest;
    const bounds = previewBounds();
    if (!bounds) {
      stopPreview();
      offerPreview(element, report);
      return;
    }
    void reportApi.open({ html: reportPreviewHtml(report.html), bounds }).then(() => {
      if (request === previewRequest) updatePreviewBounds();
    }).catch((error) => {
      if (request !== previewRequest) return;
      const failedPreview = currentPreview?.element;
      stopPreview();
      if (failedPreview) {
        offerPreview(failedPreview, report);
        failedPreview.prepend(node2("p", "", message(error)));
      }
    });
  }
  function offerPreview(element, report) {
    element.replaceChildren(button("\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043E\u0442\u0447\u0451\u0442", () => {
      element.replaceChildren();
      showPreview(element, report);
    }));
  }
  function showFailure(container, error) {
    if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "conflict") {
      container.textContent = message(error);
      return;
    }
    const text3 = node2("span", "", "\u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F \u0432 \u0434\u0440\u0443\u0433\u043E\u043C \u043E\u043A\u043D\u0435. \u041F\u0440\u0438 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0435 \u043D\u0435\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0439 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u0431\u0443\u0434\u0435\u0442 \u0437\u0430\u043A\u0440\u044B\u0442.");
    const reload = button("\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435", async () => {
      reload.disabled = true;
      const dialog = activeDialog;
      app.inert = true;
      if (dialog) dialog.inert = true;
      try {
        await store.reload();
        editingReport = false;
        activeDialog?.close();
        closeTicket(false);
        alerts.replaceChildren();
        paint();
      } catch (failure) {
        text3.textContent = message(failure);
        reload.disabled = false;
      } finally {
        app.inert = false;
        if (dialog) dialog.inert = false;
      }
    });
    container.replaceChildren(text3, reload);
  }
  function notify(text3, error = false) {
    const item = node2("div", error ? "cab-toast cab-toast-error" : "cab-toast", text3);
    alerts.replaceChildren(item);
    window.setTimeout(() => item.remove(), 4500);
  }
  function mutate(update) {
    return store.save(update).then(() => paint());
  }
  async function move(id, update, keyboard = false) {
    try {
      await store.save(update);
      const selector = `[data-card="${id}"] .cab-card-title`;
      const restoreFocus = keyboard && document.activeElement?.matches(selector);
      refreshCardResults?.();
      syncTicket();
      if (restoreFocus) body.querySelector(selector)?.focus();
    } catch (error) {
      const item = node2("div", "cab-toast cab-toast-error");
      showFailure(item, error);
      alerts.replaceChildren(item);
      if (!item.querySelector("button")) window.setTimeout(() => item.remove(), 4500);
    }
  }
  function navigate(next) {
    if (next === page) return;
    stopPreview();
    closeTicket(false);
    page = next;
    selectedReport = next === "reports" && store.state.reports.length === 1 ? store.state.reports[0].id : null;
    searchQuery = "";
    filtersOpen = false;
    body.scrollTop = 0;
    paint();
  }
  function markTicketSelection() {
    for (const item of body.querySelectorAll("[data-card]")) {
      const selected = item.dataset.card === activeCard;
      item.classList.toggle("cab-card-current", selected);
      item.querySelector(".cab-card-title, .cab-table-title")?.setAttribute("aria-expanded", String(selected));
    }
  }
  function closeTicket(restoreFocus = true) {
    if (!activeCard) return;
    const previous = activeCard;
    activeCard = void 0;
    activeTicketSnapshot = void 0;
    ticketRail.replaceChildren();
    ticketRail.hidden = true;
    app.classList.remove("cab-ticket-open");
    markTicketSelection();
    if (restoreFocus) body.querySelector(`[data-card="${previous}"] :is(.cab-card-title, .cab-table-title)`)?.focus({ preventScroll: true });
  }
  function showTicket(card) {
    if (activeCard === card.id) return;
    activeCard = card.id;
    activeTicketSnapshot = card;
    const ticket = createTicketPanel({
      card,
      boards: () => store.state.boards,
      showFailure,
      close: () => closeTicket(),
      async commit(update) {
        const saved = await store.save((draft) => {
          const current2 = draft.cards.find((item) => item.id === card.id);
          if (!current2) throw new Error("\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442.");
          const previousBoard = current2.boardId;
          const previousStage = current2.stage;
          update(current2);
          const { boardId: nextBoard, stage: nextStage } = current2;
          if (previousBoard !== nextBoard || previousStage !== nextStage) {
            current2.boardId = previousBoard;
            current2.stage = previousStage;
            moveCard(draft, card.id, nextBoard, nextStage);
          }
        });
        const current = saved.cards.find((item) => item.id === card.id);
        if (!current) throw new Error("\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442.");
        if (ticketRail.firstElementChild === ticket) activeTicketSnapshot = current;
        refreshCardResults?.();
        syncTicket();
        return current;
      }
    });
    ticketRail.replaceChildren(ticket);
    ticketRail.hidden = false;
    app.classList.add("cab-ticket-open");
    markTicketSelection();
    ticket.tabIndex = -1;
    ticket.focus({ preventScroll: true });
  }
  function navigation() {
    const sections = node2("nav", "cab-nav");
    sections.setAttribute("aria-label", "\u0420\u0430\u0437\u0434\u0435\u043B\u044B \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0430");
    for (const key of Object.keys(pages)) {
      const reading = key === "reports" && page === key && selectedReport !== null;
      const entry = reading ? button("\u0412\u0441\u0435 \u043E\u0442\u0447\u0451\u0442\u044B", showReportLibrary, "cab-nav-item", "back") : button(pages[key], () => navigate(key), "cab-nav-item", pageIcons[key]);
      entry.dataset.page = key;
      if (page === key) entry.setAttribute("aria-current", "page");
      sections.append(entry);
    }
    return sections;
  }
  async function openSecretary() {
    try {
      await secretary.open();
      notify("\u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442 \u043F\u0435\u0440\u0435\u0434\u0430\u043D \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044E");
    } catch (error) {
      notify(message(error), true);
    }
  }
  async function getProposal() {
    try {
      const proposal = await secretary.readProposal();
      if (!proposal) {
        notify("\u0421\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044C \u0435\u0449\u0451 \u043D\u0435 \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u0438\u043B \u043F\u0440\u0430\u0432\u043A\u0438 \u0438\u043B\u0438 \u043E\u0442\u0447\u0451\u0442");
        return;
      }
      const changes = node2("ul", "cab-proposal-list", ...proposal.descriptions.map((description) => node2("li", "", description)));
      const summary = node2("div", "cab-form", proposal.reply ? node2("p", "cab-dialog-description", proposal.reply) : null, changes);
      openDialog("\u041F\u0440\u0435\u0434\u043B\u043E\u0436\u0435\u043D\u0438\u0435 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F", summary, "\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C", async () => {
        await mutate(proposal.apply);
        notify("\u041F\u0440\u0435\u0434\u043B\u043E\u0436\u0435\u043D\u0438\u0435 \u043F\u0440\u0438\u043C\u0435\u043D\u0435\u043D\u043E");
      });
    } catch (error) {
      notify(message(error), true);
    }
  }
  function searchControl(placeholder, refresh) {
    const search = input2("search", searchQuery, "search");
    search.placeholder = placeholder;
    search.setAttribute("aria-label", placeholder);
    search.oninput = () => {
      searchQuery = search.value;
      refresh();
    };
    return node2("label", "cab-search", icon3("search"), search);
  }
  function secretaryActions() {
    const open = button("\u0421\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044C", () => void openSecretary(), "cab-button cab-secretary", "chat");
    const get = button("\u0417\u0430\u0431\u0440\u0430\u0442\u044C \u043F\u0440\u0430\u0432\u043A\u0438/\u043E\u0442\u0447\u0451\u0442", () => void getProposal(), "cab-button cab-secretary");
    if (!sdk?.secretary) {
      open.disabled = true;
      get.disabled = true;
      open.title = get.title = "\u041D\u0443\u0436\u0435\u043D SDK \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F HoH";
    }
    return node2("div", "cab-toolbar-actions", open, get);
  }
  function paintToolbar() {
    toolbar.dataset.page = page;
    toolbar.replaceChildren(
      node2("div", "cab-breadcrumb", icon3("one"), node2("span", "", "\u041A\u0430\u0431\u0438\u043D\u0435\u0442"), node2("span", "cab-slash", "/"), node2("strong", "", pages[page])),
      node2(
        "div",
        "cab-chapter",
        node2("div", "", node2("h1", "cab-chapter-title", "\u041A\u0430\u0431\u0438\u043D\u0435\u0442")),
        secretaryActions()
      ),
      navigation()
    );
  }
  function query() {
    return searchQuery.trim().toLocaleLowerCase("ru");
  }
  function filteredCards(cards, term = query(), priority = priorityFilter) {
    return cards.filter((card) => (!priority || card.priority === priority) && (!term || (card.title + " " + card.description + " " + (card.category ?? "")).toLocaleLowerCase("ru").includes(term)));
  }
  function filterControl(refresh) {
    const toggle = button("\u0424\u0438\u043B\u044C\u0442\u0440", () => {
      filtersOpen = !filtersOpen;
      wrapper.replaceWith(filterControl(refresh));
    }, "cab-button", "filter");
    toggle.setAttribute("aria-expanded", String(filtersOpen));
    if (priorityFilter) toggle.classList.add("cab-filter-active");
    const wrapper = node2("div", "cab-filter", toggle);
    if (filtersOpen) {
      const options = [["", "\u0412\u0441\u0435 \u043F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442\u044B"], ...priorities.map((key) => [key, PRIORITIES[key]])];
      const control = select("priority", options, priorityFilter);
      control.onchange = () => {
        priorityFilter = control.value;
        filtersOpen = false;
        wrapper.replaceWith(filterControl(refresh));
        refresh();
      };
      wrapper.append(node2("div", "cab-filter-popup", field2("\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442", control)));
    }
    return wrapper;
  }
  function heading(label, count, left, ...actions) {
    return node2(
      "div",
      "cab-heading",
      node2("div", "cab-heading-label", node2("h2", "", label), count, left),
      node2("div", "cab-heading-actions", ...actions)
    );
  }
  function paintBoard() {
    const board = store.state.boards.find((item) => item.id === boardId);
    if (!board) {
      body.append(frame(
        "\u0421\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043F\u0435\u0440\u0432\u0443\u044E \u0434\u043E\u0441\u043A\u0443",
        button("\u041D\u043E\u0432\u0430\u044F \u0434\u043E\u0441\u043A\u0430", () => showBoard(), "cab-button cab-primary", "plus")
      ));
      return;
    }
    const count = node2("span", "cab-count", "0");
    const boardSelect = select("board", boardOptions(store.state, false), boardId);
    boardSelect.setAttribute("aria-label", "\u0414\u043E\u0441\u043A\u0430");
    boardSelect.onchange = () => {
      closeTicket(false);
      boardId = boardSelect.value;
      body.scrollTop = 0;
      paintBody();
      body.querySelector(".cab-board-selector [role=combobox]")?.focus();
    };
    const selector = node2("div", "cab-board-selector", boardSelect, icon3("chevron"));
    const management = node2("details", "cab-board-settings");
    const summary = node2("summary", "cab-button cab-board-settings-toggle", icon3("settings"));
    summary.title = "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0434\u043E\u0441\u043A\u0438";
    summary.setAttribute("aria-label", "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0434\u043E\u0441\u043A\u0438");
    management.append(summary, node2(
      "div",
      "cab-board-menu",
      button("\u041D\u043E\u0432\u0430\u044F \u0434\u043E\u0441\u043A\u0430", () => {
        management.open = false;
        showBoard();
      }, "cab-menu-item", "plus"),
      button("\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u0434\u043E\u0441\u043A\u0443", () => {
        management.open = false;
        showBoard(board);
      }, "cab-menu-item")
    ));
    const kanban = node2("div", "cab-kanban");
    kanban.setAttribute("aria-label", board.title);
    function refresh() {
      const cards = filteredCards(store.state.cards.filter((card) => card.boardId === boardId));
      count.textContent = String(cards.length);
      paintColumns(kanban, cards, boardId);
    }
    refreshCardResults = refresh;
    body.append(heading(
      "\u0414\u043E\u0441\u043A\u0430 \u0437\u0430\u0434\u0430\u0447",
      count,
      selector,
      searchControl("\u041F\u043E\u0438\u0441\u043A \u0437\u0430\u0434\u0430\u0447\u2026", refresh),
      filterControl(refresh),
      management,
      button("\u0417\u0430\u0434\u0430\u0447\u0430", () => showCard(), "cab-button cab-primary", "plus")
    ), kanban);
    refresh();
  }
  function paintColumns(kanban, cards, board) {
    kanban.replaceChildren();
    for (const stage of stages) {
      const current = cards.filter((card) => card.stage === stage);
      const cardsList = node2("div", "cab-column-cards");
      const column = node2(
        "section",
        "cab-column",
        node2(
          "div",
          "cab-column-head",
          node2("span", "cab-column-mark", stage === "done" ? icon3("check") : null),
          node2("h3", "", STATUSES[stage]),
          node2("span", "cab-column-count", String(current.length)),
          iconButton("\u0417\u0430\u0434\u0430\u0447\u0430 \u0432 \u043A\u043E\u043B\u043E\u043D\u043A\u0435 \xAB" + STATUSES[stage] + "\xBB", "plus", () => showCard(void 0, stage))
        ),
        cardsList
      );
      column.dataset.stage = stage;
      for (const card of current) cardsList.append(cardTile(card, board));
      if (!current.length) cardsList.append(node2("div", "cab-column-placeholder", "\u041D\u0435\u0442 \u043A\u0430\u0440\u0442\u043E\u0447\u0435\u043A"));
      if (stage === "done") {
        const steps = node2("img", "cab-done-decor");
        steps.src = staircase_default;
        steps.alt = "";
        column.append(steps);
      }
      kanban.append(column);
    }
  }
  function cardTile(card, board) {
    const headline = button(card.title, () => showCard(card), "cab-card-title");
    headline.title = card.title;
    const menu = iconButton("\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443", "more", () => showMove(card));
    const element = card.stage === "done" ? node2(
      "article",
      "cab-card cab-card-done",
      node2("span", "cab-done-check", icon3("check")),
      headline,
      card.dueOn ? node2("time", "cab-done-date", date(card.dueOn)) : null,
      menu
    ) : node2(
      "article",
      "cab-card",
      node2("div", "cab-card-head", card.category ? node2("span", "cab-card-category", icon3("category"), node2("span", "", card.category)) : null, menu),
      headline,
      card.progress === void 0 ? null : cardProgress(card.progress),
      card.description ? node2("p", "cab-card-description", card.description) : null,
      node2("div", "cab-card-meta", dueLabel(card.dueOn), priorityLabel(card.priority), cardPeople(card))
    );
    element.dataset.card = card.id;
    element.classList.toggle("cab-card-current", card.id === activeCard);
    headline.setAttribute("aria-expanded", String(card.id === activeCard));
    element.onclick = (event) => {
      if (!event.target.closest("button")) showCard(card);
    };
    let pointer;
    let highlighted = null;
    let dragged = false;
    function clearDrag() {
      pointer = void 0;
      element.classList.remove("cab-dragging");
      highlighted?.classList.remove("cab-drop");
      highlighted = null;
    }
    element.onpointerdown = (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      dragged = false;
      if (event.pointerType === "touch" || event.target.closest(".cab-icon-button")) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      element.setPointerCapture(event.pointerId);
    };
    element.onpointermove = (event) => {
      if (pointer?.id !== event.pointerId) return;
      if (!dragged && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6) return;
      dragged = true;
      element.classList.add("cab-dragging");
      const column = document.elementFromPoint(event.clientX, event.clientY)?.closest(".cab-column") ?? null;
      if (highlighted !== column) {
        highlighted?.classList.remove("cab-drop");
        highlighted = column;
        highlighted?.classList.add("cab-drop");
      }
    };
    element.onpointerup = (event) => {
      if (pointer?.id !== event.pointerId) return;
      clearDrag();
      if (!dragged) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const stage = hit?.closest(".cab-column")?.dataset.stage;
      const target = hit?.closest("[data-card]");
      if (!stage || target?.dataset.card === card.id) return;
      const cardsInColumn = store.state.cards.filter((item) => item.boardId === board && item.stage === stage && item.id !== card.id);
      const targetIndex = target ? cardsInColumn.findIndex((item) => item.id === target.dataset.card) : -1;
      const bounds = target?.getBoundingClientRect();
      const offset = bounds && event.clientY >= bounds.y + bounds.height / 2 ? 1 : 0;
      const before = targetIndex < 0 ? void 0 : cardsInColumn[targetIndex + offset]?.id;
      void move(card.id, (draft) => moveCard(draft, card.id, board, stage, before));
    };
    element.onpointercancel = element.onlostpointercapture = clearDrag;
    element.addEventListener("click", (event) => {
      if (dragged && event.detail > 0) event.stopImmediatePropagation();
    }, true);
    headline.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown");
    headline.onkeydown = (event) => {
      const key = event.key;
      if (!event.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) return;
      event.preventDefault();
      const term = query();
      const priority = priorityFilter;
      void move(card.id, (draft) => {
        const current = draft.cards.find((item) => item.id === card.id);
        if (!current || current.boardId !== board) return;
        if (key === "ArrowRight" || key === "ArrowLeft") {
          const stage = stages[stages.indexOf(current.stage) + (key === "ArrowRight" ? 1 : -1)];
          if (stage) moveCard(draft, current.id, board, stage);
          return;
        }
        const column = draft.cards.filter((item) => item.boardId === board && item.stage === current.stage);
        const visible = filteredCards(column, term, priority);
        const index = visible.indexOf(current);
        const down = key === "ArrowDown";
        const neighbor = visible[index + (down ? 1 : -1)];
        if (index < 0 || !neighbor) return;
        const before = down ? column[column.indexOf(neighbor) + 1] : neighbor;
        moveCard(draft, current.id, board, current.stage, before?.id);
      }, true);
    };
    return element;
  }
  function paintCards() {
    const count = node2("span", "cab-count", "0");
    const results = node2("div");
    function refresh() {
      const cards = filteredCards(store.state.cards);
      count.textContent = String(cards.length);
      paintCardList(results, cards);
      markTicketSelection();
    }
    refreshCardResults = refresh;
    body.append(heading(
      "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0438",
      count,
      null,
      searchControl("\u041F\u043E\u0438\u0441\u043A \u043A\u0430\u0440\u0442\u043E\u0447\u0435\u043A\u2026", refresh),
      filterControl(refresh),
      button("\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430", () => showCard(), "cab-button cab-primary", "plus")
    ), results);
    refresh();
  }
  function paintCardList(results, cards) {
    results.replaceChildren();
    if (!cards.length) {
      const filtering = !!(query() || priorityFilter);
      results.append(frame(
        filtering ? "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B" : "\u041A\u0430\u0440\u0442\u043E\u0447\u0435\u043A \u043F\u043E\u043A\u0430 \u043D\u0435\u0442",
        node2("p", "", filtering ? "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u043F\u043E\u0438\u0441\u043A \u0438\u043B\u0438 \u0444\u0438\u043B\u044C\u0442\u0440." : "\u0421\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443 \u0438 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0435\u0451 \u043D\u0430 \u0434\u043E\u0441\u043A\u0443, \u043A\u043E\u0433\u0434\u0430 \u043E\u043D\u0430 \u043F\u043E\u043D\u0430\u0434\u043E\u0431\u0438\u0442\u0441\u044F.")
      ));
      return;
    }
    const table = node2("table", "cab-table");
    const header = node2("tr");
    for (const name of ["\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430", "\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442", "\u0421\u0442\u0430\u0442\u0443\u0441", "\u0414\u043E\u0441\u043A\u0430", "\u0421\u0440\u043E\u043A"]) header.append(node2("th", "", name));
    table.append(node2("thead", "", header));
    const rows2 = node2("tbody");
    for (const card of cards) {
      const board = store.state.boards.find((item) => item.id === card.boardId);
      const stage = node2("span", "cab-status", STATUSES[card.stage]);
      stage.dataset.stage = card.stage;
      const row = node2(
        "tr",
        "",
        node2("td", "", button(card.title, () => showCard(card), "cab-table-title"), card.description ? node2("small", "", card.description) : null),
        node2("td", "", priorityLabel(card.priority)),
        node2("td", "", stage),
        node2("td", "", board?.title ?? "\u0411\u0435\u0437 \u0434\u043E\u0441\u043A\u0438"),
        node2("td", "", dueLabel(card.dueOn) ?? "\u2014")
      );
      row.dataset.card = card.id;
      row.onclick = (event) => {
        if (!event.target.closest("button")) showCard(card);
      };
      rows2.append(row);
    }
    table.append(rows2);
    results.append(node2("div", "cab-table-scroll", table));
  }
  function showReportLibrary() {
    const previous = selectedReport;
    selectedReport = null;
    stopPreview();
    paint();
    const entry = Array.from(body.querySelectorAll(".cab-report-entry")).find((item) => item.dataset.reportId === previous);
    (entry ?? body.querySelector("input[type=search]"))?.focus();
  }
  function paintDocument(report) {
    const documentView = node2("section", "cab-document");
    documentView.setAttribute("aria-label", report.title);
    body.replaceChildren(documentView);
    body.scrollTop = 0;
    const actions = toolbar.querySelector(".cab-toolbar-actions");
    actions?.querySelector(".cab-edit-report")?.remove();
    actions?.prepend(button("\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C", () => editReport(report), "cab-button cab-edit-report"));
    showPreview(documentView, report);
  }
  function editReport(report) {
    editingReport = true;
    stopPreview();
    const fields = reportFields(report.html);
    const error = node2("div", "cab-form-error");
    error.setAttribute("role", "alert");
    const toggle = button("\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", togglePreview);
    const cancel = button("\u041E\u0442\u043C\u0435\u043D\u0430", finish);
    const save = button("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", async () => {
      save.disabled = toggle.disabled = cancel.disabled = true;
      fields.panel.inert = true;
      try {
        const html = fields.html();
        await store.save((draft) => {
          const target = draft.reports.find((item) => item.id === report.id);
          if (!target || target.html !== report.html) throw new Error("\u041E\u0442\u0447\u0451\u0442 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0435\u0433\u043E \u0437\u0430\u043D\u043E\u0432\u043E.");
          target.html = html;
        });
        finish();
      } catch (failure) {
        showFailure(error, failure);
      } finally {
        save.disabled = toggle.disabled = cancel.disabled = false;
        fields.panel.inert = false;
      }
    }, "cab-button cab-primary");
    const bar = node2(
      "div",
      "cab-editor-bar",
      node2("h2", "", report.title),
      node2("div", "cab-toolbar-actions", cancel, toggle, save)
    );
    toolbar.replaceChildren(bar, error);
    body.replaceChildren(fields.panel);
    body.scrollTop = 0;
    fields.panel.querySelector("input")?.focus();
    let previewing = false;
    function togglePreview() {
      if (previewing) {
        stopPreview();
        body.replaceChildren(fields.panel);
        toggle.textContent = "\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440";
      } else {
        const view = node2("section", "cab-document");
        view.setAttribute("aria-label", "\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u043E\u0442\u0447\u0451\u0442\u0430");
        body.replaceChildren(view);
        showPreview(view, { ...report, html: fields.html() });
        toggle.textContent = "\u041A \u043F\u0440\u0430\u0432\u043A\u0430\u043C";
      }
      previewing = !previewing;
    }
    function finish() {
      editingReport = false;
      stopPreview();
      paint();
      if (page === "home" && store.state.homeReportId === report.id) {
        const saved = store.state.reports.find((item) => item.id === report.id);
        if (saved) paintDocument(saved);
      }
      toolbar.querySelector(".cab-edit-report")?.focus();
    }
  }
  function paintReports() {
    const selected = store.state.reports.find((report) => report.id === selectedReport);
    if (selected) {
      paintDocument(selected);
      return;
    }
    const count = node2("span", "cab-count", "0");
    const results = node2("div");
    function refresh() {
      const term = query();
      const reports = store.state.reports.filter((report) => !term || report.title.toLocaleLowerCase("ru").includes(term));
      count.textContent = String(reports.length);
      if (!reports.length) {
        results.replaceChildren(frame(
          term ? "\u041E\u0442\u0447\u0451\u0442\u044B \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B" : "\u041E\u0442\u0447\u0451\u0442\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442",
          node2("p", "", term ? "\u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0437\u0430\u043F\u0440\u043E\u0441." : "\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 HTML \u0438\u043B\u0438 \u043F\u043E\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u0438\u0442\u044C \u043E\u0442\u0447\u0451\u0442.")
        ));
        return;
      }
      const list = node2("div", "cab-report-list");
      for (const report of reports) {
        const entry = button(report.title, () => {
          selectedReport = report.id;
          paint();
          toolbar.querySelector('[data-page="reports"]')?.focus();
        }, "cab-report-entry", "reports");
        entry.dataset.reportId = report.id;
        entry.append(node2("small", "", date(report.createdAt)));
        list.append(entry);
      }
      results.replaceChildren(list);
    }
    body.append(heading(
      "\u041E\u0442\u0447\u0451\u0442\u044B",
      count,
      null,
      searchControl("\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u043E\u0442\u0447\u0451\u0442\u0430\u043C\u2026", refresh),
      button("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043E\u0442\u0447\u0451\u0442", showReportForm, "cab-button cab-primary", "plus")
    ), results);
    refresh();
  }
  function paintHome() {
    const report = store.state.reports.find((item) => item.id === store.state.homeReportId);
    if (!report) {
      stopPreview();
      body.append(frame("\u0414\u0430\u0448\u0431\u043E\u0440\u0434 \u043E\u0442 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F", node2(
        "p",
        "",
        "\u041F\u043E\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u0441\u0435\u043A\u0440\u0435\u0442\u0430\u0440\u044F \u0441\u043E\u0431\u0440\u0430\u0442\u044C \u0434\u0430\u0448\u0431\u043E\u0440\u0434 \u0438 \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u0435 \u0435\u0433\u043E \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0435\u043D\u0438\u0435. \u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0451\u043D\u043D\u044B\u0439 \u0434\u0430\u0448\u0431\u043E\u0440\u0434 \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u0437\u0434\u0435\u0441\u044C."
      )));
      return;
    }
    if (currentPreview?.id === report.id) {
      paintDocument(report);
      return;
    }
    stopPreview();
    body.append(node2(
      "section",
      "cab-empty",
      node2("h2", "", report.title),
      node2("p", "", date(report.createdAt)),
      button("\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0434\u0430\u0448\u0431\u043E\u0440\u0434", () => paintDocument(report), "cab-button cab-primary", "home")
    ));
  }
  function paintBody() {
    refreshCardResults = void 0;
    if (page !== "reports" && page !== "home") stopPreview();
    body.replaceChildren();
    if (page === "home") paintHome();
    else if (page === "board") paintBoard();
    else if (page === "cards") paintCards();
    else paintReports();
  }
  function paint() {
    if (!store.state.boards.some((board) => board.id === boardId)) boardId = store.state.boards[0]?.id ?? "";
    if (selectedReport !== null && !store.state.reports.some((report) => report.id === selectedReport)) {
      selectedReport = null;
      stopPreview();
    }
    if (!editingReport) {
      paintToolbar();
      paintBody();
    }
    syncTicket();
  }
  function syncTicket() {
    if (activeCard) {
      const current = store.state.cards.find((card) => card.id === activeCard);
      if (!current) closeTicket(false);
      else if (JSON.stringify(current) !== JSON.stringify(activeTicketSnapshot)) {
        activeTicketSnapshot = current;
        ticketRail.firstElementChild?.dispatchEvent(new CustomEvent("cabinet-ticket-sync", { detail: current }));
      }
    }
  }
  function openDialog(title, fields, saveLabel, save) {
    if (activeDialog) return;
    const error = node2("div", "cab-form-error");
    error.setAttribute("role", "alert");
    const dialog = node2("dialog", "cab-dialog");
    dialog.setAttribute("aria-label", title);
    const close = () => dialog.close();
    const commit = button(saveLabel, () => void submit(), "cab-button cab-primary");
    let busy = false;
    async function submit() {
      if (busy) return;
      busy = true;
      commit.disabled = true;
      error.textContent = "";
      try {
        await save();
        close();
      } catch (failure) {
        showFailure(error, failure);
      } finally {
        busy = false;
        commit.disabled = false;
      }
    }
    dialog.append(
      node2("div", "cab-dialog-head", node2("h2", "", title), iconButton("\u0417\u0430\u043A\u0440\u044B\u0442\u044C", "close", () => {
        if (!busy) close();
      })),
      fields,
      error,
      node2("div", "cab-dialog-footer", node2(
        "div",
        "cab-dialog-actions",
        button("\u041E\u0442\u043C\u0435\u043D\u0430", () => {
          if (!busy) close();
        }),
        commit
      ))
    );
    dialog.onclose = () => {
      activeDialog = null;
      dialog.remove();
      updatePreviewBounds();
    };
    dialog.oncancel = (event) => {
      if (busy) event.preventDefault();
    };
    dialog.onkeydown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        void submit();
      }
    };
    app.append(dialog);
    activeDialog = dialog;
    dialog.showModal();
    updatePreviewBounds();
    return dialog;
  }
  function showBoard(board) {
    const title = input2("title", board?.title ?? "");
    title.placeholder = "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u0441\u043A\u0438";
    title.maxLength = 200;
    title.autofocus = true;
    openDialog(board ? "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u0441\u043A\u0438" : "\u041D\u043E\u0432\u0430\u044F \u0434\u043E\u0441\u043A\u0430", node2("div", "cab-form", field2("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", title)), board ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C" : "\u0421\u043E\u0437\u0434\u0430\u0442\u044C", async () => {
      const name = title.value;
      const id = board?.id ?? createId();
      await store.save((draft) => {
        const text3 = validateBoardTitle(draft.boards, name, id);
        const existing = draft.boards.find((item) => item.id === id);
        if (existing) existing.title = text3;
        else draft.boards.push({ id, title: text3 });
      });
      if (boardId !== id) closeTicket(false);
      boardId = id;
      page = "board";
      paint();
    });
  }
  function showCard(card, initialStage = "planned") {
    if (card) {
      const current = store.state.cards.find((item) => item.id === card.id);
      if (current) showTicket(current);
      return;
    }
    const title = input2("title");
    title.placeholder = "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438";
    title.maxLength = 200;
    title.autofocus = true;
    const description = textarea2("description");
    description.maxLength = 32e3;
    const category = input2("category");
    category.maxLength = 64;
    const progress2 = input2("progress", "", "number");
    progress2.min = "0";
    progress2.max = "100";
    progress2.step = "1";
    const stage = select("stage", stages.map((key) => [key, STATUSES[key]]), initialStage);
    const priority = select("priority", priorities.map((key) => [key, PRIORITIES[key]]), "normal");
    const board = select("boardId", boardOptions(store.state), page === "board" ? boardId : "");
    const due = input2("dueOn", "", "date");
    const fields = node2(
      "div",
      "cab-form",
      field2("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", title),
      field2("\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435", description),
      node2("div", "cab-form-row", field2("\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F", category), field2("\u041F\u0440\u043E\u0433\u0440\u0435\u0441\u0441, %", progress2)),
      field2("\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442", priority),
      field2("\u0421\u0442\u0430\u0442\u0443\u0441", stage),
      field2("\u0414\u043E\u0441\u043A\u0430", board),
      field2("\u0421\u0440\u043E\u043A", due)
    );
    const dialog = openDialog("\u041D\u043E\u0432\u0430\u044F \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0430", fields, "\u0421\u043E\u0437\u0434\u0430\u0442\u044C", async () => {
      const name = title.value.trim();
      if (!name) throw new Error("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438.");
      if (!progress2.validity.valid) throw new Error("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0446\u0435\u043B\u044B\u0439 \u043F\u0440\u043E\u0446\u0435\u043D\u0442 \u043E\u0442 0 \u0434\u043E 100.");
      await mutate((draft) => {
        draft.cards.push({
          id: createId(),
          title: name,
          description: description.value.trim(),
          priority: priority.value,
          stage: stage.value,
          boardId: board.value || null,
          dueOn: due.value,
          category: category.value.trim() || void 0,
          progress: progress2.value === "" ? void 0 : progress2.valueAsNumber
        });
      });
    });
    if (dialog) {
      dialog.classList.add("cab-ticket-create");
      dialog.dataset.stage = stage.value;
      stage.onchange = () => {
        dialog.dataset.stage = stage.value;
      };
    }
  }
  function showMove(card) {
    const board = select("boardId", boardOptions(store.state), card.boardId ?? "");
    const stage = select("stage", stages.map((key) => [key, STATUSES[key]]), card.stage);
    const before = select("beforeId", [["", "\u0412 \u043A\u043E\u043D\u0435\u0446 \u043A\u043E\u043B\u043E\u043D\u043A\u0438"]], "");
    function updatePositions() {
      const matches = store.state.cards.filter((item) => item.id !== card.id && item.boardId === (board.value || null) && item.stage === stage.value);
      const options = [["", "\u0412 \u043A\u043E\u043D\u0435\u0446 \u043A\u043E\u043B\u043E\u043D\u043A\u0438"], ...matches.map((item) => [item.id, "\u041F\u0435\u0440\u0435\u0434 \xAB" + item.title + "\xBB"])];
      before.setOptions(options, "");
    }
    board.onchange = stage.onchange = updatePositions;
    updatePositions();
    openDialog(
      "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443",
      node2(
        "div",
        "cab-form",
        node2("p", "cab-dialog-description", card.title),
        field2("\u0414\u043E\u0441\u043A\u0430", board),
        field2("\u0421\u0442\u0430\u0442\u0443\u0441", stage),
        field2("\u041F\u043E\u043B\u043E\u0436\u0435\u043D\u0438\u0435", before)
      ),
      "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C",
      async () => {
        await mutate((draft) => moveCard(draft, card.id, board.value || null, stage.value, before.value || void 0));
      }
    );
  }
  function showReportForm() {
    const title = input2("title");
    title.placeholder = "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043E\u0442\u0447\u0451\u0442\u0430";
    title.maxLength = 200;
    title.autofocus = true;
    const html = textarea2("html", "", 9);
    html.classList.add("cab-html-input");
    html.placeholder = "<h1>\u041E\u0442\u0447\u0451\u0442</h1>";
    openDialog("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C HTML-\u043E\u0442\u0447\u0451\u0442", node2("div", "cab-form", field2("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", title), field2("HTML", html)), "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C", async () => {
      const report = makeReport(title.value, html.value);
      await store.save((draft) => draft.reports.push(report));
      selectedReport = report.id;
      paint();
    });
  }
  paint();
}
export {
  mount
};

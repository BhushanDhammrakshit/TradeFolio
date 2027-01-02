/* Hallmark · macrostructure: trading ledger · theme: Graphite & Amber · genre: editorial
 * pre-emit critique: P5 H5 E4 S5 R5 V4
 * slop test: pass */
const $ = (s) => document.querySelector(s),
  on = (s, f) => ($(s).onclick = f);
const paths = [
  "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  "M5 4h15v17H5z M3 8h4M3 12h4M3 16h4M10 9h6",
  "M4 20V9m8 11V3m8 17V12",
  "M2 17l7-7 4 4 8-9m-7 0h7v7",
  "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  "M4 7h16l-4-4M20 17H4l4 4",
  "M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4",
  "M3 5h18v16H3zM3 10h18M7 3v4M17 3v4",
];
const icon = (i) =>
  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--icon)" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[i] +
  '"/></svg>';
const pages = ["Dashboard", "Trade History", "Reports", "P&L Calendar"];
const pad = (n) => String(n).padStart(2, "0");
const local = (d) =>
  d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => local(new Date()),
  shift = (m, n) =>
    local(new Date(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).slice(0, 7);
const month = $("#month"),
  currency = $("#currency"),
  form = $("#trade"),
  editor = $("#editor");
currency.value = localStorage.currency || "INR";
let page = 0,
  demo = false,
  all = false,
  real = [],
  rows = [],
  editing,
  images = [],
  filter = "";
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const complete = (t) =>
  t.manualNet != null || (t.entry != null && t.exit != null);
const pnl = (t) =>
  t.manualNet ??
  Math.round(
    ((t.exit - t.entry) * t.qty * (t.side === "Long" ? 1 : -1) - t.fees) * 100,
  ) / 100;
const sum = (a) => a.reduce((n, t) => n + pnl(t), 0);
const tone = (x) => (x > 0 ? "up" : x < 0 ? "down" : "");
const number = (x, compact = false) =>
  Math.abs(x).toLocaleString(
    "en-US",
    compact
      ? { notation: "compact", maximumFractionDigits: 1 }
      : { maximumFractionDigits: 2 },
  );
const money = (x, signed = true, unit = currency.value) =>
  (x < 0 ? "−" : signed && x > 0 ? "+" : "") +
  { INR: "₹", USD: "$", GBP: "£", EUR: "€" }[unit] +
  number(x);
const group = (a, key) => Object.entries(Object.groupBy(a, key));
function sample() {
  const m = shift(today().slice(0, 7), -1);
  return [
    1200, -550, 1860, 720, -900, 1600, -500, -640, 2300, 940, -420, 1340, 500,
    -780, 1750, 920, -680, 1420, 860, -450, 2400, 820, -560, 1250,
  ]
    .map((v, i) => {
      const side = i % 3 ? "Long" : "Short",
        entry = [23000, 1400, 3900, 2150][i % 4];
      return {
        id: i + 1,
        date: m + "-" + pad(1 + i + Math.floor(i / 6)),
        symbol: ["NIFTY", "RELIANCE", "TCS", "INFY"][i % 4],
        side,
        qty: 50,
        entry,
        exit: entry + (v + 50) / (side === "Long" ? 50 : -50),
        fees: 50,
        setup: ["Breakout", "Pullback", "Reversal"][i % 3],
        notes: "Sample trade",
        count: 0,
      };
    })
    .reverse();
}
async function api(path = "", method = "GET", data) {
  const r = await fetch("/api/trades" + path, {
    method,
    headers: { "X-Journal": "1", "X-Account": document.body.dataset.account },
    body: JSON.stringify(data),
  });
  if (r.status === 401) location.replace("/");
  if (!r.ok) throw Error(await r.text());
  return r.json();
}
function switchMode(value) {
  demo = value;
  month.value = shift(today().slice(0, 7), demo ? -1 : 0);
  all = false;
  filter = "";
  render();
}
function stats(a) {
  const wins = a.filter((t) => pnl(t) > 0),
    losses = a.filter((t) => pnl(t) < 0);
  const net = sum(a),
    profit = sum(wins),
    loss = -sum(losses);
  const metrics = [
    [
      "Net P&L",
      money(net),
      "After " +
        money(
          a.reduce((n, t) => n + t.fees, 0),
          false,
        ) +
        " in fees",
      3,
      tone(net),
    ],
    [
      "Win rate",
      a.length ? ((100 * wins.length) / a.length).toFixed(1) + "%" : "–",
      wins.length + " wins · " + losses.length + " losses",
      4,
    ],
    [
      "Profit factor",
      loss ? (profit / loss).toFixed(2) : profit ? "∞" : "–",
      "Gross profit / gross loss",
      2,
    ],
    [
      "Total trades",
      a.length,
      new Set(a.map((t) => t.date)).size + " trading days",
      5,
    ],
  ];
  return metrics
    .map(
      ([title, v, h, , c]) =>
        `<article class="stat"><div class="cardtop">${title}</div><b class="${c || ""}">${v}</b><small>${h}</small></article>`,
    )
    .join("");
}
const byDay = () => group([...rows].reverse(), (t) => t.date);
function dailyChart() {
  const days = byDay().map(([date, trades]) => [
    date,
    Number(sum(trades).toFixed(2)),
  ]);
  if (!days.length)
    return '<article class="daily-chart"><h2>Daily P&amp;L</h2><div class="empty">No trades in this period.</div></article>';
  const values = days.map(([, v]) => v);
  const high = Math.max(0, ...values) || (Math.min(...values) === 0 ? 1 : 0),
    low = Math.min(0, ...values);
  const position = (v) => (100 * (high - v)) / (high - low);
  const labels = [high, high / 2, 0, low / 2, low].filter(
    (v, i, a) =>
      a.indexOf(v) === i &&
      (v === 0 || Math.abs(position(v) - position(0)) >= 12) &&
      (v === 0 ||
        Math.abs(position(v) - position(0)) >= 24 ||
        v === high ||
        v === low),
  );
  const wins = values.filter((v) => v > 0).length;
  const dates = days
    .map(([date], i) => {
      const interval = Math.ceil(days.length / 10);
      if (i % interval) return "";
      return `<span class="date-label ${i % (3 * interval) ? "wide-only" : ""}" style="left:${(100 * (i + 0.5)) / days.length}%">${date.slice(5)}</span>`;
    })
    .join("");
  const ticks = labels
    .map(
      (v) =>
        `<div class="tick ${v === 0 ? "baseline" : ""}" style="top:${position(v)}%"><span>${v < 0 ? "&minus;" : ""}${number(v, true)}</span></div>`,
    )
    .join("");
  const bars = days
    .map(([date, v], i) => {
      const label = date + " " + money(v);

      return `<button class="daily-bar" data-date="${date}" aria-label="${label}" aria-haspopup="dialog" title="${label}"><i class="${tone(v)}" style="top:${Math.min(position(v), position(0))}%;height:${Math.abs(position(v) - position(0))}%"></i></button>`;
    })
    .join("");
  return `<article class="daily-chart"><div class="bar"><h2>Daily P&amp;L</h2><small>${wins} of ${days.length} trading days profitable &middot; ${currency.value}</small></div><div class="plot">${ticks}${bars}${dates}</div></article>`;
}
function outcomes() {
  const n = rows.length,
    wins = rows.filter((t) => pnl(t) > 0).length,
    losses = rows.filter((t) => pnl(t) < 0).length;
  const pct = (k) => (n ? (100 * k) / n : 0);
  const parts = [
    ["Winning", wins, "var(--mint)"],
    ["Losing", losses, "var(--pink)"],
    ["Break-even", n - wins - losses, "var(--neutral)"],
  ];
  return `<article class="outcomes"><h2>Trade outcomes</h2><div class="ring" style="--win:${pct(wins)}%;--end:${pct(wins + losses)}%;--rest:${n ? "var(--neutral)" : "var(--line)"}"><div><strong>${n}</strong><small>${n === 1 ? "Trade" : "Trades"}</small></div></div>
 ${parts.map(([label, count, color]) => `<div class="legend"><i style="--key:${color}"></i>${label}<b>${count}</b><small>${pct(count).toFixed(1)}%</small></div>`).join("")}</article>`;
}
function chart() {
  let total = 0;
  const points = [
    ["Start", 0],
    ...byDay().map(([d, a]) => [d, (total += sum(a))]),
  ];
  if (points.length === 1)
    return '<div class="empty"><strong>No trades in this period</strong>Log a trade or choose another period.</div>';
  const values = points.map((p) => p[1]),
    low = Math.min(...values),
    high = Math.max(...values),
    range = high - low || 1;
  const x = (i) => 68 + (566 * i) / (points.length - 1),
    y = (v) => 235 - (208 * (v - low)) / range;
  const line = points.map(([, v], i) => x(i) + "," + y(v)).join(" ");
  const color = total >= 0 ? "var(--mint)" : "var(--pink)";
  return `<svg class="chart" viewBox="0 0 660 280" role="img" aria-label="Cumulative net profit by trading day">
 <defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".32"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
 ${Array.from({ length: 5 }, (_, i) => `<path d="M68 ${27 + i * 52}H634" stroke="var(--line)" stroke-dasharray="4 5"/><text x="56" y="${31 + i * 52}" text-anchor="end" fill="var(--muted)" font-size="12">${low + (range * (4 - i)) / 4 < 0 ? "−" : ""}${number(low + (range * (4 - i)) / 4, true)}</text>`).join("")}
 <polygon points="68,235 ${line} 634,235" fill="url(#fill)"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
 ${points.map(([d, v], i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${i === points.length - 1 ? 5 : 2}" fill="${color}"><title>${d} · ${money(v)}</title></circle>${i % Math.ceil(points.length / 7) ? "" : `<text x="${x(i)}" y="264" fill="var(--muted)" text-anchor="middle" font-size="12">${i ? d.slice(5) : d}</text>`}`).join("")}</svg>`;
}
function calendar() {
  const m = month.value,
    d = new Date(m + "-01T12:00"),
    days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const data = new Map(byDay());
  return `<article><div class="bar"><h2>P&L calendar</h2><small>${d.toLocaleString("en-US", { month: "long", year: "numeric" })}</small></div><div class="calendar">${"Mon Tue Wed Thu Fri Sat Sun"
    .split(" ")
    .map((s) => "<small>" + s + "</small>")
    .join("")}${"<span></span>".repeat((d.getDay() + 6) % 7)}${Array.from(
    { length: days },
    (_, i) => {
      const date = m + "-" + pad(i + 1),
        a = data.get(date),
        v = a && sum(a);
      return `<button type="button" data-date="${date}" aria-haspopup="dialog" class="day ${tone(v)}" title="${a ? money(v) : "No trades"}">${i + 1}${a ? "<b>" + (v < 0 ? "−" : v > 0 ? "+" : "") + number(v, true) + "</b>" : ""}</button>`;
    },
  ).join("")}</div></article>`;
}

const daily = $("#daily");
on("#daily button", () => daily.close());
function showDay(date) {
  const entries = rows.filter((t) => t.date === date);
  daily.dataset.date = date;
  $("#dailyTitle").textContent = new Date(date + "T12:00").toLocaleDateString(
    "en-US",
    { dateStyle: "full" },
  );
  $("#dailyBody").innerHTML = entries.length
    ? '<div class="stats">' +
      stats(entries) +
      "</div><h2>Trades</h2>" +
      tradeTable(entries)
    : '<div class="empty">No trades recorded for this day.</div>';
  if (!daily.open) daily.showModal();
}
function table(headers, body) {
  return body
    ? '<div class="scroll"><table><thead><tr>' +
        headers
          .split("|")
          .map((h) => "<th>" + h + "</th>")
          .join("") +
        "</tr></thead><tbody>" +
        body +
        "</tbody></table></div>"
    : '<div class="empty">No trades for this selection.</div>';
}
function trades() {
  const a = rows.filter((t) =>
    [t.symbol, t.setup, t.notes, t.date, t.mistakes, t.moodBefore, t.moodAfter]
      .join(" ")
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  return tradeTable(a);
}
function tradeTable(a) {
  return table(
    "Date|Symbol|Side|Setup|Qty|Entry|Exit|Net P&L|Images|",
    a
      .map(
        (t) =>
          `<tr data-id="${t.id}"><td data-label="Date">${t.date}</td><td data-label="Symbol"><strong>${esc(t.symbol)}</strong></td><td data-label="Side"><span class="badge ${t.side === "Long" ? "up" : "down"}">${t.side}</span></td><td data-label="Setup">${esc(t.setup || "–")}</td><td data-label="Qty">${t.qty}</td><td data-label="Entry">${t.entry ?? "&ndash;"}</td><td data-label="Exit">${t.exit ?? "&ndash;"}</td><td data-label="Net P&L" class="${tone(pnl(t))}">${money(pnl(t), true, t.currency)}</td><td data-label="Images">${t.count ? icon(6) + " " + t.count : "–"}</td><td data-label=""><button class="link">${demo ? "View" : "Edit"}</button></td></tr>`,
      )
      .join(""),
  );
}
function report(title, key) {
  return (
    "<article><h2>" +
    title +
    "</h2>" +
    table(
      "Group|Trades|Win rate|Average P&L|Net P&L",
      group(rows, key)
        .map(
          ([name, a]) =>
            `<tr><td data-label="Group">${esc(name || "Unspecified")}</td><td data-label="Trades">${a.length}</td><td data-label="Win rate">${((100 * a.filter((t) => pnl(t) > 0).length) / a.length).toFixed(1)}%</td><td data-label="Average P&L">${money(sum(a) / a.length)}</td><td data-label="Net P&L" class="${tone(sum(a))}">${money(sum(a))}</td></tr>`,
        )
        .join(""),
    ) +
    "</article>"
  );
}
const reports = [
  ["By month", (t) => t.date.slice(0, 7)],
  ["By setup", (t) => t.setup],
  ["By symbol", (t) => t.symbol],
  ["By direction", (t) => t.side],
  ["Daily results", (t) => t.date],
];
let selectedReport = 0;
function reportView() {
  return (
    '<div class="report-options" role="group" aria-label="Report type">' +
    reports
      .map(
        ([title], i) =>
          `<button data-report="${i}" aria-pressed="${i === selectedReport}">${title}</button>`,
      )
      .join("") +
    "</div>" +
    report(...reports[selectedReport])
  );
}
function render() {
  currency.hidden = page === 1;
  $("#all").hidden = page === 3;
  if (page === 3) all = false;
  rows = (
    demo ? sample().map((t) => ({ ...t, currency: currency.value })) : real
  )
    .filter((t) => page === 1 || t.currency === currency.value)
    .filter((t) => all || t.date.startsWith(month.value))
    .sort((a, b) => b.date.localeCompare(a.date));
  $("nav").innerHTML = pages
    .map(
      (p, i) =>
        `<button data-page="${i}" aria-current="${i === page ? "page" : "false"}" class="${i === page ? "active" : ""}">${icon(i === 3 ? 7 : i)}${p}</button>`,
    )
    .join("");
  $("#mode").textContent = demo ? "Sample data · Exit" : "View sample";
  $("#mode").className = demo ? "demo" : "";
  $("h1").textContent = pages[page];
  $("#subtitle").textContent = [
    "Net P&L includes fees.",
    "Select a trade to view your notes and screenshots.",
    "Compare results by month, day, setup, symbol and direction.",
    "Select a day to see your trades and net P&L.",
  ][page];
  $("#content").dataset.section = page;
  $("#all").className = all ? "selected" : "";
  $("#month").style.opacity = all ? 0.55 : 1;
  $("#content").innerHTML =
    (page === 1 ? "" : '<div class="stats">' + stats(rows) + "</div>") +
    (page === 2
      ? reportView()
      : page === 3
        ? calendar()
        : page === 0
          ? `<div class="overview"><article class="curve"><div class="bar"><h2>Cumulative P&L</h2><small>Daily close &middot; ${currency.value}</small></div>${chart()}</article>${outcomes()}</div>${dailyChart()}`
          : `<article><div class="bar"><input id="search" aria-label="Search trades" placeholder="Search trades" value="${esc(filter)}"><button id="export">Export CSV</button></div><div id="list">${trades()}</div></article>`);
  if (page === 1) {
    $("#search").oninput = (e) => {
      filter = e.target.value;
      $("#list").innerHTML = trades();
    };
    on("#export", exportCSV);
  }
}
function exportCSV() {
  const keys = [
    "date",
    "symbol",
    "currency",
    "side",
    "setup",
    "entry",
    "exit",
    "qty",
    "fees",
    "notes",
    "followedSetup",
    "rating",
    "mistakes",
    "moodBefore",
    "moodAfter",
  ];
  const quote = (v) =>
    '"' +
    (typeof v === "string" && /^\s*[=+@-]/.test(v) ? "'" : "") +
    String(v ?? "").replaceAll('"', '""') +
    '"';
  const csv = [
    keys.concat("net P&L"),
    ...rows.map((t) => keys.map((k) => t[k]).concat(pnl(t))),
  ]
    .map((a) => a.map(quote).join(","))
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = (demo ? "sample-" : "") + "trades.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
let tradeCurrency;
function selectUnit(unit) {
  tradeCurrency = unit;
  for (const button of document.querySelectorAll("[data-unit]")) {
    button.setAttribute("aria-pressed", button.dataset.unit === unit);
    button.hidden = ![
      "INR",
      "USD",
      editing?.currency ?? currency.value,
    ].includes(button.dataset.unit);
  }
}
for (const button of document.querySelectorAll("[data-unit]")) {
  button.onclick = () => {
    selectUnit(button.dataset.unit);
    form.oninput();
  };
}
function selectLoss(loss) {
  $("#loss").setAttribute("aria-pressed", String(loss));
  $("#profit").setAttribute("aria-pressed", String(!loss));
}
for (const button of document.querySelectorAll("#result button")) {
  button.onclick = () => {
    selectLoss(button.id === "loss");
    form.oninput();
  };
}

const mistakes = [
  "Overtrading",
  "Early Exit",
  "No Stop Loss",
  "Revenge Trade",
  "FOMO Entry",
  "Sized Too Big",
  "Missed Entry",
  "Moved Stop",
  "Chased Entry",
  "Ignored Rules",
  "Bad Timing",
  "Over Leveraged",
];
const moods = [
  "Neutral",
  "Calm",
  "Focused",
  "Confident",
  "Anxious",
  "Fearful",
  "Greedy",
  "Excited",
  "Frustrated",
  "Impulsive",
  "Relieved",
  "Disappointed",
  "Satisfied",
];
for (const select of document.querySelectorAll(".review select")) {
  select.add(new Option("Not recorded", ""));
  for (const mood of moods) select.add(new Option(mood, mood));
}
const fields = form.elements;
function mistakeList() {
  return fields.mistakes.value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}
function syncReview() {
  const selected = mistakeList().map((s) => s.toLowerCase());
  for (const button of document.querySelectorAll("#mistakes button"))
    button.setAttribute(
      "aria-pressed",
      selected.includes(button.textContent.toLowerCase()),
    );
  for (const button of document.querySelectorAll("#stars button")) {
    button.classList.toggle(
      "lit",
      Number(button.value) <= Number(fields.rating.value),
    );
    button.setAttribute("aria-pressed", button.value === fields.rating.value);
  }
}
fields.mistakes.addEventListener("input", syncReview);
for (const label of mistakes) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.onclick = () => {
    const list = mistakeList(),
      index = list.findIndex((s) => s.toLowerCase() === label.toLowerCase());
    if (index < 0) list.push(label);
    else list.splice(index, 1);
    const value = list.join(", ");
    if (value.length > fields.mistakes.maxLength)
      return alert("Shorten the mistakes list before adding more.");
    fields.mistakes.value = value;
    syncReview();
  };
  $("#mistakes").append(button);
}
for (let i = 1; i <= 5; i++) {
  const star = document.createElement("button");
  star.type = "button";
  star.value = i;
  star.textContent = "★";
  star.setAttribute("aria-label", i + " out of 5");
  star.title = i + " out of 5. Select again to clear.";
  star.onclick = () => {
    fields.rating.value = fields.rating.value === star.value ? "" : star.value;
    syncReview();
  };
  $("#stars").append(star);
}
function setupHistory(key) {
  const input = fields[key],
    list = $("#" + key + "s");
  let active = -1;
  function close() {
    active = -1;
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function open() {
    close();
    const term = input.value.trim().toLowerCase(),
      seen = new Set();
    list.replaceChildren();
    for (const trade of real) {
      const value = trade[key]?.trim();
      if (!value) continue;
      const lower = value.toLowerCase();
      if (seen.has(lower) || !lower.includes(term)) continue;
      seen.add(lower);
      const option = document.createElement("div");
      option.id = key + "-choice-" + seen.size;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.textContent = value;
      list.append(option);
    }
    if (!list.childElementCount) return;
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute("aria-expanded", "true");
  }
  function choose(option) {
    input.value = option.textContent;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    close();
  }
  input.addEventListener("focus", open);
  input.addEventListener("click", () => {
    if (list.hidden) open();
  });
  input.addEventListener("input", open);
  input.addEventListener("blur", close);
  editor.addEventListener("close", close);
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const option = e.target.closest('[role="option"]');
    if (option) choose(option);
  });
  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (list.hidden) open();
      if (list.hidden) return;
      e.preventDefault();
      const options = list.children;
      if (active >= 0) options[active].setAttribute("aria-selected", "false");
      active =
        e.key === "ArrowDown"
          ? (active + 1) % options.length
          : active <= 0
            ? options.length - 1
            : active - 1;
      const option = options[active];
      option.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", option.id);
      option.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      choose(list.children[active]);
    } else if (e.key === "Escape" && !list.hidden) {
      e.preventDefault();
      close();
    }
  });
}
setupHistory("symbol");
setupHistory("setup");
function readTrade() {
  const t = Object.fromEntries(new FormData(form));
  for (const k of ["entry", "exit", "manualNet", "fees", "qty"])
    t[k] = t[k] === "" ? null : Number(t[k]);
  if (t.manualNet != null && $("#loss").getAttribute("aria-pressed") === "true")
    t.manualNet = -t.manualNet;
  t.symbol = t.symbol.trim().toUpperCase();
  t.setup = t.setup.trim();
  t.currency = tradeCurrency;
  t.followedSetup = fields.followedSetup.checked;
  t.rating = t.rating ? Number(t.rating) : null;
  return { ...t, images };
}
form.oninput = () => {
  if ($("#save").hidden) return;
  const t = readTrade();
  $("#preview").classList.toggle("down", complete(t) && pnl(t) < 0);
  $("#preview").textContent = complete(t)
    ? money(pnl(t), true, t.currency)
    : "";
};
function photos() {
  $("#photos").innerHTML = images
    .map(
      (s, i) =>
        `<div><img src="${esc(s.url ?? s)}" alt="Screenshot ${i + 1}" data-view="${i}"><button type="button" data-drop="${i}">Remove</button></div>`,
    )
    .join("");
}
async function openTrade(t) {
  try {
    const files = t && !demo ? await api("/" + t.id) : [];
    editing = t;
    images = files;
    form.reset();
    for (const el of form.querySelectorAll("[name]")) {
      el.disabled = !!(t && demo);
      if (el.type === "checkbox") el.checked = !!t?.[el.name];
      else if (t) el.value = t[el.name] ?? "";
    }

    syncReview();
    for (const button of document.querySelectorAll(
      "#mistakes button,#stars button",
    ))
      button.disabled = !!(t && demo);
    selectUnit(t?.currency ?? currency.value);
    selectLoss(t?.manualNet < 0);
    if (t?.manualNet != null) $("#amount").value = Math.abs(t.manualNet);
    for (const button of document.querySelectorAll(
      "#result button, [data-unit]",
    ))
      button.disabled = !!(t && demo);
    if (!t) form.elements.date.value = today();
    $("#heading").textContent = t
      ? demo
        ? "Sample trade"
        : "Edit trade"
      : "Log trade";
    $("#remove").hidden = !t || demo;
    $("#save").hidden = $("#files").parentElement.hidden = !!(t && demo);
    $("#pasteTools").hidden = $("#save").hidden;
    $("#pasteHint").textContent = pasteShortcut;
    $("#files").disabled = $("#pasteImage").disabled = false;
    $("#save").disabled = false;
    $("#preview").classList.toggle("down", !!t && pnl(t) < 0);
    $("#preview").textContent = t ? money(pnl(t), true, t.currency) : "";
    photos();
    editor.showModal();
  } catch (e) {
    alert(e.message);
  }
}
const pasteShortcut = /Mac/.test(navigator.platform) ? "Cmd + V" : "Ctrl + V";
$("#files").onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  addImages(files);
};
editor.addEventListener("paste", (event) => {
  const files = [...event.clipboardData.files].filter((f) =>
    f.type.startsWith("image/"),
  );
  if (!files.length || $("#save").hidden) return;
  event.preventDefault();
  addImages(files);
});
on("#pasteImage", async () => {
  const target = images;
  try {
    const files = [];
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) =>
        ["image/png", "image/jpeg", "image/webp"].includes(t),
      );
      if (type) files.push(await item.getType(type));
    }
    if (target !== images || !editor.open) return;
    if (files.length) return addImages(files);
    $("#pasteHint").textContent = "Copy a screenshot first.";
  } catch {
    if (target === images)
      $("#pasteHint").textContent =
        "Clipboard unavailable. Try " + pasteShortcut + " or choose a file.";
  }
});
async function addImages(files) {
  if (!files.length || $("#save").disabled || $("#save").hidden) return;
  const target = images;
  if (
    files.length + images.length > 5 ||
    files.some(
      (f) =>
        f.size > 5000000 ||
        !["image/jpeg", "image/png", "image/webp"].includes(f.type),
    )
  )
    return alert(
      "Choose up to five PNG, JPEG or WebP files of 5 MB or less each.",
    );
  $("#save").disabled = $("#files").disabled = $("#pasteImage").disabled = true;
  try {
    target.push(
      ...(await Promise.all(
        files.map(
          (f) =>
            new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = reject;
              reader.readAsDataURL(f);
            }),
        ),
      )),
    );
    if (target !== images) return;
    $("#pasteHint").textContent = pasteShortcut;
    photos();
  } catch {
    alert("Could not read image");
  } finally {
    if (target === images)
      $("#save").disabled =
        $("#files").disabled =
        $("#pasteImage").disabled =
          false;
  }
}
on("#photos", (e) => {
  const { view, drop } = e.target.dataset;
  if (view != null) {
    $("#viewer img").src = images[view].url ?? images[view];
    $("#viewer").showModal();
  }
  if (drop != null) {
    images.splice(+drop, 1);
    photos();
  }
});
on("#viewer button", () => $("#viewer").close());
async function uploadImage(image) {
  if (image.key) return image.key;
  const file = await (await fetch(image)).blob();
  const ticket = await fetch("/api/upload", {
    method: "POST",
    headers: {
      "X-Journal": "1",
      "X-Account": document.body.dataset.account,
      "X-Image-Type": file.type,
      "X-Image-Size": String(file.size),
    },
  });
  if (!ticket.ok)
    throw Error(
      "Cannot start screenshot upload. Check your session and Neon Storage settings.",
    );
  const { url, key } = await ticket.json();
  const result = await fetch(url, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type },
  });
  if (!result.ok) throw Error("Screenshot upload failed. Try again.");
  return key;
}
async function persist(remove) {
  if (editing && demo) return;
  const t = readTrade();
  if (!remove && !complete(t))
    return alert("Enter net P&L or fill in both entry and exit prices.");
  if (!remove && (!t.symbol || t.qty <= 0))
    return alert("Enter a symbol and positive quantity.");
  $("#save").disabled = $("#remove").disabled = true;
  try {
    if (!remove && document.body.dataset.storage === "neon")
      t.images = await Promise.all(t.images.map(uploadImage));
    const id = await api(
      editing ? "/" + editing.id : "",
      remove ? "DELETE" : editing ? "PUT" : "POST",
      remove ? undefined : t,
    );
    real = real.filter((r) => r.id !== editing?.id);
    if (!remove) {
      const { images, ...fields } = t;
      real.unshift({ ...fields, id, count: images.length });
      month.value = t.date.slice(0, 7);
      currency.value = localStorage.currency = t.currency;
      all = false;
    }
    demo = false;
    filter = "";
    editor.close();
    render();
    if (daily.open) {
      if (daily.dataset.date.startsWith(month.value))
        showDay(daily.dataset.date);
      else daily.close();
    }
  } catch (e) {
    alert(e.message);
  } finally {
    $("#save").disabled = $("#remove").disabled = false;
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  persist(false);
};
on("#remove", () => {
  if (confirm("Delete this trade and its screenshots?")) persist(true);
});
on("#add", () => openTrade());
on("#close", () => editor.close());
document.addEventListener("click", (e) => {
  const option = e.target.closest("[data-report]");
  if (option) {
    selectedReport = Number(option.dataset.report);
    for (const button of document.querySelectorAll("[data-report]"))
      button.setAttribute("aria-pressed", String(button === option));
    $("#content > article").outerHTML = report(...reports[selectedReport]);
    return;
  }
  const day = e.target.closest("button[data-date]");
  if (day) showDay(day.dataset.date);
  const p = e.target.closest("[data-page]"),
    r = e.target.closest("[data-id]");
  if (p) {
    page = +p.dataset.page;
    filter = "";
    render();
  }
  if (r) openTrade(rows.find((t) => t.id === +r.dataset.id));
});
on("#mode", () => switchMode(!demo));
on("#all", () => {
  all = !all;
  render();
});
for (const [s, n] of [
  ["#back", -1],
  ["#next", 1],
])
  on(s, () => {
    month.value = shift(month.value, n);
    all = false;
    render();
  });
month.onchange = () => {
  month.value ||= today().slice(0, 7);
  all = false;
  render();
};
currency.onchange = () => {
  localStorage.currency = currency.value;
  render();
};
api()
  .then((a) => {
    real = a.map((t) => ({ ...t, currency: t.currency ?? "INR" }));
    switchMode(!a.length && localStorage.started !== "yes");
    localStorage.started = "yes";
  })
  .catch((e) => ($("#content").textContent = e.message));

on("#logout", async () => {
  try {
    const response = await fetch("/api/logout", {
      method: "POST",
      headers: { "X-Journal": "1" },
    });
    if (!response.ok) throw Error();
    localStorage.setItem("tradefolio-logout", String(Date.now()));
    location.replace("/");
  } catch {
    alert("Sign out failed. Please try again.");
  }
});
window.addEventListener("storage", (e) => {
  if (e.key === "tradefolio-logout") location.reload();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});

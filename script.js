// ===== 1. Настройки =====
const API_URL = "https://open.er-api.com/v6/latest/";                           // курсы на сегодня
const HISTORY_URL = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@";  // курсы за прошлые дни

const CURRENCIES = {
  KGS: "Kyrgyzstani Som", USD: "US Dollar", EUR: "Euro", RUB: "Russian Ruble",
  CNY: "Chinese Yuan", KZT: "Kazakhstani Tenge", UZS: "Uzbekistani Som",
  TRY: "Turkish Lira", GBP: "British Pound", JPY: "Japanese Yen",
  KRW: "South Korean Won", AED: "UAE Dirham", INR: "Indian Rupee",
};
const DEFAULT_COMPARE = ["USD", "EUR", "RUB", "KGS", "KZT"];  // если избранных нет

// ===== 2. Элементы страницы =====
const $ = (id) => document.getElementById(id);
const fromEl = $("from"), toEl = $("to"), amountEl = $("amount");
const convertedEl = $("converted"), rateEl = $("rate"), errorEl = $("error");
const panel = $("historyPanel"), listEl = $("historyList");

// ===== 3. Избранные валюты (localStorage) =====
const getFavs = () => JSON.parse(localStorage.getItem("favs") || "[]");

function saveFavs(favs) {
  localStorage.setItem("favs", JSON.stringify(favs));
  renderFavs();
  fillSelects();
}
function addFav(code) {
  const favs = getFavs();
  if (!favs.includes(code)) favs.push(code);   // без повторов
  saveFavs(favs);
}
function renderFavs() {
  const favs = getFavs();
  $("favList").innerHTML = favs.length
    ? favs.map((c) => `<span class="chip"><button data-use="${c}">${c}</button><button data-del="${c}" aria-label="Remove ${c}">×</button></span>`).join("")
    : '<p class="hint">No favorites yet. Add currencies you use often.</p>';
}
$("favAdd").addEventListener("click", () => addFav($("favSelect").value));
$("favList").addEventListener("click", (e) => {
  if (e.target.dataset.use) toEl.value = e.target.dataset.use;                          // клик по валюте: ставим в "To"
  if (e.target.dataset.del) saveFavs(getFavs().filter((c) => c !== e.target.dataset.del)); // ×: удалить
});

// ===== 4. Выпадающие списки (избранные идут первыми, со звёздочкой) =====
function fillSelects() {
  const favs = getFavs();
  const codes = [...favs, ...Object.keys(CURRENCIES).filter((c) => !favs.includes(c))];
  for (const el of [fromEl, toEl]) {
    const old = el.value;
    el.innerHTML = codes.map((c) => `<option value="${c}">${favs.includes(c) ? "★ " : ""}${c} - ${CURRENCIES[c]}</option>`).join("");
    el.value = old || (el === fromEl ? "CNY" : "USD");
  }
}
$("favSelect").innerHTML = Object.entries(CURRENCIES).map(([c, n]) => `<option value="${c}">${c} - ${n}</option>`).join("");

// ===== 5. Конвертация =====
async function convert() {
  errorEl.textContent = "";
  const amount = parseFloat(amountEl.value);
  const from = fromEl.value, to = toEl.value;

  if (!amount || amount <= 0) {
    errorEl.textContent = "Type number more than 0";
    return;
  }

  convertedEl.textContent = "...";
  try {
    const response = await fetch(API_URL + from);          // запрос
    if (!response.ok) throw new Error("NO RESPOND");
    const data = await response.json();                    // ответ -> объект JS

    if (data.result !== "success") throw new Error("API Error return");
    const rate = data.rates[to];                           // курс from -> to
    if (!rate) throw new Error("No currency for this value");

    const result = amount * rate;
    convertedEl.textContent = `${result.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ${to}`;
    rateEl.textContent = `1 ${from} = ${rate.toFixed(4)} ${to}`;

    saveHistory(`${amount} ${from} → ${result.toFixed(2)} ${to}`);
  } catch (err) {
    convertedEl.textContent = "—";
    errorEl.textContent = "Check your internet connection";
    console.error(err);
  }
}

// ===== 6. Swap Currency =====
$("swapBtn").addEventListener("click", () => {
  [fromEl.value, toEl.value] = [toEl.value, fromEl.value];   // меняем местами
  if (amountEl.value) convert();                             // и сразу пересчитываем
});

// ===== 7. История (localStorage) =====
function getHistory() {
  return JSON.parse(localStorage.getItem("history") || "[]");
}
function saveHistory(text) {
  const items = getHistory();
  items.unshift({ text, time: new Date().toLocaleString("ru-RU") });
  localStorage.setItem("history", JSON.stringify(items.slice(0, 20))); // последние 20
  renderHistory();
}
function renderHistory() {
  const items = getHistory();
  listEl.innerHTML = items.length
    ? items.map((i, n) => `<li><span>${i.text}<br><small>${i.time}</small></span><button class="del" data-i="${n}" aria-label="Delete">×</button></li>`).join("")
    : "<li>Clear,u should write at least 1 convert request</li>";
}
listEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".del");
  if (!btn) return;
  const items = getHistory();
  items.splice(Number(btn.dataset.i), 1);                    // удалить одну запись
  localStorage.setItem("history", JSON.stringify(items));
  renderHistory();
});

// ===== 8. Сравнение валют: одна сумма сразу в несколько валют =====
async function compare() {
  const table = $("compareTable");
  const amount = parseFloat(amountEl.value), from = fromEl.value;
  if (!amount || amount <= 0) {
    table.innerHTML = "<tr><td>Type number more than 0</td></tr>";
    return;
  }
  table.innerHTML = "<tr><td>...</td></tr>";
  try {
    const response = await fetch(API_URL + from);            // один запрос: курсы всех валют
    const rates = (await response.json()).rates;

    let list = getFavs().filter((c) => c !== from);          // избранные, если есть
    if (!list.length) list = DEFAULT_COMPARE.filter((c) => c !== from);

    table.innerHTML = "<tr><th>Currency</th><th>Amount</th><th>Rate</th></tr>" + list.map((c) =>
      `<tr><td>${c}</td><td>${(amount * rates[c]).toLocaleString("ru-RU", { maximumFractionDigits: 2 })}</td><td>${rates[c].toFixed(4)}</td></tr>`
    ).join("");
  } catch (err) {
    table.innerHTML = "<tr><td>Check your internet connection</td></tr>";
    console.error(err);
  }
}
$("compareBtn").addEventListener("click", compare);

// ===== 9. График курса за 7 или 30 дней =====
// Курс за один день: сначала основной адрес, если не вышло, запасной
async function getDayRate(date, from, to) {
  const f = from.toLowerCase(), t = to.toLowerCase();
  const urls = [`${HISTORY_URL}${date}/v1/currencies/${f}.json`, `https://${date}.currency-api.pages.dev/v1/currencies/${f}.json`];
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (response.ok) return (await response.json())[f][t];
    } catch (err) { /* пробуем следующий адрес */ }
  }
  return null;   // за этот день данных нет
}

async function loadChart(days) {
  const from = fromEl.value, to = toEl.value;
  $("chartTitle").textContent = `${from} → ${to}, last ${days} days`;
  $("chart").innerHTML = '<p class="hint">Loading...</p>';

  // список дат: вчера, позавчера ... (days штук), от старой к новой
  const dates = [];
  for (let i = days; i >= 1; i--) dates.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));

  const rates = await Promise.all(dates.map((d) => getDayRate(d, from, to)));   // все запросы сразу
  const points = dates.map((date, i) => ({ date, rate: rates[i] })).filter((p) => p.rate);

  if (points.length < 2) {
    $("chart").innerHTML = '<p class="hint">No data for this pair.</p>';
    return;
  }
  drawChart(points);
}

function drawChart(points) {
  const W = 340, H = 180, pad = 8;
  const values = points.map((p) => p.rate);
  const min = Math.min(...values), max = Math.max(...values);
  const x = (i) => pad + (i / (points.length - 1)) * (W - 2 * pad);                    // номер дня -> x
  const y = (r) => H - pad - ((r - min) / (max - min || 1)) * (H - 2 * pad);          // курс -> y
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.rate).toFixed(1)}`).join(" ");

  $("chart").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Rate chart">
      <polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
    </svg>
    <div class="chart-info"><span>min ${min.toFixed(4)}</span><span>max ${max.toFixed(4)}</span></div>
    <div class="chart-info"><span>${points[0].date}</span><span>${points[points.length - 1].date}</span></div>`;
}

document.querySelectorAll(".range").forEach((btn) => btn.addEventListener("click", () => {
  document.querySelectorAll(".range").forEach((b) => b.classList.toggle("active", b === btn));
  loadChart(Number(btn.dataset.days));
}));

// ===== 10. Тёмная тема =====
function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);
  $("themeBtn").textContent = dark ? "Light mode" : "Dark mode";
  localStorage.setItem("dark", dark);
}
applyTheme(localStorage.getItem("dark") === "true");
$("themeBtn").addEventListener("click", () => applyTheme(!document.body.classList.contains("dark")));

// ===== 11. Остальные кнопки =====
$("convertBtn").addEventListener("click", convert);
amountEl.addEventListener("keydown", (e) => { if (e.key === "Enter") convert(); });
$("historyBtn").addEventListener("click", () => { renderHistory(); panel.hidden = false; });
$("closeBtn").addEventListener("click", () => panel.hidden = true);
$("clearBtn").addEventListener("click", () => { localStorage.removeItem("history"); renderHistory(); });

// ===== 12. Старт =====
fillSelects();
renderFavs();

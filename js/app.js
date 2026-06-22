// ふんわり家計簿 - メインロジック（フレームワーク不使用）

let state = loadData();

const today = new Date();
let homeMonth = { year: today.getFullYear(), month: today.getMonth() };
let calMonth = { year: today.getFullYear(), month: today.getMonth() };
let selectedCalDate = null;
let homePersonFilter = "all";
let addSelectedType = "expense";
let addSelectedCategoryId = null;
let addSelectedPersonId = null;
let listPersonFilter = "all";
let listCategoryFilter = "all";

const PERSON_COLOR_PALETTE = [
  "#FF9FB2", "#9DC4EE", "#8FD4B8", "#FFCB8E", "#C7AEEA", "#F2A7C3", "#8FCDD9"
];

let toastTimer;
let deferredInstallPrompt = null;

// ---------- ユーティリティ ----------

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function ymd(year, month, day) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function todayStr() {
  return ymd(today.getFullYear(), today.getMonth(), today.getDate());
}

function formatYen(n) {
  return "¥" + Math.round(n).toLocaleString();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

function showToast(message) {
  const toast = document.getElementById("toast");
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
}

function formatMonthLabel(y, m) {
  return `${y}年${m + 1}月`;
}

function formatCompact(n) {
  if (n >= 10000) {
    return (n / 10000).toFixed(1).replace(/\.0$/, "") + "万";
  }
  return Math.round(n).toLocaleString();
}

function weekdayLabel(dateStr) {
  const labels = ["日", "月", "火", "水", "木", "金", "土"];
  const d = new Date(dateStr + "T00:00:00");
  return labels[d.getDay()];
}

function getCategoryById(id) {
  return state.categories.find((c) => c.id === id) || { id, name: "不明", color: "#DDD8D2" };
}

function getPersonById(id) {
  return state.people.find((p) => p.id === id) || { id, name: "不明", color: "#DDD8D2" };
}

function monthTransactions(year, month) {
  const prefix = `${year}-${pad2(month + 1)}`;
  return state.transactions.filter((t) => t.date.startsWith(prefix));
}

// ---------- ナビゲーション ----------

function showView(viewName) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  document.getElementById(`view-${viewName}`).classList.add("active");
  document.querySelector(`.nav-btn[data-view="${viewName}"]`).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach((b) => {
    if (b.dataset.view === viewName) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });

  if (viewName === "home") renderHome();
  if (viewName === "add") renderAdd();
  if (viewName === "calendar") renderCalendar();
  if (viewName === "list") renderList();
  if (viewName === "goal") renderGoal();
  if (viewName === "settings") renderSettings();

  window.scrollTo({ top: 0, behavior: "auto" });
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => showView(btn.dataset.view));
});

// ---------- ホーム ----------

function renderHome() {
  document.getElementById("home-month-label").textContent = formatMonthLabel(homeMonth.year, homeMonth.month);

  const personRow = document.getElementById("home-person-filter");
  personRow.innerHTML = "";
  const allChip = makeChip("全員", homePersonFilter === "all", () => {
    homePersonFilter = "all";
    renderHome();
  });
  personRow.appendChild(allChip);
  state.people.forEach((p) => {
    const chip = makeChip(p.name, homePersonFilter === p.id, () => {
      homePersonFilter = p.id;
      renderHome();
    }, p.color);
    personRow.appendChild(chip);
  });

  let txs = monthTransactions(homeMonth.year, homeMonth.month);
  if (homePersonFilter !== "all") {
    txs = txs.filter((t) => t.personId === homePersonFilter);
  }

  const income = txs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = txs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  document.getElementById("home-income").textContent = formatYen(income);
  document.getElementById("home-expense").textContent = formatYen(expense);
  document.getElementById("home-balance").textContent = formatYen(income - expense);
  const balance = income - expense;
  const insight = document.getElementById("home-insight");
  if (!txs.length) insight.textContent = "最初の記録をつけて、今月を見える化しましょう";
  else if (balance >= 0) insight.textContent = `今月はあと ${formatYen(balance)} 使えます`;
  else insight.textContent = `今月は ${formatYen(Math.abs(balance))} の赤字です`;

  const byCategory = {};
  txs.filter((t) => t.type === "expense").forEach((t) => {
    byCategory[t.categoryId] = (byCategory[t.categoryId] || 0) + t.amount;
  });
  const rows = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const max = rows.length ? rows[0][1] : 0;

  const chartEl = document.getElementById("home-bar-chart");
  const emptyEl = document.getElementById("home-bar-empty");
  chartEl.innerHTML = "";
  if (!rows.length) {
    emptyEl.hidden = false;
  } else {
    emptyEl.hidden = true;
    rows.forEach(([catId, amount]) => {
      const cat = getCategoryById(catId);
      const row = document.createElement("div");
      row.className = "bar-row";
      const pct = max ? Math.max(4, Math.round((amount / max) * 100)) : 0;
      row.innerHTML = `
        <span class="bar-row-label">${cat.name}</span>
        <span class="bar-track"><span class="bar-fill" style="width:${pct}%;background:${cat.color}"></span></span>
        <span class="bar-row-amount">${formatYen(amount)}</span>
      `;
      chartEl.appendChild(row);
    });
  }

  renderGoalMini();
}

function renderGoalMini() {
  const el = document.getElementById("home-goal-content");
  const goals = state.goals || [];
  if (!goals.length) {
    el.innerHTML = `<p class="empty-hint">「目標」タブで貯金目標を追加してみましょう。</p>`;
    return;
  }
  el.innerHTML = goals.map((goal) => {
    const amount = goal.amount || 0;
    const saved = goal.saved || 0;
    const pct = amount ? Math.min(100, Math.round((saved / amount) * 100)) : 0;
    return `
      <div class="goal-mini">
        <span class="goal-mini-title">${escapeHtml(goal.label || "貯金目標")}</span>
        <div class="goal-progress-track"><div class="goal-progress-fill" style="width:${pct}%"></div></div>
        <div class="goal-progress-text"><span>${formatYen(saved)} / ${formatYen(amount)}</span><span>${pct}%</span></div>
      </div>
    `;
  }).join("");
}

document.getElementById("home-prev-month").addEventListener("click", () => {
  homeMonth.month--;
  if (homeMonth.month < 0) { homeMonth.month = 11; homeMonth.year--; }
  renderHome();
});
document.getElementById("home-next-month").addEventListener("click", () => {
  homeMonth.month++;
  if (homeMonth.month > 11) { homeMonth.month = 0; homeMonth.year++; }
  renderHome();
});

// ---------- 入力 ----------

function makeChip(label, selected, onClick, color) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "chip" + (color ? " person-chip" : "") + (selected ? " selected" : "");
  btn.textContent = label;
  btn.setAttribute("aria-pressed", String(selected));
  if (color) {
    btn.style.setProperty("--chip-color", color + "33");
    btn.style.setProperty("--chip-border", color);
  }
  btn.addEventListener("click", onClick);
  return btn;
}

function renderAdd() {
  document.querySelectorAll(".type-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.type === addSelectedType);
    b.setAttribute("aria-pressed", String(b.dataset.type === addSelectedType));
  });

  const dateInput = document.getElementById("input-date");
  if (!dateInput.value) dateInput.value = todayStr();

  if (!addSelectedCategoryId) addSelectedCategoryId = state.categories[0].id;
  if (!addSelectedPersonId) addSelectedPersonId = state.people[0].id;

  const catRow = document.getElementById("input-category-row");
  catRow.innerHTML = "";
  state.categories.forEach((c) => {
    const chip = makeChip(c.name, c.id === addSelectedCategoryId, () => {
      addSelectedCategoryId = c.id;
      renderAdd();
    }, c.color);
    catRow.appendChild(chip);
  });

  const personRow = document.getElementById("input-person-row");
  personRow.innerHTML = "";
  state.people.forEach((p) => {
    const chip = makeChip(p.name, p.id === addSelectedPersonId, () => {
      addSelectedPersonId = p.id;
      renderAdd();
    }, p.color);
    personRow.appendChild(chip);
  });

  renderRecentList();
}

document.querySelectorAll(".type-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    addSelectedType = btn.dataset.type;
    renderAdd();
  });
});

function renderRecentList() {
  const list = document.getElementById("recent-list");
  const emptyEl = document.getElementById("recent-empty");
  const recent = [...state.transactions]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt))
    .slice(0, 10);
  list.innerHTML = "";
  if (!recent.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  recent.forEach((t) => list.appendChild(txListItem(t, () => { renderAdd(); })));
}

function txListItem(t, onDelete) {
  const cat = getCategoryById(t.categoryId);
  const person = getPersonById(t.personId);
  const li = document.createElement("li");
  li.className = "tx-item";
  li.innerHTML = `
    <span class="tx-category-dot" style="background:${cat.color}"></span>
    <span class="tx-info">
      <span class="tx-category-name">${escapeHtml(cat.name)}</span>
      ${t.memo ? `<span class="tx-memo">${escapeHtml(t.memo)}</span>` : ""}
      <span class="tx-meta">
        <span>${t.date.slice(5).replace("-", "/")}</span>
        <span class="tx-person-badge" style="background:${person.color}33">${escapeHtml(person.name)}</span>
      </span>
    </span>
    <span class="tx-amount ${t.type}">${t.type === "expense" ? "-" : "+"}${formatYen(t.amount)}</span>
    <button type="button" class="tx-delete-btn" aria-label="削除">✕</button>
  `;
  li.querySelector(".tx-delete-btn").addEventListener("click", () => {
    if (!confirm("この記録を削除しますか？")) return;
    state.transactions = state.transactions.filter((x) => x.id !== t.id);
    saveData(state);
    onDelete();
    showToast("記録を削除しました");
  });
  return li;
}

document.getElementById("add-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const amountInput = document.getElementById("input-amount");
  const amount = Number(amountInput.value);
  const date = document.getElementById("input-date").value;
  const memoInput = document.getElementById("input-memo");
  if (!amount || amount <= 0 || !date) return;

  state.transactions.push({
    id: uid(),
    date,
    type: addSelectedType,
    amount,
    categoryId: addSelectedCategoryId,
    personId: addSelectedPersonId,
    memo: memoInput.value.trim(),
    createdAt: Date.now()
  });
  saveData(state);
  amountInput.value = "";
  memoInput.value = "";
  renderRecentList();
  showToast("記録しました ✓");
  amountInput.focus();
});

// ---------- カレンダー ----------

function renderCalendar() {
  document.getElementById("cal-month-label").textContent = formatMonthLabel(calMonth.year, calMonth.month);

  const txs = monthTransactions(calMonth.year, calMonth.month);
  const byDate = {};
  txs.forEach((t) => {
    if (!byDate[t.date]) byDate[t.date] = { expense: 0, income: 0 };
    byDate[t.date][t.type] += t.amount;
  });

  const firstDow = new Date(calMonth.year, calMonth.month, 1).getDay();
  const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();

  const grid = document.getElementById("calendar-grid");
  grid.innerHTML = "";

  for (let i = 0; i < firstDow; i++) {
    const empty = document.createElement("div");
    empty.className = "calendar-day empty";
    grid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = ymd(calMonth.year, calMonth.month, day);
    const info = byDate[dateStr];
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "calendar-day";
    if (dateStr === todayStr()) cell.classList.add("today");
    if (dateStr === selectedCalDate) cell.classList.add("selected");

    let amountHtml = "";
    if (info) {
      if (info.expense > 0) {
        amountHtml = `<span class="day-amount">-${formatCompact(info.expense)}</span>`;
      } else if (info.income > 0) {
        cell.classList.add("has-income");
        amountHtml = `<span class="day-amount">+${formatCompact(info.income)}</span>`;
      }
    }
    cell.innerHTML = `<span class="day-num">${day}</span>${amountHtml}`;
    cell.addEventListener("click", () => {
      selectedCalDate = dateStr;
      renderCalendar();
    });
    grid.appendChild(cell);
  }

  renderCalendarDayDetail();
}

function renderCalendarDayDetail() {
  const title = document.getElementById("calendar-day-title");
  const list = document.getElementById("calendar-day-list");
  const emptyEl = document.getElementById("calendar-day-empty");
  list.innerHTML = "";

  if (!selectedCalDate) {
    title.textContent = "日付を選んでください";
    emptyEl.hidden = true;
    return;
  }

  const [y, m, d] = selectedCalDate.split("-").map(Number);
  title.textContent = `${m}月${d}日（${weekdayLabel(selectedCalDate)}）`;

  const dayTxs = state.transactions
    .filter((t) => t.date === selectedCalDate)
    .sort((a, b) => b.createdAt - a.createdAt);

  if (!dayTxs.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  dayTxs.forEach((t) => list.appendChild(txListItem(t, () => renderCalendar())));
}

document.getElementById("cal-prev-month").addEventListener("click", () => {
  calMonth.month--;
  if (calMonth.month < 0) { calMonth.month = 11; calMonth.year--; }
  selectedCalDate = null;
  renderCalendar();
});
document.getElementById("cal-next-month").addEventListener("click", () => {
  calMonth.month++;
  if (calMonth.month > 11) { calMonth.month = 0; calMonth.year++; }
  selectedCalDate = null;
  renderCalendar();
});

// ---------- 一覧 ----------

function renderList() {
  const personSel = document.getElementById("list-filter-person");
  const catSel = document.getElementById("list-filter-category");

  personSel.innerHTML = `<option value="all">全員</option>` +
    state.people.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
  personSel.value = listPersonFilter;

  catSel.innerHTML = `<option value="all">すべて</option>` +
    state.categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
  catSel.value = listCategoryFilter;

  let txs = [...state.transactions];
  if (listPersonFilter !== "all") txs = txs.filter((t) => t.personId === listPersonFilter);
  if (listCategoryFilter !== "all") txs = txs.filter((t) => t.categoryId === listCategoryFilter);
  txs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));

  const list = document.getElementById("list-all");
  const emptyEl = document.getElementById("list-empty");
  list.innerHTML = "";
  if (!txs.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  txs.forEach((t) => list.appendChild(txListItem(t, () => renderList())));
}

document.getElementById("list-filter-person").addEventListener("change", (e) => {
  listPersonFilter = e.target.value;
  renderList();
});
document.getElementById("list-filter-category").addEventListener("change", (e) => {
  listCategoryFilter = e.target.value;
  renderList();
});

// ---------- 目標 ----------

function renderGoal() {
  const listEl = document.getElementById("goal-list");
  const emptyEl = document.getElementById("goal-empty");
  const goals = state.goals || [];
  listEl.innerHTML = "";

  if (!goals.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;

  goals.forEach((goal) => {
    const amount = goal.amount || 0;
    const saved = goal.saved || 0;
    const pct = amount ? Math.min(100, Math.round((saved / amount) * 100)) : 0;
    const remaining = Math.max(0, amount - saved);

    const card = document.createElement("div");
    card.className = "goal-card";
    card.innerHTML = `
      <div class="goal-card-head">
        <input type="text" class="text-input goal-label-input" placeholder="目標の名前（例：旅行資金）" value="${escapeHtml(goal.label || "")}">
        <button type="button" class="goal-remove-btn" aria-label="削除">✕</button>
      </div>
      <div class="goal-fields">
        <div>
          <label class="field-label">目標金額</label>
          <input type="number" class="text-input goal-amount-input" inputmode="numeric" min="0" placeholder="0" value="${amount || ""}">
        </div>
        <div>
          <label class="field-label">現在の貯金額</label>
          <input type="number" class="text-input goal-saved-input" inputmode="numeric" min="0" placeholder="0" value="${saved || ""}">
        </div>
      </div>
      <label class="field-label" style="margin-top:16px">目標日（任意）</label>
      <input type="date" class="text-input goal-date-input" value="${goal.date || ""}">
      <div class="goal-progress-track" style="margin-top:14px"><div class="goal-progress-fill" style="width:${pct}%"></div></div>
      <div class="goal-progress-text"><span>${formatYen(saved)} / ${formatYen(amount)}</span><span>${pct}%</span></div>
      ${amount ? `<p class="card-desc" style="margin:6px 0 0">あと ${formatYen(remaining)} で目標達成です。</p>` : ""}
    `;

    card.querySelector(".goal-label-input").addEventListener("change", (e) => {
      goal.label = e.target.value.trim();
      saveData(state);
    });
    card.querySelector(".goal-amount-input").addEventListener("change", (e) => {
      goal.amount = Number(e.target.value) || 0;
      saveData(state);
      renderGoal();
    });
    card.querySelector(".goal-saved-input").addEventListener("change", (e) => {
      goal.saved = Number(e.target.value) || 0;
      saveData(state);
      renderGoal();
    });
    card.querySelector(".goal-date-input").addEventListener("change", (e) => {
      goal.date = e.target.value;
      saveData(state);
    });
    card.querySelector(".goal-remove-btn").addEventListener("click", () => {
      if (!confirm("この目標を削除しますか？")) return;
      state.goals = state.goals.filter((g) => g.id !== goal.id);
      saveData(state);
      renderGoal();
      showToast("目標を削除しました");
    });

    listEl.appendChild(card);
  });
}

document.getElementById("add-goal-btn").addEventListener("click", () => {
  if (!state.goals) state.goals = [];
  state.goals.push({ id: uid(), label: "", amount: 0, date: "", saved: 0 });
  saveData(state);
  renderGoal();
  showToast("目標を追加しました");
});

// ---------- 設定 ----------

function renderSettings() {
  const list = document.getElementById("people-list");
  list.innerHTML = "";
  state.people.forEach((p) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="person-color-dot" style="background:${p.color}"></span>
      <input type="text" class="text-input" value="${escapeHtml(p.name)}">
      <button type="button" class="person-remove-btn" aria-label="削除">✕</button>
    `;
    const input = li.querySelector("input");
    input.addEventListener("change", () => {
      p.name = input.value.trim() || p.name;
      saveData(state);
    });
    li.querySelector(".person-remove-btn").addEventListener("click", () => {
      if (state.people.length <= 1) {
        showToast("使う人は1人以上必要です");
        return;
      }
      if (state.transactions.some((t) => t.personId === p.id)) {
        showToast("記録がある人は削除できません");
        return;
      }
      state.people = state.people.filter((x) => x.id !== p.id);
      saveData(state);
      renderSettings();
    });
    list.appendChild(li);
  });
}

document.getElementById("add-person-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("new-person-name");
  const name = input.value.trim();
  if (!name) return;
  const color = PERSON_COLOR_PALETTE[state.people.length % PERSON_COLOR_PALETTE.length];
  state.people.push({ id: uid(), name, color });
  saveData(state);
  input.value = "";
  renderSettings();
});

document.getElementById("export-data-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ふわり家計簿_${todayStr()}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("バックアップを書き出しました");
});

document.getElementById("import-data-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const restored = JSON.parse(await file.text());
    if (!Array.isArray(restored.transactions) || !Array.isArray(restored.people) || !Array.isArray(restored.categories)) {
      throw new Error("invalid data");
    }
    if (!confirm("現在のデータをバックアップの内容に置き換えますか？")) {
      e.target.value = "";
      return;
    }
    saveData(restored);
    location.reload();
  } catch (error) {
    showToast("このファイルは復元できませんでした");
    e.target.value = "";
  }
});

// ---------- アプリのインストール ----------

function isAppInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function setInstalledState() {
  const card = document.getElementById("install-card");
  const button = document.getElementById("install-app-btn");
  const status = document.getElementById("install-status");
  card.classList.add("is-installed");
  card.querySelector(".install-icon").textContent = "✓";
  status.textContent = "この端末にはアプリとして追加されています。";
  button.hidden = true;
  document.getElementById("install-help").hidden = true;
}

function showInstallHelp() {
  const help = document.getElementById("install-help");
  const title = document.getElementById("install-help-title");
  const steps = document.getElementById("install-help-steps");
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  title.textContent = isIOS ? "iPhone・iPadでの追加方法" : "ブラウザからの追加方法";
  const items = isIOS
    ? ["Safariでこのページを開く", "画面下の共有ボタンをタップ", "「ホーム画面に追加」を選ぶ"]
    : ["ブラウザ右上のメニューを開く", "「アプリをインストール」または「ホーム画面に追加」を選ぶ"];
  steps.innerHTML = items.map((item) => `<li>${item}</li>`).join("");
  help.hidden = false;
  help.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

document.getElementById("install-app-btn").addEventListener("click", async () => {
  if (isAppInstalled()) {
    setInstalledState();
    return;
  }

  if (!deferredInstallPrompt) {
    showInstallHelp();
    return;
  }

  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  if (choice.outcome === "accepted") setInstalledState();
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  setInstalledState();
  showToast("アプリを追加しました ✓");
});

document.getElementById("reset-data-btn").addEventListener("click", () => {
  if (confirm("すべてのデータを削除します。よろしいですか？この操作は取り消せません。")) {
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  }
});

// ---------- 初期化 ----------

showView("home");
if (isAppInstalled()) setInstalledState();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js", { scope: "./" }).catch(() => {});
  });
}

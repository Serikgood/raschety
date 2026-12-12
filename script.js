"use strict";

const STORAGE_KEY = "company-expenses-v1";
const EXPENSE_KEY_PREFIX = `${STORAGE_KEY}:`;
const categories = ["Еда", "Одежда", "Досуг"];
const categoryColors = ["#21644f", "#a95121", "#3d63a2"];
const form = document.querySelector("#expense-form");
const categoryInput = document.querySelector("#category");
const amountInput = document.querySelector("#amount");
const dateInput = document.querySelector("#date");
const error = document.querySelector("#error");
const status = document.querySelector("#status");
const list = document.querySelector("#expense-list");
const dashboardFilter = document.querySelector("#dashboard-filter");
const dashboardPeriod = document.querySelector("#dashboard-period");
const dashboardCustom = document.querySelector("#dashboard-custom");
const dashboardStart = document.querySelector("#dashboard-start");
const dashboardEnd = document.querySelector("#dashboard-end");
const dashboardError = document.querySelector("#dashboard-error");
const dashboardTotal = document.querySelector("#dashboard-total");
const dashboardAverage = document.querySelector("#dashboard-average");
const dashboardCount = document.querySelector("#dashboard-count");
const dashboardBreakdown = document.querySelector("#dashboard-breakdown");
const dashboardBreakdownEmpty = document.querySelector("#dashboard-breakdown-empty");
const dashboardPie = document.querySelector("#dashboard-pie");
const dashboardLegend = document.querySelector("#dashboard-legend");
const dashboardTop = document.querySelector("#dashboard-top");
const dashboardTopEmpty = document.querySelector("#dashboard-top-empty");
const dashboardTrend = document.querySelector("#dashboard-trend");
const trendEmpty = document.querySelector("#dashboard-trend-empty");
const trendPlot = document.querySelector("#dashboard-trend-plot");
const trendLine = document.querySelector("#dashboard-trend-line");
const trendMarker = document.querySelector("#dashboard-trend-marker");
const trendPicker = document.querySelector("#dashboard-trend-picker");
const trendDay = document.querySelector("#dashboard-trend-day");
const trendValue = document.querySelector("#dashboard-trend-value");
const trendValues = document.querySelector("#dashboard-trend-values");
const dayMilliseconds = 86400000;
const openMonths = new Set();
const openDays = new Set();
let expenses = [];
let storageReady = true;
let appliedPeriod = { mode: "month" };
let trend = null;

function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1) return false;
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function money(value) {
  return `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} $`;
}

function showError(message, input) {
  error.textContent = message;
  error.hidden = false;
  if (input) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-errormessage", "error");
    input.focus();
  }
}

function createExpenseRow(expense) {
  const row = document.createElement("li");
  row.className = "expense";
  const category = document.createElement("span");
  category.className = "expense-category";
  category.textContent = expense.category;
  const amount = document.createElement("span");
  amount.className = "expense-amount";
  amount.textContent = money(expense.amount);
  const date = document.createElement("time");
  date.className = "expense-date";
  date.dateTime = expense.date;
  date.textContent = expense.date.split("-").reverse().join(".");
  row.append(category, amount, date);
  return row;
}

function renderMonths() {
  const months = new Map();
  for (const expense of expenses) {
    const month = expense.date.slice(0, 7);
    if (!months.has(month)) months.set(month, { total: 0n, days: new Map() });
    const summary = months.get(month);
    summary.total += BigInt(expense.amount);
    if (!summary.days.has(expense.date)) summary.days.set(expense.date, { total: 0n, expenses: [] });
    const day = summary.days.get(expense.date);
    day.total += BigInt(expense.amount);
    day.expenses.push(expense);
  }

  const summaries = document.querySelector("#month-summaries");
  summaries.replaceChildren();
  document.querySelector("#months-empty").hidden = months.size > 0;
  for (const month of [...months.keys()].sort().reverse()) {
    const summary = months.get(month);
    const dayCount = BigInt(summary.days.size);
    // Round positive averages exactly, including totals above Number.MAX_SAFE_INTEGER.
    const average = (summary.total + dayCount / 2n) / dayCount;
    const block = document.createElement("section");
    block.className = "month-summary";
    const heading = document.createElement("h3");
    heading.id = `month-${month}`;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "month-toggle";
    toggle.textContent = month.split("-").reverse().join(".");
    toggle.setAttribute("aria-expanded", String(openMonths.has(month)));
    toggle.setAttribute("aria-controls", `days-${month}`);
    heading.append(toggle);
    block.setAttribute("aria-labelledby", heading.id);
    const totals = document.createElement("dl");
    totals.className = "month-summary-totals";
    for (const [label, value] of [["Всего", summary.total], ["В среднем за день", average]]) {
      const row = document.createElement("div");
      const name = document.createElement("dt");
      name.textContent = label;
      const amount = document.createElement("dd");
      amount.textContent = money(value);
      row.append(name, amount);
      totals.append(row);
    }
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Только дни с тратами";
    const days = document.createElement("ul");
    days.id = `days-${month}`;
    days.className = "day-totals";
    days.hidden = !openMonths.has(month);
    for (const date of [...summary.days.keys()].sort().reverse()) {
      const day = summary.days.get(date);
      const row = document.createElement("li");
      row.className = "day-total";
      const dayToggle = document.createElement("button");
      dayToggle.type = "button";
      dayToggle.className = "day-toggle";
      dayToggle.setAttribute("aria-expanded", String(openDays.has(date)));
      dayToggle.setAttribute("aria-controls", `expenses-${date}`);
      const label = document.createElement("time");
      label.dateTime = date;
      label.textContent = date.split("-").reverse().join(".");
      const amount = document.createElement("strong");
      amount.textContent = money(day.total);
      dayToggle.append(label, amount);
      // Compare without rounding or converting exact totals to Number.
      if (day.total * dayCount > summary.total) {
        dayToggle.className += " above-average";
        const warning = document.createElement("span");
        warning.className = "day-warning";
        warning.textContent = "Выше среднего";
        dayToggle.append(warning);
      }
      const dayExpenses = document.createElement("ul");
      dayExpenses.id = `expenses-${date}`;
      dayExpenses.className = "expense-list day-expenses";
      dayExpenses.hidden = !openDays.has(date);
      for (const expense of day.expenses) dayExpenses.append(createExpenseRow(expense));
      dayToggle.addEventListener("click", () => {
        if (openDays.has(date)) openDays.delete(date);
        else openDays.add(date);
        dayExpenses.hidden = !openDays.has(date);
        dayToggle.setAttribute("aria-expanded", String(!dayExpenses.hidden));
      });
      row.append(dayToggle, dayExpenses);
      days.append(row);
    }
    toggle.addEventListener("click", () => {
      if (openMonths.has(month)) openMonths.delete(month);
      else openMonths.add(month);
      days.hidden = !openMonths.has(month);
      toggle.setAttribute("aria-expanded", String(!days.hidden));
    });
    block.append(heading, totals, hint, days);
    summaries.append(block);
  }
}

function renderDashboard(month = localDate(new Date()).slice(0, 7)) {
  const { mode, start, end } = appliedPeriod;
  let total = 0n;
  let count = 0n;
  const categoryTotals = new Map();
  const dailyTotals = new Map();
  for (const expense of expenses) {
    if (mode === "month" && expense.date.slice(0, 7) !== month) continue;
    if (mode === "custom" && (expense.date < start || expense.date > end)) continue;
    const amount = BigInt(expense.amount);
    total += amount;
    count += 1n;
    categoryTotals.set(expense.category, (categoryTotals.get(expense.category) ?? 0n) + amount);
    dailyTotals.set(expense.date, (dailyTotals.get(expense.date) ?? 0n) + amount);
  }
  dashboardTotal.textContent = money(total);
  dashboardAverage.textContent = count ? money((total + count / 2n) / count) : "—";
  dashboardCount.textContent = String(count);
  renderDashboardCategories(categoryTotals, total);
  renderDashboardTrend(dailyTotals);
}

function trendDate(day) {
  return new Date(day * dayMilliseconds).toISOString().slice(0, 10).split("-").reverse().join(".");
}

function trendX(offset) {
  return trend.length ? offset / trend.length * 1000 : 500;
}

function selectTrendDay(offset) {
  const day = trend.first + offset;
  const x = trendX(offset);
  trendDay.value = String(offset);
  trendMarker.setAttribute("x1", x);
  trendMarker.setAttribute("x2", x);
  trendValue.textContent = `${trendDate(day)} — ${money(trend.totals.get(day) ?? 0n)}`;
  trendDay.setAttribute("aria-valuetext", trendValue.textContent);
}

function renderDashboardTrend(dailyTotals) {
  dashboardTrend.hidden = dailyTotals.size === 0;
  trendEmpty.hidden = !dashboardTrend.hidden;
  trendValues.replaceChildren();
  trend = null;
  if (dashboardTrend.hidden) return;

  const days = [...dailyTotals.keys()].sort().map(date => [Date.parse(date) / dayMilliseconds, dailyTotals.get(date)]);
  const first = days[0][0];
  const last = days.at(-1)[0];
  const max = days.reduce((highest, [, amount]) => amount > highest ? amount : highest, 0n);
  trend = { first, length: last - first, totals: new Map(days) };
  document.querySelector("#dashboard-trend-max").textContent = money(max);
  document.querySelector("#dashboard-trend-start").textContent = trendDate(first);
  document.querySelector("#dashboard-trend-end").textContent = first === last ? "" : trendDate(last);

  const points = [];
  const values = [];
  let previous = first - 1;
  for (const [day, amount] of days) {
    const gapStart = previous + 1;
    const gapEnd = day - 1;
    if (gapStart <= gapEnd) {
      points.push(`${trendX(gapStart - first)},180`, `${trendX(gapEnd - first)},180`);
      const dates = gapStart === gapEnd ? trendDate(gapStart) : `${trendDate(gapStart)}–${trendDate(gapEnd)}`;
      values.push(`${dates} — 0 $`);
    }
    points.push(`${trendX(day - first)},${180 * (1 - Number(amount) / Number(max))}`);
    values.push(`${trendDate(day)} — ${money(amount)}`);
    previous = day;
  }
  // A zero-length segment with a round cap draws the single-day point.
  if (!trend.length) points.push(points[0]);
  trendLine.setAttribute("points", points.join(" "));
  for (const value of values) {
    const entry = document.createElement("li");
    entry.textContent = value;
    trendValues.append(entry);
  }
  trendPicker.hidden = !trend.length;
  trendMarker.style.display = trend.length ? "" : "none";
  trendDay.max = String(trend.length);
  selectTrendDay(0);
}

function renderDashboardCategories(categoryTotals, total) {
  const hasExpenses = total > 0n;
  dashboardBreakdown.hidden = dashboardTop.hidden = !hasExpenses;
  dashboardBreakdownEmpty.hidden = dashboardTopEmpty.hidden = hasExpenses;
  dashboardLegend.replaceChildren();
  dashboardTop.replaceChildren();
  if (!hasExpenses) return;

  const max = [...categoryTotals.values()].reduce((highest, amount) => amount > highest ? amount : highest, 0n);
  let position = 0;
  let cumulative = 0n;
  const slices = [];
  for (const [index, category] of categories.entries()) {
    const amount = categoryTotals.get(category);
    if (amount === undefined) continue;
    const color = categoryColors[index];
    cumulative += amount;
    const end = Number(cumulative) / Number(total) * 100;
    slices.push(`${color} ${position}% ${end}%`);
    position = end;

    const share = (amount * 1000n + total / 2n) / total;
    const label = `${category} — ${money(amount)}`;
    const entry = document.createElement("li");
    entry.style.setProperty("--category-color", color);
    entry.textContent = `${label} (${share / 10n},${share % 10n}%)`;
    dashboardLegend.append(entry);
    if (amount === max) {
      const topEntry = document.createElement("li");
      topEntry.textContent = label;
      dashboardTop.append(topEntry);
    }
  }
  dashboardPie.style.background = `conic-gradient(${slices.join(", ")})`;
}

function clearDashboardError() {
  dashboardError.hidden = true;
  for (const input of [dashboardStart, dashboardEnd]) {
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-errormessage");
  }
}

function render() {
  list.replaceChildren();
  for (const expense of expenses) {
    list.append(createExpenseRow(expense));
  }
  const month = localDate(new Date()).slice(0, 7);
  // BigInt keeps totals exact even when many individually safe amounts add up.
  const total = expenses.reduce((sum, expense) => expense.date.slice(0, 7) === month ? sum + BigInt(expense.amount) : sum, 0n);
  document.querySelector("#total").textContent = money(total);
  document.querySelector("#month").textContent = month.split("-").reverse().join(".");
  document.querySelector("#count").textContent = String(expenses.length);
  document.querySelector("#empty").hidden = expenses.length > 0;
  renderMonths();
  renderDashboard(month);
}

function validExpense(item) {
  return item && categories.includes(item.category) && Number.isSafeInteger(item.amount) && item.amount > 0 && validDate(item.date);
}

function readExpenses() {
  const stored = localStorage.getItem(STORAGE_KEY);
  const parsed = stored === null ? [] : JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(validExpense)) {
    throw new Error("Invalid stored expenses");
  }
  const keys = Object.keys(localStorage).filter(key => key.startsWith(EXPENSE_KEY_PREFIX)).sort();
  for (const key of keys) {
    const storedExpense = localStorage.getItem(key);
    if (storedExpense === null) continue;
    const expense = JSON.parse(storedExpense);
    if (!validExpense(expense)) throw new Error("Invalid stored expense");
    parsed.push(expense);
  }
  const lastKey = keys.at(-1);
  const position = lastKey ? Number(lastKey.slice(EXPENSE_KEY_PREFIX.length).split(":")[0]) : 0;
  return { entries: parsed, position };
}

trendDay.addEventListener("input", () => selectTrendDay(Number(trendDay.value)));
function inspectTrend(event) {
  if (!trend) return;
  const bounds = trendPlot.getBoundingClientRect();
  const fraction = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  selectTrendDay(Math.round(fraction * trend.length));
}
trendPlot.addEventListener("pointermove", inspectTrend);
trendPlot.addEventListener("click", inspectTrend);

dashboardPeriod.value = "month";
dashboardCustom.hidden = true;
dashboardPeriod.addEventListener("change", () => {
  const mode = dashboardPeriod.value;
  dashboardCustom.hidden = mode !== "custom";
  clearDashboardError();
  if (mode === "custom") return;
  appliedPeriod = { mode };
  renderDashboard();
});

dashboardFilter.addEventListener("submit", event => {
  event.preventDefault();
  if (dashboardPeriod.value !== "custom") return;
  clearDashboardError();
  const start = dashboardStart.value;
  const end = dashboardEnd.value;
  let invalidInput;
  if (!validDate(start)) invalidInput = dashboardStart;
  else if (!validDate(end) || start > end) invalidInput = dashboardEnd;
  if (invalidInput) {
    dashboardError.textContent = start > end && validDate(start) && validDate(end)
      ? "Дата окончания раньше даты начала."
      : "Укажите обе даты.";
    dashboardError.hidden = false;
    invalidInput.setAttribute("aria-invalid", "true");
    invalidInput.setAttribute("aria-errormessage", "dashboard-error");
    invalidInput.focus();
    return;
  }
  appliedPeriod = { mode: "custom", start, end };
  renderDashboard();
});

dateInput.value = localDate(new Date());
try {
  expenses = readExpenses().entries;
} catch {
  storageReady = false;
  showError("Не удалось прочитать сохранённые траты. Проверьте доступ к хранилищу браузера и обновите страницу.");
}
render();

form.addEventListener("submit", event => {
  event.preventDefault();
  error.hidden = true;
  status.textContent = "";
  for (const input of [categoryInput, amountInput, dateInput]) {
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-errormessage");
  }
  if (!categories.includes(categoryInput.value)) return showError("Выберите категорию.", categoryInput);
  const rawAmount = amountInput.value.trim();
  const amount = Number(rawAmount);
  if (!/^\d+$/.test(rawAmount) || !Number.isSafeInteger(amount) || amount <= 0) {
    return showError("Введите сумму целым числом от 1 до 9 007 199 254 740 991 $.", amountInput);
  }
  if (!validDate(dateInput.value)) return showError("Укажите корректную дату.", dateInput);
  if (!storageReady) return showError("Хранилище недоступно. Обновите страницу и попробуйте снова.");
  const expense = { category: categoryInput.value, amount, date: dateInput.value };
  let next;
  try {
    const { entries, position } = readExpenses();
    next = [...entries, expense];
    // Each write has its own key, so another tab can save at the same time.
    const random = crypto.getRandomValues(new Uint32Array(4)).join("-");
    const key = `${EXPENSE_KEY_PREFIX}${String(position + 1).padStart(16, "0")}:${random}`;
    localStorage.setItem(key, JSON.stringify(expense));
  } catch {
    return showError("Не удалось сохранить трату. Проверьте свободное место и доступ к хранилищу браузера.");
  }
  expenses = next;
  render();
  amountInput.value = "";
  status.textContent = "Трата добавлена.";
  amountInput.focus();
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) render();
});

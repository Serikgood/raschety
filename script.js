"use strict";

const STORAGE_KEY = "company-expenses-v1";
const categories = ["Еда", "Одежда", "Досуг"];
const form = document.querySelector("#expense-form");
const categoryInput = document.querySelector("#category");
const amountInput = document.querySelector("#amount");
const dateInput = document.querySelector("#date");
const error = document.querySelector("#error");
const status = document.querySelector("#status");
const list = document.querySelector("#expense-list");
let expenses = [];
let storageReady = true;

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

function renderCategories() {
  const totals = new Map(categories.map(category => [category, 0n]));
  for (const expense of expenses) {
    totals.set(expense.category, totals.get(expense.category) + BigInt(expense.amount));
  }

  const summaries = document.querySelector("#category-totals");
  summaries.replaceChildren();
  for (const category of categories) {
    const row = document.createElement("div");
    const label = document.createElement("dt");
    label.textContent = category;
    const amount = document.createElement("dd");
    amount.textContent = money(totals.get(category));
    row.append(label, amount);
    summaries.append(row);
  }
}

function render() {
  list.replaceChildren();
  for (const expense of expenses) {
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
    list.append(row);
  }
  const month = localDate(new Date()).slice(0, 7);
  // BigInt keeps totals exact even when many individually safe amounts add up.
  const total = expenses.reduce((sum, expense) => expense.date.slice(0, 7) === month ? sum + BigInt(expense.amount) : sum, 0n);
  document.querySelector("#total").textContent = money(total);
  document.querySelector("#month").textContent = month.split("-").reverse().join(".");
  document.querySelector("#count").textContent = String(expenses.length);
  document.querySelector("#empty").hidden = expenses.length > 0;
  renderCategories();
}

dateInput.value = localDate(new Date());
try {
  const stored = localStorage.getItem(STORAGE_KEY);
  const parsed = stored === null ? [] : JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(item => item && categories.includes(item.category) && Number.isSafeInteger(item.amount) && item.amount > 0 && validDate(item.date))) {
    throw new Error("Invalid stored expenses");
  }
  expenses = parsed;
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
  const next = [...expenses, { category: categoryInput.value, amount, date: dateInput.value }];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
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

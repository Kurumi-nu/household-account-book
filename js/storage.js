// localStorage を使ったデータの読み書きを担当する

const STORAGE_KEY = "kakeibo_data_v1";

const DEFAULT_CATEGORIES = [
  { id: "food", name: "食費", color: "#FFC4A3" },
  { id: "daily", name: "日用品", color: "#FFE8A3" },
  { id: "transport", name: "交通費", color: "#A8E6E6" },
  { id: "entertainment", name: "娯楽", color: "#FFB5C5" },
  { id: "hobby", name: "趣味", color: "#D6BBF7" },
  { id: "medical", name: "医療", color: "#FF9AA2" },
  { id: "health", name: "健康", color: "#9DE3D6" },
  { id: "rent", name: "家賃", color: "#B6A9DE" },
  { id: "utility", name: "光熱費", color: "#FFCBA0" },
  { id: "saving", name: "貯金", color: "#C3CBF0" },
  { id: "investment", name: "投資", color: "#A9CDEE" },
  { id: "other", name: "その他", color: "#DDD8D2" }
];

const DEFAULT_PEOPLE = [
  { id: "self", name: "自分", color: "#FF9FB2" },
  { id: "child1", name: "子供1", color: "#9DC4EE" },
  { id: "child2", name: "子供2", color: "#8FD4B8" }
];

function defaultData() {
  return {
    categories: DEFAULT_CATEGORIES,
    people: DEFAULT_PEOPLE,
    transactions: [],
    goals: []
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    const parsed = JSON.parse(raw);
    const base = defaultData();
    const transactions = Array.isArray(parsed.transactions)
      ? parsed.transactions.map((t) => ({ ...t, memo: typeof t.memo === "string" ? t.memo : "" }))
      : [];

    let goals = Array.isArray(parsed.goals) ? parsed.goals : base.goals;
    if (!Array.isArray(parsed.goals) && parsed.goal && parsed.goal.amount) {
      // 旧バージョン（単一の目標）からの移行
      const savedSoFar = transactions
        .filter((t) => t.categoryId === "saving")
        .reduce((sum, t) => sum + (t.type === "income" ? -t.amount : t.amount), 0);
      goals = [{
        id: "migrated",
        label: parsed.goal.label || "",
        amount: parsed.goal.amount || 0,
        date: parsed.goal.date || "",
        saved: savedSoFar
      }];
    }

    return {
      categories: parsed.categories && parsed.categories.length ? parsed.categories : base.categories,
      people: parsed.people && parsed.people.length ? parsed.people : base.people,
      transactions,
      goals
    };
  } catch (e) {
    return defaultData();
  }
}

function saveData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

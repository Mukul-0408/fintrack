const $ = id => document.getElementById(id);
const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const EXP = ["Food","Transport","Shopping","Education","Bills","Others"];
const INC = ["Salary","Freelance","Gift","Others"];
const ICON = {Food:"🍴",Transport:"🚌",Shopping:"🛍️",Education:"🎓",Bills:"📱",Others:"📦",Salary:"💼",Freelance:"💻",Gift:"🎁"};
const COL = {Food:"#ff5a77",Transport:"#3b82f6",Shopping:"#22c55e",Education:"#f59e0b",Bills:"#8b5cf6",Others:"#94a3b8"};

const esc = t => { const d = document.createElement("div"); d.textContent = t || ""; return d.innerHTML; };
const rs = n => "₹ " + Number(n).toLocaleString("en-IN");
const fd = s => { const [y, m, d] = s.split("-"); return `${d} ${M[m - 1]} ${y}`; };
const ym = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const today = () => ym(new Date()) + "-" + String(new Date().getDate()).padStart(2, "0");
const range = v => {
  const [y, m] = v.split("-").map(Number);
  return [v + "-01", m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`];
};

let user, type = "expense", editId = null, budget = 20000, donut, trend, byCat = {}, list = [];
const cache = {};

// ---------- Start ----------
(async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return location.href = "index.html";
  user = session.user;
  const n = user.user_metadata.name || "User";
  $("uName").textContent = $("sName").textContent = $("sn").value = n;
  $("sMail").textContent = user.email;
  $("date").value = today();
  fillCat();

  let a = "", b = '<option value="">All Time</option>';
  for (let i = 0; i < 12; i++) {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
    const o = `<option value="${ym(d)}">${M[d.getMonth()]} ${d.getFullYear()}</option>`;
    a += o; b += o;
  }
  $("month").innerHTML = a; $("fMonth").innerHTML = b;
  $("bCat").innerHTML = EXP.map(c => `<option>${c}</option>`).join("");

  const { data: p } = await sb.from("profiles").select("monthly_budget").maybeSingle();
  if (p && p.monthly_budget) budget = +p.monthly_budget;
  $("sb").value = budget;
  refresh();
})();

function refresh() { summary(); recent(); loadTrend(); }
function fillCat(sel) {
  $("cat").innerHTML = (type === "income" ? INC : EXP).map(c => `<option ${c === sel ? "selected" : ""}>${c}</option>`).join("");
}

// ---------- Navigation ----------
function show(v) {
  ["dash", "txns", "budgets", "settings"].forEach(s => $(s).classList.toggle("hidden", s !== v));
  document.querySelectorAll("[data-v]").forEach(a => a.classList.toggle("on", a.dataset.v === v));
  if (v === "txns") loadAll();
  if (v === "budgets") loadBudgets();
}

// ---------- Add / Edit form ----------
function setType(t) {
  type = t;
  $("tExp").classList.toggle("on", t === "expense");
  $("tInc").classList.toggle("on", t === "income");
  fillCat();
}
$("tExp").onclick = () => setType("expense");
$("tInc").onclick = () => setType("income");

function resetForm() {
  editId = null;
  $("form").reset(); $("date").value = today(); setType("expense");
  $("formTitle").textContent = "Add New Transaction";
  $("saveBtn").textContent = "Add Transaction";
  $("cancelEdit").classList.add("hidden");
}
$("cancelEdit").onclick = resetForm;

$("form").onsubmit = async e => {
  e.preventDefault();
  const row = {
    type, amount: parseFloat($("amt").value), category: $("cat").value,
    description: $("desc").value.trim(), txn_date: $("date").value
  };
  if (!row.amount || row.amount <= 0) return alert("Sahi amount daalo");
  const { error } = editId
    ? await sb.from("transactions").update(row).eq("id", editId)
    : await sb.from("transactions").insert(row);
  if (error) return alert(error.message);
  resetForm(); refresh();
  if (!$("txns").classList.contains("hidden")) loadAll();
};

// ---------- Rows ----------
function row(t) {
  cache[t.id] = t;
  const inc = t.type === "income";
  return `<tr><td>${fd(t.txn_date)}</td><td>${esc(t.description) || "-"}</td>
    <td>${ICON[t.category] || "📦"} ${esc(t.category)}</td>
    <td class="${inc ? "pos" : "neg"}">${inc ? "+" : "-"} ${rs(t.amount)}</td>
    <td><button class="ic" data-e="${t.id}">✏️</button><button class="ic" data-d="${t.id}">🗑️</button></td></tr>`;
}

async function recent() {
  const { data, error } = await sb.from("transactions").select("*")
    .order("txn_date", { ascending: false }).order("created_at", { ascending: false }).limit(5);
  if (error) return;
  $("recent").innerHTML = data.length ? data.map(row).join("")
    : `<tr><td class="muted">Abhi koi transaction nahi hai. Pehla add karo! 👆</td></tr>`;
}

async function loadAll() {
  let q = sb.from("transactions").select("*")
    .order("txn_date", { ascending: false }).order("created_at", { ascending: false });
  if ($("fMonth").value) { const [s, e] = range($("fMonth").value); q = q.gte("txn_date", s).lt("txn_date", e); }
  if ($("fType").value) q = q.eq("type", $("fType").value);
  const s = $("fSearch").value.trim().replace(/[%,()]/g, "");
  if (s) q = q.ilike("description", `%${s}%`);
  const { data, error } = await q;
  if (error) return alert(error.message);
  list = data;
  $("all").innerHTML = data.length ? data.map(row).join("")
    : `<tr><td colspan="5" class="muted">Koi transaction nahi mila.</td></tr>`;
  $("count").textContent = data.length + " transactions";
}
["fMonth", "fType"].forEach(i => $(i).onchange = loadAll);
let tm; $("fSearch").oninput = () => { clearTimeout(tm); tm = setTimeout(loadAll, 300); };

$("csv").onclick = () => {
  const rows = [["Date", "Description", "Category", "Type", "Amount"],
    ...list.map(t => [t.txn_date, t.description || "", t.category, t.type, t.amount])];
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "transactions.csv"; a.click();
};

// ---------- Summary + donut ----------
$("month").onchange = summary;

async function summary() {
  const [s, e] = range($("month").value);
  const { data, error } = await sb.from("transactions").select("type,amount,category")
    .gte("txn_date", s).lt("txn_date", e);
  if (error) return alert(error.message);
  let i = 0, x = 0; byCat = {};
  data.forEach(t => {
    const a = +t.amount;
    if (t.type === "income") i += a; else { x += a; byCat[t.category] = (byCat[t.category] || 0) + a; }
  });
  $("bal").textContent = rs(i - x); $("inc").textContent = rs(i);
  $("exp").textContent = rs(x); $("bud").textContent = rs(budget);
  const pct = budget ? Math.round(x / budget * 100) : 0;
  $("budFill").style.width = Math.min(pct, 100) + "%";
  $("budFill").style.background = pct > 100 ? "#e11d48" : "#7c3aed";
  $("budPct").textContent = pct + "% used";
  drawDonut(x); loadBudgets();
}

function drawDonut(total) {
  const k = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
  const empty = !k.length;
  $("dTot").textContent = rs(total);
  $("legend").innerHTML = empty ? `<li class="muted">Is mahine koi expense nahi hai</li>`
    : k.map(c => `<li><i style="background:${COL[c] || "#94a3b8"}"></i>${esc(c)}<b>${rs(byCat[c])}</b><em>${Math.round(byCat[c] / total * 100)}%</em></li>`).join("");
  const d = {
    labels: empty ? ["No data"] : k,
    datasets: [{ data: empty ? [1] : k.map(c => byCat[c]), backgroundColor: empty ? ["#e2e8f0"] : k.map(c => COL[c] || "#94a3b8"), borderWidth: 0 }]
  };
  if (donut) { donut.data = d; donut.update(); }
  else donut = new Chart($("donut"), { type: "doughnut", data: d, options: { cutout: "62%", plugins: { legend: { display: false } } } });
}

// ---------- Trend ----------
async function loadTrend() {
  const y = new Date().getFullYear();
  const { data } = await sb.from("transactions").select("type,amount,txn_date")
    .gte("txn_date", `${y}-01-01`).lt("txn_date", `${y + 1}-01-01`);
  if (!data) return;
  const inc = Array(12).fill(0), exp = Array(12).fill(0);
  data.forEach(t => { const m = +t.txn_date.slice(5, 7) - 1; (t.type === "income" ? inc : exp)[m] += +t.amount; });
  const n = new Date().getMonth() + 1;
  const d = { labels: M.slice(0, n), datasets: [
    { label: "Income", data: inc.slice(0, n), backgroundColor: "#3b82f6", borderRadius: 4 },
    { label: "Expense", data: exp.slice(0, n), backgroundColor: "#ff5a77", borderRadius: 4 }] };
  if (trend) { trend.data = d; trend.update(); }
  else trend = new Chart($("trend"), { type: "bar", data: d, options: {
    plugins: { legend: { position: "bottom" } },
    scales: { y: { beginAtZero: true, ticks: { callback: v => v >= 1000 ? v / 1000 + "K" : v } } } } });
}

// ---------- Budgets ----------
async function loadBudgets() {
  const { data, error } = await sb.from("category_budgets").select("*").order("category");
  if (error) return;
  $("bList").innerHTML = data.length ? data.map(b => {
    const sp = byCat[b.category] || 0, lim = +b.budget_limit, p = lim ? Math.round(sp / lim * 100) : 0;
    const c = p >= 100 ? "#e11d48" : p >= 80 ? "#f59e0b" : "#22c55e";
    return `<div class="brow"><span>${ICON[b.category] || "📦"} ${esc(b.category)}</span>
      <div class="bar"><div class="fill" style="width:${Math.min(p, 100)}%;background:${c}"></div></div>
      <b>${rs(sp)} / ${rs(lim)}</b><b style="color:${c}">${p}%</b>
      <button class="ic" data-bd="${esc(b.category)}">✖</button></div>`;
  }).join("") : `<p class="muted">Abhi koi budget nahi hai. Upar se set karo.</p>`;
}

$("bForm").onsubmit = async e => {
  e.preventDefault();
  const { error } = await sb.from("category_budgets").upsert(
    { user_id: user.id, category: $("bCat").value, budget_limit: parseFloat($("bLimit").value) },
    { onConflict: "user_id,category" });
  if (error) return alert(error.message);
  $("bLimit").value = ""; loadBudgets();
};

// ---------- Settings ----------
$("pForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("sn").value.trim(), mb = parseFloat($("sb").value);
  const r1 = await sb.auth.updateUser({ data: { name } });
  const r2 = await sb.from("profiles").upsert({ id: user.id, name, monthly_budget: mb });
  if (r1.error || r2.error) return alert((r1.error || r2.error).message);
  budget = mb;
  $("uName").textContent = $("sName").textContent = name;
  summary(); alert("Save ho gaya ✅");
};

$("pwForm").onsubmit = async e => {
  e.preventDefault();
  const { error } = await sb.auth.updateUser({ password: $("np").value });
  if (error) return alert(error.message);
  $("np").value = ""; alert("Password badal gaya ✅");
};

// ---------- Clicks: nav, edit, delete ----------
document.addEventListener("click", async e => {
  const nav = e.target.closest("[data-v]"), ed = e.target.closest("[data-e]"),
        del = e.target.closest("[data-d]"), bd = e.target.closest("[data-bd]");

  if (nav) show(nav.dataset.v);

  if (ed) {
    const t = cache[ed.dataset.e]; editId = t.id;
    show("dash"); setType(t.type); fillCat(t.category);
    $("amt").value = t.amount; $("desc").value = t.description || ""; $("date").value = t.txn_date;
    $("formTitle").textContent = "Edit Transaction";
    $("saveBtn").textContent = "Update Transaction";
    $("cancelEdit").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (del && confirm("Is transaction ko delete karna hai?")) {
    const { error } = await sb.from("transactions").delete().eq("id", del.dataset.d);
    if (error) return alert(error.message);
    refresh();
    if (!$("txns").classList.contains("hidden")) loadAll();
  }

  if (bd && confirm(bd.dataset.bd + " ka budget hatana hai?")) {
    await sb.from("category_budgets").delete().eq("category", bd.dataset.bd);
    loadBudgets();
  }
});

$("logout").onclick = async () => { await sb.auth.signOut(); location.href = "index.html"; };

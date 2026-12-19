// Add your Supabase project URL and anon/public key below after creating the project.
const SUPABASE_URL = "https://gjcppybcuoesdmzpqdk u.supabase.co".replace(" ", "");

const SUPABASE_ANON_KEY = "sb_publishable_Nac61_9nnPl0_D9TOeA12g_GBZEayps";

const supabaseReady =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_ANON_KEY.startsWith("sb_publishable_");

const db = supabaseReady
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
const isAdminPath = location.pathname.replace(/\/+$/, "") === "/admin";
const publicSite = document.querySelector("#public-site");
const adminApp = document.querySelector("#admin-app");
if (isAdminPath) {
  publicSite.hidden = true;
  adminApp.hidden = false;
  initAdmin();
}

const dialog = document.querySelector("#booking-dialog");
let chosenCamera = "";
let chosenDeposit = "";
document.querySelectorAll(".book").forEach(btn => btn.addEventListener("click", () => {
  chosenCamera = btn.dataset.camera;
  chosenDeposit = btn.dataset.deposit;
  document.querySelector("#selected-camera").textContent = chosenCamera;
  document.querySelector("#deposit-note").textContent = `Refundable deposit: $${chosenDeposit} CAD.`;
  document.querySelector("#booking-message").textContent = "";
  const date = document.querySelector('[name="pickup_date"]');
  date.min = new Date().toISOString().slice(0,10);
  dialog.showModal();
}));
document.querySelector(".close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });

document.querySelector("#booking-form").addEventListener("submit", async e => {
  e.preventDefault();
  const message = document.querySelector("#booking-message");
  if (!db) { message.textContent = "Database is not connected yet. Add your Supabase URL and anon key in script.js, then deploy again."; return; }
  const data = Object.fromEntries(new FormData(e.currentTarget).entries());
  const { error } = await db.from("bookings").insert({
    camera_name: chosenCamera, deposit_cad: Number(chosenDeposit),
    customer_name: data.customer_name, email: data.email, phone: data.phone,
    duration: data.duration, pickup_date: data.pickup_date, pickup_time: data.pickup_time,
    status: "pending"
  });
  if (error) { message.textContent = "Could not submit request: " + error.message; return; }
  message.textContent = "Request sent! The rental team will contact you to confirm availability.";
  e.currentTarget.reset();
});

async function initAdmin() {
  const loginBox = document.querySelector("#admin-login");
  const content = document.querySelector("#admin-content");
  const nav = document.querySelector("#admin-nav");
  const logout = document.querySelector("#logout");
  const loginMessage = document.querySelector("#login-message");
  if (!db) {
    loginMessage.textContent = "Supabase is not configured yet. Follow the setup guide, add the project URL and anon key to script.js, then redeploy.";
    document.querySelector("#login-form button").disabled = true;
    return;
  }
  const showSession = async session => {
    if (!session) { loginBox.hidden = false; content.hidden = true; nav.hidden = true; logout.hidden = true; return; }
    const { data: profile, error } = await db.from("profiles").select("role").eq("id", session.user.id).single();
    if (error || profile?.role !== "admin") {
      await db.auth.signOut();
      loginMessage.textContent = "This account does not have admin access. Ask the owner to grant the admin role.";
      loginBox.hidden = false; content.hidden = true; return;
    }
    loginBox.hidden = true; content.hidden = false; nav.hidden = false; logout.hidden = false;
    document.querySelector("#admin-email").textContent = session.user.email;
    await loadDashboard();
  };
  document.querySelector("#login-form").addEventListener("submit", async e => {
    e.preventDefault();
    loginMessage.textContent = "Signing in…";
    const form = Object.fromEntries(new FormData(e.currentTarget).entries());
    const { data, error } = await db.auth.signInWithPassword({ email: form.email, password: form.password });
    if (error) { loginMessage.textContent = error.message; return; }
    await showSession(data.session);
  });
  logout.addEventListener("click", async () => { await db.auth.signOut(); location.reload(); });
  nav.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    nav.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === button));
    document.querySelectorAll(".admin-view").forEach(v => v.hidden = v.id !== `view-${button.dataset.view}`);
    document.querySelector("#view-title").textContent = button.textContent;
    if (button.dataset.view === "bookings") loadBookings();
    if (button.dataset.view === "cameras") loadCameras();
  }));
  document.querySelector("#refresh-overview").addEventListener("click", loadDashboard);
  document.querySelector("#refresh-bookings").addEventListener("click", loadBookings);
  const { data } = await db.auth.getSession();
  await showSession(data.session);
  db.auth.onAuthStateChange((_event, session) => { if (!session) showSession(null); });
}

async function fetchBookings() {
  const { data, error } = await db.from("bookings").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}
async function loadDashboard() {
  try {
    const rows = await fetchBookings();
    document.querySelector("#stat-total").textContent = rows.length;
    document.querySelector("#stat-pending").textContent = rows.filter(x => x.status === "pending").length;
    document.querySelector("#stat-confirmed").textContent = rows.filter(x => x.status === "confirmed").length;
    document.querySelector("#stat-value").textContent = "$" + rows.filter(x => x.status === "confirmed").reduce((sum,x) => sum + (Number(x.rental_total_cad)||0),0);
    renderBookings(rows.slice(0,8), "#recent-bookings");
  } catch (err) { adminError(err); }
}
async function loadBookings() {
  try { renderBookings(await fetchBookings(), "#all-bookings"); }
  catch (err) { adminError(err); }
}
function renderBookings(rows, target) {
  const root = document.querySelector(target);
  if (!rows.length) { root.innerHTML = "<p class='muted small'>No booking requests yet.</p>"; return; }
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Customer</th><th>Camera</th><th>Pickup</th><th>Duration</th><th>Status</th><th>Actions</th></tr></thead>";
  const body = document.createElement("tbody");
  rows.forEach(row => {
    const tr = document.createElement("tr");
    const cells = [row.customer_name, row.camera_name, `${row.pickup_date} ${row.pickup_time}`, row.duration];
    cells.forEach(value => { const td = document.createElement("td"); td.textContent = value || "—"; tr.appendChild(td); });
    const status = document.createElement("td"); status.innerHTML = `<span class="status ${row.status}"></span>`; status.firstChild.textContent = row.status; tr.appendChild(status);
    const actions = document.createElement("td");
    if (row.status === "pending") {
      [["Confirm","confirmed"],["Reject","rejected"]].forEach(([label,value]) => {
        const b = document.createElement("button"); b.className = "action"; b.textContent = label;
        b.addEventListener("click", () => updateBooking(row.id, value)); actions.appendChild(b);
      });
    } else {
      const b = document.createElement("button"); b.className = "action"; b.textContent = "Mark pending"; b.addEventListener("click", () => updateBooking(row.id,"pending")); actions.appendChild(b);
    }
    tr.appendChild(actions); body.appendChild(tr);
  });
  table.appendChild(body); root.replaceChildren(table);
}
async function updateBooking(id,status) {
  const { error } = await db.from("bookings").update({status}).eq("id",id);
  if (error) adminError(error); else { document.querySelector("#admin-message").textContent = `Booking updated: ${status}.`; await loadDashboard(); await loadBookings(); }
}
async function loadCameras() {
  const root = document.querySelector("#camera-list");
  const { data, error } = await db.from("cameras").select("*").order("name");
  if (error) { adminError(error); return; }
  root.replaceChildren();
  (data || []).forEach(camera => {
    const div = document.createElement("div"); div.className = "camera-row";
    div.innerHTML = `<b></b><span></span>`;
    div.querySelector("b").textContent = camera.name;
    div.querySelector("span").textContent = `6 hours: $${camera.price_6h} · 24 hours: $${camera.price_24h} · Deposit: $${camera.deposit_cad} · ${camera.available ? "Available" : "Unavailable"}`;
    root.appendChild(div);
  });
}
function adminError(err) { document.querySelector("#admin-message").textContent = err.message || String(err); }

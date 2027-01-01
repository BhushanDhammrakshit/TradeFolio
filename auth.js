/* Hallmark · macrostructure: account entry · theme: Graphite & Amber · genre: editorial
 * pre-emit critique: P5 H5 E4 S4 R5 V4
 * slop test: pass */
const $ = (s) => document.querySelector(s);
const form = $("#access"),
  fields = form.elements;
let signup = false;
function visibility(show) {
  fields.password.type = fields.confirm.type = show ? "text" : "password";
  $("#show").textContent = show ? "Hide" : "Show";
}
$("#show").onclick = () => visibility(fields.password.type === "password");
function choose(create) {
  if (signup === create) return;
  signup = create;
  visibility(false);
  $("#login").setAttribute("aria-pressed", !signup);
  $("#signup").setAttribute("aria-pressed", signup);
  $("h1").textContent = signup ? "Create account" : "Welcome back";
  $("#submitAuth").textContent = signup ? "Sign up" : "Sign in";
  document.title = $("#submitAuth").textContent + " | Tradefolio";
  $("#confirmation").hidden =
    fields.confirm.disabled =
    $("#minimum").hidden =
      !signup;
  fields.password.autocomplete = signup ? "new-password" : "current-password";
  $("#invite label").hidden = fields.code.disabled =
    !signup || $("#invite").hidden;
  fields.password.value =
    fields.confirm.value =
    fields.code.value =
    $("#feedback").textContent =
      "";
}
$("#signup").onclick = () => choose(true);
$("#login").onclick = () => choose(false);
form.onsubmit = async (e) => {
  e.preventDefault();
  const { email, password, confirm, code } = Object.fromEntries(
    new FormData(form),
  );
  if (signup && confirm !== password) {
    $("#feedback").textContent = "Passwords do not match.";
    return;
  }
  $("#feedback").textContent = "";
  $("#login").disabled =
    $("#signup").disabled =
    $("#submitAuth").disabled =
      true;
  try {
    const res = await fetch(signup ? "/api/signup" : "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Journal": "1" },
      body: JSON.stringify({ email, password, code }),
    });
    if (res.ok) {
      location.replace("/");
      return;
    }
    $("#feedback").textContent = await res.json();
  } catch {
    $("#feedback").textContent = "Could not connect. Try again.";
  }
  $("#login").disabled =
    $("#signup").disabled =
    $("#submitAuth").disabled =
      false;
};

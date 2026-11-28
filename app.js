import { api, shareURL } from "./api.js";
import {
  monthKey,
  monthLabel,
  stamp,
  states,
  levels,
  esc,
  mailOf,
} from "./common.js";
import { icon } from "./icons.js?v=referent-3";
import { workbook } from "./export-xlsx.js?v=referent-3";
const $ = (s) => document.querySelector(s),
  view = $("#view"),
  dlg = $("#dialog");
const colors = { pending: "orange", accepted: "blue", resolved: "green" },
  symbols = { pending: "clock", accepted: "activity", resolved: "check" };
const plurals = {
  pending: "En cours",
  accepted: "Validées",
  resolved: "Résolues",
};
const dateTitle = (m) => monthLabel(m).replace(/^./, (c) => c.toUpperCase());
const formURL = shareURL();
let boot,
  month = monthKey(),
  filter = "all",
  search = "",
  tickets = [],
  limit = 50,
  requestKey = crypto.randomUUID(),
  revision = 0,
  success = false,
  toastTimer,
  activeTrigger;
const storage = "csp.identity.v1";
function remember() {
  try {
    return JSON.parse(localStorage.getItem(storage)) || {};
  } catch {
    return {};
  }
}
function notice(msg) {
  const n = $("#notice");
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (n.hidden = true), 5000);
}
function errorBox(host, msg) {
  let p = host.querySelector(".form-msg");
  if (!p) {
    p = document.createElement("p");
    p.className = "form-msg";
    p.setAttribute("role", "alert");
    host.prepend(p);
  }
  p.textContent = msg;
  p.scrollIntoView({ block: "nearest" });
}
function close() {
  if (dlg.open) dlg.close();
}
dlg.addEventListener(
  "close",
  () => activeTrigger?.isConnected && activeTrigger.focus(),
);
function dialog(title, content) {
  if (!dlg.open) activeTrigger = document.activeElement;
  $("#dialog-body").innerHTML =
    '<div class="dlg"><header><h2>' +
    esc(title) +
    '</h2><button class="sbtn" data-act="close" aria-label="Fermer">' +
    icon("x") +
    "</button></header>" +
    content +
    "</div>";
  if (!dlg.open) dlg.showModal();
}
function head(sym, title, subtitle) {
  return (
    '<div class="panel-head"><span class="iconbox">' +
    icon(sym) +
    "</span><div><h2>" +
    esc(title) +
    "</h2><p>" +
    esc(subtitle) +
    "</p></div></div>"
  );
}
function field(
  name,
  title,
  placeholder,
  max,
  value = "",
  type = "text",
  required = true,
) {
  return (
    '<label class="field"><span>' +
    title +
    (required ? " <em>*</em>" : "") +
    '</span><input type="' +
    type +
    '" name="' +
    name +
    '" maxlength="' +
    max +
    '" ' +
    (required ? "required " : "") +
    'placeholder="' +
    esc(placeholder) +
    '" value="' +
    esc(value) +
    '"></label>'
  );
}
const section = (sym, title) =>
  '<h3 class="section-label">' + icon(sym) + title + "</h3>";
const btn = (a, txt, sym, css = "outline") =>
  '<button type="button" class="btn ' +
  css +
  '" data-act="' +
  a +
  '">' +
  (sym ? icon(sym) : "") +
  txt +
  "</button>";
const problemCategories = [
  { key: "bip", label: "BIP", symbol: "pager" },
  { key: "tph", label: "TPH", symbol: "radio" },
  { key: "ber", label: "BER", symbol: "vehicleRadio" },
  { key: "it", label: "Informatique", symbol: "computer" },
  { key: "other", label: "Autre", symbol: "more" },
];
function categoryOf(type) {
  if (!type) return "";
  if (/^BIP\b/i.test(type)) return "bip";
  if (/^TPH\b/i.test(type)) return "tph";
  if (/^BER\b/i.test(type)) return "ber";
  if (/^(Session|Internet|Application|Informatique|Logiciel)\b/i.test(type)) return "it";
  return "other";
}
function problemPicker(types, selected = "") {
  const group = categoryOf(selected);
  const groups = problemCategories.filter(c => types.some(t => categoryOf(t) === c.key));
  const multiple = group && types.filter(t => categoryOf(t) === group).length > 1;
  return '<fieldset class="problem-picker"><legend>Type de problème <em>*</em></legend><div class="category-grid">' +
    groups.map(c => '<button type="button" class="category-btn" data-category="' + c.key +
      '" aria-pressed="' + (group === c.key) + '">' + icon(c.symbol) + '<span>' +
      c.label + '</span></button>').join("") +
    '</div><label class="field category-select' + (multiple ? ' shown' : '') +
    '"><span>Précisez le type de problème</span><select name="type" required><option value="">Sélectionner un type de problème</option>' +
    types.map(v => '<option value="' + esc(v) + '"' + (selected === v ? ' selected' : '') +
      '>' + esc(v) + '</option>').join("") + '</select></label></fieldset>';
}
function showCategory(picker, group, chooseSingle = true) {
  const select = picker.querySelector("select");
  const options = [...select.options].filter(o => o.value && (!group || categoryOf(o.value) === group));
  picker.querySelectorAll("[data-category]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.category === group)));
  for (const option of select.options) {
    const excluded = option.value && group && categoryOf(option.value) !== group;
    option.hidden = Boolean(excluded);
    option.disabled = Boolean(excluded);
  }
  if (chooseSingle && options.length === 1) select.value = options[0].value;
  else if (!options.some(o => o.value === select.value)) select.value = "";
  const visible = !group || options.length > 1;
  select.closest(".category-select").classList.toggle("shown", visible);
  select.dispatchEvent(new Event("change", { bubbles: true }));
  if (visible && chooseSingle) select.focus();
}
function form(t = {}, admin = false) {
  const name = t.last !== undefined ? t : remember();
  const types = [...new Set([...boot.types, ...(t.type ? [t.type] : [])])];
  return (
    section("user", "Identité de l’agent") +
    '<div class="grid2">' +
    field("last", "Nom", "Votre nom", 80, name.last) +
    field("first", "Prénom", "Votre prénom", 80, name.first) +
    field("number", "Matricule", "Votre matricule", 32, name.number) +
    '<label class="field"><span>Centre</span><span class="locked"><input value="CSP Issoudun" readonly>' +
    icon("lock") +
    "</span></label></div>" +
    (!admin
      ? '<label class="check"><input type="checkbox" name="remember" ' +
        (name.last ? "checked" : "") +
        ">Mémoriser mes informations sur cet appareil</label>"
      : "") +
    '<hr class="division">' +
    section("tool", "Détails du problème") +
    '<div class="stack">' +
    problemPicker(types, t.type) +
    '<div class="prec" ' +
    (t.type === "Autres" ? "" : "hidden") +
    ">" +
    field(
      "precision",
      "Précision",
      "Précisez le type de problème",
      150,
      t.precision,
      "text",
      t.type === "Autres",
    ).replace("Précision</span>", "Précision <em>*</em></span>") +
    '</div><fieldset><legend>Niveau d’urgence <em>*</em></legend><div class="levels">' +
    Object.entries(levels)
      .map(
        ([v, d]) =>
          '<label class="level"><input required type="radio" name="level" value="' +
          v +
          '" ' +
          (String(t.level) === v ? "checked" : "") +
          "><span><b>Niveau " +
          v +
          "</b><small>" +
          esc(d) +
          "</small></span></label>",
      )
      .join("") +
    '</div></fieldset><label class="field"><span>Observation <em>*</em></span><textarea required maxlength="4000" name="observation" placeholder="Décrivez le problème rencontré…">' +
    esc(t.observation) +
    "</textarea></label></div>"
  );
}
function side(list) {
  return (
    '<aside class="side"><section class="panel"><div class="side-body"><div class="side-head">' +
    icon("chart") +
    '<h2>Suivi du mois</h2></div><p class="month">' +
    dateTitle(monthKey()) +
    '</p><div class="statlist">' +
    Object.keys(states)
      .map(
        (k) =>
          '<div class="stat"><span class="stat-icon ' +
          colors[k] +
          '">' +
          icon(symbols[k]) +
          "</span>" +
          plurals[k] +
          "<strong>" +
          list.filter((t) => t.status === k).length +
          "</strong></div>",
      )
      .join("") +
    '</div></div><a class="side-cta" href="#suivi">Voir les demandes ' +
    icon("arrow") +
    '</a></section><section class="access"><div class="qr-tile"><canvas class="qr"></canvas></div><div><h3>Accès par QR code</h3><p>Le formulaire sur votre téléphone.</p><button class="text-btn" data-act="qr">Afficher le QR code</button></div></section>' +
    demoNote() +
    "</aside>"
  );
}
const demoNote = () =>
  boot.demo
    ? '<p class="demo-note">' +
      icon("info") +
      "Démonstration privée · données fictives sur cet appareil.</p>"
    : "";
async function qr() {
  for (const canvas of document.querySelectorAll("canvas.qr"))
    await QR.toCanvas(canvas, formURL, {
      width: 300,
      margin: 4,
      errorCorrectionLevel: "M",
      color: { dark: "#102943", light: "#ffffff" },
    });
}
function badge(s) {
  return '<span class="badge ' + colors[s] + '">' + states[s] + "</span>";
}
function row(t, admin) {
  const category = problemCategories.find(c => c.key === categoryOf(t.type));
  const body =
    '<span class="ticket-info"><span class="ticket-kind">' +
    icon(category?.symbol || "tool") + "<strong>" +
    esc(t.type) +
    (t.type === "Autres" ? " · " + esc(t.precision) : "") +
    "</strong></span><span class=\"ticket-meta\"><small><b>" +
    esc(t.last) +
    " " +
    esc(t.first) +
    "</b></small><small>" +
    icon("calendar") + " " + stamp(t.created) +
    " · Niveau " +
    esc(t.level) +
    "</small>" +
    (t.resolved ? "<small>Résolue le " + stamp(t.resolved) + "</small>" : "") +
    "</span></span>" +
    badge(t.status) +
    (admin ? '<span class="ticket-open">Ouvrir</span>' : "") + icon("right");
  return admin
    ? '<div class="ticket"><button class="rowbtn" data-act="ticket" data-id="' +
        esc(t.id) +
        '">' +
        body +
        "</button></div>"
    : '<details class="ticket"><summary>' +
        body +
        '</summary><p class="detail"><strong>Observation</strong>\n' +
        esc(t.observation) +
        "</p></details>";
}
const empty = (title, text) =>
  '<div class="empty">' +
  icon("list") +
  "<h3>" +
  title +
  "</h3><p>" +
  text +
  "</p></div>";
function go() {
  return ["suivi", "referent"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "nouvelle";
}
function adminItems() {
  const q = search.trim().toLocaleLowerCase("fr");
  return tickets.filter(t => (filter === "all" || t.status === filter) &&
    (!q || [t.last,t.first,t.number,t.type,t.observation,t.precision,stamp(t.created)].join(" ").toLocaleLowerCase("fr").includes(q)));
}
function renderAdminList() {
  const list = $("#admin-list");
  if (!list) return;
  const items = adminItems();
  $("#admin-count").textContent = items.length + " demande" + (items.length === 1 ? "" : "s");
  list.innerHTML = items.length ? items.slice(0, limit).map(t => row(t, true)).join("") : empty("Aucune demande", "Aucune demande ne correspond à votre sélection.");
  if (items.length > limit) list.innerHTML += '<div class="list-end">'+btn("more","Afficher la suite","plus")+'</div>';
  document.querySelectorAll("[data-filter]").forEach(b => {
    b.classList.toggle("on", b.dataset.filter === filter);
    b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
  });
}
function adminOverview() {
  const stats = [{id:"all",label:"Toutes",n:tickets.length},...Object.keys(states).map(id=>({id,label:plurals[id],n:tickets.filter(t=>t.status===id).length}))];
  return '<section class="panel tab-panel admin-dashboard"><div class="admin-heading">' +
    '<div><h2>Espace référent</h2><p class="small">Gérez et suivez les demandes du CSP Issoudun.</p></div><div class="buttons">' +
    btn("export","Exporter Excel","download","red") + btn("settings","Paramètres","gear","light") + btn("logout","Déconnexion","out") +
    '</div></div><div class="admin-stats">' + stats.map(s=>'<button type="button" data-filter="'+s.id+'" class="admin-stat '+(s.id==="all"?"":colors[s.id])+'"><span>'+s.label+'</span><strong>'+s.n+'</strong></button>').join("") +
    '</div><div class="admin-search"><label class="field"><span class="sr-only">Rechercher une demande</span><input id="admin-search" type="search" placeholder="Rechercher un agent, une panne…" value="'+esc(search)+'"></label><span id="admin-count" class="small"></span></div><div id="admin-list"></div></section>';
}
function exportTickets() {
  const rows = [["Identifiant","Date de demande","Nom","Prénom","Matricule","Centre","Niveau d’urgence","Type de problème","Précision","Observation","Statut","Date de résolution"],
    ...tickets.map(t => [t.id,stamp(t.created),t.last,t.first,t.number,"CSP Issoudun","Niveau "+t.level,t.type,t.precision,t.observation,states[t.status],t.resolved?stamp(t.resolved):""])];
  const url = URL.createObjectURL(workbook(rows));
  const a = document.createElement("a");
  a.href = url;
  a.download = "Signalements_CSP_Issoudun_"+monthKey()+"_"+new Date().toISOString().slice(8,10)+".xlsx";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
  notice("Historique complet exporté.");
}

async function render() {
  const seq = ++revision,
    page = go();
  close();
  document.querySelectorAll("[data-tab]").forEach((a) => {
    const on = a.dataset.tab === page;
    a.classList.toggle("active", on);
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  try {
    boot = await api("bootstrap");
    if (seq !== revision) return;
    if (page === "nouvelle") {
      const list = await api("month?m=" + monthKey());
      if (seq !== revision) return;
      const body = success
        ? '<div class="success" role="status"><h3>Votre demande a bien été transmise !</h3><p>Le plus vieux sapeur de France va bientôt s’en occuper. Vous pouvez suivre votre demande dans le tableau. Elle apparaît « En cours » jusqu’à ce que le référent confirme son envoi au service concerné. Elle passe alors à « Validée ».</p></div><div class="buttons"><a class="btn light" href="#suivi">Voir les demandes</a>' +
          btn("new", "Nouvelle demande", "plus") +
          "</div>"
        : '<form id="request">' +
          form() +
          '<div class="submit-line"><span class="required-note">* Champs obligatoires</span><button class="btn red">' +
          icon("send") +
          "Envoyer la demande</button></div></form>";
      view.innerHTML =
        '<div class="layout"><section class="panel">' +
        head(
          "ticket",
          "Nouvelle demande",
          "Renseignez les informations ci-dessous pour signaler un problème.",
        ) +
        '<div class="panel-body stack">' +
        body +
        "</div></section>" +
        side(list) +
        "</div>";
      await qr();
    } else if (page === "suivi") {
      const list = await api("month?m=" + month);
      if (seq !== revision) return;
      view.innerHTML =
        '<section class="panel tab-panel">' +
        head(
          "list",
          "Suivi des demandes",
          "Consultez les signalements du centre. Ouvrez une demande pour lire son observation.",
        ) +
        '<div class="toolbar"><div class="pager"><button class="sbtn" aria-label="Mois précédent" data-act="prev">' +
        icon("left") +
        "</button><strong>" +
        dateTitle(month) +
        '</strong><button class="sbtn" aria-label="Mois suivant" data-act="next" ' +
        (month >= monthKey() ? "disabled" : "") +
        ">" +
        icon("right") +
        '</button></div><span class="small">' +
        list.length +
        " demande" +
        (list.length > 1 ? "s" : "") +
        "</span></div>" +
        (list.length
          ? list.map((t) => row(t, false)).join("")
          : empty(
              "Aucune demande ce mois-ci",
              "Les signalements de ce mois apparaîtront ici.",
            )) +
        "</section>" +
        demoNote();
    } else if (!boot.admin) {
      view.innerHTML =
        '<section class="panel login">' +
        head(
          "lock",
          "Espace référent",
          "Connectez-vous pour traiter les demandes.",
        ) +
        '<div class="panel-body"><form id="login" class="stack">' +
        field("login", "Identifiant", "Votre identifiant", 80) +
        field(
          "password",
          "Mot de passe",
          "Votre mot de passe",
          512,
          "",
          "password",
        ) +
        '<button class="btn">Se connecter</button></form>' +
        "</div></section>";
      $("#login [name=login]").autocomplete = "username";
      $("#login [name=password]").autocomplete = "current-password";
    } else {
      tickets = await api("admin/list");
      if (seq !== revision) return;
      view.innerHTML = adminOverview() + demoNote();
      renderAdminList();
    }
  } catch (e) {
    if (seq === revision) {
      view.innerHTML =
        '<div class="panel panel-body tab-panel"><p role="alert">' +
        esc(e.message) +
        "</p>" +
        btn("refresh", "Réessayer", "arrow") +
        "</div>";
    }
  }
}
function ticketDialog(t, editing = false) {
  if (!t) { notice("Cette demande n’est plus disponible."); return; }
  const mail = mailOf(t);
  const title = t.type + " · " + t.last + " " + t.first;
  const details = '<div class="admin-ticket-meta"><span>'+esc(stamp(t.created))+'</span>'+badge(t.status)+'<span>Niveau '+esc(t.level)+'</span><span>Matricule '+esc(t.number)+'</span></div>' +
    '<div class="admin-observation"><strong>Observation</strong><p>'+esc(t.observation)+'</p></div>';
  const data = editing ? '<form id="validate" data-id="'+esc(t.id)+'">'+form(t,true)+'<div class="submit-line"><button class="btn red">Enregistrer les informations</button></div></form>' :
    '<form id="admin-ticket-form" class="stack" data-id="'+esc(t.id)+'">'+
    '<div class="admin-status-picker"><label class="field"><span>Statut de la demande</span><select name="status">'+Object.entries(states).map(([status,label])=>'<option value="'+status+'"'+(t.status===status?' selected':'')+'>'+esc(label)+'</option>').join("")+'</select></label><button class="btn outline" type="submit">'+icon("check")+'Changer le statut</button></div>'+
    '<div class="admin-mail-heading"><h3>Mail d’intervention</h3><p class="small">Modifiez le texte puis copiez-le dans votre messagerie.</p></div>'+
    '<label class="field"><span>Objet du mail</span><input id="mail-subject" name="mailSubject" maxlength="500" required value="'+esc(t.mailSubject??mail.subject)+'"></label>'+
    '<div class="buttons">'+btn("copy-subject","Copier l’objet","list","light")+'</div>'+
    '<label class="field"><span>Message</span><textarea id="mail-body" name="mailBody" rows="10" maxlength="12000" required>'+esc(t.mailBody??mail.text)+'</textarea></label>'+
    '<div class="buttons">'+btn("copy","Copier le message","list","red")+btn("reset-mail","Réinitialiser le texte","refresh","light")+'</div>'+
    '<div class="admin-status-actions"><div class="buttons"><button type="submit" class="btn">'+icon("check")+'Enregistrer le mail</button>'+(t.status==="pending"?'<button type="submit" class="btn red" data-status="accepted">'+icon("check")+'Valider (mail envoyé)</button>':'')+'</div></div>'+
    '<div class="admin-bottom-actions">'+(t.status==="pending"?btn("edit","Modifier les informations","tool","light"):"")+btn("delete-ticket","Supprimer la demande","trash","danger")+'</div></form>';
  dialog(title,'<div id="ticket" data-id="'+esc(t.id)+'">'+details+data+'</div>');
}
async function openSettings() {
  const c = await api("admin/settings");
  dialog(
    "Paramètres",
    '<form class="stack" id="settings">' +
      section("user", "Compte référent") +
      field("login", "Identifiant", "Identifiant", 80, c.login) +
      field(
        "password",
        "Nouveau mot de passe",
        "Laisser vide pour conserver le mot de passe",
        512,
        "",
        "password",
        false,
      ) +
      '<label class="field"><span>Types de problème · un par ligne</span><textarea name="types" rows="7" required>' +
      esc(c.types.join("\n")) +
      '</textarea></label><p class="small">« Autres » reste disponible pour les cas particuliers.</p><button class="btn">Enregistrer les paramètres</button></form>',
  );
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-category]");
  if (button) showCategory(button.closest(".problem-picker"), button.dataset.category);
});
document.addEventListener("invalid", (e) => {
  if (e.target.name === "type") {
    const picker = e.target.closest(".problem-picker");
    if (picker) showCategory(picker, "", false);
  }
}, true);
document.addEventListener("change", (e) => {
  if (e.target.name === "type") {
    const f = e.target.form,
      p = f.querySelector(".prec"),
      on = e.target.value === "Autres";
    const picker = e.target.closest(".problem-picker");
    if (picker && e.target.value) {
      const active = categoryOf(e.target.value);
      picker.querySelectorAll("[data-category]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.category === active)));
    }
    p.hidden = !on;
    p.querySelector("input").required = on;
    if (on) p.querySelector("input").focus();
  }
  if (e.target.name === "remember" && !e.target.checked) {
    try {
      localStorage.removeItem(storage);
    } catch {}
  }
});
document.addEventListener("submit", async (e) => {
  const f = e.target;
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  const data = Object.fromEntries(new FormData(f));
  try {
    if (f.id === "request") {
      await api("submit", { ...data, key: requestKey });
      try {
        if (data.remember)
          localStorage.setItem(
            storage,
            JSON.stringify({
              last: data.last,
              first: data.first,
              number: data.number,
            }),
          );
        else localStorage.removeItem(storage);
      } catch {}
      success = true;
      requestKey = crypto.randomUUID();
      await render();
      $("#view").scrollIntoView({ block: "start" });
    } else if (f.id === "login") {
      await api("login", data);
      await render();
    } else if (f.id === "validate") {
      const t = await api("admin/validate", { id: f.dataset.id, ...data });
      await render();
      ticketDialog(t);
      notice("Le mail est prêt à copier.");
    } else if (f.id === "admin-ticket-form") {
      const status = button.dataset.status || data.status;
      const updated = await api("admin/save", {id:f.dataset.id,mailSubject:data.mailSubject,mailBody:data.mailBody,status});
      await render();
      ticketDialog(updated);
      notice(status === "accepted" ? "Demande validée." : "Demande enregistrée.");
    } else if (f.id === "settings") {
      const r = await api("admin/settings", {
        ...data,
        types: data.types
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      await render();
      notice(
        r.relogin
          ? "Paramètres enregistrés. Reconnectez-vous."
          : "Paramètres enregistrés.",
      );
    }
  } catch (err) {
    errorBox(f, err.message);
  } finally {
    button.disabled = false;
  }
});
document.addEventListener("input", e => {
  if (e.target.id === "admin-search") { search = e.target.value; limit = 50; renderAdminList(); }
});
document.addEventListener("click", async (e) => {
  const status = e.target.closest("[data-filter]");
  if (status) { filter = status.dataset.filter; limit = 50; renderAdminList(); return; }
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  try {
    if (a === "close") close();
    else if (a === "refresh") await render();
    else if (a === "new") {
      success = false;
      await render();
    } else if (a === "qr") {
      dialog(
        "QR code du formulaire",
        '<div class="print-sheet"><img src="assets/logo-sdis36.png" alt="SDIS 36"><h2>Assistance CSP Issoudun</h2><p>Scannez pour signaler un problème technique.</p><canvas class="qr"></canvas><p class="small">' +
          esc(formURL) +
          "</p>" +
          (boot.demo
            ? '<p class="small">QR code de la démonstration privée.</p>'
            : "") +
          '</div><div class="buttons">' +
          btn("print", "Imprimer", "print", "light") +
          "</div>",
      );
      await qr();
    } else if (a === "print") print();
    else if (a === "prev" || a === "next") {
      const d = new Date(month + "-15T12:00Z");
      d.setUTCMonth(d.getUTCMonth() + (a === "prev" ? -1 : 1));
      month = d.toISOString().slice(0, 7);
      await render();
    } else if (a === "logout") {
      search = ""; filter = "all"; tickets = [];
      await api("admin/logout", {});
      await render();
    } else if (a === "pending" || a === "all") {
      filter = a;
      limit = 50;
      await render();
    } else if (a === "more") {
      limit += 50;
      renderAdminList();
    } else if (a === "settings") await openSettings();
    else if (a === "ticket")
      ticketDialog(tickets.find((t) => t.id === b.dataset.id));
    else if (a === "copy" || a === "copy-subject") {
      const field = $(a === "copy" ? "#mail-body" : "#mail-subject");
      try { await navigator.clipboard.writeText(field.value); }
      catch { field.focus();field.select(); if(!document.execCommand("copy")) {notice("Texte sélectionné. Utilisez la commande Copier de votre appareil.");return;} }
      notice(a === "copy" ? "Message copié." : "Objet copié.");
    } else if (a === "export") {
      exportTickets();
    } else if (a === "delete-ticket") {
      if (!confirm("Supprimer définitivement cette demande ?")) return;
      b.disabled = true;
      await api("admin/delete", {id:$("#ticket").dataset.id});
      await render();
      notice("Demande supprimée.");
    } else if (a === "reset-mail") {
      if (!confirm("Remplacer le texte personnalisé par le mail type ?")) return;
      const t = tickets.find(t=>t.id===$("#ticket").dataset.id);
      const mail = mailOf(t);
      $("#mail-subject").value = mail.subject;
      $("#mail-body").value = mail.text;
    } else if (a === "edit") { ticketDialog(tickets.find(t=>t.id===$("#ticket").dataset.id),true); }
    else if (a === "resolve" || a === "sent") {
      b.disabled=true;
      const t=await api("admin/"+a,{id:$("#ticket").dataset.id});
      await render();ticketDialog(t);
      notice(a==="sent"?"Envoi confirmé. La demande est validée.":"Demande marquée comme résolue.");
    }
  } catch (err) {
    errorBox(dlg.open ? $("#dialog-body") : view, err.message);
  } finally {
    b.disabled = false;
  }
});
window.addEventListener("hashchange", () => {
  month = monthKey();
  success = false;
  render();
  window.scrollTo(0, 0);
});
document
  .querySelectorAll("[data-i]")
  .forEach((n) => (n.outerHTML = icon(n.dataset.i)));
render();

import { api, shareURL } from "./api.js?v=portail-8";
import {
  monthKey,
  monthLabel,
  stamp,
  states,
  normalized,
  esc,
  mailOf,
  savedMailOf,
} from "./common.js?v=statuts-6";
import { icon, equipmentIcon } from "./icons.js?v=caserne-9";
import { workbook } from "./export-xlsx.js?v=statuts-6";
const $ = (s) => document.querySelector(s),
  view = $("#view"),
  dlg = $("#dialog");
const colors = { pending: "blue", accepted: "orange", resolved: "green" },
  symbols = { pending: "clock", accepted: "activity", resolved: "check" };
const plurals = {
  pending: "À traiter",
  accepted: "Transmises",
  resolved: "Résolues",
};
const dateTitle = (m) => monthLabel(m).replace(/^./, (c) => c.toUpperCase());
const formURL = shareURL();
let boot, month=monthKey(), filter="pending", search="", tickets=[], limit=50,
  requestKey=crypto.randomUUID(), revision=0, toastTimer, activeTrigger,
  receipt, uncertain=false, focusId="", tracking=[], query="", batch=25, selected=null, priority="all";
const wide=matchMedia("(min-width: 1000px)");
const fold=v=>String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const count=n=>n+" demande"+(n===1?"":"s");
const mask=v=>"••"+(String(v).length>2?String(v).slice(-2):"");
const when=v=>new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(v));
const missing="Scannez le QR code de la caserne ou ouvrez le lien complet communiqué par le référent.";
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
    '<div class="dlg"><header><h2 id="modal-title">' +
    esc(title) +
    '</h2><button class="sbtn" data-act="close" aria-label="Fermer">' +
    icon("x") +
    "</button></header>" +
    content +
    "</div>";
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop=0;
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
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const radioStill = "assets/radio-36-still.webp";
const radioLoop = "assets/radio-36.webp";
let radioPlaying = !reducedMotion.matches && !navigator.connection?.saveData;
let radioLoaded = false;
const radioLabel = () => radioPlaying ? "Arrêter l’animation de la radio" : "Lancer l’animation de la radio";
const radio = () => `<button type="button" class="radio-motion" aria-label="${radioLabel()}">
  <img src="${radioPlaying && radioLoaded ? radioLoop : radioStill}" width="384" height="192" alt="" decoding="async" fetchpriority="low">
</button>`;
function playRadio(enabled) {
  radioPlaying = enabled;
  const control = $(".radio-motion");
  if (!control) return;
  control.setAttribute("aria-label",radioLabel());
  control.querySelector("img").src = enabled ? radioLoop : radioStill;
}
// The small still appears first, even on a slow connection.
view.addEventListener("load", e => {
  const img = e.target;
  if (!img.matches(".radio-motion img")) return;
  if (img.getAttribute("src") === radioLoop) radioLoaded = true;
  else if (radioPlaying) img.src = radioLoop;
}, true);
view.addEventListener("error", e => {
  if (e.target.matches(".radio-motion img") && e.target.getAttribute("src") === radioLoop) {
    radioLoaded = false;
    playRadio(false);
  }
}, true);
reducedMotion.addEventListener("change", e => playRadio(!e.matches && !navigator.connection?.saveData));
const banner = title => `<header class="banner">
  <div><span class="kicker"><i aria-hidden="true"></i>Assistance technique</span><h2>${esc(title)}</h2></div>
  ${radio()}
</header>`;
const equipment = t => `<span class="device" aria-hidden="true">${equipmentIcon(category(t).key)}</span>`;
const searchBox = (id, label, placeholder, value) => `<label class="search">${icon("search")}<input type="search" aria-label="${label}" id="${id}" placeholder="${placeholder}" value="${esc(value)}"></label>`;
const urgent = () => `<span class="urgent">${icon("alert")}Bloquant</span>`;
function problemPicker(types, selected = "") {
  const group = categoryOf(selected);
  const groups = problemCategories.filter(c => types.some(t => categoryOf(t) === c.key));
  const multiple = group && types.filter(t => categoryOf(t) === group).length > 1;
  return '<fieldset class="problem-picker"><legend><span class="step" aria-hidden="true">1</span>Quel matériel est concerné ?</legend><div class="category-grid">' +
    groups.map(c => '<button type="button" class="category-btn" data-category="' + c.key +
      '" aria-pressed="' + (group === c.key) + '">' + equipmentIcon(c.key) + '<span>' +
      c.label + '</span></button>').join("") +
    '</div><label class="field category-select' + (multiple ? ' shown' : '') +
    '"><span>Précisez le type de problème</span><select name="type" required><option value="">Choisir une option</option>' +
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
  const visible = options.length > 1 || !group;
  select.closest(".category-select").classList.toggle("shown", visible);
  select.dispatchEvent(new Event("change", { bubbles: true }));
  if (visible && chooseSingle) select.focus();
}
const category=t=>problemCategories.find(c=>c.key===categoryOf(t.type)) || problemCategories.at(-1);
const titleOf=t=>categoryOf(t.type)==="it" ? t.type.replace(/^Application ou logiciel qui ne fonctionne pas$/,"Application") :
  categoryOf(t.type)==="other"?t.precision||t.type:category(t).label;
const badge=s=>`<span class="badge ${colors[s]}">${icon(symbols[s])}${states[s]}</span>`;
const iconBtn=(action,label,symbol)=>`<button type="button" class="sbtn" data-act="${action}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;
const empty=(title,text)=>`<div class="empty">${icon("list")}<h3>${title}</h3><p>${text}</p></div>`;
const demoNote=()=>boot.demo?'<p class="demo-note">Démonstration · Données fictives</p>':"";
function form(t) {
  const name=t || remember(), known=!t && name.first && name.last && name.number;
  const types=[...new Set([...boot.types,...(t?[t.type]:[])])];
  return `${problemPicker(types,t?.type)}
    <div class="prec" ${t?.type==="Autres"?"":"hidden"}>${field("precision","Précision","Quel matériel ou service ?",150,t?.precision,"text",t?.type==="Autres")}</div>
    <fieldset><legend><span class="step" aria-hidden="true">2</span>Quel impact sur votre travail ?</legend><div class="levels">
    ${["Je peux continuer","Je suis bloqué"].map((label,i)=>`<label class="level"><input required type="radio" name="level" value="${i+1}" ${Number(t?.level)===i+1?"checked":""}><span class="impact">${icon(i?"alert":"clock")}Niveau ${i+1}</span><strong>${label}</strong></label>`).join("")}</div></fieldset>
    <label class="field description"><span><span class="step" aria-hidden="true">3</span>Que se passe-t-il ?</span><textarea name="observation" maxlength="4000" required rows="3" placeholder="Ex. Le TPH n° 4 ne s’allume plus.">${esc(t?.observation)}</textarea></label>
    ${known?`<div class="identity"><div class="avatar" aria-hidden="true">${esc((name.first.slice(0,1)+name.last.slice(0,1)).toUpperCase())}</div><div><strong>${esc(name.first)} ${esc(name.last)}</strong><small>Matricule ${esc(mask(name.number))}</small></div><div class="identity-actions">${btn("identity","Modifier",null,"text")}${btn("change","Changer d’agent",null,"text")}</div></div>`:""}
    <div class="person stack" ${known?"hidden":""}>
    ${section("user", t?"Identité de l’agent":"Votre identité")}
    <div class="names">${field("last","Nom","Nom",80,name.last)}${field("first","Prénom","Prénom",80,name.first)}${field("number","Matricule","Matricule",32,name.number)}</div>
    ${t?"":`<label class="check"><input type="checkbox" name="remember" ${known?"checked":""}>Mémoriser sur mon appareil personnel</label>`}</div>`;
}
async function qr() {
  if (!window.QR) return;
  for(const canvas of document.querySelectorAll("canvas.qr")) {
    await QR.toCanvas(canvas,formURL,{width:360,margin:4,errorCorrectionLevel:"M",color:{dark:"#102943",light:"#ffffff"}});
  }
}
function report() {
  view.innerHTML=`<div class="layout"><section class="panel report">${banner("Signaler une panne")}
  <form class="stack" id="request">${form()}<button class="btn primary">${icon("send")}Envoyer la demande</button></form></section>
  <aside><section class="panel pad stats"><h3>${icon("chart")}Suivi du centre</h3><p>${dateTitle(monthKey())}</p><div id="summary"></div>
  <a class="btn light" href="#suivi">Voir les demandes ${icon("arrow")}</a></section>
  <section class="panel qr-tile"><canvas class="qr"></canvas><div><h3>Accès par QR code</h3>${btn("qr","Afficher et imprimer","print","text")}</div></section></aside></div>${demoNote()}`;
  const summary=$("#summary");
  api("month?m="+monthKey()).then(rows=>{
    const totals = Object.fromEntries(Object.keys(states).map(k => [k, rows.filter(t => t.status === k).length]));
    const fraction = n => rows.length ? 100*n/rows.length : 0;
    summary.innerHTML=`
      <div class="ring" data-empty="${!rows.length}" style="--waiting:${fraction(totals.pending)}%;--sent:${fraction(totals.pending+totals.accepted)}%" aria-label="${count(rows.length)}">
        <div><strong>${rows.length}</strong><span>demande${rows.length===1?"":"s"}</span></div>
      </div>
      ${Object.keys(states).map(k=>`<div class="line"><span class="key ${colors[k]}">${plurals[k]}</span><strong>${totals[k]}</strong></div>`).join("")}`;
  }).catch(()=>summary.textContent="Bilan temporairement indisponible.");
  qr().catch(()=>$(".qr-tile")?.setAttribute("hidden",""));
}
const explanation={
 pending:"Le référent a reçu la demande. Elle passera à « Transmise » après confirmation de l’envoi du mail.",
 accepted:"Le référent a envoyé le mail au service concerné. La résolution reste à confirmer.",
 resolved:"Le référent a marqué cette demande comme résolue."
};
function confirmation(){
  view.innerHTML=`<section class="panel pad narrow stack success" role="status"><div class="confirmed">${icon("check")}</div><h2>Demande enregistrée</h2>
  <div class="summary"><div class="line"><h3>${equipment(receipt)} ${esc(category(receipt).label)}</h3>${badge(receipt.status)}</div>
  <p>${stamp(receipt.created)} · CSP Issoudun</p></div>
  <p>${explanation[receipt.status]}</p>${btn("track","Suivre cette demande","arrow","primary")}${btn("new","Nouvelle demande","plus")}</section>`;
  window.scrollTo(0,0);
}
function trackingPage(){
  view.innerHTML=`<section class="panel tracking">${banner("Suivi du centre")}<div class="pad stack">
  <div class="tracking-tools"><div class="line pager">${iconBtn("prev","Mois précédent","left")}<strong>${dateTitle(month)}</strong>${iconBtn("next","Mois suivant","right")}</div>${iconBtn("refresh","Actualiser","refresh")}</div>
  ${searchBox("lookup","Rechercher un matériel","Rechercher un matériel…",query)}
  <div id="tracking-list"></div></div></section>`;
  $('[data-act="next"]').disabled=month>=monthKey();
  showTracking(true);
}
function showTracking(jump=false){
  const rows=tracking.filter(t=>fold(category(t).label).includes(fold(query)));
  const index=rows.findIndex(t=>t.id===focusId);
  if(jump && index>=batch)batch=Math.ceil((index+1)/25)*25;
  $("#tracking-list").innerHTML=rows.length?`<p>${count(rows.length)}</p>`+rows.slice(0,batch).map(t=>`
    <details class="track" ${t.id===focusId?'open id="mine"':""}><summary>${equipment(t)}<span><strong>${esc(category(t).label)}</strong><small>${when(t.created)}</small></span>${badge(t.status)}${icon("right")}</summary>
    <p>${explanation[t.status]}</p></details>`).join("")+(rows.length>batch?btn("batch","Afficher la suite","plus"):""):
    query?empty("Aucun résultat","Essayez un autre matériel.")+btn("clear-query","Effacer la recherche"):empty("Aucune demande ce mois-ci","Les signalements du centre apparaîtront ici.");
  if(jump && focusId){
    if(index>=0)$("#mine").scrollIntoView({block:"center"});
    else notice("Cette demande n’est plus disponible.");
  }
}
function login(){
  view.innerHTML=`<section class="panel narrow">${banner("Espace référent")}
    <form class="stack pad" id="login">${field("login","Identifiant","Votre identifiant",80)}
    ${field("password","Mot de passe","Votre mot de passe",512,"","password")}
    <label class="check"><input type="checkbox" id="visible">Afficher le mot de passe</label>
    <button class="btn primary">${icon("lock")}Se connecter</button></form></section>`;
  $("#login [name=login]").autocomplete="username";
  $("#login [name=password]").autocomplete="current-password";
}
function adminItems(){
 const q=fold(search);
 const rows=tickets.filter(t=>(filter==="all"||t.status===filter) && (priority==="all"||String(t.level)===priority) &&
   (!q||fold([t.first,t.last,t.first,t.type,category(t).label,t.observation,t.precision,t.number,stamp(t.created)].join(" ")).includes(q)));
 if(filter==="pending")rows.sort((a,b)=>Number(b.level)-Number(a.level)||a.created.localeCompare(b.created));
 return rows;
}
function adminOverview(){
  view.innerHTML=`<div class="workspace"><section class="panel inbox">
    <div class="controls stack"><div class="line inbox-head"><div><span class="kicker"><i aria-hidden="true"></i>Espace référent</span><h2>Demandes</h2></div><div class="buttons">
    ${iconBtn("refresh","Actualiser","refresh")}${iconBtn("tools","Outils du référent","more")}</div></div>
    <div class="tabs">${Object.keys(states).map(s=>`<button data-filter="${s}" class="${colors[s]}"><span>${icon(symbols[s])}<strong>${tickets.filter(t=>t.status===s).length}</strong></span>${plurals[s]}</button>`).join("")}</div>
    ${searchBox("admin-search","Rechercher une demande","Agent, matériel, description…",search)}
    <div class="line"><strong id="admin-count"></strong>${btn("filters","Filtres",null,"text")}</div></div>
    <div id="admin-list"></div></section>
    <section class="panel pane" aria-label="Détail de la demande"></section></div>${demoNote()}`;
  renderAdminList();
  showTicket(null);
}
function renderAdminList(){
 const rows=adminItems();
 $("#admin-count").textContent=count(rows.length)+(filter==="all"?" au total":filter==="pending"?" à traiter":"");
 $('[data-act="filters"]').innerHTML=icon("sliders")+((priority!=="all"||filter==="all")?"Filtres •":"Filtres");
 document.querySelectorAll("[data-filter]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.filter===filter));
 const exportBtn=$("#export");
 exportBtn.innerHTML=icon("download")+"Exporter "+count(rows.length); exportBtn.disabled=!rows.length;
 if(selected&&!rows.some(t=>t.id===selected.id))showTicket(null);
 $("#admin-list").innerHTML=rows.length?rows.slice(0,limit).map(t=>`
 <button class="rowbtn" data-id="${esc(t.id)}" data-act="ticket" aria-pressed="${selected?.id===t.id}">
 ${equipment(t)}
 <span class="line"><strong>${esc(titleOf(t))}</strong>
 ${filter==="all"?badge(t.status):t.level==2 && t.status!=="resolved"?urgent():""}</span>
 <span class="excerpt">${esc(t.observation)}</span>
 <small>${esc(t.first)} ${esc(t.last)} · ${when(t.created)}</small>${icon("right")}</button>`).join("")+(rows.length>limit?btn("more","Afficher la suite","plus"):""):
 search||priority!=="all"?empty("Aucun résultat","Modifiez votre recherche ou les filtres.")+btn("clear","Effacer les filtres"):
 empty(filter==="pending"?"Aucune demande à traiter":"Aucune demande","Les nouvelles demandes apparaîtront ici.");
}
function exportTickets(){
 const rows=adminItems();
 if(!rows.length)return;
 const url=URL.createObjectURL(workbook(rows));
 const a=document.createElement("a");
 a.href=url;
 a.download="Signalements_CSP_Issoudun_"+new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris"}).format(new Date())+".xlsx";
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),3000);
 notice(count(rows.length)+(rows.length===1?" exportée.":" exportées."));
}
function syncPane(){
 const single=!!selected&&!wide.matches;
 for(const el of document.querySelectorAll(".top,.inbox"))el.inert=single;
}
wide.addEventListener("change",syncPane);
function showTicket(t){
 const pane=$(".pane");
 selected=t;
 document.body.classList.toggle("reading",!!t);
 syncPane();
 document.querySelectorAll(".rowbtn").forEach(b=>b.setAttribute("aria-pressed",b.dataset.id===t?.id));
 if(!t){
   if(history.state?.detail)history.back();
   pane.innerHTML=`<div class="waiting"><div class="station">${radio()}</div><h3>Sélectionnez une demande</h3><p>Le détail et le mail d’intervention s’afficheront ici.</p></div>`;
   return;
 }
 const mail=savedMailOf(t);
 const action=t.status==="pending"?"Confirmer l’envoi du mail":t.status==="accepted"?"Marquer comme résolue":"";
 pane.innerHTML=`<div class="paper">
   <div class="line"><button class="btn text" data-act="back">${icon("left")}Demandes</button>${iconBtn("options","Actions sur la demande","more")}</div>
   <div class="case-title">${equipment(t)}<h2>${esc(titleOf(t))}</h2>${badge(t.status)}</div>
   <div class="line agent-meta"><p><strong>${esc(t.first)} ${esc(t.last)}</strong> · Matricule ${esc(mask(t.number))}<br>${when(t.created)}</p>${t.level==2?urgent():'<span class="minor">Niveau 1</span>'}</div>
   ${t.resolved?`<p>Résolue le ${stamp(t.resolved)}</p>`:""}
   <div class="observation">${esc(t.observation)}</div>
   <div class="line"><h3>${icon("mail")}Mail d’intervention</h3>${btn("mail","Modifier",null,"text")}</div>
   <div class="line"><strong>Objet</strong>${btn("copy-subject","Copier","copy","copy")}</div><div id="mail-subject">${esc(mail.subject)}</div>
   <div class="line"><strong>Message</strong>${btn("copy","Copier","copy","copy")}</div><div id="mail-body">${esc(mail.text)}</div>
   ${btn("expand","Afficher le message complet",null,"text")}
   </div>${action?`<div class="action">${t.status==="pending"?"<small>À confirmer après l’envoi dans votre messagerie.</small>":""}${btn("advance",action,"check","primary")}</div>`:""}`;
 pane.scrollTop=0;$(".paper").scrollTop=0;
 if(!wide.matches)$('[data-act="back"]').focus({preventScroll:true});
}
function mailEditor(reset=false){
 const mail=reset?mailOf(selected):savedMailOf(selected);
 dialog("Modifier le mail",`<form id="mail" class="stack">${field("subject","Objet","Objet",500,mail.subject)}
 <label class="field"><span>Message</span><textarea rows="12" maxlength="12000" name="body" required>${esc(mail.text)}</textarea></label>
 ${btn("reset-mail","Réinitialiser le texte","refresh","text")}${saveBar()}</form>`);
}
const saveBar=()=>`<div class="buttons">${btn("close","Annuler")}<button class="btn primary">Enregistrer</button></div>`;
function typeLine(type=""){
 return `<div class="type-line"><input aria-label="Type de problème" required maxlength="150" name="types" value="${esc(type)}"><span>${category({type}).label}</span>${iconBtn("remove-type","Retirer ce type","trash")}</div>`;
}
async function settings(){
 const c=await api("admin/settings");
 if(!$(".workspace"))return;
 dialog("Paramètres",`<form class="stack" id="settings">
 ${section("user","Compte référent")}${field("login","Identifiant","Identifiant",80,c.login)}
 ${field("password","Nouveau mot de passe","Laisser vide pour le conserver",512,"","password",false)}
 ${section("tool","Types de panne")}<p>La catégorie s’affiche à côté de chaque type. « Autres » reste disponible.</p>
 <div id="types">${c.types.filter(t=>t!=="Autres").map(typeLine).join("")}</div>${btn("add-type","Ajouter un type","plus")}${saveBar()}</form>`);
 $('#settings [name=password]').autocomplete="new-password";
}
function page(){
 return ["suivi","referent"].includes(location.hash.slice(1))?location.hash.slice(1):"nouvelle";
}
function toolsBar(on){
 $(".referent-tools")?.remove();
 document.body.classList.toggle("admin",on);
 if(on)$(".top-inner").insertAdjacentHTML("beforeend",`<div class="referent-tools"><button class="btn" data-act="export" id="export"></button>${iconBtn("settings","Paramètres","gear")}${iconBtn("logout","Déconnexion","out")}</div>`);
}
async function render(){
 const seq=++revision, current=page();
 close();toolsBar(false);selected=null;
 document.body.classList.remove("reading");syncPane();
 document.querySelectorAll("[data-tab]").forEach(a=>{
  if(a.dataset.tab===current)a.setAttribute("aria-current","page");
  else a.removeAttribute("aria-current");
 });
 view.innerHTML='<p class="loading" role="status">Chargement…</p>';
 try{
   if(!formURL.includes("#acces="))throw Error(missing);
   const config=await api("bootstrap");
   if(seq!==revision)return;
   boot=config;
   if(!boot.admin){tickets=[];filter="pending";search="";priority="all";limit=50;}
   if(current==="nouvelle"){if(receipt)confirmation();else report();}
   else if(current==="suivi"){
     const rows=await api("month?m="+month);if(seq!==revision)return;
     tracking=rows;trackingPage();
   }else if(!boot.admin)login();
   else {
    const rows=await api("admin/list");if(seq!==revision)return;
    tickets=rows;toolsBar(true);adminOverview();
   }
 }catch(err){
   if(seq!==revision)return;
   const code=/QR code/.test(err.message);
   view.innerHTML=`<section class="panel narrow" role="alert">${banner(code?"Accès au portail":"Chargement impossible")}
   <div class="pad stack"><p>${code?missing:esc(err.message)}</p>${btn("refresh","Réessayer","refresh","primary")}</div></section>`;
 }
}
function refreshList(){
 const list=$("#admin-list"),y=list.scrollTop, top=scrollY;
 adminOverview();$("#admin-list").scrollTop=y;window.scrollTo(0,top);
}
function replaceTicket(t,stay=false){
 tickets=tickets.map(old=>old.id===t.id?t:old);
 if(!$(".workspace"))return;
 if(stay){renderAdminList();showTicket(t);}else refreshList();
}
async function saveTicket(status,mail=savedMailOf(selected),stay=false){
 const t=selected;
 const updated=await api("admin/save",{id:t.id,mailSubject:mail.subject,mailBody:mail.text,status,previousStatus:t.status});
 if(selected!==t)return;
 close();replaceTicket(updated,stay);
 notice(stay?"Mail enregistré.":status==="accepted"?"Demande transmise.":status==="resolved"?"Demande résolue.":"Demande remise à traiter.");
}
async function sendRequest(data){
 normalized(data,boot.types);
 const key=requestKey;
 let result;
 if(uncertain){
   try {result=await api("receipt",{key});}catch {throw Error("Réception à vérifier. Reconnectez-vous puis réessayez, la saisie est conservée.");}
 }
 if(!result?.ticket){
  try{result=await api("submit",{...data,key});}
  catch(err){
    uncertain=true;
    try{result=await api("receipt",{key});uncertain=false;}
    catch{throw Error("Envoi incertain. Réessayez après reconnexion pour vérifier la réception.");}
    if(!result.ticket)throw err;
  }
 }
 if(!result?.ok && !result?.ticket)throw Error("Vérifiez votre connexion puis réessayez.");
 uncertain=false;
 try{
  if(data.remember)localStorage.setItem(storage,JSON.stringify({last:data.last,first:data.first,number:data.number}));
  else localStorage.removeItem(storage);
 }catch{}
 receipt=result.ticket || {type:data.type,created:new Date().toISOString(),id:key,status:"pending"};
 requestKey=crypto.randomUUID();
 if(page()==="nouvelle")confirmation();
}
document.addEventListener("submit",async e=>{
 e.preventDefault();
 const f=e.target, button=e.submitter||f.querySelector("button:not([type=button])");
 if(f.dataset.busy)return;
 f.dataset.busy="1";button.disabled=true;f.querySelector(".form-msg")?.remove();
 const fd=new FormData(f),data=Object.fromEntries(fd);
 try{
  if(f.id==="request")await sendRequest(data);
  if(f.id==="login"){await api("login",data);await render();}
  if(f.id==="settings"){
    const types=fd.getAll("types").map(v=>v.trim()).filter(v=>v!=="Autres");
    if(types.length>54||types.includes("")||new Set(types).size!==types.length)throw Error("Saisissez au maximum 54 types distincts, sans ligne vide.");
    const r=await api("admin/settings",{...data,types:[...types,"Autres"]});
    await render();notice(r.relogin?"Paramètres enregistrés. Reconnectez-vous.":"Paramètres enregistrés.");
  }
  if(f.id==="validate"){
    const t=selected;
    const updated=await api("admin/validate",{...data,id:t.id,regenerateMail:!!data.regenerate});
    close();replaceTicket(updated,true);notice("Informations enregistrées.");
  }
  if(f.id==="mail")await saveTicket(selected.status,data,true);
  if(f.id==="status")await saveTicket(data.status);
  if(f.id==="filters"){
    filter=data.filter;priority=data.level;limit=50;close();renderAdminList();$("#admin-list").scrollTop=0;
  }
 }catch(err){errorBox(f,err.message);}
 finally{delete f.dataset.busy;button.disabled=false;}
});
document.addEventListener("invalid",e=>{
 if(e.target.name==="type"){
  const picker=e.target.closest(".problem-picker");
  if(!picker.querySelector(".shown"))showCategory(picker,"",false);
 }
 if(e.target.closest(".person"))e.target.closest(".person").hidden=false;
},true);
document.addEventListener("change",e=>{
 const el=e.target;
 if(el.name==="type"){
  const p=el.form.querySelector(".prec"),on=el.value==="Autres";
  el.closest(".problem-picker").querySelectorAll("[data-category]").forEach(b=>b.setAttribute("aria-pressed",el.value?b.dataset.category===categoryOf(el.value):b.getAttribute("aria-pressed")));
  p.hidden=!on;p.querySelector("input").required=on;
  if(on)p.querySelector("input").focus();
 }
 if(el.name==="remember"&&!el.checked){try{localStorage.removeItem(storage);}catch{}}
 if(el.id==="visible")$("#login [name=password]").type=el.checked?"text":"password";
});
document.addEventListener("input",e=>{
 const el=e.target;
 if(el.name==="types")el.nextElementSibling.textContent=category({type:el.value.trim()}).label;
 if(el.id==="admin-search"){search=el.value;limit=50;renderAdminList();$("#admin-list").scrollTop=0;}
 if(el.id==="lookup"){query=el.value;batch=25;showTracking();}
});
function filters(){
 dialog("Filtres",`<form id="filters" class="stack"><label class="field"><span>Statut</span><select name="filter">
 ${Object.entries({all:"Toutes",...plurals}).map(([id,label])=>`<option value="${id}" ${filter===id?"selected":""}>${label}</option>`).join("")}</select></label>
 <label class="field"><span>Impact</span><select name="level"><option value="all">Tous les niveaux</option><option value="2">Bloquant</option><option value="1">Non bloquant</option></select></label>
 <button class="btn primary">Appliquer</button>${btn("clear","Effacer les filtres")}</form>`);
 $("#filters select[name=level]").value=priority;
}
function options(){
 dialog("Actions sur la demande",`<div class="stack">${selected.status==="pending"?btn("edit","Modifier les informations","tool"):""}
 ${btn("correct","Corriger le statut","refresh")}${btn("delete","Supprimer la demande","trash","danger")}</div>`);
}
async function copyText(b,subject){
 const el=$(subject?"#mail-subject":"#mail-body");
 try{await navigator.clipboard.writeText(el.textContent);}
 catch{
   const temp=document.createElement("textarea");temp.value=el.textContent;
   document.body.append(temp);temp.select();const copied=document.execCommand("copy");temp.remove();
   if(!copied){el.classList.add("expanded");window.getSelection().selectAllChildren(el);notice("Texte sélectionné. Utilisez la commande Copier de votre appareil.");return;}
 }
 b.innerHTML=icon("check")+"Copié";b.classList.add("done");
 setTimeout(()=>{b.innerHTML=icon("copy")+"Copier";b.classList.remove("done");},3500);
}
function backToList(){
 const active=$('.rowbtn[aria-pressed=true]');
 showTicket(null);active?.focus({preventScroll:true});
}
document.addEventListener("click",async e=>{
 if(e.target.closest(".radio-motion")){playRadio(!radioPlaying);return;}
 const target=e.target.closest("[data-tab],.brand");
 if(target && target.hash==="#nouvelle" && receipt && page()==="nouvelle"){receipt=null;report();return;}
 if(target && target.hash==="#referent" && selected){backToList();return;}
 const categoryBtn=e.target.closest("[data-category]");
 if(categoryBtn){showCategory(categoryBtn.closest(".problem-picker"),categoryBtn.dataset.category);return;}
 const tab=e.target.closest("[data-filter]");
 if(tab){filter=tab.dataset.filter;limit=50;renderAdminList();$("#admin-list").scrollTop=0;return;}
 const b=e.target.closest("[data-act]");if(!b||b.disabled)return;
 const a=b.dataset.act;
 try{
  if(a==="close")close();
  if(a==="refresh")await render();
  if(a==="identity"||a==="change"){
    $(".identity").hidden=true;$(".person").hidden=false;
    if(a==="change"){
      for(const field of $(".person").querySelectorAll("input")){if(field.type==="checkbox")field.checked=false;else field.value="";}
      try{localStorage.removeItem(storage);}catch{}
    }
    $(".person input").focus();
  }
  if(a==="new"){receipt=null;report();}
  if(a==="track"){focusId=receipt.id;month=monthKey(receipt.created);location.hash="suivi";}
  if(a==="clear-query"){$("#lookup").value=query="";showTracking();}
  if(a==="batch"){batch+=25;showTracking();}
  if(a==="prev"||a==="next"){
    const d=new Date(month+"-15T12:00Z");
    d.setUTCMonth(d.getUTCMonth()+(a==="prev"?-1:1));
    month=d.toISOString().slice(0,7);focusId="";batch=25;await render();
  }
  if(a==="qr"){
    dialog("QR code du formulaire",`<div class="print-sheet stack"><img src="assets/logo-sdis36.png" alt="SDIS 36"><h2>Assistance CSP Issoudun</h2><p>Scannez pour signaler une panne.</p><canvas class="qr"></canvas></div>${btn("print","Imprimer","print","primary")}`);
    await qr();
  }
  if(a==="print")window.print();
  if(a==="tools")dialog("Outils du référent",`<div class="stack">${adminItems().length?btn("export","Exporter "+count(adminItems().length)+" sur Excel","download"):""}${btn("settings","Paramètres","gear")}${btn("logout","Déconnexion","out")}</div>`);
  if(a==="logout"){b.disabled=true;await api("admin/logout",{});tickets=[];search="";filter="pending";priority="all";await render();}
  if(a==="settings")await settings();
  if(a==="add-type"){$("#types").insertAdjacentHTML("beforeend",typeLine());$("#types .type-line:last-child input").focus();}
  if(a==="remove-type")b.closest(".type-line").remove();
  if(a==="filters")filters();
  if(a==="clear"){close();priority="all";filter="all";search="";$("#admin-search").value="";limit=50;renderAdminList();}
  if(a==="export"){
    b.disabled=true;
    const fresh=await api("admin/list");
    const previous=adminItems().map(t=>t.id).sort().join();
    tickets=fresh;
    close();
    if(previous!==adminItems().map(t=>t.id).sort().join()){
      refreshList();notice("La liste a changé. Vérifiez le nombre de demandes puis relancez l’export.");
    }else exportTickets();
  }
  if(a==="more"){limit+=50;renderAdminList();}
  if(a==="ticket"){
    if(!wide.matches && !history.state?.detail)history.pushState({detail:true},"",location.href);
    showTicket(tickets.find(t=>t.id===b.dataset.id));
  }
  if(a==="back")backToList();
  if(a==="options")options();
  if(a==="mail")mailEditor();
  if(a==="reset-mail"&&confirm("Remplacer le texte personnalisé par le mail type ?"))mailEditor(true);
  if(a==="copy"||a==="copy-subject")await copyText(b,a==="copy-subject");
  if(a==="expand"){
    const expanded=$("#mail-body").classList.toggle("expanded");
    b.textContent=expanded?"Réduire le message":"Afficher le message complet";b.setAttribute("aria-expanded",expanded);
  }
  if(a==="advance"){
    b.disabled=true;
    await saveTicket(selected.status==="pending"?"accepted":"resolved");
  }
  if(a==="edit"){
    const t=selected, current=savedMailOf(t),auto=mailOf(t);
    const custom=current.subject!==auto.subject||current.text!==auto.text;
    dialog("Modifier les informations",`<form id="validate" class="stack">${form(t)}<label class="check"><input type="checkbox" name="regenerate" ${custom?"":"checked"}>Régénérer le mail et remplacer son contenu</label>${saveBar()}</form>`);
  }
  if(a==="correct")dialog("Corriger le statut",`<form class="stack" id="status"><p>Cette correction ne déclenche aucun envoi de mail.</p>
    <label class="field"><span>Statut</span><select name="status">${Object.entries(states).map(([k,v])=>`<option value="${k}" ${selected.status===k?"selected":""}>${v}</option>`).join("")}</select></label>${saveBar()}</form>`);
  if(a==="delete"&&confirm("Supprimer définitivement cette demande ?")){
    b.disabled=true;const id=selected.id;
    await api("admin/delete",{id});tickets=tickets.filter(t=>t.id!==id);close();refreshList();notice("Demande supprimée.");
  }
 }catch(err){
   if(err.message.includes("Connectez-vous")){await render();notice(err.message);}else if(dlg.open)errorBox($("#dialog-body"),err.message);else notice(err.message);
 }finally{b.disabled=false;}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!dlg.open&&selected)backToList();});
window.addEventListener("popstate",()=>{
 if(page()==="referent"&&selected&&!history.state?.detail){close();backToList();}
});
window.addEventListener("hashchange",()=>{
 if(!focusId || page()!=="suivi"){month=monthKey();focusId="";}
 if(page()!=="nouvelle")receipt=null;
 query="";batch=25;
 if(page()==="referent"){filter="pending";priority="all";search="";limit=50;}
 render();window.scrollTo(0,0);
});
document.querySelectorAll("[data-i]").forEach(n=>n.outerHTML=icon(n.dataset.i));
render();

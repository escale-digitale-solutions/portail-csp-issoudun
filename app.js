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
const radioStill = radioPoster();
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

// Inline poster keeps the banner visible before the animation loads.
function radioPoster() {
  return "data:image/webp;base64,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";
}

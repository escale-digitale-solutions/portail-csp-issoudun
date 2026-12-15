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
  receipt, focusId="", tracking=[], query="", batch=25, selected=null, priority="all";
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
const radioLoop = "assets/tph700-swissphone.webp";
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
    ${t?"":`<label class="check"><input type="checkbox" name="remember" ${known?"checked":""}>Mémoriser mon identité et mon suivi sur cet appareil personnel</label>`}</div>`;
}
async function qr() {
  if (!window.QR) return;
  for(const canvas of document.querySelectorAll("canvas.qr")) {
    await QR.toCanvas(canvas,formURL,{width:360,margin:4,errorCorrectionLevel:"M",color:{dark:"#102943",light:"#ffffff"}});
  }
}
function report() {
  view.innerHTML=`<div class="layout"><section class="panel report">${banner("Signaler une panne")}
  <form class="stack" id="request">${draft?'<p class="form-msg">Une demande reste à vérifier. <a href="#suivi"><u>Ouvrir mon suivi</u></a></p>':''}${form()}<button class="btn primary">${icon("send")}Envoyer la demande</button></form></section>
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
  <strong class="name">${agentName(receipt)}</strong><p>Envoyée le ${stamp(receipt.created)} · CSP Issoudun</p><details class="receipt-motif"><summary>Motif ${icon('right')}</summary><p>${esc(receipt.observation)}</p></details></div>
  <p>${explanation[receipt.status]}</p>${btn("track","Suivre cette demande","arrow","primary")}${btn("new","Nouvelle demande","plus")}</section>`;
  window.scrollTo(0,0);
}
// A random browser secret is distinct from the ticket IDs visible to the centre.
const ownerKey='csp.private.v1', draftKey='csp.unsent.v1';
const read=(store,key)=>{try{return JSON.parse(store.getItem(key))}catch{return null}};
let access=read(sessionStorage,ownerKey)||read(localStorage,ownerKey);
let draft=read(sessionStorage,draftKey), centreView=false;
if(draft)requestKey=draft.key;
function clearAccess(){
 access=null;draft=null;receipt=null;requestKey=crypto.randomUUID();tracking=[];
 for(const store of [localStorage,sessionStorage]){try{[ownerKey,storage,draftKey].forEach(k=>store.removeItem(k))}catch{}}
}
function setOwner(data){
 const identity=JSON.stringify([data.first,data.last,data.number].map(fold));
 if(access?.identity!==identity)access={identity,owner:crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')};
 access.saved=!!data.remember;
 try{
  localStorage.removeItem(ownerKey);sessionStorage.removeItem(ownerKey);
  (access.saved?localStorage:sessionStorage).setItem(ownerKey,JSON.stringify(access));
 }catch{access.saved=false;try{sessionStorage.setItem(ownerKey,JSON.stringify(access))}catch{}}
}
function saveDraft(value){
 draft=value;
 try{if(value)sessionStorage.setItem(draftKey,JSON.stringify(value));else sessionStorage.removeItem(draftKey)}catch{}
}
function personalCard(t,failed=false){
 const title=failed?(t.unknown?'Envoi à vérifier':'Non envoyée'):'';
 return `<details class="track personal" ${t.id===focusId?'open id="mine"':''}><summary>
 ${equipment(t)}<span class="agent"><strong class="name">${agentName(t)}</strong><span class="kind">${esc(titleOf(t))}</span></span>
 ${failed?'<span class="badge failed">'+esc(title)+'</span>':badge(t.status)}
 <span class="stamp ${failed?'failed':''}">${icon(failed?'alert':'check')}${failed?'Tentative du ':'Envoyée le '}${stamp(t.created)}</span>
 <span class="motif-toggle">Motif ${icon('right')}</span></summary>
 <p class="motif">${esc(t.observation)}</p></details>
 ${failed?'<div class="retry"><p>'+(t.unknown?'La réception reste à vérifier.':'Le CSP n’a pas reçu cette demande.')+'</p>'+btn('retry-request','Réessayer','refresh')+'</div>':''}`;
}
function trackingPage(){
 const personal=!centreView;
 view.innerHTML=`<section class="panel tracking ${personal?'mine-view':''}">${banner(personal?"Mes demandes":"Suivi du centre")}<div class="pad stack">
 <div class="view-switch">${btn("personal","Mes demandes","user",personal?"light":"outline")}${btn("centre","Centre","list",personal?"outline":"light")}</div>
 ${personal?'<p class="private">'+icon('lock')+(access?.saved?'Suivi mémorisé sur ce navigateur.':'Suivi limité à cet onglet. Fermez-le après usage sur un appareil partagé.')+'</p>':'<p class="minor">Suivi anonyme du centre, y compris les demandes antérieures.</p>'}
 <div class="tracking-tools"><div class="line pager">${iconBtn("prev","Mois précédent","left")}<strong>${dateTitle(month)}</strong>${iconBtn("next","Mois suivant","right")}</div>${iconBtn("refresh","Actualiser","refresh")}</div>
 ${personal&&draft?'<div>'+personalCard({...draft.data,created:draft.at,unknown:draft.unknown,id:draft.key},true)+btn("discard","Écarter cette tentative",null,"text")+'</div>' :''}
 ${!personal||tracking.length>5?searchBox("lookup","Rechercher un matériel","Rechercher un matériel…",query):''}
 <div id="tracking-list"></div>
 ${personal&&tracking.length?'<p class="minor"><strong>À traiter</strong> indique que le CSP a reçu votre demande. Elle passe à <strong>Transmise</strong> quand le référent confirme l’envoi du mail au service concerné.</p>':''}
 ${personal&&(access||draft)?btn('forget-access','Effacer mon accès sur cet appareil','out','text'):''}
 </div></section>`;
 $('[data-act="next"]').disabled=month>=monthKey();
 showTracking(true);
}
function showTracking(jump=false){
 const rows=tracking.filter(t=>fold(category(t).label+' '+titleOf(t)).includes(fold(query)));
 const index=rows.findIndex(t=>t.id===focusId);
 if(jump&&index>=batch)batch=Math.ceil((index+1)/25)*25;
 $('#tracking-list').innerHTML=rows.length?(centreView?'<p>'+count(rows.length)+'</p>':'')+rows.slice(0,batch).map(t=>centreView?
 `<details class="track"><summary>${equipment(t)}<span><strong>${esc(category(t).label)}</strong><small>${when(t.created)}</small></span>${badge(t.status)}${icon('right')}</summary><p>${explanation[t.status]}</p></details>`:personalCard(t)).join('')+(rows.length>batch?btn('batch','Afficher la suite','plus'):''):
 query?empty('Aucun résultat','Essayez un autre matériel.')+btn('clear-query','Effacer la recherche'):centreView?empty('Aucune demande ce mois-ci','Les signalements du centre apparaîtront ici.'):draft?'':empty('Aucune demande personnelle ce mois-ci','Les nouvelles demandes envoyées depuis ce navigateur apparaîtront ici. Pour les anciennes demandes, consultez le suivi du centre.');
 if(jump&&focusId)$('#mine')?.scrollIntoView({block:'center'});
}
const agentName=t=>esc(t.first)+' '+esc(t.last.toLocaleUpperCase('fr-FR'));
const units=[1,2,3,4], unitName=n=>'BIP '+n+' ISO';
let loans=null,registerVersion=0;
const activeUnit=n=>loans?.find(l=>l.unit===n&&!l.returned);
const related=t=>loans?.find(l=>l.ticket===t.id&&!l.returned);
const available=()=>loans?units.filter(n=>!activeUnit(n)):[];
const total=(n,label)=>n+' '+label+(n>1?'s':'');
const loanButton=(action,n,label,caption,style='outline')=>`<button type="button" class="btn ${style}" data-act="${action}" data-unit="${n}" aria-label="${caption} ${unitName(n)}">${label}</button>`;
function registerHTML(){
 if(!loans)return btn('stock','Recharger le registre','refresh','light');
 const free=available().length;
 const logs=loans.filter(l=>l.returned);
 return `<div class="subline"><div class="tally"><strong><i></i>${total(free,'disponible')}</strong><strong><i></i>${4-free} en prêt</strong></div>
 <span class="meter" aria-hidden="true">${units.map(n=>'<span class="'+(n<=free?'':'out')+'"></span>').join('')}</span></div>
 <div class="units">${units.map(n=>{
  const l=activeUnit(n);
  return `<article class="unit ${l?'occupied':'free'}">
    <div class="unit-top"><h3>${equipmentIcon('bip')}${unitName(n)}</h3><span class="badge ${l?'orange':'green'}">${l?'En prêt':'Disponible'}</span></div>
    ${l?`<div class="owner"><strong class="name">${agentName(l)}</strong><span class="time">${icon('calendar')}Depuis le ${stamp(l.lent,false)}</span></div>`:'<div class="owner"><span class="name">En stock au CSP</span></div>'}
    ${l?loanButton('give-back',n,'<span><span class="shorten">Enregistrer le </span><span class="return-label">retour</span></span>','Enregistrer le retour du'):loanButton('lend',n,icon('plus')+'Attribuer','Attribuer le','primary')}
  </article>`;
 }).join('')}</div>
 <details class="history"><summary>${icon('clock')}Historique des retours (${logs.length})${icon('right')}</summary>
 ${logs.map(l=>`<div class="logrow"><div><strong>${agentName(l)}</strong><small>${unitName(l.unit)}</small></div><p>Prêté le ${stamp(l.lent)}<br>Rendu le ${stamp(l.returned)}</p></div>`).join('')||'<p>Aucun retour enregistré.</p>'}</details>`;
}
function loanAction(t){
 const l=related(t);
 if(l)return loanButton('give-back',l.unit,unitName(l.unit)+' · Enregistrer le retour','Enregistrer le retour du');
 if(!loans||!available().length)return btn('stock',loans?'Tous les bips sont en prêt · Voir le registre':'Voir les bips ISO','pager','light');
 return btn('ticket-loan','Attribuer un bip de remplacement','pager','light');
}
function drawRegister(){
 if(!$('.workspace'))return;
 $('#free-count').textContent=loans?total(available().length,'libre'):'Registre';
 if($('#loan-action')&&selected)$('#loan-action').innerHTML=loanAction(selected);
 if($('#registry'))$('#registry').innerHTML=registerHTML();
}
async function reloadLoans(){
 const seq=++registerVersion,rev=revision;
 const next=await api("admin/loans");
 if(seq!==registerVersion||rev!==revision||!$('.workspace'))return false;
 loans=next;drawRegister();renderAdminList();return true;
}
function openRegister(){
 if(wide.matches){
  showTicket(null);$('.pane').scrollTop=0;$('.pane').focus({preventScroll:true});
 }else dialog('Bips de remplacement','<div id="registry">'+registerHTML()+'</div>');
}
function startLoan(n,t){
 const list=available();
 if(!list.length||n&&!list.includes(n)||t&&related(t)){notice('Le registre a changé. Vérifiez les disponibilités.');return}
 const options=n?'':`<fieldset><legend>Bips disponibles</legend><div class="choices">${list.map(num=>'<label><input type="radio" name="unit" value="'+num+'" '+(num===list[0]?'checked':'')+'>'+unitName(num)+'</label>').join('')}</div></fieldset>`;
 dialog(n?'Attribuer le '+unitName(n):'Prêter un bip',`<form id="lend" class="stack" autocomplete="off">
 ${options}${n?'<input type="hidden" name="unit" value="'+n+'">':''}
 ${field('first','Prénom','Prénom',80,t?.first)}${field('last','Nom','Nom',80,t?.last)}
 <div class="time">${icon('calendar')}Prêt daté automatiquement à la validation · ${stamp(new Date(),false)}</div>
 <div class="buttons">${btn('close','Annuler')}<button class="btn primary">Valider le prêt</button></div></form>`);
 if(t){
  $('#lend').dataset.ticket=t.id;
  for(const name of ['first','last'])$('#lend').elements[name].readOnly=true;
 }
}
function confirmReturn(n){
 const l=activeUnit(n);if(!l)return;
 dialog('Retour du '+unitName(n),`<form class="stack" id="return-loan" data-id="${l.id}"><div class="summary"><strong class="name">${agentName(l)}</strong><small>En prêt depuis le ${stamp(l.lent)}</small></div><p>Avez-vous récupéré le ${unitName(n)} ? Il redeviendra disponible et le prêt restera dans l’historique.</p><div class="buttons">${btn('close','Annuler')}<button class="btn primary">Confirmer le retour</button></div></form>`);
}
async function updateRegister(f,data){
 const lend=f.id==='lend',n=Number(data.unit),rev=revision;
 const params=lend?{...data,unit:n,ticket:f.dataset.ticket||null}:{id:f.dataset.id};
 let next;
 try{next=await api(lend?'admin/lend':'admin/return',params)}
 catch(err){
  if(rev===revision)await reloadLoans().catch(()=>{});
  if(!f.isConnected||!dlg.open)notice(err.message);
  throw err;
 }
 if(rev!==revision||!$('.workspace'))return;
 registerVersion++;loans=next;
 if(f.isConnected&&dlg.open){
  close();if(!selected&&!wide.matches)openRegister();
 }
 drawRegister();renderAdminList();
 notice(lend?unitName(n)+' attribué à '+data.first+' '+data.last.toLocaleUpperCase('fr-FR')+'.':'Retour enregistré.');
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
    <button class="stock-btn" data-act="stock">${icon("pager")}<span>Bips ISO<small id="free-count"></small></span></button>
    ${iconBtn("tools","Outils du référent","more")}</div></div>
    <div class="tabs">${Object.keys(states).map(s=>`<button data-filter="${s}" class="${colors[s]}"><span>${icon(symbols[s])}<strong>${tickets.filter(t=>t.status===s).length}</strong></span>${plurals[s]}</button>`).join("")}</div>
    ${searchBox("admin-search","Rechercher une demande","Agent, matériel, description…",search)}
    <div class="line"><strong id="admin-count"></strong><div class="buttons">${iconBtn("refresh","Actualiser","refresh")}${btn("filters","Filtres",null,"text")}</div></div></div>
    <div id="admin-list"></div></section>
    <section class="panel pane" tabindex="-1" aria-label="Bips et détail de la demande"></section></div>${demoNote()}`;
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
 <span class="subhead"><strong class="name">${agentName(t)}</strong>
 ${filter==="all"?badge(t.status):t.level==2 && t.status!=="resolved"?urgent():""}</span>
 <span class="excerpt"><b>${esc(titleOf(t))}</b> · ${esc(t.observation)}</span>
 <small class="when">${when(t.created)}${related(t)?'<b>· '+unitName(related(t).unit)+'</b>':''}</small>${icon("right")}</button>`).join("")+(rows.length>limit?btn("more","Afficher la suite","plus"):""):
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
   pane.innerHTML=`<div class="stock-pane"><div class="inbox-head"><span class="kicker"><i aria-hidden="true"></i>Espace référent</span><h2>Bips de remplacement</h2></div><div id="registry" class="fleet-body"></div></div>`;
   drawRegister();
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
   ${categoryOf(t.type)==="bip"||related(t)?'<div id="loan-action">'+loanAction(t)+'</div>':''}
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
 close();toolsBar(false);selected=null;tracking=[];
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
   if(!boot.admin){loans=null;tickets=[];filter="pending";search="";priority="all";limit=50;}
   if(current==="nouvelle"){if(receipt)confirmation();else report();}
   else if(current==="suivi"){
     const rows=centreView?await api("month?m="+month):access?await api("mine",{owner:access.owner,month}):[];
     if(seq!==revision)return;
     if(!centreView&&draft&&rows.some(t=>t.id===draft.key)){saveDraft(null);requestKey=crypto.randomUUID();}
     if(rows.length<=5&&!centreView)query="";
     tracking=rows;trackingPage();
   }else if(!boot.admin)login();
   else {
    const [rows,stock]=await Promise.all([api("admin/list"),api("admin/loans").catch(()=>null)]);if(seq!==revision)return;
    loans=stock;
    tickets=rows;toolsBar(true);adminOverview();
   }
 }catch(err){
   if(seq!==revision)return;
   if(current==="suivi"&&!centreView&&draft&&boot&&/interrompue|temporairement/.test(err.message)){
    tracking=[]; trackingPage();notice("Suivi indisponible. Réessayez après reconnexion.");return;
   }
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
async function sendRequest(data,retry=false){
 const clean=normalized(data,boot.types);
 const key=retry?draft.key:requestKey;
 if(draft&&!retry&&JSON.stringify(clean)!==JSON.stringify(draft.clean)){
  throw Error("Une autre demande reste à vérifier. Ouvrez Suivi pour la renvoyer ou écarter le brouillon.");
 }
 setOwner(data);
 const pending={key,data,clean,at:new Date().toISOString(),unknown:true};
 let result;
 try{
  if(draft?.key===key)result=await api("receipt",{key});
  if(!result?.ticket){
   try{result=await api("submit",{...data,key,owner:access.owner})}
   catch(err){
    result=await api("receipt",{key});
    if(!result?.ticket){pending.unknown=false;throw err;}
   }
  }
  if(!result?.ticket)throw Error('Réception non confirmée.');
 }catch(err){
  saveDraft(pending);
  throw Error(pending.unknown?"Envoi à vérifier. Réessayez après reconnexion depuis Suivi.":'Demande non envoyée. '+err.message);
 }
 saveDraft(null);
 try{
  if(data.remember)localStorage.setItem(storage,JSON.stringify({last:data.last,first:data.first,number:data.number}));
  else localStorage.removeItem(storage);
 }catch{}
 receipt={...clean,...result.ticket,type:clean.type};
 requestKey=crypto.randomUUID();centreView=false;
 if(page()==="nouvelle")confirmation();
 else if(page()==="suivi"){focusId=receipt.id;month=monthKey(receipt.created);query="";await render();notice("Demande reçue par le CSP.");}
}
document.addEventListener("submit",async e=>{
 e.preventDefault();
 const f=e.target, button=e.submitter||f.querySelector("button:not([type=button])");
 if(f.dataset.busy)return;
 f.dataset.busy="1";button.disabled=true;f.querySelector(".form-msg")?.remove();
 const fd=new FormData(f),data=Object.fromEntries(fd);
 try{
  if(f.id==="request")await sendRequest(data);
  if(f.id==="lend"||f.id==="return-loan")await updateRegister(f,data);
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
 if(el.name==="remember"&&!el.checked){
  try{
   localStorage.removeItem(storage);localStorage.removeItem(ownerKey);
   if(access){access.saved=false;sessionStorage.setItem(ownerKey,JSON.stringify(access))}
  }catch{}
 }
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
  if(a==="personal"||a==="centre"){centreView=a==="centre";focusId="";query="";batch=25;await render();}
  if(a==="forget-access"&&confirm("Effacer le suivi et les brouillons de ce navigateur ? Les demandes reçues resteront accessibles au référent. Vous ne pourrez plus ouvrir leurs détails ici.")){clearAccess();await render();}
  if(a==="discard"&&confirm("Écarter cette tentative de cet appareil ? Une demande déjà reçue par le centre ne sera pas supprimée.")){saveDraft(null);requestKey=crypto.randomUUID();await render();}
  if(a==="retry-request"&&draft){
   b.disabled=true;
   try{await sendRequest(draft.data,true)}catch(err){if(page()==="suivi"&&draft)trackingPage();throw err}
  }
  if(a==="stock"){b.disabled=true;if(await reloadLoans())openRegister();}
  if(a==="lend")startLoan(Number(b.dataset.unit));
  if(a==="ticket-loan"&&selected){const current=selected;b.disabled=true;if(await reloadLoans()&&selected===current)startLoan(null,current);}
  if(a==="give-back")confirmReturn(Number(b.dataset.unit));
  if(a==="identity"||a==="change"){
    if(a==="change"&&(access||draft)&&!confirm("Changer d’agent efface le suivi personnel et les brouillons de ce navigateur. Continuer ?"))return;
    $(".identity").hidden=true;$(".person").hidden=false;
    if(a==="change"){
      clearAccess();$("#request .form-msg")?.remove();
      for(const field of $(".person").querySelectorAll("input")){if(field.type==="checkbox")field.checked=false;else field.value="";}
      try{localStorage.removeItem(storage);}catch{}
    }
    $(".person input").focus();
  }
  if(a==="new"){receipt=null;report();}
  if(a==="track"){centreView=false;focusId=receipt.id;month=monthKey(receipt.created);location.hash="suivi";}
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
 if(page()!=="suivi")centreView=false;
 query="";batch=25;
 if(page()==="referent"){filter="pending";priority="all";search="";limit=50;}
 render();window.scrollTo(0,0);
});
document.querySelectorAll("[data-i]").forEach(n=>n.outerHTML=icon(n.dataset.i));
render();

// Inline poster keeps the banner visible before the animation loads.
function radioPoster() {
  return "data:image/webp;base64,UklGRkaBAABXRUJQVlA4WAoAAAAQAAAAvwEA3wAAQUxQSHI+AAAB/yckSPD/eGtEpO4TECNJkuKoe/aFwn+DdxYO5EBE/yfg72kE7aOZ9kDv+uSiu+BxfSUi4gG8VUriR36tlFISO05JsX7E3ji2LGMHrbWktdbKdoxnk9Xjaglcvfe2/81c5gSBVRDrdV284CQHpSNbr025ufhBtTP3qP1n4569eHd1qav3MxJJkIzRh9cbKRtfSNIpQBIIjrF9x44IQIJE8Ilh2yR7cPqj4xU/fFAPSOxaiYj4xhjjGL5j258ZG7n2r4z9G3XOOX+H35pzbv5ulFJu+JneWO90Hti11llrrZuwT85VEjuAotsGJCT1vug8IzhPQEgiFoEAJBbQeYpUvbVGFgACsW5ukksJfZXUuClJ6MUMSKSm/8iQ0EiSJEnx8+dcVT17OgIRMQH9lZLzP84AlKQPHvtUfFyWZVcjMPOZ+Zf76AL2yxe+zYMf6G3SJB016cRh+Kd5b9z0MADTJ+W/4SsbQ5JWXQi+0oK8y+459doWngJgAJUlWQC8z4kT5+O2Y24ABOhRAKh18baczF57F7mitYu21c1e5phhvt5s4W7IsgDgZlumeS77wfYehKTZhzTZVk2S2/JxbyN32JIsSCIFSNDeryTLwQ/a1OqOq314y88Mi6dsFT921zh9Xni+VLL4sdqW5VdeLeSK2v1VDfM7z23D3TV/Wnkm5AfmpRtL/8Tb+SHkttkWcgVd/Lh6274w4Qe/av/Rtkc+bDGedX9Bmd+8u6beWqo/sPYtz23edO3DaIGi52VVSZP0duyQXNyThIDkqlIltsW9NWc7mUSfONtCI2nT07aZti31QFvbXjLZru3i2rvs2eoVT93NnMuy7JQkR+cW/pokTpjTk23bqiTZttX7mHOBiKiomqqaGjodZmZmhgyc2CkneC7l48YpAfdGmZkZNpubMxsqCa615hg9oG56j9kqEo+ICfAtSZIlSZJtof7/N5fSg4iaR9/e+iEiJsCTJEmybVuShCT71+X8J2ZDsBFYz8A2N9Y691ndjogJ8C1JkiVJkm0he///J6fSg6p7329vETEBlCRJDhtJkf9/dBxQVYAAzszuLSImwI9t267t1rZVautjroWFTYI8+hzzmCe0JzbaPQE4vtZaa2COXosx5gLoTD8iJsC3JEmWJEm2hZT//81LHkRMPWpmrfUcERPA8w/59RD/p4Z+Gub/p2dQ6WWb/7NGqfaSGQb5n0TkWi8YC+D/Hi0e3U1mno3/S+t5d98LswcC/s+RYNL97mQN6iX/c641IEiCyZIxitNAgChJV0gqN4L/JeUEJoKi5Wo6qzRsSi8QFOj/wf4LZXB+Io3WHh9Ojme++OYjw1V9WfqVT23sv0UmP96ySDC1t/YP7wfaO7f+zYNaIQlY8gf1qbP+bWVwOns7rBFkdTT/jhoQ8OaffvqwduFK/LfwhhzwyMXesu1fSgbH022GZo1Mqd2/nxFGoNR3/pUiQljIbxXiKIAX3O+vzvujo/6xMjmfbjPdXiwGWtPeQ2QASDr4b0/NA5r/G/ubw14w9ZapzyX8Ms1ummE+ByCy9SCuMqpvPbQSktcCi4BveCJdIHjKIoy/FQh4YtMrwN3QcbrjvYfdm7A8SRVDz8uPahDaNXIWIfjCUbvfymkHhz1Q+ru5X5U/TvXY13cHejm3DACKb+eD9ddySGzCggjyqAcggMesjsume1NnQ6/AT8ofx2buZnXsEAYdI0yiQk/vNOHBA5cgMSOrBL8iCATwQBy1CMhYDjoaOpv6C/ycsJvBmcGdM995zFmekZD3OadB9c4lBRRmPcZCcMmGRXCjFVLJj92So3JSpo6mzqYeAPySMK0Ydgy77uwWfSHyHokosa6wIPj5RzmE80OOvl3okV1/gTt4QuZWvYyd9e5MnYBfEYb5/Yd8dg2C3K1oPhZAiNLV9HbxMJVQJ0yZESSFTfBU7yDutC4BHOFI5jalXSkEl9WutwgueAxH+AkxzK9BI30gO8idHXIugFIMigHbB4rQEcO2G+RGm4NCCqtSjktrsFjtACcg05nLWMburHaAz/WQz3TIY3Zf9EvOkM8RIKgMy46cvLtBoIL17aAEDxy12LbYdbK6rHZgJdsWLq1Lb1NbDR2AA3ztZF6jrzNnS5CdMyF7yFP3l9uLIL7/1FxZTdNfJWnkuE0KGTuaOqgt8mNLnq9eM88GYeSrBe7ghF5fmS53X2dXztwrO7sgIoXpwhf/u+c1lh+l0A6N5i52ECzAQ3K017bV1KJvayHPrA39DQ3ya6OUodUwP+YT2nzmT3JmByGyQ4fEkKGx9x3Ql4H2kBGtdmYR46BB9s1FLrVNvmfN15bMzLwbe4OGfqEGB+AGffvajt1XZmV3BSFXkJDIM4D0vs/xYjZv99LJRLDEJmDRukMonUk9TfAANVoz+0D2ToRe9KKhGF2Nw0JKq6GVRr4mBF1yZufMbjURmkSCEtEFwXreVy8i8vsXjNbB3A0YDL3EorSjcWNtCMRCamlzMiXQQmajgYY860VLZmaQIdOllt4KaBAfvoKOM1pElhwRFJKIuReFeD/jRRAvH1k4TJqmYWRusJJhkKMylN4DU+aZQWbQ0IMa+Rr0QWajl9ICOy3/xYN89EG0hITkKyhJCK0WpO4+Ea/Rv0cvO6tPsMAUNqt75x2AlazSZqa0I7MThCCzrZPybMgaBPnqggUWw7T4PX2NhOajRVBIiKasSKGQYizBuO+d8GK273mo/GwojY2sUgrEn/QtDQgR7DpD6raZNbJGcloE0dCgoauhpQUJgIWpLEQgG37ArzmT1/N6Xigoj0hRJLK0hoT2XJxBX0bMTnLdiERZsIVGsKxS7jiJV9BD1uQdNEgbDULWkXcyk3dDIjMfs2a2afn0PdIhuyPPbugFhSIlkkKWrTBYeq6EFwffyo0FJOcTLM/IO5Gpo9KCIIQ+ZO8sfZGc0AgaBJlRTrJGaGRmr8Yzs7GnP3LmXTn1THbO7FZERPgHRYp6hMKUDyqk9/4SfAFwr61FI6zFDsTJq6Fg5ZKRDFMAR+cLBCGCzAgyOxQaIqiXkI6GllCjL8/Mu/xhFqsn3eka2R25Q2+kRyGPkjjhiMZkkHJuLvBi4t48jyKkhnwO8rup2LSbAth8TBA6v2RNkBmCoI2CEBTyMdx8bGlo6NEP76aqo+VOubx00SOhQuioVkWiCisBTPdG1wAOT9ISjdD83hGhSSpqRzIXmbZkZg+ZhdGizCAEQY0QCnESGkGo0dDQeNaizsKRF53dNXO2JjtUSJY4EdKR1JEo2eQ2KB0WG+jLqPpuXtWom6l9MRf8JIBfBgpkaWCqEPIxSCcKMutIIgQhZBaCKAgKHekQKsjsoC2o5W+9LoWDkCBnVnYOODgUXSdJJ6GiU2uARHe3clz3bi0ogWJOIzoELT8KOJjYlrptdkKCrCEhQeElIvRQECLXMxIEkaAhsyHzfrOR4UX15GueWdnBvzxD0aFQctRRqHRp0LiqQ7e81hvTe0pEP2emQzQC4iBVQJyVoneEILMTQUJCBS1GJz1CeUZ3hFCQPYW+aGjoJatLaXF9X6HjoA/ZQYdEVFKoo670etX1tNaQVL9ZXOvw+MKgAHmu1ViTXy+LHsRkEIYeZzKEFgQhCIkRCQmFdIKkEBJBqM4gFIREIbOho7O5j/+mObPLDMoOCpE8iL6hvV3pedEauSu2Ab6Amp6cJkEQWMs6CaFljyBfe2HQ0DLkxwg6ERLqEBLRKaFOuCgEJZkRQbghhHqQDA0NmQ0XIRCXAKnyQM6QGTns4EQor/PjUHpXqaLKPWcWTukuBlz3tceUKOlzaEuWZ8R+W541Rlh+a7IXPhCSExIKJRIKiTAUkRHCFUEIWkQhaGhouF+O5r5fG9n/7OBIKFzlUkVI5L0rva0dCzv4dotr31xKkIAmzXIa7XXnxybyNxyahKChkSWIGBQSWyIF0VCnKDoUQokQCqGhEPSbay4euDWDVqK2Z3ZwJDhc3iOpWpJeqVKtZSznk+i3F9A1joathSAQwomRCWWkicn1NQctIpooQihEnQTpQaFQMaSCjBSRZF5EkRAUQSIRZGY2HP1FmtxxNBq1ZAf/UFBUjM3A5BdHVFR9ziffj2LYOl5MHDVPkiQqlmWeCNLOQkPmenY5aGmttiApUiSzUyShEIRCRSElQlSE2iRRKDREkEgEDQ0NLVFaPdkbBZlBUHBInPzqwFizKFOItLNdZyKUvhNfAOG1xxZCAKPJmtwhhr6MXoOcEpYG0xmVSBEinRGJlpBIVCSRiIpQDSMSBSEJCpGgoS9fZZibUn3WkdSJRFfBeSuSuvIv6U+vqztN145liGGNa3/v52uTdCUjIos0IttL9sNozKE6H7mrlBupF6EoNCSRKBQVkYjuSaiGKAmFEAmFSNAQtFwEXKzIRccjn1llzRqEzHCStMg8CzhI01QMjiI8yjVSP+skkGKniXbGpV3IJIOVY4ZQbygQgi7XaTazU4skiSSWRJI1d8qdu7Xz//hMOr77EA58Dw7CUCkDGLDq08QoEUV2DePmkhKImmgSdnkmBst9teT52B2YFAQ+d5fn3qgq85UkqCgK2ZHsDjrooo8wHxkIZOSk+18gDCOMVv5Nc0iCiSyKwejQCILBUILXwfQEATENczTkTm3ynsg8i9OXUfpdXrZJIdxVl41mtERxlGQUoVAqRHYR0kAHIYQgqsbhlwukSp7YzM53waat0aeska4REomMwlAiCJXNCnpRbJ47vkQjzmIpy/fF2k8ZB/ai75vf9T8up3J1SQyLokiyFiWKqCgqVjkLkiD52+zKcV8ISPGZ2a31RNBGEnKPoIQ0EW3q0HkQfeC6sosFAmJyF7nDxMRyZxCDLDox98Gbf/4//0djXqqkbFepIgmSRUUUFRSiceb1tz7+cweEeU+VZzLKblY47B99mx2z6VEd0EnB1IBIQ7nzWiBOGQJnKJFvk68t03yvs8ia55b/4+Jvp3/iqadgI1kko0WKKBSXEoRIQYic9UJfGeQAGbwX4fkA6c6ckdaWsB1EoojQFAoOjvk4diJICnqJa5HTpy7wtGgHLdp1t+wxy3My23GnHl/s/Z//8td//J8tPxg02ZYkShSSoiikJDKes/Mfdo09gIMIkufqnnYjwGXtm82QtdylkwFwO306iESgyrAErwGk0y0Dyp2EYmRonkPYjBMS6bDlZfbJv/wrv/6f/r2vaaGGqexCSSElRUHJXddAA620ehp/7eIivXxtslu11gCOGccDcUbbLF1gEJJkBGWRIMBFdOYMScUSriuUMwtoCCEVudrmdWqokcU4ttZAmhERidZePPidH3zqFQlwhiZUkEpUKiIiO5EgIwRBBoIIKdNkMMbp7IogKfLYZ74LlGlB0JIZkiQlCIkiQZIwiHIhxLECyRN4HbA6hSCGkKaneU8jaGXXso3C8jRWQ5lAlsjq/ItfPXoeRpCf2TbaVpUQUiES6QhpgjS08poh/7Ej7EQd2mzkkV8LH14ta6OFiBINoBlptJSQvJQYpAiJMZhdi6xPB1LejQvT5JmsPEswdzRWVP3Ty69ko5ml/Kz/zvYcBPi0lfTvIokQIiJSIkQ0sjM0Kyho4LHVX9ThwRxr1WKaNYyOFoJE6TIClphyrqq2sjx0q6VHxJEG5Bqsug7E9cqATSCVKpkQMolSLRglIymtHv/Z/r9ZViRo6enx/bIyAjZtG0qpVEkksiOiZu0PyCBoII9BwEOZ1EGWFIEMcs28o+Oep768s4U0igqJlK2dTKZ1pdJsm0l6/K6H+jO6ECXxWmA+y2aFjEmuWO48kyo6tZes9S15/cm/+2u/8t8XlRGWPe7cWPYAJHdNFJJSiiRJIkjmiJAdGqaglZ/TjK7e7ufIfq7LHwaZb43IQloIIiin6mA+mXZaWw8D5t//tY+TH5pQKkZcm6zXTBIJ8ezc2bUoupQrcq8jdg3w9vm//sPfeXaeaCQ1PU7LkPI9ZSdJEIkiNHLWXDSoIf+l1b6AHC8yuztMW60swSZ7fSFr5mgFidX+3n4aHFcFhP3gB3C1bILEbboWZPO+HjDiRhdaCEecLnXVy5TNXIHy+vQrP/e9FysDLCU7mm86oa4VSUWRoBJR5MyUvXKHsRP6IYyD6EXATPZKlq/Nd8iwyI+NlNmpIgzWHt4rAAQCBIhvu1ykQz6C0azD9cmpz16xQUZo8piKq7pe77FJ0a5PCpfSk0ffde+yTxQrTue2cv05RTQOSUWVQoKI7CQjNGnW5zhDKyAD2RWwSwTZzSecodCXzIv6YUYYKme9fv8zDGH4z94ZBNFklq1qSxFHAPqz72wFAGbpgFO0lam1TAiCxAgGU+7yJFuylC/ru/OVG8wQ+/PoPG0xKpmyRCWpElGIRhQOktHKz0GmylnNfG+lA/INWQj6VPgQhPE6Ibd0wlR8+z8Wo5lVVWMVt+oz9m+/sdfTAIPGxGFk0CKSORoMQKS/+QNf2dQ5MWVtbhxjA8IsqlnVRakiBqMWiagIDRFNdsg9IrsRooaYSgCyEYt9YTwGAnkngyCf2RprIaQk6pgUEO+LjcW/WkzbXFWZjvXQq8H/v4TWBKmIhiLcoKY1uZENEgSQ5c+/4xcvzy2ZpVTS3l5xCgZO62FQabQeU9IjkRBFCK0dwzKYyNjjM02oxYkw6CWfmqJsnV9R9oQyGyhKxqATxy/3NzMBtv+Ot7Pc+ygAiL9QAhzkni2IXptdBi36JgUERSI4/Ncf+UEulYyJMZmwCDSiraNHTUM6MwsJJQ7SRCuNFguaPRrvqWXbaqh8tmqlyDPToGPnsYjyHiXDlC3lOG492Iy3p0PvEF72+gnKRh2ouOobqzlZDTFBQQCUNx/cu5O2MiZTVdclIIJ1jU6hgRKjKBJ1pCDUIBrZ0/yYrvmoMyE7Q4vNLJ9aC308w33FUmSw0Z/R7QvfLuGVfHjpLaGYmIKgybKThihKyRB2nucHCpCZbKrwUCTk2vqGpkCwPVTRREFauXNODJLpAVMegwSpXRAQbJI83Xg4BzrQ+ixaEpElQgR1OsZ6f83Wqyk+fiBUIJ2mT+hL7KzgdpchtIZMAIpmuSkkDFYnFQ+QuWZvg4FzrhjLi46RptzJnXOZO7o+p5hayabUgdT9TS77eRRkhuEl2TGKHKAxvMnNf+vBEjnlk2206LZmldyshd07ACMky7liAKLlzEEOMjUcGhE4WcZqEREqO30g4xzCtB5TZGc0FjCj/GU7F2fU6mMKIQohuxBJJkJQuFqKoGGs/h8/IZmZRAHMYCQzgJlMrrL5ULwMl/t9rbGFJgtROwdry/fiLBIvCcrRqCVilvcE0ZHluQnc2l3K0EtS1Ckyys/GQf77nMEwclEg1haU5W4s4v9+9wi5oEi0RmZEIGYm1zW9730fie6zTlZNKTNzRpCJlfW11KCRlQghIRjrucedHQ7O7yF6AFZktZAMPjMUQggx2eWMCEZEcVVFq+tl2Cvf+sYiIROVa+ZZYx6GyRWQvPhL2n1GTUIaMTFGgFkmQmaJVJA+UpMze1mzWCKilGg0lq8WhvKUOhpWpUuWfMLYIXcIIWckO5RjBgWsWZp3K+HVxTeQZDJFEQbJxs4jhqtJuCop78YIEIwQmxaq/qLmxi+E1h0i5p1m1h/mvYjgjKxWq0yzHMw92TnzpxHyHDLuAGpLTqeXxHj16wDJbJWHZWOnNQhgvVgaLPPetSaTiwEISAiCwZkyy8hKEDVBGMkddn3/yOw1diOrTPulztZXRl8/JvmMaKQXN9N8MIxX/PQfD7BQgkbszBkEpR36AWyqas5NVmaCTRJGhMBgLauVDm1vSUSJIRo0BMNazDwmTubK2yWifNVJaScf2eor5O6KIrJD5Flti7oGxNEA829fIqQWHS1Y7gio24chclXZwgK5LdoMQ2AnIQwbR7s5jUE8phIWLfK5Lg2iLzAhImPCNAz7RpbQkA8PIYSQ7+y6zo5Bse1mrjLGrPzHf+IkW8WosbxAoFrcwZQSQ4W5DZ89MpnoniFk2H52NO2QTUiyM63UOENpprFDTF+I9pjoAhfJPe4mOJI6QM7kqgxC9vi9CxEjtG/o9aSqmowLh7nKJD1P2xwJjX1GfL++XWcQIdoEZWPJEpPBPcEIIwo+U9LZAy1RFBJDHXMNttoh77BrKJjfs8f1PTORDuTbQ8iu6yw2MxjiBVrEyGaN0YwWjhqdx3OD8v2eCgRE7VU6V2tGSxUGWQLNgN46TaWytiiC5IzGPe8gwtSYLQbH1x5Hp9dsyxoDHeWglTey08t4zRkJwxDmPcUFomDk8ymy0UaJIS2MRZxlKVJi5NfweDjINLNMbSzRjFkxpNIZyhqZZwR9CIlY0qIrv5oIoYmIuGbE9Wxc6/Zf5raTrTxmFzHITuY9qKLBu8uRVVOQZiuprUSXzGyD76KZAPBH9J5OalhimmA75IREVugiU2rp5GMixUrI/tiFSLSs3uZ9kXeWaEHR+NgWtQQo9PB47ijkjBi7EAxj7pQKle1mXMIhmMg2qiCd1xlVmAQC5daj/3b7XqVkhraOy1wjA1XGGvlOrZxN2yLUSsjIDhazMMP8vOU+5B2ZeUbH5/wogDybM7nzGuNv8wwiRYPwjXNMgNFoRMoo2hvmuVgEc3v0znfdAJIZ8wHOvTWjWW2+rng+3MqBZJFk7HRk5J41z9E0VSfyDCJCtoggSShEW8RjP8wd8pd9mZhnVAKRmsCI4/rjijRb42rM8otDLBag6J5VYKTFTW7O92qjMbW4VGW7y6HVzPmWUESYIGVEY73kOWksWrJGifhQ5fuW529IV8Zn63sKkR0lsx8q9ZLnbTeitnkQRqMNp/lspJjcQaMBQMllAJP2j8on+1Oj0Zo6zpuMS7cbow3ySBJCqsw1a9sYn80IzXPi+DDft5lnW8s7kLb+l/0wRHLnM19ja+5EWTurpqMaHmdICkQ3ISmXovUsjiqAGdMfqx8885AlXJzbfpVyrmj3NSijFTUIqkqVUg6n+5vaQjQNPdaSvTYRRes1rUiZDpB8RQg5c3YhBplETIoqWd0e2Iho755ewgXfkr7JyokI5po0QkyY/Hz9lVOEmIDnvtfQzC7dGpMEUeN8pJxaTpJTHAfWIEaQEJWTtRJ5lbvo2qlDnarNKG/k14iQibEb8pxGJISoG42K85MPC6CVTG062j0yxGQpJEw6/KXN/zxnEAmRl83ErlRWJlaQnDWRUDVV0q2crKkaMIxdpxD5GJGghJwhAaEOw1Qfm/80zOSdb8XllhoTNFmtGFpDeZZVCCHvmiJj9e2ff3UIgAngHUwJXnUtjZXIM5oypVmJUi5HnIXJCCKKIC5E3MQQ5DuPMRwBWXJNdjILObuiqy9yp6gIEWXZY+TEGQO+QZYs5/kykzbHPAdpT5+ncJhJOn6zZbxAWZnMJBIlhRARr5RqZAsYyjOHQsSScWlDyNmRcWbfmrf8YfOcsGqtMTF0y9HpHNBGauMgSyWlK10NoJRcsgBj7/tWiBBAXFs1I46iN4J63C25dq4zP4vysHIPF4KyRyIDQ848pkmVD6iXnTPfHT3e40oKYTRsxledR2iWNItGsijfYxuZKASAEP3Gj/X/10MiKQohbpUoq1GKNRiWpSLie32jbKj3biP3aESKyLOVM7sibIY3s/GeM2fH+N4V+THXHu83qxhbczZAG3vMazLVUSzfN4RAAEx++LPd/1tKAGj2fUNUaoeicrUSNh+fjcaqqR2q2G5V6+RSwggVr0TkzHO4M7872cePIfqKKK1WzjjCfXlQj4poZkh2lmEyCBFWXveSQamr4u7PP/vaoO+p7BqiZalTXJEaG0CARiNJkCiOyh2H2PReAne6KoUQReiQv21lJ9R/8nIfkdciyHslyeQwtn09BR+CbI5kOrTle9y8hsl6WYPR8a0fePfDJK8T0mOPfHOXStGMCTJjqnLKNEuyLnfXneSLotMLhpcqkZIISUgkElGX8tfZyVP5ua8fI63HhRTDYngNI99PZIYZi85zhaZ53izY6Mqt48/WORQHZUdW6+tGSYriMSLAatJMKxAIpD868XW/1zrWx3v/uJeK8l86zvL/7K4u9BaJoEQHEWIo7/J7m+esJtPQ1tBCy7PGRBNcV/WWXFA7nHlmZbvJJm5MDxC5nt9FKR4uxfmtlnB4/HYKUilSUdFROYOYo9UV0v+1cpYdOaMjn5e8lxQ+nB/u+RAxbWFnYX5uTcNL7HyviS8MEAJOrBYZhEjk4vox0ljv40uJL91bL5DsJ75ZtEVKECkpZy3kDrLz2ke6fMNz/ryDPPYAIdLBAm83E7D02jEsPGp6o2GRg1EEITzbimXX5BsUUXL20smY204g/sIJNHDMOMZjjFCCWogoeQ9B4s8ZOtAiIrErEAKh9JS4L+vPq0FeW2jOIg5tyBICMFwd13BbWEE6kshaPmZ1W22GCi/VkrQpDUqJIHd25I/zf+Xol66O7NCK1u8rEQo/wuP7ZkfuhbEWalk9aseWDbUXAgSWNLutG7EWQr7W3e+rdqJVH3i5yZwbCfkOcuZ19Ba5o/+7hGmq/zB/HRUgePG9x6aZlaRkRxLh8iATHCQa1mJi3oeGPCOKpAhaqupZ1mrleNnZiiZfM4tEItl1YIyx/HXIJ+yajYzy3opMdgHyvj98ipi3qq6UpJR8JsJMSAiJnmnFNHkNUnHrxBXVuXM0ptS29dAFXkEDWhr5feyc2dGSn7vm4XtlM/qO7w6CyFEEQOFq8xLQTHQVJYTk7pGQzIxDrt9SIynJ5UrVlRTmfieKP/zOSMBq4pWs0acaZzYzSpQEFXKOfO0ySB85kOdubpHHE5AQsZ7xtDBXzjMVTc4qFVxyTI4ZkpRaO+J69/l8jjafMPvO/E8kKvZk0ad8HRgylT3mOMcwLwYIZQZZvjGg6M+K0Po1EHJ34kvAnDs6CcUR8yxksnJ7eV1hBja7T8b3u9/9joPKb83/3CQIWu6R17FztyKy83l8djgcImEYfxkgQV6ctzU3RDVVVv98jlzX8fYyr2xps/nf3hjYQy9BmJzlufXvNNzcH0RRgIrzLfIRkteINDCzHgqZ17cMT5TJaeeh8h5365yO+G8yymNpLuzl7knWgMfSvBTPPiNUHpsIa3pk1rF4pmJdoOX9GHTkuzGJoX3po9X6+FSBdGG1azTIzBi7t2PM2//+ecj7TMMYpLowLx+VHZsFo0S0VVByJ8lOkGI69H2bKX4pZZnafl5AI8peIlV+vJ4T6piXNxfPtnGIaJBIIqIKOXMmf7h/O/McGVYEuu9bjPrkTRaE+T48PlWOj77ydCPyoQImOcsOcofWPbAbXqnyZM5miRCQkzNwRMS8/MdVZnkPJtJdXuYT5rkQ3/2dmz8oFEMkZ+Tvk50Kvb45O17SpmHc+xIjX0ghX7uekbXecHi29+b6syJCKQj5MR1pneEvNlrJWrqX23HRzzO/xoaUkiE83QBeNyDmTnKX1s578E/jnoV4QPrqgtvlGhqVfr9iSAsi0VQoT5hkdpRQkZCzCJI7Ov5favNbd+qCQIBzs8KYyfyX5dkQQ1BKcE6eEJp8jqSg5C7/P+vejEhblEiSoXt5OiruTUhAIvPI1/ougvV7iuTseM1O5ED+DHFwOnso+wUhdK/ONKr5+SaKB6mBo5hJRGlX9S5C6GhBqo4RsnUwn7Qf+jaTZ4sISdrNh2tqRPo0CiScUhSEQCKA2MkfJc/IDtkh/DDHpvkQZ7LmYy1rC0pMSNibZ//yCcfkJVpAmSlOiAgGi11kPsupgml9TgZ2rQDTfLg7Mpdpjx/bSgECtO8+/WqMqP5iBwrnFMoaIUnGqtAugkN5lh8bIUtg1o9+F1hY/TYltCQUEYXAgJc6raHR+Ne/ngYkKkQSL+tDg3VwJ/1e+eVevkPZGsggo+z43NQNJy06yMweIgoSEsOVHKOdf/kcCyh7kZmsD59SNwg7+eM3jp9DnTv8eSWFyzRk7fiYkDUbIVTqA3As+jdAxaJJiSRz/OxXTNjR9yitqTWhC1Gm4pI/SR1CaHyMpCRS9GUZGhR9VYuvYI5yvYjMLpLj+IXwrD+QRK7hxxZzK/8M8/jTfC8zCFJEgWU1w3hnqyBVEyuZEc2aLzzp9aaQhDU7Rizkz53Rjz3Q0qBI80ykAqVgOhpi9mEjco0wCQ4mPitufKWsOUfLvuB9PgeIIDV6CCEoyAyx3C9ihC9vjgaoPoCKtVFzJ0gMTzzkHVxmppkZhoJLEPCYy6vOjgZFZqQQCUOmUg5yLzMbjfBJApKgtCDExOf1ARBcECK71BZtljJMBdx73nP5NSV7QVlDalqUYzFtlUeATxW0owy5EhCfVm4BEJd9i9Jm7OSTZWgTEi0h8kw4VTTLHQFE2TYtefbjQgO1bk5ICPLEVxRCH2pIbQEIgp3UbvkVmyLkb1uyliR3pGiAyqK/r3e+vxUUQqllQJ7bjW/Uv6UFoHy+2x9GiszQoVTaCvEPjShDw7HMxxcvtiTIDUTwxGd1LAHf+zH0IYqUFvMefsy4LeVrlDqSSTCH+JeABC4fFmgcHG9bUF0KR+JlD09bIAKtSiME0UD+ssh/8WhD+Z49SgoiKbvsaKSq5g7GWn4Q4T3KKmB43m9HgYhjz9dO5EcrK4SWQA741JqWzxHRIkKRgorQotHS5Hg0+A5QHuUEAQnmeb3exIhEQ49Ono22G9250FN2e1sqaxbJ2SJy14EEadWeOJofp0rR1B11E6I8MUTlGqRECSKSTAstBH0JLo+6IUibBsrnhAYpWSmoWC0SrPIGGsv3h6Cr0pTQAE8sxyEgoSjPyNfIlFLKEPK3Tvzdj0v+hZuFgmR/gCCZqyVG+/ajvFuhcASjT4uZSx4ga1lTWvYGgJx28KqNkzVaQsgl5DGGQqIGgQSZqmdjmbcfNopjUVEVQgnkWa2jIColZS/JgUSeWo1Dr4+1yscoX1siVVSSECqqfP7wXBwHGBWpRd6GWJ52DhQ5ZhCCiMgzsvaI4Fj7oO3MEJFZFPKeKKX33z/vMdofAY2jRDZBkO3T4igPKwiJICJr8r18bZu+4E+skrbI2hKCoJWUdZeXy+fQWH5+iujWRYYSjD6vGAFJqUUptQQpaERwlpC1BR84XobZM0dmSBRk526uSs/P+hKjfXsB7YSkbU15+LTwJlSzXiISEZU9JKJEyH/pfBX6EpmNUKR8J/IZpe62T8FxhE/fb8I+7gQwhuf9UiSQiozMPGtBfhz/be1mVX3edxEhxEREfiyqq+6sh0aB86EqSr0MJPLMVxDtkkJRWiKoRIhoRAih4WvTfJVC3EVkFhQJ8tho7Yr68zOM9hcNVgZiJKbRZxU3BaiTOsUV6ZIicSREfi/frXzsLW3WaEEoQkxfJXdIqa7vFuP5TsXI2CxioHlaeOViJNE1o4Ek5XMkQvaGy5eGEEGIPBcV+ZznuqzGS9Xs8AgcyTxLckd0YrOThu4yQbXMVCQKoi2JQv6HDlnzYysMRMQabHnPO1Xeu3HCsRw2AVBUY4UAiu8uRNCU32cUyWsktIRCP7j4hDuyWQiRIEI+lzH3ZsZIpcv5h7/dMEpiOnEFyunGAMNFu+olooirSGQHRaWUNYisQR+m3na0tjD2QFp5LGeTmWfmGTFDxXEA6UBAi3JPQKQFO/sWLlPMHo4iCSF3S/40cCCXCziw4RCikO9xhsie5p0M9aiIvHzekKMQDpw6pW51BQjosLuOoOg9eU4+g0gEKQqhvFN9Zfk4zihnviv4Mu+5a+mAzd4bxEiPTbiRNW0IadjZ8d2qwOoKbRErdO3yzp7v8r6LzRpCyLmiKyJNe8REsmUIWc3um0ZymAWl7tBgmk6jXYVjCkQW5TvltdJCUdZeoVH61lTkmcbzONPY464LtYi2FSJzPmrBN/anoRR0KqYBx9hhATTzLpnkDvkuaxHyDPlbn1ov8uwqsstndNlmzGiCzbZBRRe3iReJds8BVMOxjJ2N0g4bhV493it3pUSrCLnzq6Nnzwf5NeeKSL4jRNc7GIPCu/1xQGkewID1ZmuyI3bXy2pQzFkiIiFDziyFPLb65VELFyH0Com8zxg85D3IHU2yJgrb/lBv4IaginIe2UNld90OaBmScwjynRhGkLv1GPSUv2o5HGRPBqFD+Ww9N13PuZcxFpIq4knitkkelDT3HNthRgVJvkZ+zXd2eS353dnVLj2Od2ZeK7uQ3bX8XME1E7RNxxjrXgaCqCYTxingrsqyXEpD7tAqQaKkBVEQGi4Wj8rZLkJvfz9N395RBgg9f+9n8yMHUw8+VmFiR4cdHS8vm0dYmSHIORjyh9mRkrcAvrLbCC7y7Eorvc0d7LVCnkLRo8MDXyBmN3xJtdTJwpSVXYU5DJCaGDsZDdlBRITQOrO3fGp+z50zj9ERDGFzT5OJ8uDimCeFGxiIRJV8bdpZ5qNgkx13Ms7Qle/cIR2f+dLG83CRv5yHn0cCFk2eksewP5qAarVcMxIxdhYcoGaXg2GcESTku+q/i6DRCPKXRYgeQuTn1RCA++KIoyCOE6bSVg5iaqDssFEtklJFDMnZMZDHpOWrhYXP7DciFEJ2HuvQVyvFZFoQCt800BiAw3YjWo9qAWNoid31otWGTJs8l50zyXk0ajwvOGusIXLmzPTFHH8bNWPA3IceIz1oVPC6Y0CMdtCukpdKEeXz2EkE+cOcc6wu+tA8CAXljwetdLTmSsWwiQgotuMg2oNOtNhxykSC57JoR3GpVK9UyDkQc0VID3JofHHQgPSb/GVE1JKbQUbxdhwQbxqQNpVbwPszMLSjlhVL1QlrGPnL5C9bgk54k6NGQ54Vq5fyGnMNDOhC6QJD9G5bRoKbglplMQPi/dH/uTTuJP2AtrpxICD6bLXyGFq1rOTt7FHJj0Hy563dyo8qkwUoOT74jBoDcfQSiKhKQ4iel3//b/y9b/W7aOWmYhFJCNuDmZdf+/jZt8h71uS9j5DWXOM51RptusDY+3qMkf7ihxK/Ug8Nr//5R//2G7/m7vmt3/z927YPMEI/hBHR0EfzsJOh1e3OZHswg1m/rqCkSqeCSl5nI+LeF8FxvL02KnR1dfYinB8+/gNPN3/6h/+IqnvXMInc5ffxcwQXcXHD3+1a9Ffcob9V5AzxHRn8n2EDIXJ6uoZGEN5+Ycdim0RacHLs58PH1+muLTsR8mOnUpNUKuglCPLVFZUqbc85J++DfFdRBqD3y+cYZfMLhKipMmMn6KwntLbWXUQhTKPxH1ZUVHn3AxKGmTyPv50LlVIpFSnVtgJK9FyfjwN+7pYEqKSkVgjPKK9VFMMMszGRIvqlQYOcFUJCIMmSXJYlDRCSPV9mRehbn4O1ExXkNVDCuT0tHEP4lSOTXMgsHUBnng6x7ZZKnsPU2KUKqYzP8S5Sy24uOZyvMVR6JXdIj+oR5JzriYClOx+gEcCnW64PcCrqwHY9o1eoCVJTs5mSKGTtVFSqjkgrn9umEuRMWyf9e8tAUio97y5AwrlZO8b54893AlwSsask3bw8oU8wQTcbGYpBSv8+KtJ4TKUKAiHPeAw6WqF5xhRaeYYQHLKiWvWmVCAQjGljd/7pKFbTXiQxiMmeCESuoV4TcOe83AGT7YbwEq4UJYmRyR13FInCBIV68I46v2avBREEQeiRH+NyKDp+AeShpPbbR+AIwNE5IWrUAIYUFBTDs/uGnXvbSsTNe2S0VEpFhiYXLnpQGAvGYyBX6IHQCprLHaKv9BMircOpWtGRvIGJQMdhu+wwxnj/sQRYR6KJGBDB6L9Y/hB3ERFvyy4xaORy46qy9MHt6KLOdS6SLGyK+njMr+p8F0FkKCEoBMEtpcJFT0SHDiIJlQA76s8voBHAdJCJAghgJAIRUYZ/k30cfh1fJICvRMfEIRYDDnW5dLlqCRUUiRqxaWaXHWp+bnGXHVGWkZbEEhxcHBUdKkmquOioE3lodNtzjHFom5AJOABiFBKQ3PW/z56/JL8qX/ETRihqAhD4sg4KEM+mo4wml26qvNvlEpFImRlkJ8r/7C4EEaO1RUIQOXLwmYoTR7qH0omGDjRJgzGhjAOqE0skVxxDiCMKIRSqv2MeoL7Ed3itb5Vq2bs97z33tfNuwDBETA4PT47x8l+sAUSbUaKkpNySZEiVIoN/zLyIJJ+5wAIlkkh5r4JQKDlU9JHCpaJO4nRVDjLpZOkkB3tt6TmCYf+HLGeTdbetZ7e9KlxRbt/bf7YBr3yj2m6tZbvNttazu7ayW62GFPJQyAP56O7daXop+dA9ECbfVIIE3epyC2m6UuSmoFCMKDlbCQTIb8rsSFJK1soiCXUl6VriarlK6fW4+vQprIRZwgxycjRLPUb5uEQpoQaGgZVkgpEwAqdni8XqYjOwtfWED0URsVt3VYEYSDLJZDKZJENAhBChCIXkJeobd6cvA15Grvl6RhAq9+reSKx1VVKK3IxthIQUMswvWiHfGYTG6pAKJ401KCOSggygkQRNMJAwM8uWkiUmS6nKVdO20+lkmq2/6EYgbsp+GA0n63vfab4snbEe//oX/xNXd/c7bsexZh2u694/d7eGJCHmNdjtn3vv/ad7t8L+It8u8AXEA043fSnF3T3CnRIASECQEAhdCY5BIAgtw1XK9yK/R/5h+xh70pWtizhS3gma4UoABO1qMiqRoJlZznXTTqfT6WQ2a6pc5RTDYrlcY8JXDvjmnoUQaeVEQmzWGDmm551KGAxN0emuOgMxuc/dfa7P3QWZtRbb885PHoowVd/Xr9fdph/6EuERkBQIABLgIIGgqBEJpCFqUOJGUdkeQybf429CznQrlo/kfohqZSCkJBBlAJOllHMyQrJUNdP5fDabTmojY+hL33X9EKGc68l8evDKiR80d8JIQ61qig55NjawMs9wrVSdnM4dt9o5d1JvlUvCJFnnugmWhNQydF0pfXEffAiE3ROlKKXbblfrzbZziQDlQISAkAyQEYzEGJl2nImSkBBm2KAX8RdFVM7scY/j86hbuqa2cEgTUrRkKSczy81kMtufN9mGCO82237bD4MLKTeTdjKdtFXyzeVZn181fPLw+4uRIMjUKrqYHCJorIVAhPxUdAIBLUnep1RXbaP6v0h5mGORIBReSt/3Xdd3Q4TIXKWqqjKRomyW6+16EAhQRSGXEEQETMQNISUZaZLcZTKzXeyka9k5x0CIqY/SJVWyhiEOI5ZSAuB5Mj88PDxotxdPHj1+crroI0QyN5PZfLo3qbL5UIau33TB+uBId4kffQaSMKBhJkqfxKBGzPJjgCqdSjl5HKJhKA3UiuXz5zGJrXufgOxqbpIZwof1Zr3cbNfFFaBVewc3b54c7dXcXJwvNoMSEF9qmlSNQjRMuoT+Ic8RUyQIZBT2Q6hQEoPlkkt5MWs+kE7WosnT5Oj4eJ60Wl5cXg6pnt/YnzFVk73Dg/nUWDbbzaobBgXMmjYnLA7zXcDwthNGgbObH1MLTUDIvGbkejqnxymC8dEzw2ZTLVUkoigKEYgIuSQwWdVUhzXlq+Visdx6xGp5uRlU37h1/43XDpvNxdPzjUwq3RsNAmqiZnVFqFQXmrHr792VksY9V2PplLocJ1iQzBxLz8f3D/zRB8/PzjeD0/Znk8YCk+OTwz0Mq8VyuekdIJMlS8kgqqyXN71J3m3PEyESom/2kyDAAHpfzIN0OZ1KvJteXudx9a4CyFUuHlddEXKXK2CpaWezOvvi/Nn5QJbtdr04W3S+d+c7v/fNW+X5F+dD3ufeuzqqkyqf1E212ctazXtmw3NCy13RIGEtdyp3UkXGkhyT84fvOHz2ta9+tKwDCWa5YjZN7pyYL09PF5sikUaaWcpW5ZzIUOgJubWI6IcSAEHh6rBmtJDbKA/nl8spvSoSw0+ZJr0oggEBx0fuEQ4B4YrwUMhSs3fjYBL9oyduvZeIrl+eXlzWhz/4Yz8wefzx/+e8n1ubTQoJqm7uJStfr7EEASK4EUJeKxQ+eyCMBrEJBoHZEn9w/vSDR6tAYjYky5YqpjcOPvq/D8/WHqA4hMmVFKbEXf85zV6N/ulWt9vW5G5a9jGVUiWnUvoolZL8zZh70bbydS0NjRtuK6qhgNL08PZNf/fTfrWN8HB4WZ4/XbU/8uvf/fiz0vdeRCOWemm4lswYtscMZmb50SI/llI4cm+QDZk5i2kjIpHtxx/+3adOWspVIolAriZvPftPz/ZOIgDAAEQjMogRUBbe8lVAdeuuke8JLQYpqVql/KP8Uw4lSX8hWGtazHto3mNNCGB0j3AgbPbaD3z0YL2GmRFyua/Pvlh+zx9PP19ugyxo2UIbxFCGRtg1f/0a9LHmDnFSsjfkncWQaWureUq4zb/z4z0sV7mqYAmWzPLcv3F7niOkAICCxogmEgUBg+dXBN2bhb2aZGatXZQkKXWUQ5Lk2E/JrtaYsKVp5pn3WCBEwj3kHsi8+/P/4XRlTCSZaFT4cBrfN98OHs6uWxFxR2mIMSbmh8YwIz/mx/MaTsMjNmxa+cSnJsYOkrxofuTtgUy5qjPNqqpqknf4TitDt+lLkaBRg0AK0VBQY+BV6o4194KELBhCEUWSJJGICPNjaMG0JvMck4bsbOcZxEgiwkMS0t4P1v93vQYVCQaz3E6neQBObqR+293bwnbEGKgudPk+PTIsGHqbXmIlVGYygy1M6C/k6zCYYv21P/med75YI6WcXB6lDEPxfOskbYdlX8IDMAYDdBRoEISo/IrUbaxp6KOJ0FpWl4SkWZJLdsgdI+pkWkaGxpoM81zuGxEdYxSSwHr/9s3Fw+22pwsSQKZctYZyuURV5WqtCUmAECFck17DjIRpBg09oK/3JBUH8pyN+rjPBm2ObUlynH/lh96008dnmwJ4KaUM/eDDavLW6/PlxXJdXJAoClEQhJKgZPXLSulWibE22qIj3w8UQWTnfLlzh1i+rsmCtZnQogWNhGEhWWpn+3tcfHGKfiigGbKlqp22LJdfLCLXTVPbSmaYkIQATMo0xjAfiFEYjD/tI7Z2oq7Ks5K7jcQsTDa53BnvTe7cv5m784vTZT8oipfiZXGGo/2p+Xaz7c6zAILFxjRiIChE3mVLhNqSlMowxrL5HvvlDNmLkMlz03wQodxrV598ItbQkoUSuUvWcWsnbcN+eX7ROdxDKZtV1WyvtovHDx8NTdvUTZ1SMgMrGZJICIRCGxpS5D2EHuxo8mPbbnWrc07lnHM65xyLodEWHKgIj0iNVZPDk+P948m2P19s132Rg90lczubtrXdPO+f7/e9txhEaiwERjGYLoSO7BFcgjH3von9FGR5X69N45wVRMTyfdEnn2i1fFAyUfe5HS8fjoPTt+vVuveAPIBct+1sYvb02XsfPS+T/Um2VFlF8sAZmBAJSUBDqk6QcvK18qPLPJLbpZJ5BluCFMLDRuNsZ+XUOR32f/3rf31pD+7fPbk5AbeX3WbdByVaylXTtHVlJrm7RzgJmJmZCjAhDNcAMVwN78pDeX+ayPy4gyD2+Nv6VYIYRIwIGhUDemFIodBVgilbytlIlaHrum4oLhBIVdNM5rXx9NnTTx9tNn/78z//9NF9Pn32qfmsbitqm5B9tnrpq+bHMwRBDinvg5Y7NKGDMtJirWWnHQ9txnO7Wi6Jyc3Do5vHk9RwvS1DN5QICTnXua6rnJMBiFAozq21MiEA4f08kAABkG/Nc1im+R5MLNZvXoyBRiNG3jd8pYiggAISRNrVlAgoyjAMfTf0XgCmlOu6zu1EyN2yX108i7CDdtpc3N2Vu8kJadk4E7VabVr4VklsSwaipNTO5G6c1QoYdCIteZ+ptLpbAaIM3WblGur96V4zmyel2rte0feDKwJmlq+mlLkSpdXWPrSqyFUEEswjLyJDZA3W1ZKYn5sYQcijxyEQhkwmyWQymSQQgCQBswQPKfquG/q+H0oITClXTZ2tqjGEuuV2u1xtur53b5psAHHXXV1FyuvOVi7bZ0G7KUtbe9yuRBAcTAt5RosrCQmlEXQ0Z8FhSki1qogIAVC49+u+qet2Mpu17WyvtlRlhEeEokgCQWAmMxMQom2lbc/dr1eLgqLWY/LXaN2LMYIWCMAQwoTMmpXjmGOtteZY1zzkKoUifBgGL/1QPAQaU1VlAxOj62NYrbeb7WbTD6WUcHcfipOkGa27SOI8Q9at1vfum5cQoY028UKMB8g5hlaDqIlKwCCcaQRBAhENKaBweYREVLmqqqau67aZTKbTdtJO26ZKCde0tdWWiqIEsMBkTKsCAXe727p9zZaeqmuYr2Ebu3UpJEwmM2utWQEMw8qI3QqG+MArQkCgEXAJMXTd0Hebzbbrtt3Qe3H3cI/i7h4erggjjTRkLpHWpIXssBsthSJK+NSqJIrjHXmPyEJZTUcoyLRypxEiDQIBISEUkoebpZRyVeWqqeu6aSZt20zatm2auq6rnI+11mSGr7dtd6/n3m0FQgJyTXJd3WcTIq/vWGtYYfvObVsrioBFATKzZq21JslkZqB1l9yHvuv7oeu2267r+64MQ3FX8Yhw9/DwuKpASJCEqwSoWlYzCXkGpQUteQZjGSFAfhu0h6xWU01UBALUII2IFRAEQaIgCApKJGg0M0uWrEq5rqq6rpumaZu2bepZxzrWrLXWzCSEhMkMIYFkMgG0u1UFw4xvHSeliDGrhUZjolwJAREBMlkD2L13q7b7vO5z7/O8l2EYhjKUoZTBhyge7h4RLvcIhUIKSdBVCIIECDCCogVNIgvZ+XFZuyWCWu5BplwZMrKQKTQBvJBGC0sLEzEChCgIgAQRAEgSBjMkmqWUc8q5qqpcVW1VmAxjEgghIUNmMrMyK/N4zVprzZrPXSXMmDUrd6Q4Kj3t2d2993nuvfe5z+3e++zeu7vb1orWWltFeLiHu4fHVSlCQgiSgIAAQRAAQQAgiIQAoSANsbw2TV7brdai5jnfG/fmDsNIm0XaOLNzBtlBdonreX26Pvf53HUfp09ogUAopy5dXV3nXJeUc7mSfyvk8ZWWm9ut3LpurrrNW0q34rqqrnLd29V+JSWSeRkIgUsppYDUujOklMgaQlapXZ5Mq/iLO2zmvUVeI0kp1amcZhIW8hoqKUrKSUmyLGUHkDpEEimSXCWlGJIZESEUJAl5NvSaARhcWiOAkYDAFNI/hi6fmkK9bObXj+cWRAgSedwNLjANLa95j7znNTvj4WSe2fMO8sx+smbmOd7Z42h7z1b5pcXe4HurK7v+0zzW5JkfI3Jzj//ZOY/v+RfnfPjL/LmzKxv/4zte56tf/lO78so9/5f2L/jelmLqJf9vG1ZQOCCuQgAAsO8AnQEqwAHgAD49HItEIiGhKSjz25EgB4lkbeLSeD4XlobK2gAOQYYJgDNL2v43/0f4wdrXKftb9N+W35gfM/yD3P+2fwv6d/u37d/dTdd8//yfKz54/2X9z/xn/O/xf//+uP+x/5H5SfNr+7f6f/qe4R/Tv7l/pf77+2X9w+NP9zPeD+3P5R/Av+j/2X/c/4D3mv97/5P+f7nv7J/pf+1+3fyBf1D+ueuP/0P/p7pH9z/5v//9xf+bf2z/pe03/0/+1/u/3o+mP+1f73/0/7T9//oj/pX93/5354/IB6AH/X9QDrm+uF4b+g/5h7kex5nb7b9Uruz/gf4n02/5vjT86P9L1FPbX+u4MXgP+P6BHsT9Y/1v95/eX/HfET+T/0/Sj7Tf9v3AP1c/0P5n/J3/b8YD73/3fYH/nP90/2X+b/ID5Wv+n/R/mD71P0r/V/+f/V/Al/M/7d/wvul+cv2WejN+z//sPHHA8M4DrwYZNFB+YjYU3H1BJbNkhr4NPrMC5HeBM8WageJJBBGyOlcUMuAQeqJFihlPKMglFWK+kCfekEQj8i+Pu9576pw5B0CUmiS6YO0awDwI/KvMymaYJnF2kf8s77oWjmVFxJbEjvlRwK8yOyU+XR6WiopTytUQotIyHWhEcE7SBJZ03QcZ94vGoTT2/YEK4OK4gilMbCVoq5SFtrrkJd/t0RnqnxkKIWjE57T29U3QgvO3OTcnIq8Lk+7/OeWh2SZqmZDlq5fhnurz3icJr4l7gbcRKxP8K5u3Uyt7Gn5ZhlXfIkhq4Cn2VfszfWpjLjwCHIsT1gKJKoDM7iSmNYWxDzdI8fUuZ6VOnCiD/O7eeCz3KOleMf+PYWkk2GWXNIpKaPcKQnh242Uch1WWKhxVrFN3SLdGbkulOKKicoYyZeA3l6a/xOqEd7WlSdRUo74moUUCiisKJGT9dFabX5dkS5Ksau47fphHM1Mgc6itWMnhXFmL3RRMksgVAepRexP6VHIiWf5bB5y3dfl2U5Sa/VRKy3NqSXDvxIwtVnKDzGhnPG7Cn74tU9l1DzLqk+ywlHosx8+k4cJ4aDL5ngyID7d3SseFpS+ljOHVyYutwf62Vq9aYgdbjB9Xm2jK++zcq7tCXbDqfW2xoFrx2Ql33+bgIpRnMD7UC3noZD1oZDT62L7dlVc7Ey9DZpG0fTggQxsSDR6W5ECdrHlEb1SWGjnHlALX7l4eZwZ74P9/y0ezt7MRednQnpto8ix0HVN0CpDccp3WSO+xKrJQ3XDW6RY9LDK4tT7Up9cKRhNTgeOWkPRQVpvDYqDu62tl/vCtygfm7zliSXuod4Oo4V8M6uTr2PcV1G+L3SWLKUu+wuna+s23+mUYEIOv5tlEUCqSVQpB8b3t2eKxFuQKEhsaDFMFtMG8o0RUTiW8nMWh6V/oU68v5S/utT8SR8wvlJGKg3eFVK3ZauFINFOdwQ2w0HxyVJR48zTTBBvRS5pPf5/C4dktsheeeG5pom/6ViOsFjc2O2Z5NmncF0SscYRM/TMaonlFdCDI6POBx3vjC2dN/itscGMdHl6MsGgzJGjYfC4qgoJltHPbhgoTX2156QTp2ZEPhsyAIX6VpBevBIdCZzLehRT7VP73KYmCy26tx6796NH+caCG5z0zWZLs0LK4rNy3aytDJLnsXyDeljcoto4bW9meE8ZakxT7BVqP2PllXKwFQC57+UXcLc6hoImBO/F23plIzChmClrtnMP2Vcgn/t/6syJPcvKzFJ9ZpOPRhX68IyghgMDRH6oOi/WHYSu5I3FRDIH604Q8Q8sJMhMnaX4OnWgmMUxPfd0cJUClWfCAm6bgkQlqccQS2h/2QYm8JgYBHYRSCC3PYViHlgKbMxThIui8JKPZ6XTy4q3KZK7SfztijCiJOYLDj5nRAoR3jSdchTVtcftug1+qB0ZVD7oOHcsCGaqatYfzHpjfSaw2NuLAu4UnEqwvosbCxS4ED9dO+Z6/JRp1T/9BdBz+bzn2VzX1FtcFfIwNRPKsEnLzpJEiqU+mnVqCLTR/IjXHSXN6dhSktMViLi/Tdwq14+mqW/lyuCJJnAHcvbFCZPyHITySbeNahDBZn6edIqJCvNbfzF01FYCY5gByH37SUUEEbcdytfMszka619iz0jQdf7MPXiRn75TxZ5O11+owDrSDeXFNFwrgK0KkHPaI8dXx7DUB4D2XRRDgmGtWO3Z49rfAcBaRKTFU0/Bz41BcPBuQ3dxf/9zByNpjSVi3qnpghOLBS/FDZn4PdeHa+TsIK1Ztx7+U90+wTGCyd/TRpceKE+2m64CicMINT2D9l8xfJ7EoPUyyQA+DV4GLILlWdQT/NYxaJrORJJbT84PQaVpfL2Tt0wMY+RbCXS3IUhSNlI7EsgPjMqvpcRA+SW/wZED99UO8lnTgkjugS0Y2GH9pf7u50XUx4mXtrutA0ZPYMbnXcs39MAobREXDohYLjCfLi8efBUUj3koCIWsEX6Ga46c7cAv5zKAWg9c2DgKLiRj3RHfowaDzcLbe1Aox/3ZMf/x5VuPB8Y6qp11P9blgAP7sQcA9N/7//4Ilhsg5HwpX481KCcbVfx4nJKNwjqbHFIvaB8zwF44j6YoLW8r9IIIho62ZOojdkulC0K/9ZY761wObSHASfHME8ciJFCT1UY38nXmkmNNk8ZdXi3LOXPA5qctLDw1dom4npG+TKAJ1EjuNwOZFT7oFUrPs0HOmbSNUdsbn25RyOLv/GsJeE0G4QJssIaruI3OcM+Yiiphu3NDSqspxBChwMJNovCHX85Jq0NzttwM/iT3NprlgpT8etnLlgH8GuVx98Pg+m4n8S1Jv/4+HSh3Hl6Zx7eeDtAWAp3RtuHDosI5RB3sP2VAn+Nk9ltGV14XWfp7whQqKJ/dhUCp0qLiD4Y1CMv/Lv8OiMlJUj6W3sKK9OmBw3q8utUVKMcuFyDb9ilNjedXY0xmGNgLcegdd4LzG9zYSbwLCWm8XhqW2y4+EUipjYV8KdlPwI82M16y80tbNxuotaEIlk5n95zijpMGPKqLv+w6jfSS2/nwTVSy268UG3bdRfkpALSlUZYFzwqEEPLJTDAPk1q5L8iKqDxsA+pv6P7nR3Q+KdAmn6fpB85fYdpC8e0G43thCVPEqw19OxvWaXxShQNDX7pAi9T0CRIVRemyZrt31so+yKz3+CD56johA8vXRY3/nqPbe+fOkSeyC4hR0rNa9SHyMBS+UTlyYt6sS/E9WJPrGJbTn/+DsCFC/rKNMx+vPnINioVgyYx07kp7RryANCsko6BYueoMv857p4HMH4KrU1a//gKiPeIAeSlbTFcCOHO6Z3J3DYdquui7eF1+pzTbxM/jJJhpysJf1b6jThPwmwwCRDwOEaLnS42UA2WbyPI5N3AW0ArKJy9VmPIv88mD664IjizxQju/OrYfcj/a3qOG0XJnqBun3qCvkjOZYHtlRsYXVvYlwdPMc3QXBoL4Cm0y0K6TVBs1fQAPZDXdoTo/XNHAKpX41bJvkJqVB4KkrprDrpIUzdvr5qTGdy5ssq0X37jKsLN1iYykLJJ+y/Gijs2jevFoPr/DBI72JI5TahAe+wMxc0PhdGfEkqV+AJzrol9nxZXlgUJ+8KilSCOuCaGca8Nx0TIFvm2ypg1WZ0NGKsIllNDbJBoIavFLFBB7+tF0oqktbrcKdIcjD6cPKi7NwE5vzoeMwanpA6tDgPJJkOCAzhYkGRzXnm54UB8Kuakd8ss04oee/neyiIDbpqW8nzi9WFJexMRWjV1xgB3f03qUUpV0nX1S+SPDd1w4jX2STYw+Iz0ne2gzCJGN2HGAeFTu3turVSFg9tQyf86U4bzoUCCABFY4V1u0kvGlGceHb1Uf/ZT5E2IEc8OWRpCEsp0zCw9/piNrteSogUMnMPSFRsuetnT7uw1g1MxOOztAbDquv62qro2JVVWiXfdw/0lBHiP6wsxx2jPWALzthDHKo2mrT1ohS043y/m+DwyCNAuscaR9dJBfv9DvhM5ONWzrXNSdGQa3gnfBw9JS8h55NL0X1y/pvkjRuVK7/n9RQ/1rZvfW040PuJFKIDThlqGOcvnY551EYySEAttnImzkmJc5YtxpBNu2XCm6WD2INQz/g8TfU43z+HNVNt7j2RQvbhKBtA5n/lkhIFC8QpXQQX2byiV5fm8HN8jhtDIxx1nfFS53HyKiZZ2Odw5BpzwtiFzGowDSH7khmN/nOKYAMO2gJnynwQu+PvMo916PErW2vHCrKrWz8EbiwNBzDYqm8djounKgCenypLvTOAFlMNMw+/uiW3PtN05e0sNQM2Cjkv2bg5DxHiCf2BKXLfrYrQMNIA/9gzezgx3SkmVxhS6RCYSo3RJ2+6cmbx4BIeoUZTmf/wspjD6geL4d9fyg5xQwIjLu5mYbck6DR4txeh/YtAu0u2PbWkXT1/uoMm012OHhRjQf2L247bYZduPLW/X3yMUA18+XqKPx4R7JEkneMkjw733rqg16bcISiGlphQ2w867wk/2UYA5kTORtZ88xMtBvgmiglE28gPFkmc4iTQTgV+RGbdT9I3q90QzVckDFZ0gXdfZ0DD9rp/1ZtvU64m0NxkY1u8Z/X+9mRfuLT/7tB67m1LzXcEjnSOmc/8odKqBiUJEzdhPcbGwTVOwNZKLlLG1zb+Ic4pjDDJ9Od7YZL9uAmvEsk6bZoCljrXxaKIVbwTl9gicSJo3aB2cHQc3tSGzUUSAeLfpMZGMwSkbPfWm8xw00xlLM+RwwW2e68hDCMv8EPKNhD6xFpDFofu2aK6WciFZAitkdnO++adXBAZEnVXxH6MJvxnfIQTateLeCXMOF4Ur7Uj5wNvp0xm/3l8s0J/Nufd4PvkmeV6vu9qaBWJaT8ylVGve/IcxL+05zHWo2pV8klB0GOZXuHrVeM+9usz85s+7mk+NcxBFjbFprJuAB/fBnJHPKg2219rhM97Bx4HFG0ehMYYK5EuM5m5pFpqEmBcqvaZN4C3uukV5QktyZX4KTueNW6GoZ29PNtHgWeK5bOK1r2i1/hlgVR8kWpXklaeJfzLHKLK4OUQolk61CnAbbHgPIO4o7ylgkqvzSIVQ37WW4wbSM1tg+Y8qBdNNGMreOj6YjF3DtwXTPCbBx4UfqLlofBXBHKAXnua70UVTishvnPawDk9MXF9ZwmZNAKmrCsiMS5RWg3I/V4vROcMqGHAJ6GL3LbBc0aSPzAZUtOLfVo1OyWSPHbmrzMc2WfLIiIkX2Gt/zimGzzDS/wlqOGhdmlyon6tM39e7w1XcPRK8d9VOK3r0IFHudT/bXgBDamyI8LDUIW+FNFEheHt1mqd0/Hk6WwLKRDKQ02iNY+ke7+/GZ0FKIHuVZB6SGbaAc2FPZXsjouPgWQ0tmYLJopapwYul65IMQmQCdPtpTqplPVYXLlwi2Y5vUeGk6wBwUGw3EvO5zd8dQXm2iflY3KS7ZjuUDveQJAzZqpGKfkOJYLHpn8dTxw+MvuEV1ZG45jf4Tsm8ywYLwNzK2BuTUPmB8BgXF3QsvaaMqnd4aOI6t6FxOu9Q3shFo+YiaAfy6nk2dJDeD/2IpMYZuu4TZg5mHcS/blulSKUVASik3IoMx7PX71iLgKVOThr8PaGOT2q/ULsPwMs+5sNRBZlIRk3GAebv+5f7y//5zKw/TFF4z6yXKuhrUI+LmXDrzET/cHjnB/MM+HvI42AhSSNkhmZi6Rpp74mMNj9q8UCrlYFqbs0fxuscU9Mu/sgdLjHRhmncE6W5hATB+vZmWKfb28X57YL0Y4vbGYDjdIuMvUgA2UFA3SsTMU2nVnMdFzO3bpKCdgPB5q5jZq7PTdz9eJ42EquLjhoooNrsVm4CTFOhDiPoO2cy5OCliFHS/JRffsqKL2g27qtzk45CG8DyluaEjfy64n2J5rN+iuNhBKGjRLG2kFwSRUNX3HH7sVaxDUlGJ+JifRyI4vo2WzPOZJ6KlQgqfVrz3/1f0mcf/wful75ifo8ayveFJIQUGFdJapkoFXr07ISOmxdh3UHhwdfw3zyDXMb2YDW6uLbEGejFNfkFih6AIcoRUNp0FR1X1gulwf/8zkN7BGycM1igIB64nkK+qM9xOWojowjN85KEbz3NOZ4axXxqWtEgG1m03CFR36jzdBf6nH/xGKCiJmHC5wGp7gRgIA/FK1v8w9G/NdaSQMBOZpw/NACi724mmIr76NRhPtDP0pf18NmRwEvsorg6FEP/cROszE5Fp7aKYPfVrMnHPpusDqpAHBIualc0AekMMuAgOgPaE15hQWbrQLmaNitxG5lBty/GxAroL/V2VPPI1qFr4s8qOLKv/K2DTj7kG1FhlA1D2Z/ak/vORIxwpRitp+1jcULv3SdZxf2LME0U2HVFkz3lAd0I5SNBCmeC1pDKFlPgc1mgNfVDVSU9Ru1D0L65jGzIu07CUf0wSq6k2inqW5qbCMQ5Xh7OEO+xemSqUSUFqfUcTKWy3cpizGs8k97Z/9vvFFIYmO1D3SuORFk8gO9qZjUvzyfq5CNSZlAWFIoDVU2HDRetnQqF6PtujTQks+hhkSwlIQloQKkpCE+uA5wa+CqEYRYohqfMXBya5+6LtKsPS5QycQtErr0pTJtdBs/9O7WM4YpQtNBVVePEAEpnZvEBi/hU+osvK0ymD9EfetSJOLO72OIaWf/p7ZLVah6LcJpmNbwBu2IRG/Lmn/YYcg8AhJ3eQMN2Yh1Uh0nrxlQCR3ptSJEZBtwehhvRitQ/3tCeDfe5l8mwgR2WpdAlm7Bs3QsR6kn3zNPw85Bm4R/hY5aARoiaHYfLCOh2aaAXGeTAHhwblk8osQ1HpzFIg/taNYqEBjhkTix4yOrEmT8p3zxUs0gZaYEC+nKEtz7vGb7tkvAsQ1nHeQWGuQzWXc/PxElbKAkFfnl6bfnNcMu9cAruWdRWPeorRmGREQMkv4zPxKu1Rwr0HdoWBETUb5j016nX0KLHfZ7159U5KQCwnw6YGcDkQ96kewLvdOak8Bg6p2LFWhreufeauz4AkoiHZC6G14QZxaJqQj5DaR9c99L4yPP3IRug19E87BRV6RIxlX8bm9y8Bo6Ri8ruVkX+EjKlWL6PAD+mIAMEUVxVUQMKT+AYkFhooyG+QJPZQyNhK1iTpXOEwk+hsuCcxvP2R+5dj0aKBxZoM+a218XpWxAye8ss6dYN96dIqU/MkApW88GGiWCoBRYkUoZ/cd02zgd2w+4+zCYpDvsIKt6HgnUxYScsXGDtmDVh5iWMV7YxGqQAFFAh9ydMgsM9T8zg4W4yux8893srbYLrQR4zw8lmFXpcLOGuEq4Gd/8hVlq3U0sh0bWX8GKxJVHXSLRIvD7w3OIJ2WX6DPz0EFIuxLP0mYARWcIUD//E5E5QYEdPLgCLouwo/nHVCR76wRxqICP/cZ7KIDnwONFkes4MltDiPYVBA7H9BltkqvjJzCDbxo1P8kNfObGWnxkwgFggrNFO9/S4c2IGhGyPtzn2npajl4RfLyKs0smiIiNGhGognwCjYyB9q+esX0OVaTroYgkyDvrP0y69MqyHo8lOGd5vMVlqKVM9KnORvZfgYAWYGw5CyNNyS1NXLvpyvZtJSq3YrzV157XConsA4b7g2KXXLhLiJ829simjnQ0513f/2SQeIiebSXU0FN/iwTvmJ10fXmoaAFNl+lAjymarJsBOGA2CjW1Z++SFM8p2zJYItH8sETH9EV75XJ+RMGUZ9MgkB2JOHr59wS2y6EDBAP5lPtwnPC6AbcCOkIMqknQIEUZe5nNZFtgLq695RJE3bFMqzpZBFDp0pgqY0/spXwkEHKXrB5Ov1iSLb4q8ImgbkGoRNQjJnVa0NPyEyFf7TOO4Tg/TFo4rrGOWto75i6DWgEhbow0og6OIfU39WMHPW0cqtyi3cIYiz/CbEe//e7gT0AP3qDefojIdkJ6ckHb40GtOYzenL+PB06TXpZND//7helpG/OPPV8quv16QmDsHARaxkMkKYU7bFzPoGiaVsmPo1zjHxiYKsX3CyXJm1/RD5FqQFHBq7JNr+OAo+7sJfodfDWu5oxhjZkPYWvjSIz/1jOQKkiqsFSe2ZtkF6Am+bwUvFSV0wOAtd4RYRWrNChhyHIEWsn37LEUgt717AwvhBbKPySg9h1QI8viondNbtqkS9Qd8cIA+35FK2Qfr3tk99KZpD8UiBrfc/N6oYaUi3lXuLyqCMp3sHCp0D4sryN1PcsbaXGzXWW1KOrjlG5aSLcfV8bRscSQ0i7MWk5Ohn+9eBOqoEa/bIA0sWcsyOoRHUSA9h+lcjDlql7G/B7ebdzp16F/CVRSL+8/lQ5vbkV1T4pknWO2mHkw+gumU/7ib+BhQBJq0iTINEpXN2rfq+5octIP+A7clinvgwEGRuiPlgRom3h8o7qKF/sBEtn4aQpYrKW4OFuYNSovp6AsmGxluK7hFwKeEYEIh/eFUgqwzebYtHjkRc6pzVV8Df+gWlUziOWKLsM0DVwP97uTNE+el1kNwHGZ81qMBroP98IFjO6qLz5FQZvpSJYwWgVpj7R4egY16vuBH6+2qKFaYa87O8qNe0ZqbPmuz6/CorHwdFU4lKfxkolVBPXkZE8Fnvrlg0JU+JSZX3VvrbwV63gOsEhae2fpS/g1v2TJv7o6lo5+D+eL5bgzDFlwuxpiaQz0NOoztLcPKAh7OOCIT8KJslrwmMUD1+X1iXJiCdsTt6fVrPMMRcQgu5bi7ZjoI52JVH7ucdGGZ+/WYgF4lDAJ0SRg8wDuHakxdbUQD3/BjsWxb3dAe208UgUyhQOoDSngUZ2Ghuf/Lxa09xPWZ4MxO2hDzB+7zxU99/zCKiHh1O6q7dmweYKdj6pLAttRxfEeanTrLRCipq15Wo28yuLYGi167qDXCw3BRtKxDZvCCOKxH+KEFImrmQ1Moc7u7dzwScA97FCBL+kVC8eTXptCLZkqUWdhEvRa1fUWjVUqnBG9wl2IFvhvNbbwaeIdKiYUPDFk1aGfR8vCaDT94TOeYIGVvDO8WZK76ws809uNjgsvwe10HJWsuWE3MwYAAoFC182VcO7oBT1ZC9BQEgbNCjXeu9Epg9/Sx6Qvd7zgKmQlJqD9rP30vPH9cfuktfUOSm1/dtpDTWM+/qW9H7NPIuNfqXkbEwvnLf/QyiXqXuKOVpD/ERm2eqGUyGT6BFq4JP4KTSTQS2LtTGjEVkAncMzhCmmnF7SGwBS0LEbAsh6Qf9+ExY25/blCVKwQ07VkumxupUePsJGofMllpUsd6BMreu9+8IkZNXzBT1A9tW7PCpG7MkEADP8eEz/i1PUz4HRvPlY/CW1Gus6hQh75XBnncNpcX8KuXEEv3gCbH3cxiAkKB9JYp6a6G6HFvzbs8ki15npvD1nxLJ967a7wkk8mynaDhbAuHqb+I/7MuHJ42POIiLDQcyZH2LmOQ4lSu9YaaRp18/q12swfC/7k35tGX3+pEPI3G6h9S1r4fMrmDb6N1vyU2VW24suN8weaPpQ/Ne9swTwWx3wbs4Sc3Mcsu31k0NgSPDczAQzBy1NXIl46kvj0T+iO1cJr5FiAycI5pG8Z4WmSNiliwcqQFhrGe81V7FO/YiuM729lGa7/Tm1+sIjvctxo1nyfdz1K9xGhiy1ta2WRZW6v5kr7ZcojXbY8g8JE9T/ntaAt13o0gw1RFqb7F9AP9Muay83GhjZ4KhI1fNHhyzPFRQKE74fPvdxkET5ZgE7xE2tHVTLUcqBeByC0wp+X7Y1P7a8x1SZTzGoHHWxfAVd92LlMUSdHjaKGB3GlO13eRD5WhDbhkoxEULy7u9bOqco8sblATynbgtA8CM1P+d88Ipf1a7RlXDmiHB+zvAY1T1e9tKAyxZ9qceUvVfUpvYIin4Y3+X7vCoJzQbvsKUx3JBIpl4A0zqr8RYh6JaRTTio6fmi3n8b7EdCAAlQ9gQEuKleqYUpnrEs+yj8vkZAXucmyiv2vkcHdDbueGLrEJWP2A3lSmSGae3AYXvLhIS4G6qBfiW94QtV3ZCFefw4IkLAan+q1hgUMgJz8/O/mWH58hEaosyurIg7QAqRp7fPM9M429EV84FT8g/IiqGICniTb2fOunhlU3h7kZ6Tzm2OP7yTULRRrQix3ROxU8SqXAgc4f9/WKRE+xLz1enL1r1VPczDlvOaeNQaRMh2cbJKEPSsWcKaj7610RSM1XiTbVmNwxgr8oa2V+MQiiLsBuGE3tVs6cH4xaFASm/zkTMKWQbtcueczsZT3zJh/sMnCm4CMvoNGIjzoWnzWD0Zv/wS1rgXx0idJvxgIm5J0PXLm/SJTET3XM0pvzimzTnM9H6y/DbC9zgEmJb6gtY31bGpJrTYm3ZZ9EyAAGcAOq14VNpWaBxz9UIqZ7gazDqAvfad0wUXVBO8TDb0WjNDL+cornaHlC1bJM4NMeA3fX04Vcf0wUIJR68R9yvtX1eTf/A9V7Q7FsSTD8pkHW4eu0d2xU4V7nWP8rysf1PefcaY5Se3UFXJB+4tdn7cbthCytInnRix/W9qykHJsnU9kOzQtvM+k9btTUjA/9+7zkz4KjGFNhr3gQwJ5M9l//0DhLS4H5MVpblqFCHmM4iYADOc1A3fJB2ouxH/rIaLxMTdd6CmE3Ynkq42mBFTAGMXjScca5Cn3EXJJzIPfoln9tod9RMVQUFvWk6P6/uPjZfR3bTcnjWlHcwuv6uU/SLCSC9dUxv5ZvjSrn7hyaobpasHjBqocPCM6+FortSFaTtjWjJmWUgQsx0qtYWE8dj/XUnCBj3/pwT/7/yfJiVvT4VsBIrP1WEJOmnCeS4CsvplyflYfsMlt6gFDejGYQJWDpYrO8VobIvpxcEamgj7sRqB2H2wplHP1Ipn9tcfqeo7gbEyj5X6c8n2yN/SjBMN6XzKkJrn4/yn4YIOEjqXSDVyuRi966kJlTW2+dvmzEnMWEo7x2Bw9hwHPZAojer8tjs4zxptLno8McgAtrEQWOo6QuLWbGoWU2K+DOctfvtEpoMw0h0zxutqIrvenFao7wUTkpzUJBGnVw/6u/LdPGtn257cZhBqRSegkGtJKUk0OMwXIfsyOk84MPoMCQM9YgsAux6xtlxuMeM/fijcsTp1wNpi00WbeNgBWA57879ukx3x35lDDKQm7wihhEYO9WQjPnsDnV4DFPjlOTR294QmRY/kRmv4FNgEEaawEpclCXn8iPH/InNYF40dRrwGN8Kdqg1TZ0vCkTEGL16XBqnA1MFj17lLGDwsNJ7FtPBhTJ2qkwTffhGthIqsjU5rXduzjEdVDn23z+K7ZLiQV59LbQkSE+DlgLqynGdTnbFeNfSjY3aOP5pEu6nPGyKXDY2N6TLevxMYopok8VWuj+ewMV2YvsX+m6DAWzd96fo1ktW1raUO9/n3GZ19/BniOd5dby+gomnf8BvrP8m0gYsOHcV8TRQ2DEzVD9Kt8y5voR4MoOJ48kpnj8+mKgtcEQAecnRGCludrd0C8ysDUCo7vufVZHXbN1fKheg7cr0MBBTDxGyEJDrgtO8P/At4uRkOGLwoUsu/vFV9TetMczqArxffFbU79/wi+YsqEYjpjMoWEPtjR1kHGMm//1lpRGBwspzAljoEc1b78hzHFvvY/xIwZfhmM6VmUIRrhH7fOEav2wwQWxWzkZkcM53baDoWl6BbsWklM//8Pmnx/viXJJrCUNAAHOk8LoLoD8v62RiKLi0SQu2GAKebTNQFaSq0x9t38m4UF87Sk818cvydf4zKdx27nGF3D+sQRyN+3DVkXIvdZte62j0wmZUBmOY/7OU9zIsS0Agphy7XXT8Ap/ko0yCbP1fYvI2N/f7yDyIcXquHDD3sSZ5wv9fvv+gVlAXOT9ohF4s3PmPYEXLuSO2oTmN4Gwg3+x9PU9zLA/7fC7n5odVKJH3O8wXBIl8m3k7KGr30k0nZmkPsonA3Q1aWMoJ9CiD37OgUGQKkA/JX33FqmGAlN/8Tc5ZwHc41uGC0CMfrfD6Au2T0r85tXM1gwoSecTbyR15Z60hNQqYFc/E3n1rSR7fBXID1R6zjA0GffQV6P+PaQ5bc2KNHUvK6OJQpsvF5aj8/0KGyxlSdLaA205NKK7dbcVXCZ4I6QkTXGEbJ1il/zUr6tpPomsL00Fg5MB8kWmqsweXa0cYn1ZqpmIpuz/f1UPidtdb5w1eK1hl8HlByj3Bi4kAKrOUYkjMYEwc1TMs1rYcXtS3PETeaCoIDRzb0f8zXDDrDFbHsAlVxkGKCLmYDnxk7Zs8UlqAkkEHTSAJifuo8RUDfTBFpvQT+wfFL2OOP7eph22vbthIC0lFxyz3kFj06pALyEdZQdqLs4Kq8n2Umn622XRCjFE/38rduTNzhJp0gE9dSVsqD26DBW5bVU0FXcc3XmmHF29co8RwUwHCOsHI8Uta/4UDKkbKtMaZpjWu1hWAYHbm7TvhIzZL9kjqddzMsnG36tYP/8/Q6Ep9fO2lShoFNbjqFQRXd8pAeTiRX1AWeJrUXErC9YSPIGWsxX0bLWJzIt0B2GqxEfRGoXkUIomqtgyqkX1rUxMYyC/bAbf5VK0tBGZTyMXLLGsdoAJdaRMKcHvE0ywVYFYoiLPbN6+pvBJaMm3aeq3lKU0nAPwAFekqbqlmscyek5JFQkZ9JO2GYUx9RmpwFnxsxEVkH0zb5zCdQS0gY1rzU6eGxpgWffIYflunA4JVZh1bv1SrYkxKHrcxMoXdyrLDebgD7nCOK/uMczjUuT6MrqrbCkCwy3DdRLYwN7qmwoFpLGj7SJuAVPQVPk3pkpSNtXVGSkOifVQCw8PXeNAZg59r0OE0+jHMEJ5s635uYn0/mxrPxe+ULUloxXAmjom33IkqfceS6syVWCd/1NTPHmdsFyGiUlLYMUv2pD4GIC1C/NTGnlsY9OE8xhqwrYws/4YMnMtgq1YMRFGb5WMA43xG8/5PpZ36LXy+4xK7j3zh3m42Th9Kg+a4fBrRdMTKuL/13/ywxJs9LA50uC7yDi8wnIsC393vE272YEVfXqX+YqRweBb/8IC9KgLjug0ePQgD3fuIaPY7ujhxPEtX7Fi2dIKMiZ0kfA+xhS94PYff5Vdtr3jfzi/r0uyOQPIhPkXs+Am78yLbQP5g9h/ndYq3HsmX4jYjuhlciTxthQlPXDkx4TvbzqOGtXXhJa8oO+ep9XzakL3DPsD/r3Z2KgusXHXxO37UpnV9A361I6hU2t7LKs/qTRtVthiQPc+CRa7HoEBBKdHZ03Qt5iBnZsCpVoYAPknetpXVuwjbGy4TxWzL0G3kIqlDCI5DQBCXeWrwkXmHx+Tc7aGsk6mkRYGpSR0I7ix5zd1ZqmQzpahyZwE4u1DiG6iiXyyAUNEGV6MvffkcFSSuAI6SYTSwcQwIa0bQh93a7dd5i4O1qd1k1XXe4ezKKtcp9g4P/Dqi67KyMawpYdGQ02j3uIoRE5+Z4y5j4ZQ3i0kC/itHrllHJwqKmdz9WKju/KKgvCZpT87EtLE+CCtsBdMy3FPePXmpuIhk+R+LPcX6hAT0sjsZBT6udpScnVcNAwlMFFhz5v1KkMK79XaykvoZZekbwEOpH08qbj/F2Rq4HdcdzM92o8D4RGBzqh2cx3QQ/wPwh52ClO3sLvCbilqkSjlacEQfUwc+Ly5QFYo5+usDXP2ObGkC0Plzpa5yYqZSsQEIYVcEDgAD1Pk8RdDlkzlzoNrRQP+sVHb82fzNLfYUFan86eBzcwMYkqBOm+L1UNm2ShW4QS5FUnM3bIdQ9Uvi2rv7ODDlIxNnOQFY6C3P+jpyJjfWBis2MiOM/yvkq4dfmbHGJnyoQYjNf2OHjq6IgCCIHkUwu034bm2IIo+nk2DBQ86rUosRPKSmn6jjqotNU4xqxqFygLLFfPUy3mTeqRjEfEwmAmiR77TqMIOQP14FrQaun8OEUBZCM4OSBW3C/ra27BWFAMjmGiFiEy3u4kK2DQPYQ4oghKMQ3mYet4dAAC6+OQaYUbjSuX6XWHLBRDK6+J7jErgpbMZjrdFzmXrMcBh7hSCCNzNm+zm/Cp82xzwxEklijHl3v2LCuclamBJu8+Fi1o4AoUQLS35DE4QFkjmqLl+CYwRkZi+FKbAs6p93/0v7lfWEaV0klCYjEXwnDCnI3Ps2A0tIrLDE0iyC2Fn8RDAbKXjmQAlJ5rlbcvCPKJ0dkSOuvrT90KjorLPzf2eViWlwnZ0V3HxBJaOP+ZA35QeO37m1iah33409/myYvI5J1qnpc9tRwhjJUssQ32qUv98uqW6MlsVPQ17eIJ/qboUMrS/GM/Wm/RcWJNYmK6pheSCpExDpUF2FKVpJVKUHjzdV8HPZTllktrHCOzLf4HjQubrm3UkxTsZfIvnSlxEgw4n9F/vJqT1PFIf6cOljmeuv0UhjVsMLtvPHn0GunZJDglaGk0tstQXEtmsi3FgpV9u0BVYOVNgkNfBXlBTMMChdRDAoj1aoUa7oN+plO16Y4KMLpThxcAO4HLv0BHqF0E0g6IeI8qJu2c9KgJNMatGqPQJbeetz5C9xlV7wsbdJCKyWUHp48azPtQy+g/RPcpLGg83PwwK4fYyvDd3KdS4kABTh7hv3ozhLqxoXqpZrGE6Ov8UcWaZsD/7fG/Rt4AChLrGHRZaUV2Uh1RJtjzQuoE/z6R21Is/UWS+S/s4e40NgxLeAEkHscJZ/99pX4Iu5jCmwsqN+E0t+XPEQ3ZD79Ty/ZlV4fmdcqylS9Sv8BjFzA05fGUpHSGV8ounQ7G8ouHwMBZdrggClOvLkQrqm+v9yHZeZ9kuAUAtY7/dLSf6xOz2mCSKP/DwqaxHfIc3x389N195pZOKz5Z9ns2zY15A1MMrNFHxhuarv+lV95ncPTCNwmsmqF2zBcqrkHzYqn0E1wGyIf5NsVwhNM4S+NnYJQp/fOowMRP10slX+dQUneE//4XnRcfjePvkJSZdWzAidCz82Na71GvP94LAWpFKeqFr5Ek4rOkOjhdt7goLqcVjcyeSjzKNq2vWuYt30qctIKjY5DJUIP8rZiHoQFPRN4XBOGMCB9GH4lfyfY6kx6TX4zBfrA8tkKBQEPxbbuNZLKXN3pfynmMIMl4xX/qt2TDM9ZWp4BgwjweE2yhO6EpO1i9k/NZS3bKVKmtnyt4STsQl1WWEGVCFvwCL3mbhwiumLEpqrgpIR43JGCT5ga7D7HMA8wLk1hbyU4apuFfXXEh7Qjfy27fnzRv2oh08BHn0IAGni4t0XhGrtBvg38I4wzinfETd9zkGq44CsRTPfVylV3e1eXGwIoQHD/XmCa3kB1WshnruiXHjDMQ7hg/+IBJj6NteISErNBp43/PL5/ca7LIDHHtyRxWZUPQvAZ0Zm5HAGXGFhHq/IEjMXQZa79KWmdoCZ64S1gSAnq8H94qnImlK1DJ2g5SBJSQuAY/DO6cgAkJ5fsT2GfhIMENaT0ksOJowgwoHEl+VOq7FfidOQZ9NYmG9ACPJevnmPlop0UqoQ6/wGFNKuaf6QFTnN/Ovmd3qmxXZ6Ynv+KY5ejmlJFRFB0FoagxPY2OuL0k5BqLzi0aaSD+Ri3DNQ/MtdngZbD87jZioeXivvTozqR3/Wzhr2hCbj42vAn7ATWC2nGniZWeGXOnxC9KwLPD5CeyTvZ1gvx8gmI0GYfPieHqHtRXl3so0uhUohXEFRXye9199LIBUErTK3p/QR/Ij+bddj+nMGKR91h/d+2I1Rqsj5XLwpElf+c1HNShqs+N5moexMYzwRQPYZN17ekSVd8PRiAfTngsqRFTW/0sOkc6r+IUxzuGZ/R35/y79didshqsj6CPcdSVcBHL4aFI8lnbjr98QYk6d+RETflOf68/A4eOShGFdBX6kRE51jAmHpOi2GJq58hev4/25MNwqBIMx7aZx3Yi6a2jyzqKd/fZIv+kCqE904gRvgWRrqS9qzI+XR8/RfVkVbYdkKE398kdzIl3BfZa7c6ri/5ii+0B3kN4iQada+RbgoDpfzk1gnxLV27F17d284n6R7pXID02SIE8OhUaZg1NWHKhVHLQ+vBlQ2+oUAL2XR/0Cf4+zC65Xah4R5hez9rP6GMe3bRdUAHi3OZtSOBxyup7IYFPF0W8HYCbmGZDyFz0r7jRq9yhD8pmCnUYOhOpuE7jxly1IljSn+kUaWMExea6mQSYM8i1CNMrNBqqV6asTykUMQv/pDg0RPiE5VA4x53sT2K2UK1pL4luHFcahgfuVKUb0NvZXCNIPzvxIvCkYeyGPPpIAfVoY+NL0oVKgMxjLQZxlxNBd9LO3LrIsNZWmYLJQmrfujWPPXntHOYlkPh9pKsE3S6Ie1Ij+ZYBT7pUu4iPJhvg0Hvq9yBJTwLWHJVz0C8TiggiNzHkQ/9HZ1azfNfXt92ZKyqnqkU07bvf7TUubPsApyVAcINqveVgsAxRLDONMzFFzm/kizt+FIAvSliKSrFDimzhYP9ujtD5SukgfEsBxcVIwQnB7XqgU6915Feo4ElNKw9C+hQvACDlKJpFH26uz9NlgZo113rMMUM4L0cZa37PbMssu3ERDy4B3CCuhYoK/XqSXFBX4VBgdw4Sx/Na6+ZPs5bxAEkQdTeLvuu+qo/5l2VBeyQVS7KXvX8CXq627Q2MtOUL/xC1K3TcGqJ0XKaNJh/VAZWg0lAjwc4j6apQvhGCSXXLmJpL0YEtVrIHMhjkKGPa/EJ5gp5WCEKH+wxqDUd5kW9QlcNPCZpN2eULoeCY/bNvi8nywDgh63vnlR1see7r7kbj+kM4K3+a0JswNrBxCUK4m5kBcICsoHhNLnsD6/X8wop/xrQRNCfD7+TZkoJlQS8bveZvK+ikFGq+8QKkS0hKtWULRayGG+Fv8B2idgm2NQt4ZliBiJ5fZR3AfgkK3KJGJVMAVew5SHAFNnwmM2KCHJoftNGwtrEgHHx54RRvdQb/epwAu6rU/jsG82JlD4kshl9cb2pJqHATCxmVImbm+0oe7eBh3TBpOo9iTKthzTaI4jNa0Ke3ObFEWoaJDqm8519ff4Txj8ULujVfkRqJj8sBMvoumueCP0v+KSimukQONEP8ZwtdaSHyVdaIJ2lvAbpEZNBDv9JdVl8s6Xqv8MFw7t08XlIxJ4indf00QrJ297VcejYZyQW2CslYwx5YtqVBGlY4OCPO7w+BXU/CgAZSz3TVsNWgIgtGzPwIFDoEz2w6a3gFTPiWhdrK//J/w5Loz+2OYyLcAXe5vNDiCilh4lFTLuBDCV1Eq28r5lu8p2RslJ8sMk5+P6jLJjDQMHivKsINVH3ZflNKYPe9CpTz7kEdYb9N82E3XS479uXHhO9XDzqB5NPNkMYljU9v+svNQgUE9CEDQ3qUFfPj2fA8vwHPn1PKyxKLgnMLJTZWDUqj1YspvgFZ+fIeLA4Th9Hi/x0veGwL6cikeru3/oaot1waYdoPYQuzSFwrmsIiC/jEuIoIMu2kH7zJ7Wvp82BPLi0UWbrw1BqMEx4UtNv8W5g7zVjlBCwatkaQwx+ZCSz0L9aKXHqpDYVUuhhtQlULjw6Yj4kTz6fQhHea6rtyx+sm3ObR0aTUDFzaeUgjxEcf7kjHPpOiFhc6JLbBaEriZPrI54t3kXXelUAru5fD/8urJycF1JEoZzvKe2g/ZnLDownGeKR45l6jr2a5cn9IFNmxeVqQE2NPPSPxQVrWQbd5/b+0qRzFQygfPqA9VwzQDD0yyy7IpV+zzouVl29aavQNHox+HsYfKAeitP599AYv5Pnys4unYxtKJkDFf1sH7aBm7ehFsuAti2KsD7M/swb8rn1bGTCWexJsyJOccH36xWRCjQIW855AaJ9Zn36GipByRyKoYBAxD3j2Cq2NBGC16CW82qCi5B83WjnJ6rsADYlY+xHQkbikVuc41/BDQF/U2jRIIuUir1LJ8atQKnQXiNi8FYPbRtQLcivEWYPz+nUBoB/xK9u8t8lBRu/dOPzHkJq6VUfUPzgzQgBMVO5n2ALqafY+JWOiNI3OXUPgNlOMpMuhlcdLhhrjnPpKjAaZc3sFYONG1kSEDpatBxu8stBzi1gGtpiiqUGuEZjvLLNyDK6CjAATQbfNT8PIm8wsT86Pscx7oXoPBSpMHDR9MR6AgUuHucZR/hQJO1uJY5Tkr8m1Q29PebSVvlwadIKl/hZNDVC9cD/YQDf9zcUqiNQiYlK6LGiISz8yXkvmyb2ArzhvJJMe45yB00rK7YAO2KajmeBewYOIJ8xSZEIax0YxpfRZ1jNWTP/wONAG6XBNcFRRlO7/c9aPgNAC4F7bSUyXiBNibeQ5/Y/3u5Gje+fmA3qMP3U4TUh4QAuyqm9FPVwr68S5quospAV49tHFa1sF7xS5Gdd5Z2/0mvfy5ZNbHVH+BT+ImLvrzhRQPjfp+iKHG/ABFpwH+Qnjs5ANZtFb6Cd58rDkKzsQDYvAA2B+kVrlk6neP06ulZ/YO4ehfNiphMaTvoP8khIf1oiyuqGbR3r5j85RQw98aiQ7lPyv6tOQNCNpUE9sNbw40BXeGZXh+zyNcjCv+YfM4tRl1U/OWDqGFQX9H1YqhnQPB4WbzZXHmdNgfRI+7eAYbe77CQ4TbwCPNU/Z5q2chSKen4iOc22muLRRR0/APtpWi5tzFwGSVArm/dNrRXHebzYbDC1jJA0MoRRjFN/MGlknNZzAVY6jqpcJ2r/CqGtjPEf3S8iJww13+XhYQSAwAz5TfETaempViO7/V8cDKg9LLTL6R80ZY1/Eco/knZF8wMoEF6YpKzXeEZb1bkbJVb1FmF4q5ThHRuImexdkvNvOLbJESorrmlrlpmcMLAIP+L6hCZZLACAZMR1kRY8lYfz08B6PUe4e0g1dsCKJiikjywQ1OytGWabebtOkReBH/bJ5W1tBAfNDmnzNsFjGTQ0utcFuT1nNHmGSMRloclltAOvgsHkicQlZmJp5Zek8YzG1tPULI9MnQPdAzLw+ZvbpUzQhn+xJo88O2idDbK1OQXXelnjQQtbhlxrlExLChoxvjM25VjgjQDsyA/sPmtLP4zwEO3Xf99GNQOeJf1wHuMSAqtc6KJ3qIAtHDFFB2Wqn+hrUVyNHxKjbiU4+Ch7+lbDMPsQtiSVWiqnFGGJEsbBsyDWqoVdWaFzamxazWKBnzzzWIOmdMFACpnNPJEah7HFDfkiKEFTVEvmz6xiKipHrlsXDIucLa2Ii5t/755iZFsPm4sNsN7qY1QQShY9DjuSoeX8mR7x1H+gCZLCsstJrFYNJ9FFhuW0W5nfZLZpllAY6CTgogrFS3z6KT8DrxVcDdpC2nS89XSeJDpiOP7Vf6UnHlQEmvS7NjTFZEDxpvfXtbhfyVxONXrrfvDVxoOtgKslgbEpQuukWo9LajWgNiuakxZPC0qgo2iEwSIUM8sFYqPWihAA9NE7CC2g74/5HP/60j/hN/nADP2WL2M9SijJVcLP68xBtaUmRCpY8E6kI/PluN7TSjSOOxFPmRFMBs5tv/dzM474P4v8kfxx6cYXg4Fzm8pcRM7R9gRD1UCrg5jdBnW85iNtIxbYbQX7Gbu1ufjrdnFehRjKebbaUpnIG5KdbYlU0aVYtDHBZGx8MVvoXr2CFHQG2l9THVYqFnZ4cfDQNHMRwC0q6c95U+y+Nq9/1QVZmTtUhQhnW5jmOayhEEWH2JHGhwMqlW7p6u/eY2VF6Gdf7n+FKAchOsj/GU+pTgj+lV96M/RsZ/XvGV5m2ukztNnHswgFaxXXseq8f+a4wvNGIotAiMr+XwRpxlcEY/DaifM52YPlQpR1evXOeBchCfZs2K95rH24wL6q3Cqkq2us8eb5eYduTvyYnM8AeHc4CohJUWZgQCAcbYFDuBApyFO4TPIReKiSkXWMNzprnrpunlUAwzv6gen//dD1AnsB01+DrxMt8Viv1Fe6LnK4532SKjFaaZK9NgxEbqSLEKY456xCeilxDuDMMPptH9OklPcoCgH7q6f3ls7/NFRKKCqmT8wPIYtas+ZR0h2oG7k2MctGXxWkzzIDhFUFU9Bb764l5tdqsKJLXulO3pTh9spEau0+s/WVhxX429NDq6bY8XtKzWGqWgS6TXTJYOT86EICZwIO4woE0BeGm8WkP4Uvlwotin2nWFYKcrcZ2DTxjTA1YrmtrWZrFUlMTfl400UTbrJna8qIep8N3oRWDLeKr2tKqEgMUb+69nbqjjoCshLBXlnUuObbRtlXIb7W39sfa09vF5SbeKl++pcHS0UA+cJGP7pGCq30SFtW0Y+3cXheQIt2gIvdsY9f3S8kEA0rXbn+C2kZzDbW3bLvvupxvHEiGFyPD6hgSNebtCzpM0dOdoIeSBFSqX1QutnzNsylsf0ygYuxO3DreK7aIIxbFC7so+kReHLKRRgRWGEvj/6JJECGGx3GmfIBx7ubOvHSa0v+VeEfY8lENVmK3lLv+iYl//BWhAxhgDqmZ+ocf/IPp1p72Q+7+4X6LOC/jfiuIZcS5QcA1EG1ESMVCbTD8nowTOmheMp6NDnPEjA2BlxtQBUS135A9ji//DG8jeVtK9K8gqfbsY3pcuZIp/tf6mTszPEkotlnGzIgw8fRa6y41ydD7yOfv7XIHuIXHuAI2Z+D27xW7Baly06VPiP994o6QI69fwemmpAm2XWmQTvEsLW/d7JTMeY7GCyMBnXMPcPuzcgPjwzH24tk6S1Y9DAvRGakOBBPUGsJCTitlqSfmvLdNJ7/Sv7nc7/DHYVFWSfuyOuB/Y+sziuP4PKwaAKynHyykgOm4zU3Fuwxv++JF0P6ep24zLUOZJBUuiy6XY08jchOke6MX8RH7Tl9O0fRby5CE5ThLeFQH+Q3JIOkmab9piCpjpyVHb5RFQY0BlpZCO1oht6Oafg4rd6X8NWS92NQKNnfPWFe3wAD8J9iC/uyP+ZMaV40AEZ34Jh1/3aYNfNo5p+EaoSM5U7G+cYu7zde/Qlzh2of+UCnTPJCOJ6P1C4iQmiLO1YNbVDTfEtx2bZVtJ0xhC14EdyI0k6FXEj75AeI2Uy2i3TladVvBMV2XdYKOEpnTokzo2FhprxyeyDg/szpyIDGB2Vnrks5TvaTi2JN8XP9mX/isWV7JnxknL8hxQjJ5kX9I3wgPQaWd9TS1HJGl684Wr7GQFzs4Tn1P7cMH8A2iXMUDJutxievIvUyyEOT13y4RxSyz7J7cjZpBgllejfZYLlqvn5egcTZbe43UZNkumRfQgQ177kKpD7SJT6bSnrZrjriDHJN1ulqWFULAEseXPOanyL0GdfKf3yjX+W568bwXhjlQMj9S2x6kwVtlV3DRO7GSs4QInWFa8qkI/B0DXUgNZnXkTQebDUnO4cf/A3uVEmPdGmuDDwswCfo/LBWniJMGSEo1ZL1Uab4ntpVbw1CY1/D0trpjBuA4rPZDd1MwNMx6x8ODIU7SfU39ZmHxlCn9tL4idQ6QCYudLy2d8vu9Tx2s593dk3Vw4st6pkjHyIjbGsKI2U9t8EHnJ7MMTcUpyNm9366eoDBPz+L+XZRmwpfVWzDcvMSB22z4dRv5WB9NEIQeZFO1r2Vaxz6XcDU1a4iWY808v6OZ3yX8ARiUFo7YSp2x/t6fip4RmQJ6P7980LYU3mfinNj5uxTFwmvh9A/T+olRkM/4F49+vfT6a2qP9jRt3b76ihD4hw/OR19e1/9/Sf3YiyGSdWNe+Dumuh2lNzh8lSCEi+mSRkb4kIl3aOptBqCrVsOm0CH4f7tV6AzUyZVzoVO4lZU+RyBNR7JzDsboeQeqlfPny4ccpQY3S7tgM1+/og7551+KEAN2MrjDSsasvgJvhgNmSu3KS2+Q7an2cBaXbH6Hsa5+QrU2c8UQt6vH3Cfj2GDjEfkgmgka4hTzoyRS+ZaAny/teAsQct5LiFw2MHkll45c7ZUh+fKYxsCvknxESYHLFIv7rrXoREudPuOYvBDI/NorqU46IneHK7q4BF+oLjMvpoSkg6O/22C3BAdRbXxBC6Rbl5dOe+ojtatar2y6N9TF3K//YV00DAOE4KeAoq0kX1YVZ3KuXVJ1z9sRNu2eMjU3hWHTN4I6X5B7bZvQ9GeXAYZBmm5qPhGK6O1CI2YoIemaZxYfklY7GhUsOJpf2RNCvvQvC4YdhvjavCTUcw7HqS85satIY1K6verGZZPAWst6NXTYXkHb0+rtX8CBLS/WWem9JocAq/wFTBnosOkDl3N7lR2IEb56xM4D9tNm4t9HqNZaTSaVNJ386iFsrEQC7nHR74+ixdAhqW9tAicRfYK3R36s3Urkvc5rYMX6Nx6kqy+a+BlytMo7Y4wQmNDxn4f0FGtF52R2ZCRoqB0zPwsaIbNI5XfOFXREw1Mm1QLJ7Ln7eH8KM7FQOGmk62EfqLl9Dr5vBNqfEwKjVDUgEr5y8NridhflBG45TicVfwkvFjjOVwVH2XwfRky85oZ8a80NjJs6w5QKqA50LhTNyP8c2asANCAZKrXFPSxCn4tztQ1KLGnakveReinsOYBIDdCoRsEkL5rWaNZ4HFmK0ZjpaWADiPDEvvL2dCCXZOp7IhQB4eGulwSW/cZik5AhVMjHAYSNFFc1efybgipcqHIjBTpE0fwLOuvHTmRYFumSXgFnVS2+yFl0TlAlJvW9e8DPQ1eB/SBA8+WUQ7vd4RYX51/b5OxPzxNAAAA";
}

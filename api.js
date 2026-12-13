const SERVICE = "https://csp-issoudun-api.florouss.chatgpt.site";
const centreKey = "portail-csp-issoudun.centre";
const sessionKey = "portail-csp-issoudun.session";
const invite = new URLSearchParams(location.hash.slice(1)).get("acces");
if (invite && /^[A-Za-z0-9_-]{36}$/.test(invite)) {
  if(sessionStorage.getItem(centreKey)!==invite)sessionStorage.removeItem(sessionKey);
  sessionStorage.setItem(centreKey, invite);
}
export function shareURL() {
  const centre = sessionStorage.getItem(centreKey);
  return new URL("./", location.href).href + (centre ? "#acces="+encodeURIComponent(centre) : "");
}
export async function api(path, body) {
  const centre = sessionStorage.getItem(centreKey);
  if (!centre) throw Error("Pour accéder au portail, scannez le QR code de la caserne ou ouvrez le lien complet communiqué par le référent.");
  const session = sessionStorage.getItem(sessionKey);
  const headers = {"X-Centre":centre};
  if(session)headers["X-Session"]=session;
  if(body!==undefined)headers["Content-Type"]="application/json";
  let response;
  try {
    response=await fetch(SERVICE+"/"+path,{method:body===undefined?"GET":"POST",headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(20000):undefined,credentials:"omit",referrerPolicy:"no-referrer"});
  }catch{throw Error("Connexion interrompue. Vérifiez le réseau puis réessayez.")}
  const result=await response.json().catch(()=>{throw Error("Réponse interrompue. Réessayez.")});
  if(!response.ok){if(response.status===401)sessionStorage.removeItem(sessionKey);throw Error(result.error||"Requête impossible.")}
  if(path==="login")sessionStorage.setItem(sessionKey,result.session);
  if(path==="admin/logout"||result.relogin)sessionStorage.removeItem(sessionKey);
  return result;
}


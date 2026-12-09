export const standardTypes = [
  "Session / Intranet",
  "Internet",
  "Application ou logiciel qui ne fonctionne pas",
  "TPH (radio portative)",
  "BER (radio embarquée dans l’engin)",
  "BIP",
  "Autres",
];
export const levels = {
  1: "non bloquant, ralentit mon travail",
  2: "bloquant, intervention urgente",
};
export const states = {
  pending: "À traiter",
  accepted: "Transmise",
  resolved: "Résolue",
};
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const timezone = "Europe/Paris";
export const stamp = (v, withTime = true) =>
  new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(new Date(v));
export function monthKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date(date));
  return (
    parts.find((p) => p.type === "year").value +
    "-" +
    parts.find((p) => p.type === "month").value
  );
}
export const monthLabel = (m) =>
  new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(m + "-15T12:00:00Z"));
export function mailOf(t) {
  const type = t.type + (t.type === "Autres" ? " — " + t.precision : "");
  const subject = "demande d’intervention " + t.type;
  const fields = [
    ["Centre", "CSP Issoudun"],
    ["Nom", t.last],
    ["Prénom", t.first],
    ["Matricule", t.number],
    ["Date et heure de la demande", stamp(t.created)],
    ["Type de problème", type],
    ["Niveau d’urgence", "Niveau " + t.level + " — " + levels[t.level]],
    ["Observation", t.observation],
  ];
  const intro =
    "Bonjour, veuillez trouver ci-dessous une demande d’intervention.";
  const text =
    intro +
    "\n\n" +
    fields.map(([k, v]) => k + " : " + v).join("\n") +
    "\n\nCordialement,";
  const html =
    '<div lang="fr" style="font:15px/1.5 Arial,sans-serif;color:#172e49"><p>' +
    intro +
    '</p><table style="border-collapse:collapse">' +
    fields
      .map(
        ([k, v]) =>
          '<tr><th align="left" valign="top" style="padding:6px 12px;border-bottom:1px solid #dce3e9">' +
          esc(k) +
          '</th><td style="padding:6px 12px;border-bottom:1px solid #dce3e9">' +
          esc(v).replace(/\n/g, "<br>") +
          "</td></tr>",
      )
      .join("") +
    "</table><p>Cordialement,</p></div>";
  return { subject, text, html };
}
// Keep edited drafts and sent mail. Refresh untouched legacy drafts on opening.
export function savedMailOf(t) {
  const mail = mailOf(t);
  let subject = t.mailSubject ?? mail.subject;
  let text = t.mailBody ?? mail.text;
  if (t.status === "pending") {
    const oldSubject = `[Niveau ${t.level}] ${t.type} – ${t.last} ${t.first} – ${stamp(t.created, false)}`;
    if (subject === oldSubject) subject = mail.subject;
    if (text === mail.text + "\nCSP Issoudun") text = mail.text;
  }
  return { subject, text };
}
export function normalized(input, types) {
  const take = (key, max, multi = false) => {
    const s = typeof input[key] === "string" ? input[key].trim() : "";
    if (!s || s.length > max || (!multi && /[\r\n]/.test(s)))
      throw Error("Champ manquant ou invalide. Vérifiez le formulaire.");
    return s;
  };
  const type = take("type", 150),
    level = String(input.level);
  if (!types.includes(type) || !Object.hasOwn(levels, level))
    throw Error("Vérifiez le type de problème et le niveau d’urgence.");
  return {
    last: take("last", 80),
    first: take("first", 80),
    number: take("number", 32),
    type,
    precision: type === "Autres" ? take("precision", 150) : "",
    level,
    observation: take("observation", 4000, true),
  };
}

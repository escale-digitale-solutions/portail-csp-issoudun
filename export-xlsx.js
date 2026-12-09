// Minimal, dependency-free Open XML workbook. Inline strings never execute formulas.
import { states, stamp } from "./common.js?v=statuts-6";

const encoder = new TextEncoder();
const xml = value => String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function header(size, fields) {
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  for (const [offset, value, width] of fields) {
    if (width === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
  }
  return bytes;
}
function zip(entries) {
  const chunks = [], directory = [];
  let offset = 0, directorySize = 0;
  for (const [path, text] of Object.entries(entries)) {
    const name = encoder.encode(path), data = encoder.encode(text), crc = crc32(data);
    const local = header(30, [[0,0x04034b50],[4,20,2],[14,crc],[18,data.length],[22,data.length],[26,name.length,2]]);
    chunks.push(local,name,data);
    const central = header(46, [[0,0x02014b50],[4,20,2],[6,20,2],[16,crc],[20,data.length],[24,data.length],[28,name.length,2],[42,offset]]);
    directory.push(central,name);
    offset += local.length + name.length + data.length;
    directorySize += central.length + name.length;
  }
  const end = header(22, [[0,0x06054b50],[8,directory.length/2,2],[10,directory.length/2,2],[12,directorySize],[16,offset]]);
  return new Blob([...chunks,...directory,end], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
const palette = [
  { status: "pending", color: "FFDEEDFF" },
  { status: "accepted", color: "FFFFEBC7" },
  { status: "resolved", color: "FFDEF2DF" },
];
const headers = ["Date de demande", "Nom", "Prénom", "Matricule", "Centre", "Niveau d’urgence",
  "Type de problème", "Précision", "Observation", "Statut", "Date de résolution"];
const widths = [22, 23, 22, 15, 20, 20, 44, 36, 60, 16, 22];

function sheetRow(values, number, style) {
  const cells = values.map((value, col) => {
    const address = String.fromCharCode(65 + col) + number;
    return `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  });
  return `<row r="${number}">${cells.join("")}</row>`;
}
function styleSheet(ns) {
  const fill = color => `<fill><patternFill patternType="solid"><fgColor rgb="${color}"/><bgColor indexed="64"/></patternFill></fill>`;
  const fills = ["FF233A52", ...palette.map(p => p.color)].map(fill).join("");
  const cellStyle = (font, fillId) => `<xf numFmtId="0" fontId="${font}" fillId="${fillId}" borderId="0" xfId="0" applyFont="1" applyFill="1"/>`;
  const formats = [cellStyle(0, 0), cellStyle(1, 2), ...palette.map((_, i) => cellStyle(0, i + 3))].join("");
  const conditional = palette.map(p => `<dxf><fill><patternFill><bgColor rgb="${p.color}"/></patternFill></fill></dxf>`).join("");
  return declaration + `<styleSheet xmlns="${ns}">
    <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>
    <fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills}</fills>
    <borders count="1"><border/></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="5">${formats}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    <dxfs count="3">${conditional}</dxfs>
  </styleSheet>`;
}
export function workbook(tickets) {
  const rows = tickets.map((t, i) => {
    const values = [stamp(t.created), t.last, t.first, t.number, "CSP Issoudun", "Niveau " + t.level,
      t.type, t.precision, t.observation, states[t.status], t.resolved ? stamp(t.resolved) : ""];
    const index = palette.findIndex(p => p.status === t.status);
    return sheetRow(values, i + 2, index < 0 ? 0 : index + 2);
  });
  const sheet = sheetRow(headers, 1, 1) + rows.join("");
  const last = tickets.length + 1;
  const cols = widths.map((width, i) => `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join("");
  const rules = palette.map((p, i) => `<cfRule type="expression" dxfId="${i}" priority="${i+1}"><formula>$J2="${xml(states[p.status])}"</formula></cfRule>`).join("");
  const conditional = tickets.length ? `<conditionalFormatting sqref="A2:K${last}">${rules}</conditionalFormatting>` : "";
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
  return zip({
    "[Content_Types].xml": declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    "_rels/.rels": declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": declaration+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Signalements" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>',
    "xl/styles.xml": styleSheet(ns),
    "xl/worksheets/sheet1.xml": declaration+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+sheet+'</sheetData><autoFilter ref="A1:K'+last+'"/>'+conditional+'</worksheet>'
  });
}

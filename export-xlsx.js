// Minimal, dependency-free Open XML workbook. Inline strings never execute formulas.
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
export function workbook(rows) {
  const sheet = rows.map((row,index) => '<row r="'+(index+1)+'">' + row.map((value,col) =>
    '<c r="'+String.fromCharCode(65+col)+(index+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>'
  ).join("")+'</row>').join("");
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
  return zip({
    "[Content_Types].xml": declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": declaration+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Signalements" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": declaration+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="36" customWidth="1"/><col min="2" max="7" width="23" customWidth="1"/><col min="8" max="10" width="42" customWidth="1"/><col min="11" max="12" width="23" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData><autoFilter ref="A1:L'+Math.max(1,rows.length)+'"/></worksheet>'
  });
}

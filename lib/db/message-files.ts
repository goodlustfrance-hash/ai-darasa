import { fileType, MAX_FILE } from "../message-files";

export function inspectFile(name:string, data:Buffer) {
  const mime = fileType(name);
  if (!mime || !data.length || data.length > MAX_FILE) return null;
  const starts = (hex:string) => data.subarray(0,hex.length/2).equals(Buffer.from(hex,"hex"));
  const ascii = (offset:number, value:string) => data.toString("latin1",offset,offset+value.length) === value;
  const office = {docx:"word/document.xml",xlsx:"xl/workbook.xml",pptx:"ppt/presentation.xml"};
  const ext = name.split(".").pop()!.toLowerCase();
  function matches() {
    switch (mime) {
      case "image/jpeg": return starts("ffd8ff");
      case "image/png": return starts("89504e470d0a1a0a") && ascii(12,"IHDR");
      case "image/webp": return ascii(0,"RIFF") && ascii(8,"WEBP");
      case "audio/wav": return ascii(0,"RIFF") && ascii(8,"WAVE");
      case "audio/webm": return starts("1a45dfa3") && data.subarray(0,4096).includes("webm");
      case "audio/ogg": return starts("4f676753");
      case "audio/mp4": return ascii(4,"ftyp") && data.includes("soun");
      case "audio/mpeg": return ascii(0,"ID3") || (data[0]===255 && (data[1]&224)===224);
      case "application/pdf": return ascii(0,"%PDF-");
      case "text/plain":
        try { new TextDecoder("utf-8",{fatal:true}).decode(data); return !data.includes(0); }
        catch { return false; }
      default: return starts("504b0304") && data.includes("[Content_Types].xml") &&
        data.includes(office[ext as keyof typeof office]) && !data.includes("vbaProject.bin");
    }
  }
  if (!matches()) return null;
  const base = name.slice(0,-ext.length-1).normalize("NFC").replace(new RegExp("[^\\p{L}\\p{N} _()-]","gu"),"_").trim();
  const safe = Array.from(base).slice(0,100).join("") || "document";
  return {fileName:safe+"."+ext, mime, bytes:data.length, data};
}

export function serveFile(file:{fileName:string; mime:string; data:Buffer}, range:string|null, download:boolean) {
  const {data,mime,fileName} = file;
  const inline = !download && /^(image|audio)\//.test(mime);
  const headers = new Headers({
    "Content-Type":mime,
    "Content-Disposition":(inline?"inline":"attachment")+"; filename*=UTF-8''"+encodeURIComponent(fileName),
    "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":"default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy":"same-origin", "Accept-Ranges":"bytes"
  });
  let start=0, end=data.length-1;
  if (range) {
    const parts=/^bytes=(\d*)-(\d*)$/.exec(range);
    if (parts?.[1]) {
      start=Number(parts[1]);
      if(parts[2]) end=Math.min(end,Number(parts[2]));
    } else if(parts?.[2]) start=Math.max(0,data.length-Number(parts[2]));
    else start=data.length;
    if (start>end) {
      headers.set("Content-Range","bytes */"+data.length);
      return new Response(null,{status:416,headers});
    }
    headers.set("Content-Range","bytes "+start+"-"+end+"/"+data.length);
  }
  headers.set("Content-Length",String(end-start+1));
  return new Response(new Uint8Array(data.subarray(start,end+1)),{status:range?206:200,headers});
}

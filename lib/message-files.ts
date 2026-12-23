export const MAX_FILE = 10 * 1024 * 1024;
export const types = {
  jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", webp:"image/webp",
  webm:"audio/webm", ogg:"audio/ogg", mp3:"audio/mpeg", m4a:"audio/mp4", wav:"audio/wav",
  pdf:"application/pdf", txt:"text/plain",
  docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",
} as const;
export const accept = Object.keys(types).map(ext=>"."+ext).join(",");
export function fileType(name:string) {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return ext && Object.prototype.hasOwnProperty.call(types,ext) ? types[ext as keyof typeof types] : null;
}

export type FileMeta = {fileName:string; mime:string; bytes:number};
export function sizeLabel(bytes:number) {
  return bytes >= 1048576 ? (bytes/1048576).toFixed(1)+" Mo" : Math.ceil(bytes/1024)+" Ko";
}

export function threadTarget(rows: {id:string}[], requested:string) {
  return rows.find(row=>row.id===requested)?.id ?? "missing";
}

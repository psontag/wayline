const pad = (n: number) => String(n).padStart(2, "0");

/** Local date, "YYYY-MM-DD". */
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local time, "HH:MM". */
export function timeNow(d = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

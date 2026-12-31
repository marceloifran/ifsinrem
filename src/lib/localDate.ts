/** Fecha del dispositivo en formato AAAA-MM-DD. toISOString() usa UTC: después de las 21 en Argentina daba el día siguiente. */
export function localDate(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Pasa una fecha AAAA-MM-DD a DD/MM/AAAA sin moverla de día. */
export function displayDate(value: string | null | undefined): string {
  const [, year, month, day] = value?.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? [];
  return year ? `${day}/${month}/${year}` : value ?? "";
}

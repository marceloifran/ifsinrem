/** Minúsculas y sin acentos, para comparar lo que escribe la gente con lo que está cargado. */
export const plain = (value: unknown) =>
  String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

const SKIP = new Set(["de", "del", "la", "el", "los", "las", "en", "para", "con", "y", "a", "un", "una"]);
const words = (value: unknown) => plain(value).split(/[^a-z0-9]+/).filter(Boolean);
/** "botines" y "botín", "guantes" y "guante": alcanza con sacar el plural y comparar el comienzo. */
const stem = (word: string) => (word.length > 4 && word.endsWith("es") ? word.slice(0, -2) : word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);

/**
 * Cada palabra buscada tiene que ser el comienzo de alguna palabra del valor.
 * Con whole, la palabra entera: buscando a Juan no aparece Juana.
 */
export function matchesText(value: unknown, search: unknown, whole = false): boolean {
  const wanted = words(search).filter((w) => !SKIP.has(w)).map(stem);
  if (!wanted.length) return false;
  const present = words(value);
  return wanted.every((w) => present.some((p) => (whole ? stem(p) === w : p.startsWith(w))));
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = a[i - 1] === b[j - 1] ? row[j - 1] : Math.min(row[j - 1], row[j], next[j - 1]) + 1;
    }
    row = next;
  }
  return row[b.length];
}

/** Para errores de tipeo o nombres a medias: una palabra empieza igual o difiere en una o dos letras. */
export function looksLike(value: unknown, search: unknown): boolean {
  const present = words(value).filter((w) => w.length > 3);
  return words(search).some((w) => w.length > 3 && present.some((p) => p.startsWith(w) || Math.min(distance(w, p), distance(stem(w), stem(p))) <= (w.length > 6 ? 2 : 1)));
}

const NUMBER_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, noventa: 90, cien: 100, medio: 6, semestre: 6, trimestre: 3,
};

/** Números que aparecen en un texto: "1.250" es 1250, "12,5" es 12.5 y las fechas se leen por partes. */
export function numbersIn(text: string): number[] {
  return (text.replace(/\[(?:op|us):[0-9a-f]+\]/g, " ").match(/\d+(?:[.,]\d+)*/g) ?? []).map((raw) =>
    /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw) ? Number(raw.replace(/\./g, "").replace(",", ".")) : Number(raw.replace(",", ".")),
  ).filter((n) => !Number.isNaN(n));
}

/** Números del texto que no salen de ninguna consulta, ni de lo que preguntó la persona. */
export function inventedNumbers(text: string, seen: string): number[] {
  const known = new Set(numbersIn(seen));
  words(seen).forEach((w) => w in NUMBER_WORDS && known.add(NUMBER_WORDS[w]));
  const rounded = new Set([...known].flatMap((n) => [Math.round(n), Math.round(n * 10) / 10]));
  return numbersIn(text).filter((n) => !known.has(n) && !rounded.has(n));
}

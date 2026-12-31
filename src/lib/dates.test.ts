import { afterEach, describe, expect, it, vi } from "vitest";
import { displayDate, localDate } from "./localDate";
import { fetchAll } from "./fetchAll";

describe("localDate", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("no salta al día siguiente después de las 21 en Argentina", () => {
    vi.stubEnv("TZ", "America/Argentina/Buenos_Aires");
    const night = new Date("2026-12-31T01:30:00Z"); // 30/12 a las 22:30
    expect(night.toISOString().slice(0, 10)).toBe("2026-12-31");
    expect(localDate(night)).toBe("2026-12-30");
  });

  it("muestra la fecha guardada sin moverla de día", () => {
    expect(displayDate("2026-03-05")).toBe("05/03/2026");
    expect(displayDate(null)).toBe("");
  });
});

describe("fetchAll", () => {
  const table = Array.from({ length: 2300 }, (_, i) => i);

  it("trae más de 1000 filas", async () => {
    const page = vi.fn(async (from: number, to: number) => ({ data: table.slice(from, to + 1), error: null }));
    expect(await fetchAll(page)).toEqual(table);
    expect(page).toHaveBeenCalledTimes(3);
  });

  it("avisa si una página falla, en vez de devolver datos incompletos", async () => {
    const error = new Error("sin conexión");
    await expect(fetchAll(async (from) => (from ? { data: null, error } : { data: table.slice(0, 1000), error: null }))).rejects.toBe(error);
  });
});

import { describe, expect, it } from "vitest";
import { dniKey, flagDuplicateEmployees, type ParsedEmployeeRow } from "./excelImportService";

const row = (dni_cuil: string, isValid = true): ParsedEmployeeRow => ({
  name: "Ana", dni_cuil, file_number: "", job_title: "", phone: "", job_description: "", status: "activo", isValid, error: "",
});

describe("duplicados al importar operarios", () => {
  it("reconoce el mismo DNI escrito como CUIL o con puntos", () => {
    expect(dniKey("20-35444888-9")).toBe("35444888");
    expect(dniKey("35.444.888")).toBe("35444888");
  });

  it("deja la primera fila y marca las repetidas y las ya cargadas", () => {
    const rows = [row("35.444.888"), row("20-35444888-9"), row("30111222"), row("", false)];
    flagDuplicateEmployees(rows, ["27-30111222-4"]);
    expect(rows.map((r) => r.isValid)).toEqual([true, false, false, false]);
    expect(rows[1].error).toBe("DNI repetido en el archivo");
    expect(rows[2].error).toBe("Ya está cargado");
  });
});

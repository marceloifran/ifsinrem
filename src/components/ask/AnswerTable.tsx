import { useState } from "react";
import { Link } from "react-router-dom";
import { FileCheck2 } from "lucide-react";
import { useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { displayDate } from "@/lib/localDate";
import { cn } from "@/lib/utils";
import type { Table } from "@/services/askService";

const FIRST = 10;

export function AnswerTable({ table }: { table: Table }) {
  const tx = useTx();
  const [all, setAll] = useState(false);
  const rows = all ? table.filas : table.filas.slice(0, FIRST);
  const hasLinks = table.filas.some((row) => row.enlace);
  const cut = table.total - table.filas.length;

  const show = (value: string | number | null, kind: string) => {
    if (value === null || value === "") return <span className="text-landing-muted">{tx("sin dato", "no data")}</span>;
    if (kind === "numero") return Number(value).toLocaleString("es-AR");
    if (/^\d{4}-\d{2}$/.test(String(value))) return String(value).split("-").reverse().join("/");
    return kind === "fecha" ? displayDate(String(value)) : value;
  };

  return (
    <section className="flex min-w-0 flex-col gap-4">
      {table.filas.length > 0 && (
        <div className="relative -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full border-collapse text-[15px]">
            <thead>
              <tr className="border-b border-landing-line">
                {table.columnas.map((column) => (
                  <th key={column.clave} scope="col" className={cn("whitespace-nowrap py-3 pr-6 text-left text-sm font-normal text-landing-muted", column.tipo === "numero" && "text-right")}>{column.titulo}</th>
                ))}
                {hasLinks && <th scope="col" className="w-11"><span className="sr-only">{tx("Constancia", "Receipt")}</span></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-b border-landing-line last:border-b-0">
                  {row.celdas.map((value, cell) => (
                    <td key={cell} className={cn("py-3.5 pr-6 align-top", cell === 0 && "font-medium", table.columnas[cell].tipo === "numero" ? "text-right tabular-nums" : "min-w-[110px]")}>
                      {show(value, table.columnas[cell].tipo)}
                    </td>
                  ))}
                  {hasLinks && (
                    <td className="py-1 text-right">
                      {row.enlace && (
                        <Link to={row.enlace} target="_blank" aria-label={tx("Ver la constancia", "View the receipt")} title={tx("Ver la constancia", "View the receipt")} className="inline-grid h-11 w-11 place-items-center rounded-xl text-landing-muted hover:text-landing-ink">
                          <FileCheck2 className="h-[18px] w-[18px]" aria-hidden="true" />
                        </Link>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-landing-muted">
        {table.filas.length > FIRST && (
          <Button variant="outline" size="sm" className="text-landing-ink" onClick={() => setAll(!all)}>
            {all ? tx("Ver menos", "Show less") : tx(`Ver las ${table.filas.length}`, `Show all ${table.filas.length}`)}
          </Button>
        )}
        <p className="min-w-0">
          {tx("De dónde salió:", "Where this comes from:")} {table.origen}{" "}
          <Link to={table.ruta} className="text-landing-ink underline underline-offset-4">{tx(`Abrir ${table.seccion}`, `Open ${table.seccion}`)}</Link>
          {cut > 0 && ` ${tx(`Se muestran las primeras ${table.filas.length} de ${table.total}.`, `Showing the first ${table.filas.length} of ${table.total}.`)}`}
        </p>
      </div>
    </section>
  );
}

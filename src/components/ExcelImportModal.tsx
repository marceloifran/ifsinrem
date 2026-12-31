import { useState } from "react";
import { Download, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { BigNumber, Blocks, Status, useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addEmployeesBulk, addEPPItemsBulk, getEmployees } from "@/services/eppService";
import {
  flagDuplicateEmployees,
  parseEmployeesExcel,
  parseEPPItemsExcel,
  downloadEmployeeTemplate,
  downloadEPPTemplate,
  type ParsedEmployeeRow,
  type ParsedEPPRow,
} from "@/utils/excelImportService";

interface ExcelImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: "employees" | "epp";
  companyId: string;
  onSuccess: () => void;
}

export function ExcelImportModal({
  open,
  onOpenChange,
  type,
  companyId,
  onSuccess,
}: ExcelImportModalProps) {
  const tx = useTx();
  const [file, setFile] = useState<File | null>(null);
  const [employeeRows, setEmployeeRows] = useState<ParsedEmployeeRow[]>([]);
  const [eppRows, setEppRows] = useState<ParsedEPPRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [step, setStep] = useState<"upload" | "preview">("upload");

  const resetState = () => {
    setFile(null);
    setEmployeeRows([]);
    setEppRows([]);
    setIsParsing(false);
    setIsImporting(false);
    setStep("upload");
  };

  const handleFileChange = async (selectedFile: File) => {
    if (!selectedFile) return;

    const ext = selectedFile.name.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(ext || "")) {
      toast.error("Formato no soportado. Sube un archivo .xlsx, .xls o .csv");
      return;
    }

    setFile(selectedFile);
    setIsParsing(true);

    try {
      if (type === "employees") {
        const result = await parseEmployeesExcel(selectedFile);
        flagDuplicateEmployees(result.rows, (await getEmployees(companyId)).map((employee) => employee.dni_cuil));
        setEmployeeRows(result.rows);
        setStep("preview");
      } else {
        const result = await parseEPPItemsExcel(selectedFile);
        setEppRows(result.rows);
        setStep("preview");
      }
    } catch (err: any) {
      console.error("Error leyendo Excel:", err);
      toast.error("Error al procesar el archivo Excel. Verifica el formato.");
    } finally {
      setIsParsing(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      if (type === "employees") {
        await downloadEmployeeTemplate();
        toast.success("Plantilla de Personal descargada");
      } else {
        await downloadEPPTemplate();
        toast.success("Plantilla de Inventario EPP descargada");
      }
    } catch (error) {
      console.error("Error al descargar la plantilla:", error);
      toast.error("No se pudo descargar la plantilla. Revisá la conexión e intentá de nuevo.");
    }
  };

  const handleConfirmImport = async () => {
    if (!companyId) {
      toast.error("No se detectó el ID de empresa");
      return;
    }

    setIsImporting(true);
    try {
      if (type === "employees") {
        const validRows = employeeRows.filter((r) => r.isValid);
        if (validRows.length === 0) {
          toast.error("No hay filas válidas para importar");
          return;
        }

        const count = await addEmployeesBulk(
          companyId,
          validRows.map((r) => ({
            name: r.name,
            dni_cuil: r.dni_cuil,
            file_number: r.file_number || null,
            job_title: r.job_title || null,
            phone: r.phone || null,
            status: r.status,
            job_description: r.job_description || null,
          }))
        );

        toast.success(`Se importaron ${count} operarios`);
      } else {
        const validRows = eppRows.filter((r) => r.isValid);
        if (validRows.length === 0) {
          toast.error("No hay filas válidas para importar");
          return;
        }

        const count = await addEPPItemsBulk(
          companyId,
          validRows.map((r) => ({
            name: r.name,
            description: r.description || null,
            category: r.category || 'varios',
            stock: r.stock,
            brand: r.brand || null,
            type_model: r.type_model || null,
            certified: r.certified || null,
            certification_body: r.certification_body || null,
            certification_number: r.certification_number || null,
          }))
        );

        toast.success(`Se importaron ${count} ítems`);
      }

      onSuccess();
      onOpenChange(false);
      resetState();
    } catch (err: any) {
      console.error("Error en la importación:", err);
      toast.error(err.message || "Error al realizar la importación masiva");
      onSuccess(); // Puede haber entrado una parte
    } finally {
      setIsImporting(false);
    }
  };

  const validEmployeeCount = employeeRows.filter((r) => r.isValid).length;

  const validEppCount = eppRows.filter((r) => r.isValid).length;

  const validCount = type === "employees" ? validEmployeeCount : validEppCount;
  const totalCount = type === "employees" ? employeeRows.length : eppRows.length;

  const isEmployees = type === "employees";
  const rows = isEmployees ? employeeRows : eppRows;
  const columns = isEmployees
    ? [tx("Nombre", "Name"), tx("DNI o CUIL", "ID number"), tx("Legajo", "File number"), tx("Puesto", "Job title"), tx("Teléfono", "Phone")]
    : [tx("Ítem", "Item"), tx("Categoría", "Category"), tx("Marca", "Brand"), tx("Modelo", "Model"), "Stock"];
  const cells = (row: ParsedEmployeeRow | ParsedEPPRow) =>
    "dni_cuil" in row
      ? [row.name, row.dni_cuil, row.file_number || "-", row.job_title || "-", row.phone || "-"]
      : [row.name, row.category, row.brand || "-", row.type_model || "-", row.stock];

  const close = () => {
    onOpenChange(false);
    resetState();
  };

  return (
    <Dialog open={open} onOpenChange={(val) => (val ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-[900px]">
        <DialogHeader>
          <DialogTitle>{isEmployees ? tx("Importar operarios", "Import workers") : tx("Importar inventario", "Import inventory")}</DialogTitle>
          <DialogDescription className="break-words">
            {step === "upload"
              ? tx("Subí toda la lista de una vez desde un Excel.", "Upload the whole list at once from an Excel file.")
              : tx(`${file?.name}. Las filas con datos faltantes o repetidas no se cargan.`, `${file?.name}. Rows with missing data or duplicates are not imported.`)}
          </DialogDescription>
        </DialogHeader>

        {step === "upload" ? (
          <div className="flex flex-col gap-5">
            <label
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className="flex min-h-[240px] cursor-pointer flex-col items-center justify-center gap-3 rounded-[20px] border border-dashed border-landing-edge bg-landing-stage p-6 text-center transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-landing-ink hover:border-landing-ink"
            >
              {isParsing ? (
                <span role="status" className="flex flex-col items-center gap-3">
                  <Loader2 className="h-[30px] w-[30px] animate-spin" aria-hidden="true" />
                  <span className="text-xl font-semibold tracking-[-0.03em]">{tx("Leyendo el archivo", "Reading the file")}</span>
                </span>
              ) : (
                <>
                  <Upload className="h-[30px] w-[30px]" aria-hidden="true" />
                  <span className="text-xl font-semibold tracking-[-0.03em]">{tx("Arrastrá tu Excel o elegilo", "Drop your Excel file or choose it")}</span>
                  <span className="text-sm text-landing-muted">{tx("XLSX, XLS o CSV", "XLSX, XLS or CSV")}</span>
                </>
              )}
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                className="sr-only"
                disabled={isParsing}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileChange(e.target.files[0]);
                  }
                }}
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px] text-landing-soft">{tx("¿No tenés el formato? Usá nuestra plantilla.", "No template yet? Use ours.")}</p>
              <Button type="button" size="sm" variant="outline" onClick={handleDownloadTemplate}>
                <Download aria-hidden="true" />
                {tx("Descargar plantilla", "Download template")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <BigNumber
                className="text-[48px] sm:text-[64px]"
                value={tx(`${validCount} de ${totalCount}`, `${validCount} of ${totalCount}`)}
                unit={tx("filas listas para importar", "rows ready to import")}
              />
              <Button type="button" size="sm" variant="ghost" onClick={() => setStep("upload")}>{tx("Cambiar archivo", "Change file")}</Button>
            </div>
            {totalCount > 0 && <Blocks total={totalCount} on={validCount} columns={Math.min(totalCount, 24)} offTone="warn" className="h-3" />}
            <div className="max-h-[42vh] overflow-auto">
              <Table className="min-w-[620px]">
                <TableHeader>
                  <TableRow>
                    {columns.map((column) => <TableHead key={column}>{column}</TableHead>)}
                    <TableHead><span className="sr-only">{tx("Estado", "Status")}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => (
                    <TableRow key={index}>
                      {cells(row).map((cell, column) => (
                        <TableCell key={column} className={column === 0 ? "font-medium" : undefined}>
                          {cell === "" || cell == null ? <span className="font-medium text-landing-warn">{tx("Falta", "Missing")}</span> : cell}
                        </TableCell>
                      ))}
                      <TableCell className="text-right">
                        {row.isValid ? (
                          <Status kind="ok">{tx("Listo", "Ready")}</Status>
                        ) : (
                          <Status kind="warn" className="max-w-[220px] whitespace-normal text-left">{row.error || tx("Revisar", "Review")}</Status>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={isImporting}>{tx("Cancelar", "Cancel")}</Button>
          {step === "preview" && (
            <Button type="button" onClick={handleConfirmImport} disabled={isImporting || validCount === 0}>
              {isImporting ? tx("Importando...", "Importing...") : tx(`Importar ${validCount}`, `Import ${validCount}`)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

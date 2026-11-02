import mammoth from "mammoth";
import * as pdfjs from "pdfjs-dist";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

const KNOWLEDGE_BUCKET = "company-knowledge";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const CHUNK_SIZE = 1800;
const CHUNK_OVERLAP = 160;
const CHUNK_INSERT_BATCH_SIZE = 250;

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export type KnowledgeDocument = Tables<"knowledge_documents">;
export type KnowledgeConversation = Tables<"knowledge_conversations">;
export type KnowledgeMessage = Tables<"knowledge_chat_messages">;

export type KnowledgeCitation = {
  documentId: string;
  originalName: string;
  storagePath: string;
};

export type KnowledgeSearchResult = {
  chunk_id: string;
  document_id: string;
  chunk_index: number;
  original_name: string;
  storage_path: string;
  content: string;
  score: number;
  keyword_rank: number | null;
  semantic_rank: number | null;
};

export type KnowledgeAnswer = {
  answer: string;
  citations: Array<KnowledgeCitation & { reference: number; chunkIndex: number }>;
};

type ExtractedDocument = {
  markdown: string | null;
  status: "ready" | "needs_ocr" | "unsupported";
};

const supportedExtensions = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "md", "json",
  "png", "jpg", "jpeg", "webp", "gif", "tif", "tiff",
]);

const mimeByExtension: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  md: "text/markdown",
  json: "application/json",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  tif: "image/tiff",
  tiff: "image/tiff",
};

function getExtension(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

function splitIntoChunks(markdown: string): string[] {
  const chunks: string[] = [];
  let start = 0;

  while (start < markdown.length) {
    let end = Math.min(start + CHUNK_SIZE, markdown.length);
    if (end < markdown.length) {
      const paragraphEnd = markdown.lastIndexOf("\n\n", end);
      if (paragraphEnd > start + CHUNK_SIZE * 0.6) end = paragraphEnd;
    }

    const content = markdown.slice(start, end).trim();
    if (content) chunks.push(content);
    if (end >= markdown.length) break;
    start = Math.max(start + 1, end - CHUNK_OVERLAP);
  }

  return chunks;
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

function workbookToMarkdown(workbook: XLSX.WorkBook): string {
  return workbook.SheetNames.map((sheetName) => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: "",
      raw: false,
    });
    if (rows.length === 0) return `## ${sheetName}\n\n_(Hoja vacía)_`;

    const columnCount = Math.max(1, ...rows.map((row) => row.length));
    const headers = Array.from({ length: columnCount }, (_, index) =>
      escapeMarkdownCell(rows[0]?.[index]) || `Columna ${index + 1}`,
    );
    const separator = headers.map(() => "---");
    const body = rows.slice(1).map((row) =>
      `| ${headers.map((_, index) => escapeMarkdownCell(row[index])).join(" | ")} |`,
    );
    return [
      `## ${sheetName}`,
      "",
      `| ${headers.join(" | ")} |`,
      `| ${separator.join(" | ")} |`,
      ...body,
    ].join("\n");
  }).join("\n\n");
}

async function extractSpreadsheet(file: File): Promise<string> {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  return workbookToMarkdown(workbook);
}

async function extractDocument(file: File, extension: string): Promise<ExtractedDocument> {
  if (["png", "jpg", "jpeg", "webp", "gif", "tif", "tiff"].includes(extension)) {
    return { markdown: null, status: "needs_ocr" };
  }

  if (extension === "pdf") {
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const pageContent = await page.getTextContent();
      const text = pageContent.items
        .filter((item) => "str" in item)
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .trim();
      if (text) pages.push(`## Página ${pageNumber}\n\n${text}`);
    }
    const markdown = pages.join("\n\n").trim();
    return markdown
      ? { markdown: `# ${file.name}\n\n${markdown}`, status: "ready" }
      : { markdown: null, status: "needs_ocr" };
  }

  if (extension === "docx") {
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    const text = result.value.trim();
    return text
      ? { markdown: `# ${file.name}\n\n${text}`, status: "ready" }
      : { markdown: null, status: "unsupported" };
  }

  if (extension === "xlsx" || extension === "xls") {
    const markdown = await extractSpreadsheet(file);
    return { markdown: `# ${file.name}\n\n${markdown}`, status: "ready" };
  }

  if (extension === "csv") {
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const markdown = workbookToMarkdown(workbook);
    return { markdown: `# ${file.name}\n\n${markdown}`, status: "ready" };
  }

  if (["txt", "md", "json"].includes(extension)) {
    const text = (await file.text()).replace(/\r\n/g, "\n").trim();
    if (!text) return { markdown: null, status: "unsupported" };
    const content = extension === "json"
      ? `\`\`\`json\n${JSON.stringify(JSON.parse(text), null, 2)}\n\`\`\``
      : text;
    return {
      markdown: extension === "md" ? content : `# ${file.name}\n\n${content}`,
      status: "ready",
    };
  }

  return { markdown: null, status: "unsupported" };
}

export async function getKnowledgeDocuments(companyId: string): Promise<KnowledgeDocument[]> {
  const { data, error } = await supabase
    .from("knowledge_documents")
    .select("*")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function getKnowledgeConversations(companyId: string): Promise<KnowledgeConversation[]> {
  const { data, error } = await supabase
    .from("knowledge_conversations")
    .select("*")
    .eq("company_id", companyId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function getKnowledgeMessages(conversationId: string): Promise<KnowledgeMessage[]> {
  const { data, error } = await supabase
    .from("knowledge_chat_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export async function uploadKnowledgeDocument(
  file: File,
  companyId: string,
  userId: string,
): Promise<KnowledgeDocument> {
  const extension = getExtension(file.name);
  if (!supportedExtensions.has(extension)) {
    throw new Error("Formato no admitido. Podés subir PDF, Word, Excel, CSV, texto, JSON o imágenes.");
  }
  if (!file.size || file.size > MAX_FILE_SIZE) {
    throw new Error("El archivo debe pesar menos de 50 MB.");
  }

  const extraction = await extractDocument(file, extension);
  const documentId = crypto.randomUUID();
  const storagePath = `${companyId}/${documentId}/original.${extension}`;
  const contentType = mimeByExtension[extension];
  const { error: uploadError } = await supabase.storage
    .from(KNOWLEDGE_BUCKET)
    .upload(storagePath, file, { contentType, upsert: false });
  if (uploadError) throw uploadError;

  const { data: document, error: documentError } = await supabase
    .from("knowledge_documents")
    .insert({
      id: documentId,
      company_id: companyId,
      uploaded_by: userId,
      original_name: file.name,
      mime_type: contentType,
      size_bytes: file.size,
      storage_path: storagePath,
      extracted_markdown: extraction.markdown,
      extraction_status: extraction.status,
    })
    .select("*")
    .single();

  if (documentError) {
    const { error: cleanupError } = await supabase.storage.from(KNOWLEDGE_BUCKET).remove([storagePath]);
    if (cleanupError) console.error("No se pudo limpiar el archivo después de un error al guardar sus datos:", cleanupError);
    throw documentError;
  }

  if (extraction.markdown) {
    const chunks = splitIntoChunks(extraction.markdown);
    for (let offset = 0; offset < chunks.length; offset += CHUNK_INSERT_BATCH_SIZE) {
      const batch = chunks.slice(offset, offset + CHUNK_INSERT_BATCH_SIZE).map((content, index) => ({
        company_id: companyId,
        document_id: documentId,
        chunk_index: offset + index,
        content,
      }));
      const { data: insertedChunks, error: chunkError } = await supabase
        .from("knowledge_document_chunks")
        .insert(batch)
        .select("id");
      if (chunkError) {
        console.error("No se pudieron guardar todos los fragmentos del documento:", chunkError);
        const { error: cleanupError } = await supabase.storage.from(KNOWLEDGE_BUCKET).remove([storagePath]);
        if (cleanupError) console.error("No se pudo limpiar el archivo después de un error de indexación:", cleanupError);
        const { error: documentCleanupError } = await supabase
          .from("knowledge_documents")
          .delete()
          .eq("id", documentId);
        if (documentCleanupError) console.error("No se pudo limpiar el registro después de un error de indexación:", documentCleanupError);
        throw new Error(`Falló la indexación para búsqueda: ${chunkError.message}`);
      }

      for (let index = 0; index < (insertedChunks?.length ?? 0); index += 32) {
        const chunkIds = insertedChunks!.slice(index, index + 32).map((chunk) => chunk.id);
        const { error: embeddingError } = await supabase.functions.invoke("knowledge-assistant", {
          body: { action: "index", chunkIds },
        });
        if (embeddingError) {
          const { error: cleanupError } = await supabase.storage.from(KNOWLEDGE_BUCKET).remove([storagePath]);
          if (cleanupError) console.error("No se pudo limpiar el archivo después de un error de embeddings:", cleanupError);
          const { error: documentCleanupError } = await supabase
            .from("knowledge_documents")
            .delete()
            .eq("id", documentId);
          if (documentCleanupError) console.error("No se pudo limpiar el registro después de un error de embeddings:", documentCleanupError);
          throw new Error(`Falló la generación de embeddings: ${embeddingError.message}`);
        }
      }
    }
  }

  return document;
}

export async function createKnowledgeConversation(
  companyId: string,
  userId: string,
  title: string,
): Promise<KnowledgeConversation> {
  const { data, error } = await supabase
    .from("knowledge_conversations")
    .insert({ company_id: companyId, user_id: userId, title })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function touchKnowledgeConversation(conversationId: string): Promise<void> {
  const { error } = await supabase
    .from("knowledge_conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId);
  if (error) throw error;
}

export async function saveKnowledgeMessage(input: {
  companyId: string;
  conversationId: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  citations?: KnowledgeCitation[];
}): Promise<KnowledgeMessage> {
  const { data, error } = await supabase
    .from("knowledge_chat_messages")
    .insert({
      company_id: input.companyId,
      conversation_id: input.conversationId,
      user_id: input.userId,
      role: input.role,
      content: input.content,
      citations: input.citations ?? [],
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function askKnowledge(
  query: string,
  conversationId: string,
): Promise<KnowledgeAnswer> {
  const { data, error } = await supabase.functions.invoke("knowledge-assistant", {
    body: { action: "ask", query, conversationId },
  });
  if (error) throw error;
  if (!data || typeof data.answer !== "string" || !Array.isArray(data.citations)) {
    throw new Error("El asistente devolvió una respuesta inválida.");
  }
  return data as KnowledgeAnswer;
}

export async function indexPendingKnowledgeChunks(
  onProgress: (indexedCount: number) => void,
): Promise<boolean> {
  let totalIndexed = 0;

  for (let batchNumber = 0; batchNumber < 100; batchNumber += 1) {
    const { data, error } = await supabase.functions.invoke("knowledge-assistant", {
      body: { action: "index_pending" },
    });
    if (error) throw error;
    if (!data || typeof data.indexed !== "number") {
      throw new Error("La función de indexación devolvió una respuesta inválida.");
    }
    if (data.indexed === 0) return true;

    totalIndexed += data.indexed;
    onProgress(totalIndexed);
    if (data.indexed < 32) return true;
  }

  return false;
}

export async function getKnowledgeFileUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(KNOWLEDGE_BUCKET)
    .createSignedUrl(storagePath, 60 * 5);
  if (error) throw error;
  return data.signedUrl;
}

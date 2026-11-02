import { ChangeEvent, DragEvent, FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Bot,
  ExternalLink,
  FileImage,
  FileText,
  History,
  Layers3,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  Sparkles,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import {
  askKnowledge,
  createKnowledgeConversation,
  getKnowledgeConversations,
  getKnowledgeDocuments,
  getKnowledgeFileUrl,
  getKnowledgeMessages,
  indexPendingKnowledgeChunks,
  saveKnowledgeMessage,
  touchKnowledgeConversation,
  uploadKnowledgeDocument,
  type KnowledgeCitation,
  type KnowledgeConversation,
  type KnowledgeDocument,
  type KnowledgeMessage,
} from "@/services/companyKnowledgeService";
import type { Json } from "@/integrations/supabase/types";

const ACCEPTED_FILE_TYPES = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.json,.png,.jpg,.jpeg,.webp,.gif,.tif,.tiff";

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Error inesperado.";
}

type DisplayCitation = KnowledgeCitation & { reference?: number; chunkIndex?: number };

function readCitations(value: Json): DisplayCitation[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (item === null || Array.isArray(item) || typeof item !== "object") return [];
    const documentId = item.documentId;
    const originalName = item.originalName;
    const storagePath = item.storagePath;
    if (typeof documentId !== "string" || typeof originalName !== "string" || typeof storagePath !== "string") return [];
    return [{
      documentId,
      originalName,
      storagePath,
      reference: typeof item.reference === "number" ? item.reference : undefined,
      chunkIndex: typeof item.chunkIndex === "number" ? item.chunkIndex : undefined,
    }];
  });
}

export default function CompanyKnowledge() {
  const navigate = useNavigate();
  const { user, profile, isLoading: authLoading } = useAuth();
  const companyId = profile?.company_id;
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [conversations, setConversations] = useState<KnowledgeConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<KnowledgeMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexingProgress, setIndexingProgress] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [openingSource, setOpeningSource] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageEndRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  useEffect(() => {
    if (authLoading || !companyId) {
      setIsLoading(false);
      return;
    }
    let isCurrent = true;
    setIsLoading(true);
    Promise.all([getKnowledgeDocuments(companyId), getKnowledgeConversations(companyId)])
      .then(([loadedDocuments, loadedConversations]) => {
        if (!isCurrent) return;
        setDocuments(loadedDocuments);
        setConversations(loadedConversations);
        setActiveConversationId(loadedConversations[0]?.id ?? null);
      })
      .catch((error: Error) => {
        if (isCurrent) toast.error(`No se pudo cargar el conocimiento de la empresa: ${getErrorMessage(error)}`);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [authLoading, companyId]);

  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    let isCurrent = true;
    getKnowledgeMessages(activeConversationId)
      .then((loadedMessages) => {
        if (isCurrent) setMessages(loadedMessages);
      })
      .catch((error: Error) => {
        if (isCurrent) toast.error(`No se pudo abrir el historial: ${error.message}`);
      });
    return () => {
      isCurrent = false;
    };
  }, [activeConversationId]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending]);

  const uploadFiles = useCallback(async (files: FileList | File[]) => {
    if (!companyId || !user) {
      toast.error("Iniciá sesión y seleccioná una empresa antes de subir archivos.");
      return;
    }
    const selectedFiles = Array.from(files);
    if (selectedFiles.length === 0) return;
    setIsUploading(true);
    let successfulUploads = 0;
    for (const file of selectedFiles) {
      try {
        const document = await uploadKnowledgeDocument(file, companyId, user.id);
        setDocuments((current) => [document, ...current]);
        successfulUploads += 1;
      } catch (error) {
        toast.error(`No se pudo subir "${file.name}": ${getErrorMessage(error)}`);
      }
    }
    if (successfulUploads > 0) {
      toast.success(successfulUploads === 1 ? "Archivo agregado al conocimiento de la empresa." : `${successfulUploads} archivos agregados.`);
    }
    setIsUploading(false);
  }, [companyId, user]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void uploadFiles(event.target.files);
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void uploadFiles(event.dataTransfer.files);
  };

  const sendQuestion = async (event?: FormEvent) => {
    event?.preventDefault();
    const prompt = question.trim();
    if (!prompt || !companyId || !user || isSending) return;

    setQuestion("");
    setIsSending(true);
    let conversation = activeConversation;
    let userMessage: KnowledgeMessage | null = null;
    let isNewConversation = false;

    try {
      if (!conversation) {
        conversation = await createKnowledgeConversation(companyId, user.id, prompt.slice(0, 72));
        setConversations((current) => [conversation!, ...current]);
        isNewConversation = true;
      }
      userMessage = await saveKnowledgeMessage({
        companyId,
        conversationId: conversation.id,
        userId: user.id,
        role: "user",
        content: prompt,
      });
      if (!isNewConversation) setMessages((current) => [...current, userMessage!]);

      const response = await askKnowledge(prompt, conversation.id);
      const assistantMessage = await saveKnowledgeMessage({
        companyId,
        conversationId: conversation.id,
        userId: user.id,
        role: "assistant",
        content: response.answer,
        citations: response.citations,
      });
      await touchKnowledgeConversation(conversation.id);
      const updatedMessages = await getKnowledgeMessages(conversation.id);
      setMessages(updatedMessages);
      if (isNewConversation) setActiveConversationId(conversation.id);
      setConversations((current) => current
        .map((item) => item.id === conversation?.id
          ? { ...item, updated_at: assistantMessage.created_at }
          : item)
        .sort((left, right) => right.updated_at.localeCompare(left.updated_at)));
    } catch (error) {
      if (!userMessage) setQuestion(prompt);
      if (isNewConversation && conversation) setActiveConversationId(conversation.id);
      toast.error(`No se pudo completar la consulta: ${getErrorMessage(error)}`);
    } finally {
      setIsSending(false);
    }
  };

  const handleQuestionKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion();
    }
  };

  const openSource = async (citation: KnowledgeCitation) => {
    const sourceWindow = window.open("about:blank", "_blank");
    if (!sourceWindow) {
      toast.error("Permití las ventanas emergentes para abrir el archivo fuente.");
      return;
    }
    sourceWindow.opener = null;
    setOpeningSource(citation.documentId);
    try {
      sourceWindow.location.href = await getKnowledgeFileUrl(citation.storagePath);
    } catch (error) {
      sourceWindow.close();
      toast.error(`No se pudo abrir el archivo fuente: ${getErrorMessage(error)}`);
    } finally {
      setOpeningSource(null);
    }
  };

  const startNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setQuestion("");
  };

  const indexPendingDocuments = async () => {
    setIsIndexing(true);
    setIndexingProgress(0);
    let indexedCount = 0;
    try {
      const finished = await indexPendingKnowledgeChunks((count) => {
        indexedCount = count;
        setIndexingProgress(count);
      });
      if (finished) {
        toast.success(indexedCount > 0
          ? "La búsqueda semántica quedó actualizada."
          : "Todos los fragmentos ya estaban indexados.");
      } else {
        toast.info("Se procesaron 3.200 fragmentos. Volvé a iniciar la indexación para continuar.");
      }
    } catch (error) {
      toast.error(`No se pudo completar la indexación: ${getErrorMessage(error)}`);
    } finally {
      setIsIndexing(false);
    }
  };

  return (
    <AppLayout>
      <main className="mx-auto flex w-full max-w-[1500px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-1 flex items-center gap-2 text-emerald-500">
              <BookOpen className="h-4 w-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">Conocimiento de la empresa</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Documentos y asistente</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Centralizá archivos y consultá su contenido con citas. Las preguntas y fragmentos recuperados se procesan en los proveedores OpenAI y Anthropic configurados en Supabase.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>RAG híbrido con citas documentales</span>
          </div>
        </header>

        {authLoading || isLoading ? (
          <div className="flex min-h-[50vh] items-center justify-center text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando conocimiento…
          </div>
        ) : !user || !companyId ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <AlertCircle className="mx-auto mb-3 h-8 w-8 text-amber-500" />
            <h2 className="font-semibold">No hay una empresa asociada</h2>
            <p className="mt-1 text-sm text-muted-foreground">Iniciá sesión con un usuario vinculado a una empresa para usar este módulo.</p>
            {!user && (
              <Button className="mt-4" onClick={() => navigate("/auth")}>Iniciar sesión</Button>
            )}
          </div>
        ) : (
          <div className="grid min-h-[calc(100vh-210px)] gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
            <aside className="flex flex-col gap-4">
              <section
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-2xl border bg-card p-4 transition-colors ${isDragging ? "border-emerald-500 bg-emerald-500/5" : "border-border"}`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">Archivos de la empresa</h2>
                    <p className="text-xs text-muted-foreground">{documents.length} {documents.length === 1 ? "archivo" : "archivos"}</p>
                  </div>
                  <Button size="sm" onClick={() => fileInputRef.current?.click()} disabled={isUploading} className="gap-2">
                    {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    Subir
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_TYPES}
                    multiple
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>
                {documents.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mb-3 w-full justify-center gap-2 text-xs"
                    onClick={() => void indexPendingDocuments()}
                    disabled={isIndexing || isUploading}
                  >
                    {isIndexing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers3 className="h-3.5 w-3.5" />}
                    {isIndexing ? `Indexando fragmentos (${indexingProgress})…` : "Completar índice semántico"}
                  </Button>
                )}
                <div className="mb-4 rounded-xl border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
                  Arrastrá archivos aquí o usá “Subir”. Máximo 50 MB por archivo.
                </div>
                <div className="max-h-[330px] space-y-2 overflow-y-auto pr-1">
                  {documents.length === 0 ? (
                    <div className="rounded-xl bg-muted/40 p-4 text-center text-xs text-muted-foreground">
                      Todavía no hay documentos. Los originales se guardan de forma privada por empresa.
                    </div>
                  ) : documents.map((document) => (
                    <div key={document.id} className="flex items-start gap-3 rounded-xl border border-border/70 p-3">
                      {document.mime_type.startsWith("image/") ? (
                        <FileImage className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                      ) : (
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium" title={document.original_name}>{document.original_name}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatFileSize(document.size_bytes)} · {new Date(document.created_at).toLocaleDateString("es-AR")}
                        </p>
                        <p className={`mt-1 text-[11px] ${document.extraction_status === "ready" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                          {document.extraction_status === "ready"
                            ? "Texto listo para buscar"
                            : document.extraction_status === "needs_ocr"
                              ? "Guardado; requiere OCR para buscar texto"
                              : "Guardado; formato aún no extraído"}
                        </p>
                      </div>
                      <button
                        type="button"
                        title={`Abrir ${document.original_name}`}
                        onClick={() => void openSource({
                          documentId: document.id,
                          originalName: document.original_name,
                          storagePath: document.storage_path,
                        })}
                        className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                  PDF, Word, Excel, CSV, texto, JSON e imágenes. El índice combina términos y embeddings; PDF, DOCX y Excel se convierten a texto/Markdown. Los escaneos e imágenes requieren OCR.
                </p>
              </section>

              <section className="flex min-h-[200px] flex-1 flex-col rounded-2xl border border-border bg-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-muted-foreground" />
                    <h2 className="font-semibold">Historial de chats</h2>
                  </div>
                  <Button variant="outline" size="sm" onClick={startNewConversation} className="h-8 gap-1.5">
                    <Plus className="h-3.5 w-3.5" /> Nuevo
                  </Button>
                </div>
                <div className="max-h-[280px] space-y-1 overflow-y-auto">
                  {conversations.length === 0 ? (
                    <p className="px-2 py-4 text-center text-xs text-muted-foreground">Tus consultas guardadas aparecerán aquí.</p>
                  ) : conversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => setActiveConversationId(conversation.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                        conversation.id === activeConversationId ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <MessageSquare className="h-4 w-4 shrink-0" />
                      <span className="truncate">{conversation.title}</span>
                    </button>
                  ))}
                </div>
              </section>
            </aside>

            <section className="flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-card">
              <div className="flex items-center gap-3 border-b border-border px-5 py-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{activeConversation?.title ?? "Consulta tus documentos"}</h2>
                  <p className="text-xs text-muted-foreground">RAG: búsqueda semántica + palabras clave con citas</p>
                </div>
                <Search className="h-4 w-4 text-muted-foreground" />
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
                {messages.length === 0 ? (
                  <div className="mx-auto flex min-h-[360px] max-w-lg flex-col items-center justify-center text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500">
                      <BookOpen className="h-7 w-7" />
                    </div>
                    <h3 className="text-lg font-semibold">Preguntá sobre la información cargada</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    La IA combina búsqueda por significado y palabras clave, y cita los fragmentos usados para responder.
                    </p>
                    <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                      Ejemplo: “¿Qué procedimiento describe el archivo?”
                    </p>
                  </div>
                ) : messages.map((message) => {
                  const citations = readCitations(message.citations);
                  return (
                    <article key={message.id} className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                      {message.role === "assistant" && (
                        <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}
                      <div className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        message.role === "user" ? "bg-emerald-600 text-white" : "bg-muted/60 text-foreground"
                      }`}>
                        {message.role === "assistant" ? (
                        <div className="prose prose-sm max-w-none break-words dark:prose-invert prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-blockquote:my-2">
                          <ReactMarkdown>{message.content}</ReactMarkdown>
                        </div>
                        ) : (
                          <p className="whitespace-pre-wrap">{message.content}</p>
                        )}
                        {citations.length > 0 && (
                          <div className="mt-3 space-y-1.5 border-t border-border/70 pt-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Fuentes</p>
                            {citations.map((citation) => (
                              <button
                                key={`${message.id}-${citation.reference ?? citation.documentId}`}
                                type="button"
                                disabled={openingSource === citation.documentId}
                                onClick={() => void openSource(citation)}
                                className="flex max-w-full items-center gap-2 text-left text-xs font-medium text-emerald-700 hover:underline disabled:opacity-60 dark:text-emerald-300"
                              >
                                {openingSource === citation.documentId
                                  ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                  : <Paperclip className="h-3.5 w-3.5 shrink-0" />}
                                <span className="truncate">
                                  {citation.reference ? `[${citation.reference}] ` : ""}
                                  {citation.originalName}
                                  {typeof citation.chunkIndex === "number" ? ` · fragmento ${citation.chunkIndex + 1}` : ""}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {message.role === "user" && (
                        <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <MessageSquare className="h-4 w-4" />
                        </div>
                      )}
                    </article>
                  );
                })}
                {isSending && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Buscando fragmentos en tus archivos…
                  </div>
                )}
                <div ref={messageEndRef} />
              </div>

              <form onSubmit={(event) => void sendQuestion(event)} className="border-t border-border p-4 sm:p-5">
                <div className="flex items-end gap-2">
                  <Textarea
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    onKeyDown={handleQuestionKeyDown}
                    placeholder="Preguntá sobre los documentos…"
                    rows={2}
                    disabled={isSending}
                    className="max-h-40 min-h-[52px] resize-y"
                  />
                  <Button type="submit" size="icon" disabled={!question.trim() || isSending} className="h-11 w-11 shrink-0" aria-label="Enviar consulta">
                    {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">Enter para enviar · Shift+Enter para una nueva línea · Respuestas basadas en documentos con citas</p>
              </form>
            </section>
          </div>
        )}
      </main>
    </AppLayout>
  );
}

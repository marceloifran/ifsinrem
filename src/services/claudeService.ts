import { supabase } from "@/integrations/supabase/client";

export interface ClaudeAssistantResponse {
  text: string;
  pendingAction?: {
    type: string;
    args: Record<string, unknown>;
  } | null;
}

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function queryClaudeAssistant(
  userPrompt: string,
  conversationHistory: ChatMessage[] = [],
): Promise<ClaudeAssistantResponse> {
  const { data, error } = await supabase.functions.invoke("ai-assistant", {
    body: {
      messages: [
        ...conversationHistory.slice(-8),
        { role: "user", content: userPrompt },
      ],
    },
  });

  if (error) throw error;
  if (!data || typeof data.response !== "string") {
    throw new Error("El asistente devolvió una respuesta inválida.");
  }

  return {
    text: data.response,
    pendingAction: data.pendingAction ?? null,
  };
}

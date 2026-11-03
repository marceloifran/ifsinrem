import { supabase } from "@/integrations/supabase/client";

export async function getProfileNames(userIds: Array<string | null | undefined>): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(userIds.filter((id): id is string => !!id))];
  if (uniqueIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, name")
    .in("id", uniqueIds);

  if (error) {
    throw new Error(`Error al obtener los nombres de responsables: ${error.message}`);
  }

  return new Map((data || []).map((profile) => [profile.id, profile.name]));
}

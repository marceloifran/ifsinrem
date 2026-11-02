CREATE TABLE public.knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 52428800),
  storage_path TEXT NOT NULL UNIQUE,
  extracted_markdown TEXT,
  extraction_status TEXT NOT NULL DEFAULT 'unsupported'
    CHECK (extraction_status IN ('ready', 'needs_ocr', 'unsupported')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX knowledge_documents_company_created_idx
  ON public.knowledge_documents(company_id, created_at DESC);

CREATE TABLE public.knowledge_document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  content TEXT NOT NULL,
  search_vector TSVECTOR GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, content)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (document_id, chunk_index)
);

CREATE INDEX knowledge_document_chunks_search_idx
  ON public.knowledge_document_chunks USING GIN(search_vector);

CREATE INDEX knowledge_document_chunks_company_idx
  ON public.knowledge_document_chunks(company_id, document_id);

CREATE TABLE public.knowledge_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Nueva conversación',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX knowledge_conversations_user_updated_idx
  ON public.knowledge_conversations(user_id, updated_at DESC);

CREATE TABLE public.knowledge_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.knowledge_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX knowledge_chat_messages_conversation_idx
  ON public.knowledge_chat_messages(conversation_id, created_at);

ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view knowledge documents"
  ON public.knowledge_documents FOR SELECT TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Company members can upload knowledge documents"
  ON public.knowledge_documents FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Uploaders and company admins can delete knowledge documents"
  ON public.knowledge_documents FOR DELETE TO authenticated
  USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND (
      uploaded_by = auth.uid()
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'owner'::public.app_role)
    )
  );

CREATE POLICY "Company members can view knowledge chunks"
  ON public.knowledge_document_chunks FOR SELECT TO authenticated
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Company members can insert knowledge chunks"
  ON public.knowledge_document_chunks FOR INSERT TO authenticated
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.knowledge_documents document
      WHERE document.id = knowledge_document_chunks.document_id
        AND document.company_id = knowledge_document_chunks.company_id
    )
  );

CREATE POLICY "Company members can manage their conversations"
  ON public.knowledge_conversations FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Company members can create conversations"
  ON public.knowledge_conversations FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Users can update their conversations"
  ON public.knowledge_conversations FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Users can delete their conversations"
  ON public.knowledge_conversations FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Users can view their chat messages"
  ON public.knowledge_chat_messages FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Users can create their chat messages"
  ON public.knowledge_chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.knowledge_conversations c
      WHERE c.id = knowledge_chat_messages.conversation_id
        AND c.user_id = auth.uid()
        AND c.company_id = knowledge_chat_messages.company_id
    )
  );

CREATE OR REPLACE FUNCTION public.search_knowledge_chunks(search_query TEXT, result_limit INTEGER DEFAULT 5)
RETURNS TABLE (
  document_id UUID,
  original_name TEXT,
  storage_path TEXT,
  content TEXT,
  score REAL
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH normalized_query AS (
    SELECT ARRAY(
      SELECT term
      FROM unnest(
        regexp_split_to_array(
          regexp_replace(lower(search_query), '[^[:alnum:]_]+', ' ', 'g'),
          '\s+'
        )
      ) AS token(term)
      WHERE length(token.term) >= 3
    ) AS terms
  ),
  parsed_query AS (
    SELECT CASE
      WHEN cardinality(terms) = 0 THEN plainto_tsquery('simple', search_query)
      ELSE to_tsquery('simple', array_to_string(terms, ' | '))
    END AS tsquery
    FROM normalized_query
  )
  SELECT
    chunk.document_id,
    document.original_name,
    document.storage_path,
    chunk.content,
    ts_rank_cd(chunk.search_vector, parsed_query.tsquery) AS score
  FROM public.knowledge_document_chunks AS chunk
  JOIN public.knowledge_documents AS document ON document.id = chunk.document_id
  CROSS JOIN parsed_query
  WHERE chunk.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND chunk.search_vector @@ parsed_query.tsquery
  ORDER BY score DESC
  LIMIT LEAST(GREATEST(result_limit, 1), 10);
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'company-knowledge',
  'company-knowledge',
  false,
  52428800,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/tiff'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Company members can read knowledge files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'company-knowledge'
    AND (storage.foldername(name))[1] IN (
      SELECT company_id::TEXT FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Company members can upload knowledge files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'company-knowledge'
    AND (storage.foldername(name))[1] IN (
      SELECT company_id::TEXT FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Uploaders and company admins can delete knowledge files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'company-knowledge'
    AND (storage.foldername(name))[1] IN (
      SELECT company_id::TEXT FROM public.profiles WHERE id = auth.uid()
    )
    AND (
      owner_id = auth.uid()::TEXT
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'owner'::public.app_role)
    )
  );

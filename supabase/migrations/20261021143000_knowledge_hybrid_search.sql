CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

ALTER TABLE public.knowledge_document_chunks
  ADD COLUMN embedding extensions.vector(1536);

CREATE INDEX knowledge_document_chunks_embedding_idx
  ON public.knowledge_document_chunks
  USING hnsw (embedding extensions.vector_cosine_ops)
  WHERE embedding IS NOT NULL;

GRANT USAGE ON SCHEMA extensions TO authenticated;

CREATE OR REPLACE FUNCTION public.search_knowledge_hybrid(
  search_query TEXT,
  query_embedding extensions.vector(1536),
  result_limit INTEGER DEFAULT 8
)
RETURNS TABLE (
  chunk_id UUID,
  document_id UUID,
  chunk_index INTEGER,
  original_name TEXT,
  storage_path TEXT,
  content TEXT,
  score DOUBLE PRECISION,
  keyword_rank BIGINT,
  semantic_rank BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH normalized_query AS (
    SELECT ARRAY(
      SELECT token.term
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
  ),
  accessible_chunks AS (
    SELECT
      chunk.id,
      chunk.document_id,
      chunk.chunk_index,
      chunk.content,
      chunk.search_vector,
      chunk.embedding
    FROM public.knowledge_document_chunks AS chunk
    WHERE chunk.company_id IN (
      SELECT profile.company_id
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()
    )
  ),
  keyword_candidates AS (
    SELECT
      chunk.id,
      row_number() OVER (
        ORDER BY ts_rank_cd(chunk.search_vector, parsed_query.tsquery) DESC
      ) AS candidate_rank
    FROM accessible_chunks AS chunk
    CROSS JOIN parsed_query
    WHERE chunk.search_vector @@ parsed_query.tsquery
    ORDER BY candidate_rank
    LIMIT 30
  ),
  semantic_candidates AS (
    SELECT
      chunk.id,
      row_number() OVER (ORDER BY chunk.embedding <=> query_embedding) AS candidate_rank
    FROM accessible_chunks AS chunk
    WHERE chunk.embedding IS NOT NULL
      AND (chunk.embedding <=> query_embedding) <= 0.55
    ORDER BY chunk.embedding <=> query_embedding
    LIMIT 30
  ),
  fused_candidates AS (
    SELECT
      COALESCE(keyword.id, semantic.id) AS id,
      keyword.candidate_rank AS keyword_rank,
      semantic.candidate_rank AS semantic_rank,
      (
        COALESCE(1.0 / (60 + keyword.candidate_rank), 0)
        + COALESCE(1.0 / (60 + semantic.candidate_rank), 0)
      )::DOUBLE PRECISION AS score
    FROM keyword_candidates AS keyword
    FULL OUTER JOIN semantic_candidates AS semantic ON semantic.id = keyword.id
  )
  SELECT
    chunk.id AS chunk_id,
    chunk.document_id,
    chunk.chunk_index,
    document.original_name,
    document.storage_path,
    chunk.content,
    fused.score,
    fused.keyword_rank,
    fused.semantic_rank
  FROM fused_candidates AS fused
  JOIN accessible_chunks AS chunk ON chunk.id = fused.id
  JOIN public.knowledge_documents AS document ON document.id = chunk.document_id
  ORDER BY fused.score DESC
  LIMIT LEAST(GREATEST(result_limit, 1), 12);
$$;

GRANT EXECUTE ON FUNCTION public.search_knowledge_hybrid(TEXT, extensions.vector, INTEGER)
  TO authenticated;

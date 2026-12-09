CREATE TABLE IF NOT EXISTS change_logs (
  id BIGSERIAL PRIMARY KEY,
  "entityType" VARCHAR(16) NOT NULL,
  "entityId" BIGINT NOT NULL,
  action VARCHAR(16) NOT NULL,
  "userId" INTEGER,
  "changedAt" BIGINT NOT NULL,
  title VARCHAR(500),
  changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS change_logs_entity_changed_at_idx
  ON change_logs ("entityType", "entityId", "changedAt" DESC);

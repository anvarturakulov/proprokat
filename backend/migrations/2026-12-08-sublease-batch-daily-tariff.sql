ALTER TABLE sublease_tool_open_batches ADD COLUMN IF NOT EXISTS "dailyTariff" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE sublease_tool_open_batches ADD COLUMN IF NOT EXISTS "toolCategory" VARCHAR(32);
ALTER TABLE sublease_tool_open_batches ADD COLUMN IF NOT EXISTS "tariffIsDaily" BOOLEAN NOT NULL DEFAULT false;

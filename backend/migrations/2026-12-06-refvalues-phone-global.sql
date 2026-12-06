ALTER TABLE refvalues ADD COLUMN IF NOT EXISTS "phoneGlobal" VARCHAR(255);

UPDATE refvalues
SET "phoneGlobal" = phone
WHERE phone IS NOT NULL
  AND btrim(phone) <> ''
  AND ("phoneGlobal" IS NULL OR btrim("phoneGlobal") = '');

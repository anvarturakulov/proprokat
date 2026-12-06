ALTER TABLE refvalues ADD COLUMN IF NOT EXISTS "responsibleForElectricTools" BOOLEAN DEFAULT false;
ALTER TABLE refvalues ADD COLUMN IF NOT EXISTS "responsibleForConstructionTools" BOOLEAN DEFAULT false;

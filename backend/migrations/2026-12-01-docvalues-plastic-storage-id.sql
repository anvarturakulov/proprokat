-- Sequelize ожидает camelCase "plasticStorageId" (как остальные колонки docvalues).
-- Некавыченный ADD COLUMN сворачивает имя в plasticstorageid, и INSERT падает.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'plasticstorageid'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'plasticStorageId'
  ) THEN
    ALTER TABLE docvalues RENAME COLUMN plasticstorageid TO "plasticStorageId";
  ELSIF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'plasticStorageId'
  ) THEN
    ALTER TABLE docvalues ADD COLUMN "plasticStorageId" INTEGER;
  END IF;
END $$;

-- Sequelize ожидает camelCase "bankPayment" и "bankStorageId".
-- Некавыченный ADD COLUMN сворачивает имя, и INSERT падает.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'bankpayment'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'bankPayment'
  ) THEN
    ALTER TABLE docvalues RENAME COLUMN bankpayment TO "bankPayment";
  ELSIF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'bankPayment'
  ) THEN
    ALTER TABLE docvalues ADD COLUMN "bankPayment" DECIMAL(15, 2);
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'bankstorageid'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'bankStorageId'
  ) THEN
    ALTER TABLE docvalues RENAME COLUMN bankstorageid TO "bankStorageId";
  ELSIF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'bankStorageId'
  ) THEN
    ALTER TABLE docvalues ADD COLUMN "bankStorageId" INTEGER;
  END IF;
END $$;

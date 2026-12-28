-- Телефон водителя в шапке передачи/получения инструментов.
-- Имя в кавычках: Sequelize ждёт camelCase "driverPhone".
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'driverPhone'
  ) THEN
    ALTER TABLE docvalues ADD COLUMN "driverPhone" VARCHAR(255);
  END IF;
END $$;

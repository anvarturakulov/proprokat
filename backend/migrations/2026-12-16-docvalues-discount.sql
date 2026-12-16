-- Скидка в шапке «Пул кирими». Имя в кавычках: Sequelize ждёт camelCase "discount".
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'docvalues'
      AND column_name = 'discount'
  ) THEN
    ALTER TABLE docvalues ADD COLUMN "discount" DECIMAL(15, 2);
  END IF;
END $$;

-- Документ ConcreteWork и процент сотрудника от выручки.
-- ADD VALUE в транзакции допустим с PostgreSQL 12 и не используется в этом же файле.

ALTER TYPE "enum_documents_documentType" ADD VALUE IF NOT EXISTS 'ConcreteWork';
ALTER TYPE "enum_documents_documentTypeForSender" ADD VALUE IF NOT EXISTS 'ConcreteWork';
ALTER TYPE "enum_documents_documentTypeForReceiver" ADD VALUE IF NOT EXISTS 'ConcreteWork';
ALTER TYPE "enum_entries_documentType" ADD VALUE IF NOT EXISTS 'ConcreteWork';

ALTER TABLE docvalues ADD COLUMN IF NOT EXISTS "revenuePercent" DECIMAL(5, 2);

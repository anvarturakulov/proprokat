// import * as nodeCrypto from 'crypto';
// (global as any).nodeCrypto = nodeCrypto;
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as bodyParser from "body-parser";
import { AllExceptionsFilter } from "./common/filters/http-exception.filter";
import helmet from "helmet";

async function start() {
  // Встроенный парсер выключен: свой JSON-разбор ставится ниже одним слоем.
  // Нельзя вешать bodyParser.json() отдельно — функция называется jsonParser,
  // и Nest тогда не разбирает JSON на остальных маршрутах.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.set("trust proxy", 1);

  const configService = app.get(ConfigService);
  const PORT = configService.get("PORT") || 7006;
  // Bind host (set HOST=127.0.0.1 in production to avoid exposing port publicly)
  const HOST = configService.get("HOST") || process.env.HOST || "0.0.0.0";
  const NODE_ENV = process.env.NODE_ENV || "development";

  // Настройки для HTTPS в продакшене
  const isProduction = NODE_ENV === "production";

  // Проверяем загрузку конфигурации
  console.log("🔧 Environment:", process.env.NODE_ENV || "development");
  console.log(
    "🔧 Database:",
    configService.get("DB_DATABASE") || configService.get("POSTGRES_DB"),
  );
  console.log("🔧 Server Port:", PORT);
  console.log("🔧 Server Host:", HOST);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" }, // разрешает отдавать изображения из /upload
    }),
  );

  app.setGlobalPrefix("api");
  // Сначала process.env — значение из PM2/systemd не должно проигрывать .production.env в ConfigService
  const corsFromEnv =
    process.env.CORS_ORIGINS || configService.get<string>("CORS_ORIGINS") || "";
  const defaultCorsOrigins = [
    "http://localhost:3001",
    "https://proprokat.kord.uz",
    "http://proprokat.kord.uz",
    "https://www.proprokat.kord.uz",
    "http://www.proprokat.kord.uz",
  ];
  const corsOrigins = corsFromEnv
    ? corsFromEnv
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean)
    : defaultCorsOrigins;
  console.log("🔧 CORS origins:", corsOrigins.join(", "));
  app.enableCors({
    // Dev-only relaxed CORS for ngrok/Telegram WebView debugging.
    // Production keeps strict allowlist.
    origin: NODE_ENV === "development" ? true : corsOrigins,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
      "x-enterprise-id",
      "X-Enterprise-Id",
      "ngrok-skip-browser-warning",
    ],
  });

  // Middleware для ISAPI endpoints - читаем raw binary body для multipart/form-data с изображениями
  app.use("/api/isapi/event", bodyParser.raw({ type: "*/*", limit: "10mb" }));

  // Один JSON-парсер на запрос. 10mb только у сохранения документа,
  // остальные адреса — 100kb, как раньше.
  const jsonBody10mb = bodyParser.json({ limit: "10mb" });
  const jsonBody100kb = bodyParser.json({ limit: "100kb" });
  app.use((req, res, next) => {
    const path = (req.originalUrl || req.url || "").split("?")[0];
    const isLargeDocumentSave =
      (req.method === "POST" &&
        (path === "/api/documents/create" ||
          path.startsWith("/api/documents/create/"))) ||
      (req.method === "PATCH" &&
        (path === "/api/documents/update" ||
          path.startsWith("/api/documents/update/")));
    return (isLargeDocumentSave ? jsonBody10mb : jsonBody100kb)(req, res, next);
  });
  app.use(bodyParser.urlencoded({ extended: true, limit: "100kb" }));
  if (process.env.SWAGGER_ENABLED === "true") {
    const config = new DocumentBuilder()
      .setTitle("Backend - KORD ERP - Proprokat")
      .setDescription("REST API - documentation")
      .setVersion("1.0.0")
      .addTag("Kord ERP")
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("api/docs", app, document);
  }

  // app.useGlobalGuards(JwtAuthGuard)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Глобальный обработчик исключений для единообразного формата ошибок
  app.useGlobalFilters(new AllExceptionsFilter());

  await app.listen(PORT, HOST);
}

start();

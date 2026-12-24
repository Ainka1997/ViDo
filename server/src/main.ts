import * as fs from 'node:fs';
import * as path from 'node:path';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';

/** Load key=value pairs from server/.env without overwriting real process env vars. */
function loadServerEnv(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '../.env'),
  ];
  const envPath = candidates.find((p) => fs.existsSync(p));
  if (!envPath) return;

  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadServerEnv();

async function bootstrap() {
  const logger = new Logger('ViDoBootstrap');
  const app = await NestFactory.create(AppModule);

  // Enable CORS for frontend Vite dev server (port 5173) and any local client
  app.enableCors({
    origin: true,
    credentials: true,
  });

  const port = process.env.PORT || 3001;
  await app.listen(port);
  logger.log(`\x1b[32m[ViDo NestJS]\x1b[0m Server running at http://localhost:${port}`);
  logger.log(`\x1b[36m[ViDo SSE]\x1b[0m Real-time event stream active on http://localhost:${port}/api/events/stream`);
}

bootstrap();

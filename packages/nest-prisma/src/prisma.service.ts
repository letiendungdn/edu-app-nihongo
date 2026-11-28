import { Injectable, OnModuleInit } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    const logger = new Logger(PrismaService.name);
    const attempts = Number(process.env.DB_CONNECT_ATTEMPTS ?? 30);
    const delayMs = Number(process.env.DB_CONNECT_DELAY_MS ?? 1000);
    let lastError: unknown;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await this.$connect();
        logger.log(`Database connected (attempt ${attempt}/${attempts})`);
        return;
      } catch (error) {
        lastError = error;
        if (attempt < attempts) {
          logger.warn(
            `Database unavailable (attempt ${attempt}/${attempts}); retrying in ${delayMs}ms`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    throw lastError;
  }
}

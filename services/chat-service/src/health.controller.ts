import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "@app/prisma";

@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("live")
  live() {
    return { status: "ok", service: "chat-service" };
  }

  @Get("ready")
  async ready() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: "ready", service: "chat-service" };
  }
}

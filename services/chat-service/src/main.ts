import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.use("/api", (req: any, res: any, next: () => void) => {
    const expected = process.env.INTERNAL_CHAT_TOKEN ?? "";
    const provided = req.headers["x-internal-chat-token"];
    if (expected && provided !== expected) {
      res.status(401).json({ message: "Unauthorized internal chat request" });
      return;
    }
    next();
  });
  const port = Number(process.env.CHAT_HTTP_PORT ?? 3003);
  await app.listen(port, "0.0.0.0");
  new Logger("ChatService").log(`Chat service listening on :${port}`);
}

bootstrap().catch((error) => {
  console.error("Chat service failed to start", error);
  process.exit(1);
});

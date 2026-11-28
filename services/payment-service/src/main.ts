import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    if (req.path === "/webhooks/stripe") {
      next();
      return;
    }
    const expected = process.env.INTERNAL_PAYMENT_TOKEN ?? "";
    const provided = req.get("x-internal-payment-token");
    if (expected && provided !== expected) {
      res.status(401).json({ message: "Unauthorized internal request" });
      return;
    }
    next();
  });

  const port = Number(process.env.PAYMENT_HTTP_PORT ?? 3001);
  await app.listen(port, "0.0.0.0");
  new Logger("PaymentService").log(`Payment service listening on :${port}`);
}

bootstrap().catch((error) => {
  console.error("Payment service failed to start", error);
  process.exit(1);
});

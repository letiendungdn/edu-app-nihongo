import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  app.use("/api", (req: { method: string; path: string; headers: Record<string, string | string[] | undefined> }, res: any, next: () => void) => {
    if (req.path === "/webhooks/stripe") return next();
    const expected = process.env.INTERNAL_PAYMENT_TOKEN ?? "";
    const provided = req.headers["x-internal-payment-token"];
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

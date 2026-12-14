import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { CircuitBreaker } from "@app/common/grpc/circuit-breaker";

@Injectable()
export class PaymentClientService {
  private readonly baseUrl: string;
  private readonly internalToken: string;
  private readonly timeoutMs: number;
  private readonly breaker = new CircuitBreaker();

  constructor(config: ConfigService) {
    this.baseUrl =
      config.get<string>("PAYMENT_SERVICE_URL") ??
      process.env.PAYMENT_SERVICE_URL ??
      "http://localhost:3001";
    this.internalToken =
      config.get<string>("INTERNAL_PAYMENT_TOKEN") ??
      process.env.INTERNAL_PAYMENT_TOKEN ??
      "";
    this.timeoutMs = Number(process.env.PAYMENT_SERVICE_TIMEOUT_MS ?? 10_000);
  }

  private throwUpstream(status: number, message: string): never {
    if (status === 400) throw new BadRequestException(message);
    if (status === 401) throw new UnauthorizedException(message);
    if (status === 403) throw new ForbiddenException(message);
    if (status === 404) throw new NotFoundException(message);
    if (status === 409) throw new ConflictException(message);
    if (status === 503) throw new ServiceUnavailableException(message);
    throw new BadGatewayException(message);
  }

  async request(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    options: {
      user?: { id: number; role: string };
      body?: unknown;
      query?: Record<string, string | number | boolean | undefined>;
    } = {},
  ): Promise<unknown> {
    if (!this.breaker.tryAcquire()) {
      throw new ServiceUnavailableException(
        "Payment service temporarily unavailable",
      );
    }
    const url = new URL(path.replace(/^\/+/, ""), `${this.baseUrl}/`);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          "x-internal-payment-token": this.internalToken,
          ...(options.user
            ? {
                "x-user-id": String(options.user.id),
                "x-user-role": options.user.role,
              }
            : {}),
        },
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch (error) {
      this.breaker.recordFailure();
      if (error instanceof Error && error.name === "AbortError") {
        throw new ServiceUnavailableException("Payment service timeout");
      }
      throw new ServiceUnavailableException("Payment service unavailable");
    } finally {
      clearTimeout(timeout);
    }

    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      if (response.status >= 500) this.breaker.recordFailure();
      else this.breaker.recordSuccess();
      const message =
        typeof data === "object" &&
        data !== null &&
        "message" in data &&
        typeof data.message === "string"
          ? data.message
          : `Payment service returned ${response.status}`;
      this.throwUpstream(response.status, message);
    }
    this.breaker.recordSuccess();
    return data;
  }

  async webhook(
    path: string,
    rawBody: Uint8Array,
    headers: Record<string, string | undefined>,
  ): Promise<unknown> {
    if (!this.breaker.tryAcquire()) {
      throw new ServiceUnavailableException(
        "Payment service temporarily unavailable",
      );
    }
    const url = new URL(path.replace(/^\/+/, ""), `${this.baseUrl}/`);
    const bytes = new Uint8Array(rawBody.byteLength);
    bytes.set(rawBody);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          "stripe-signature": headers["stripe-signature"] ?? "",
          "x-internal-payment-token": this.internalToken,
        },
        body: new Blob([bytes], { type: "application/json" }),
      });
    } catch (error) {
      this.breaker.recordFailure();
      if (error instanceof Error && error.name === "AbortError") {
        throw new ServiceUnavailableException("Payment service timeout");
      }
      throw new ServiceUnavailableException("Payment service unavailable");
    } finally {
      clearTimeout(timeout);
    }

    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      if (response.status >= 500) this.breaker.recordFailure();
      else this.breaker.recordSuccess();
      this.throwUpstream(
        response.status,
        typeof data === "object" &&
          data !== null &&
          "message" in data &&
          typeof data.message === "string"
          ? data.message
          : `Payment service returned ${response.status}`,
      );
    }
    this.breaker.recordSuccess();
    return data;
  }
}

import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { CircuitBreaker } from "@app/common/grpc/circuit-breaker";

@Injectable()
export class ChatClientService {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly breaker = new CircuitBreaker();

  constructor(config: ConfigService) {
    this.baseUrl =
      config.get<string>("CHAT_SERVICE_URL") ??
      process.env.CHAT_SERVICE_URL ??
      "http://localhost:3003";
    this.token =
      config.get<string>("INTERNAL_CHAT_TOKEN") ??
      process.env.INTERNAL_CHAT_TOKEN ??
      "";
    this.timeoutMs = Number(process.env.CHAT_SERVICE_TIMEOUT_MS ?? 10_000);
  }

  private throwUpstream(status: number, message: string): never {
    if (status === 400) throw new BadRequestException(message);
    if (status === 401) throw new UnauthorizedException(message);
    if (status === 403) throw new ForbiddenException(message);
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
        "Chat service temporarily unavailable",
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
          "x-internal-chat-token": this.token,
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
        throw new ServiceUnavailableException("Chat service timeout");
      }
      throw new ServiceUnavailableException("Chat service unavailable");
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
          : `Chat service returned ${response.status}`;
      this.throwUpstream(response.status, message);
    }
    this.breaker.recordSuccess();
    return data;
  }
}

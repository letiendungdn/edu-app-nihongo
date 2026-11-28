import { ConfigService } from "@nestjs/config";
import { ServiceUnavailableException } from "@nestjs/common";
import { PaymentClientService } from "./payment-client.service";

describe("PaymentClientService", () => {
  afterEach(() => jest.restoreAllMocks());

  it("forwards user context and returns JSON", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = new PaymentClientService(
      new ConfigService({
        PAYMENT_SERVICE_URL: "http://payment.test",
        INTERNAL_PAYMENT_TOKEN: "secret",
      }),
    );

    await expect(
      client.request("GET", "/api/payments/me", {
        user: { id: 7, role: "USER" },
      }),
    ).resolves.toEqual({ items: [] });

    const [url, init] = fetchMock.mock.calls[0];
    const requestUrl =
      typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    expect(requestUrl).toBe("http://payment.test/api/payments/me");
    expect(init?.headers).toMatchObject({
      "x-internal-payment-token": "secret",
      "x-user-id": "7",
      "x-user-role": "USER",
    });
  });

  it("maps unavailable upstream to 503", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("ECONNREFUSED"));
    const client = new PaymentClientService(
      new ConfigService({ PAYMENT_SERVICE_URL: "http://payment.test" }),
    );

    await expect(
      client.request("GET", "/api/subscriptions/plans"),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("opens the circuit after repeated upstream failures", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("ECONNREFUSED"));
    const client = new PaymentClientService(
      new ConfigService({ PAYMENT_SERVICE_URL: "http://payment.test" }),
    );

    for (let i = 0; i < 10; i++) {
      await expect(
        client.request("GET", "/api/subscriptions/plans"),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    }
    await expect(
      client.request("GET", "/api/subscriptions/plans"),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

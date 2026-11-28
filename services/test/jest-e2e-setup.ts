import "@grpc/grpc-js";
import "@grpc/proto-loader";

process.env.STRIPE_SECRET_KEY ??= "sk_test_ci";
process.env.GEMINI_API_KEY ??= "test-key";
process.env.MONGODB_ENABLED = "off";

// jose chỉ có bản ESM — Jest (CommonJS) không parse được. E2E đăng ký/đăng nhập dùng JWT local, không gọi OIDC.
jest.mock("jose", () => ({
  createRemoteJWKSet: jest.fn(),
  jwtVerify: jest.fn(),
}));

const originalFetch = globalThis.fetch;
globalThis.fetch = async (
  input: string | URL | Request,
  init?: RequestInit,
) => {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  if (!url.includes("localhost:3001") && !url.includes("localhost:3003")) {
    return originalFetch(input, init);
  }
  const requestUrl = new URL(url);

  if (url.includes("/api/subscriptions/plans")) {
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  if (
    /^\/api\/marketplace\/coaches\/\d+\/availability$/.test(requestUrl.pathname)
  ) {
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  if (requestUrl.pathname === "/api/marketplace/coaches") {
    return new Response(
      JSON.stringify({
        items: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }
  if (url.includes("/api/notifications")) {
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

import { ConfigService } from "@nestjs/config";
import { ChatClientService } from "./chat-client.service";

describe("ChatClientService", () => {
  afterEach(() => jest.restoreAllMocks());

  it("forwards user context and query parameters", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = new ChatClientService(
      new ConfigService({
        CHAT_SERVICE_URL: "http://chat.test",
        INTERNAL_CHAT_TOKEN: "secret",
      }),
    );

    await client.request("GET", "/api/community/users", {
      user: { id: 9, role: "USER" },
      query: { q: "linh" },
    });

    const [url, init] = fetchMock.mock.calls[0];
    const requestUrl =
      typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    expect(requestUrl).toBe("http://chat.test/api/community/users?q=linh");
    expect(init?.headers).toMatchObject({
      "x-internal-chat-token": "secret",
      "x-user-id": "9",
      "x-user-role": "USER",
    });
  });
});

import axios from "axios";
import nock from "nock";
import { UpsTokenManager } from "../../../src/carriers/ups/auth/TokenManager";
import {
  CarrierError,
  CarrierErrorCode,
} from "../../../src/errors/CarrierError";

const BASE_URL = "https://onlinetools.ups.com";
const CLIENT_ID = "test-client-id";
const CLIENT_SECRET = "test-client-secret";

function createTokenManager() {
  const httpClient = axios.create({ baseURL: BASE_URL });
  return new UpsTokenManager({
    httpClient,
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
  });
}

function stubTokenEndpoint(
  response: { access_token: string; expires_in: number; token_type: string },
  statusCode = 200
) {
  return nock(BASE_URL)
    .post("/security/v1/oauth/token", "grant_type=client_credentials")
    .reply(statusCode, response);
}

beforeEach(() => {
  nock.cleanAll();
});

afterAll(() => {
  nock.abortPendingRequests();
  nock.restore();
});

describe("UpsTokenManager", () => {
  it("fetches token on first call and returns access_token value", async () => {
    const scope = stubTokenEndpoint({
      access_token: "tok_abc123",
      expires_in: 3600,
      token_type: "Bearer",
    });

    const tm = createTokenManager();
    const token = await tm.getToken();

    expect(token).toEqual("tok_abc123");
    expect(scope.isDone()).toBe(true);
  });

  it("reuses cached token on second call without making another HTTP request", async () => {
    nock(BASE_URL)
      .post("/security/v1/oauth/token", "grant_type=client_credentials")
      .times(1)
      .reply(200, {
        access_token: "tok_cached",
        expires_in: 3600,
        token_type: "Bearer",
      });

    const tm = createTokenManager();
    const token1 = await tm.getToken();
    const token2 = await tm.getToken();

    expect(token1).toEqual("tok_cached");
    expect(token2).toEqual("tok_cached");
  });

  it("refreshes token when cached token is within 60 seconds of expiry", async () => {
    // First call: token that expires in 30 seconds (within the 60s buffer)
    const scope1 = stubTokenEndpoint({
      access_token: "tok_expiring",
      expires_in: 30,
      token_type: "Bearer",
    });

    const tm = createTokenManager();
    const token1 = await tm.getToken();
    expect(token1).toEqual("tok_expiring");
    expect(scope1.isDone()).toBe(true);

    // Second call should fetch again because 30s < 60s buffer
    const scope2 = stubTokenEndpoint({
      access_token: "tok_refreshed",
      expires_in: 3600,
      token_type: "Bearer",
    });

    const token2 = await tm.getToken();
    expect(token2).toEqual("tok_refreshed");
    expect(scope2.isDone()).toBe(true);
  });

  it("throws CarrierError with code AUTH_FAILED on 401 response", async () => {
    nock(BASE_URL)
      .post("/security/v1/oauth/token", "grant_type=client_credentials")
      .reply(401, { error: "invalid_client" });

    const tm = createTokenManager();

    await expect(tm.getToken()).rejects.toMatchObject({
      code: CarrierErrorCode.AUTH_FAILED,
      carrier: "UPS",
      statusCode: 401,
    });
  });

  it("throws CarrierError with code NETWORK_TIMEOUT on request timeout", async () => {
    nock(BASE_URL)
      .post("/security/v1/oauth/token", "grant_type=client_credentials")
      .delayConnection(5000)
      .reply(200, {
        access_token: "tok_delayed",
        expires_in: 3600,
        token_type: "Bearer",
      });

    const httpClient = axios.create({ baseURL: BASE_URL, timeout: 100 });
    const tm = new UpsTokenManager({
      httpClient,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
    });

    await expect(tm.getToken()).rejects.toMatchObject({
      code: CarrierErrorCode.NETWORK_TIMEOUT,
      carrier: "UPS",
      retryable: true,
    });
  }, 10000);
});

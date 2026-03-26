import axios from "axios";
import nock from "nock";
import { UpsTokenManager } from "../../../src/carriers/ups/auth/TokenManager";
import { upsGetRates } from "../../../src/carriers/ups/operations/getRates";
import {
  CarrierError,
  CarrierErrorCode,
} from "../../../src/errors/CarrierError";
import type { RateRequest } from "../../../src/types";

const BASE_URL = "https://onlinetools.ups.com";
const CLIENT_ID = "test-client-id";
const CLIENT_SECRET = "test-client-secret";

const upsConfig = {
  baseUrl: BASE_URL,
  timeoutMs: 10000,
};

function createTestDeps() {
  const httpClient = axios.create({ baseURL: BASE_URL });
  const tokenManager = new UpsTokenManager({
    httpClient,
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
  });
  return { httpClient, tokenManager };
}

function stubAuth() {
  return nock(BASE_URL)
    .post("/security/v1/oauth/token", "grant_type=client_credentials")
    .reply(200, {
      access_token: "tok_test",
      expires_in: 3600,
      token_type: "Bearer",
    });
}

const validRequest: RateRequest = {
  origin: {
    name: "Sender Co",
    line1: "123 Main St",
    city: "Atlanta",
    stateCode: "GA",
    postalCode: "30301",
    countryCode: "US",
  },
  destination: {
    name: "Receiver Inc",
    line1: "456 Oak Ave",
    city: "New York",
    stateCode: "NY",
    postalCode: "10001",
    countryCode: "US",
  },
  packages: [
    {
      weightLbs: 5,
      lengthIn: 10,
      widthIn: 8,
      heightIn: 6,
    },
  ],
};

const threeServiceResponse = {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: "1", Description: "Success" },
    },
    RatedShipment: [
      {
        Service: { Code: "03" },
        TotalCharges: { MonetaryValue: "12.50", CurrencyCode: "USD" },
        TimeInTransit: {
          ServiceSummary: {
            EstimatedArrival: { BusinessDaysInTransit: "5" },
          },
        },
      },
      {
        Service: { Code: "02" },
        TotalCharges: { MonetaryValue: "24.75", CurrencyCode: "USD" },
        GuaranteedDelivery: { BusinessDaysInTransit: "2" },
      },
      {
        Service: { Code: "01" },
        TotalCharges: { MonetaryValue: "45.00", CurrencyCode: "USD" },
        GuaranteedDelivery: { BusinessDaysInTransit: "1" },
      },
    ],
  },
};

beforeEach(() => {
  nock.cleanAll();
});

afterAll(() => {
  nock.abortPendingRequests();
  nock.restore();
});

describe("upsGetRates", () => {
  it("shop mode returns all services with correct mapping", async () => {
    stubAuth();
    nock(BASE_URL)
      .post("/api/rating/v2205/rate")
      .reply(200, threeServiceResponse);

    const { httpClient, tokenManager } = createTestDeps();
    const quotes = await upsGetRates(
      validRequest,
      tokenManager,
      httpClient,
      upsConfig
    );

    expect(quotes).toHaveLength(3);

    expect(quotes[0]).toMatchObject({
      carrier: "UPS",
      serviceCode: "03",
      serviceName: "UPS Ground",
      totalChargeUsd: 12.5,
      currencyCode: "USD",
      estimatedDeliveryDays: 5,
      guaranteedDelivery: false,
    });

    expect(quotes[1]).toMatchObject({
      carrier: "UPS",
      serviceCode: "02",
      serviceName: "UPS 2nd Day Air",
      totalChargeUsd: 24.75,
      guaranteedDelivery: true,
      estimatedDeliveryDays: 2,
    });

    expect(quotes[2]).toMatchObject({
      carrier: "UPS",
      serviceCode: "01",
      serviceName: "UPS Next Day Air",
      totalChargeUsd: 45.0,
      guaranteedDelivery: true,
      estimatedDeliveryDays: 1,
    });
  });

  it("specific service mode sets Rate RequestOption and Service.Code", async () => {
    stubAuth();

    let capturedBody: Record<string, unknown> | undefined;

    nock(BASE_URL)
      .post("/api/rating/v2205/rate", (body: Record<string, unknown>) => {
        capturedBody = body;
        return true;
      })
      .reply(200, {
        RateResponse: {
          Response: {
            ResponseStatus: { Code: "1", Description: "Success" },
          },
          RatedShipment: [
            {
              Service: { Code: "03" },
              TotalCharges: { MonetaryValue: "12.50", CurrencyCode: "USD" },
            },
          ],
        },
      });

    const { httpClient, tokenManager } = createTestDeps();
    const reqWithService: RateRequest = { ...validRequest, serviceCode: "03" };
    await upsGetRates(reqWithService, tokenManager, httpClient, upsConfig);

    const rateRequest = capturedBody?.RateRequest as Record<string, unknown>;
    const request = rateRequest?.Request as Record<string, unknown>;
    const shipment = rateRequest?.Shipment as Record<string, unknown>;
    const service = shipment?.Service as Record<string, unknown>;

    expect(request?.RequestOption).toEqual("Rate");
    expect(service?.Code).toEqual("03");
  });

  it("returns empty array gracefully if RatedShipment array is empty", async () => {
    stubAuth();
    nock(BASE_URL)
      .post("/api/rating/v2205/rate")
      .reply(200, {
        RateResponse: {
          Response: {
            ResponseStatus: { Code: "1", Description: "Success" },
          },
          RatedShipment: [],
        },
      });

    const { httpClient, tokenManager } = createTestDeps();
    const quotes = await upsGetRates(
      validRequest,
      tokenManager,
      httpClient,
      upsConfig
    );

    expect(quotes).toEqual([]);
  });

  it("handles single RatedShipment returned as object instead of array", async () => {
    stubAuth();
    nock(BASE_URL)
      .post("/api/rating/v2205/rate")
      .reply(200, {
        RateResponse: {
          Response: {
            ResponseStatus: { Code: "1", Description: "Success" },
          },
          RatedShipment: {
            Service: { Code: "03" },
            TotalCharges: { MonetaryValue: "15.00", CurrencyCode: "USD" },
            TimeInTransit: {
              ServiceSummary: {
                EstimatedArrival: { BusinessDaysInTransit: "4" },
              },
            },
          },
        },
      });

    const { httpClient, tokenManager } = createTestDeps();
    const quotes = await upsGetRates(
      validRequest,
      tokenManager,
      httpClient,
      upsConfig
    );

    expect(quotes).toHaveLength(1);
    expect(quotes[0]).toMatchObject({
      carrier: "UPS",
      serviceCode: "03",
      serviceName: "UPS Ground",
      totalChargeUsd: 15.0,
      estimatedDeliveryDays: 4,
      guaranteedDelivery: false,
    });
  });

  it("throws CarrierError VALIDATION_ERROR if request is missing required fields", async () => {
    const { httpClient, tokenManager } = createTestDeps();
    const badRequest = {
      origin: {
        name: "Sender",
        line1: "123 Main",
        city: "Atlanta",
        stateCode: "GA",
        // missing postalCode
        countryCode: "US",
      },
      destination: validRequest.destination,
      packages: validRequest.packages,
    } as unknown as RateRequest;

    await expect(
      upsGetRates(badRequest, tokenManager, httpClient, upsConfig)
    ).rejects.toMatchObject({
      code: CarrierErrorCode.VALIDATION_ERROR,
      retryable: false,
    });
  });

  it("throws CarrierError HTTP_ERROR on 500 response", async () => {
    stubAuth();
    nock(BASE_URL)
      .post("/api/rating/v2205/rate")
      .reply(500, { error: "Internal Server Error" });

    const { httpClient, tokenManager } = createTestDeps();

    await expect(
      upsGetRates(validRequest, tokenManager, httpClient, upsConfig)
    ).rejects.toMatchObject({
      code: CarrierErrorCode.HTTP_ERROR,
      statusCode: 500,
      retryable: true,
    });
  });

  it("throws CarrierError RATE_LIMITED on 429 response", async () => {
    stubAuth();
    nock(BASE_URL)
      .post("/api/rating/v2205/rate")
      .reply(429, { error: "Too Many Requests" });

    const { httpClient, tokenManager } = createTestDeps();

    await expect(
      upsGetRates(validRequest, tokenManager, httpClient, upsConfig)
    ).rejects.toMatchObject({
      code: CarrierErrorCode.RATE_LIMITED,
      statusCode: 429,
      retryable: true,
    });
  });

  it("throws CarrierError MALFORMED_RESPONSE if response body is missing RateResponse key", async () => {
    stubAuth();
    nock(BASE_URL)
      .post("/api/rating/v2205/rate")
      .reply(200, { SomethingElse: {} });

    const { httpClient, tokenManager } = createTestDeps();

    await expect(
      upsGetRates(validRequest, tokenManager, httpClient, upsConfig)
    ).rejects.toMatchObject({
      code: CarrierErrorCode.MALFORMED_RESPONSE,
      retryable: false,
    });
  });

  it("throws CarrierError AUTH_FAILED when token manager fails during getRates", async () => {
    nock(BASE_URL)
      .post("/security/v1/oauth/token", "grant_type=client_credentials")
      .reply(401, { error: "invalid_client" });

    const { httpClient, tokenManager } = createTestDeps();

    await expect(
      upsGetRates(validRequest, tokenManager, httpClient, upsConfig)
    ).rejects.toMatchObject({
      code: CarrierErrorCode.AUTH_FAILED,
      carrier: "UPS",
    });
  });
});

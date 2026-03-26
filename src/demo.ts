/**
 * End-to-end demo of the carrier integration service using mocked HTTP.
 * No real UPS credentials needed — all API calls are intercepted.
 *
 * Run with: npm run demo
 */

// Set fake env vars before config module loads
process.env.UPS_CLIENT_ID = "demo_client_id";
process.env.UPS_CLIENT_SECRET = "demo_client_secret";
process.env.UPS_BASE_URL = "https://onlinetools.ups.com";

import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { createDefaultRegistry, CarrierError } from "./index";
import type { RateRequest } from "./types";

// mock all axios instances
const mock = new MockAdapter(axios);

// Mock the OAuth token endpoint
mock.onPost(/\/security\/v1\/oauth\/token/).reply(200, {
  access_token: "demo_token_abc123",
  expires_in: 3600,
  token_type: "Bearer",
});

// Mock the rating endpoint with a realistic UPS response
mock.onPost(/\/api\/rating\/v2205\/rate/).reply(200, {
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
        TotalCharges: { MonetaryValue: "45.00", CurrencyCode: "USD" },
        GuaranteedDelivery: { BusinessDaysInTransit: "2" },
      },
      {
        Service: { Code: "01" },
        TotalCharges: { MonetaryValue: "89.00", CurrencyCode: "USD" },
        GuaranteedDelivery: { BusinessDaysInTransit: "1" },
      },
    ],
  },
});

async function main() {
  const registry = createDefaultRegistry();
  const ups = registry.get("ups");

  // --- Successful rate request ---
  const request: RateRequest = {
    origin: {
      name: "NYC Warehouse",
      line1: "100 Broadway",
      city: "New York",
      stateCode: "NY",
      postalCode: "10001",
      countryCode: "US",
    },
    destination: {
      name: "LA Distribution",
      line1: "500 S Grand Ave",
      city: "Los Angeles",
      stateCode: "CA",
      postalCode: "90001",
      countryCode: "US",
    },
    packages: [
      {
        weightLbs: 5,
        lengthIn: 12,
        widthIn: 10,
        heightIn: 8,
      },
    ],
  };

  console.log("=== Successful Rate Request ===\n");
  console.log("Route: New York, NY 10001 → Los Angeles, CA 90001");
  console.log("Package: 5 lbs, 12x10x8 in\n");

  const quotes = await ups.getRates(request);

  for (const quote of quotes) {
    console.log(
      `  ${quote.carrier} | ${quote.serviceName} | $${quote.totalChargeUsd.toFixed(2)} ${quote.currencyCode}` +
        (quote.estimatedDeliveryDays
          ? ` | ${quote.estimatedDeliveryDays} business day(s)`
          : "") +
        (quote.guaranteedDelivery ? " | guaranteed" : "")
    );
  }

  // --- Error handling demo ---
  console.log("\n=== Error Handling Demo ===\n");
  console.log("Sending invalid request (missing postalCode)...\n");

  const badRequest = {
    origin: {
      name: "Bad Origin",
      line1: "123 Main St",
      city: "Nowhere",
      stateCode: "XX",
      // postalCode intentionally missing
      countryCode: "US",
    },
    destination: request.destination,
    packages: request.packages,
  } as unknown as RateRequest;

  try {
    await ups.getRates(badRequest);
  } catch (error) {
    if (error instanceof CarrierError) {
      console.log("  Caught CarrierError:");
      console.log(`    code:      ${error.code}`);
      console.log(`    carrier:   ${error.carrier}`);
      console.log(`    message:   ${error.message}`);
      console.log(`    retryable: ${error.retryable}`);
    }
  }

  mock.restore();
}

main();

/**
 * Demo script showing how a consumer would use the carrier integration service.
 *
 * NOTE: This requires real UPS API credentials in a .env file and will fail
 * without them. It exists only to illustrate the public API usage pattern.
 *
 * Run with: npx ts-node src/cli.ts
 */

import { createDefaultRegistry, CarrierError } from "./index";
import type { RateRequest } from "./types";

async function main() {
  const registry = createDefaultRegistry();
  const ups = registry.get("ups");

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

  console.log("Fetching UPS rates...\n");

  try {
    const quotes = await ups.getRates(request);

    if (quotes.length === 0) {
      console.log("No rates returned.");
      return;
    }

    console.log(`Received ${quotes.length} rate quote(s):\n`);
    for (const quote of quotes) {
      console.log(
        `  ${quote.serviceName} (${quote.serviceCode}): $${quote.totalChargeUsd.toFixed(2)} ${quote.currencyCode}` +
          (quote.estimatedDeliveryDays
            ? ` — ${quote.estimatedDeliveryDays} business day(s)`
            : "") +
          (quote.guaranteedDelivery ? " [guaranteed]" : "")
      );
    }
  } catch (error) {
    if (error instanceof CarrierError) {
      console.error("Carrier error:", {
        code: error.code,
        carrier: error.carrier,
        message: error.message,
        statusCode: error.statusCode,
        retryable: error.retryable,
      });
    } else {
      console.error("Unexpected error:", error);
    }
    process.exit(1);
  }
}

main();

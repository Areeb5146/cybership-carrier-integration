# cybership-carrier-integration

A TypeScript service for integrating with shipping carrier APIs. Currently supports UPS rate shopping, with an extensible architecture for adding carriers and operations.

## Design Decisions

**ICarrier interface pattern** — Every carrier implements a common `ICarrier` interface with a `getRates()` method. Adding FedEx means creating a `FedExCarrier` class that implements the same interface, writing its own mappers and auth logic, and registering it in the `CarrierRegistry`. Consumers never deal with carrier-specific details — they call `registry.get("fedex").getRates(req)` and get back the same `RateQuote[]` shape.

**Mapper pattern** — Internal domain types (`RateRequest`, `RateQuote`, `Address`, `Package`) are completely decoupled from carrier API shapes. The `mappers/rateMapper.ts` layer handles translation in both directions: `buildUpsRateRequestBody` converts our types to UPS's nested XML-style JSON, and `parseUpsRateResponse` normalizes UPS's response back to our domain types. This means carrier API changes only affect the mapper layer, not consumers.

**Token manager with caching** — `UpsTokenManager` handles the OAuth 2.0 client credentials flow and caches tokens until they're within 60 seconds of expiry. Callers just call `getToken()` and get a valid token back — they never think about auth. The class accepts an injected axios instance so it can be fully tested with nock stubs.

**Zod for runtime validation** — Zod schemas validate incoming rate requests at the service boundary before any API calls are made. This catches malformed input early with clear error messages rather than letting bad data reach the carrier API and produce cryptic errors.

## How to Run

```bash
# Install dependencies
npm install

# Copy env template and fill in your credentials
cp .env.example .env

# Run integration tests (no real credentials needed — all HTTP is stubbed with nock)
npm test

# Run the live demo (requires real UPS API credentials in .env)
npx ts-node src/cli.ts
```

## Project Structure

```
src/
├── types/              Domain interfaces (Address, Package, RateRequest, RateQuote)
├── errors/             CarrierError class with typed error codes
├── config/             Environment variable loading and typed config
├── validation/         Zod schemas and validation functions
├── carriers/
│   ├── base/           ICarrier interface
│   └── ups/
│       ├── auth/       OAuth 2.0 token manager with caching
│       ├── mappers/    Translate between internal types and UPS API shapes
│       └── operations/ getRates implementation
├── registry/           CarrierRegistry for carrier lookup by name
├── index.ts            Public API entry point
└── cli.ts              Demo script showing consumer usage

tests/
└── integration/
    ├── ups/
    │   ├── auth.test.ts      Token manager tests
    │   └── getRates.test.ts  End-to-end rate shopping tests
    └── registry.test.ts      Carrier registry tests
```

## What I Would Improve With More Time

- **Label purchase and tracking operations** — Add `purchaseLabel()` and `trackShipment()` to the `ICarrier` interface following the same mapper/operation pattern already established for rates.
- **Retry logic with exponential backoff** — Wrap carrier HTTP calls with automatic retries for 5xx errors and timeouts, using jittered exponential backoff to avoid thundering herd problems.
- **Request ID tracing** — Propagate a request ID through every carrier API call for end-to-end observability and log correlation.
- **FedEx carrier implementation** — Build a second carrier to prove the `ICarrier` abstraction actually holds up and identify any UPS-specific assumptions that leaked into the shared layer.
- **Rate response caching** — Cache rate quotes by origin/destination/package hash with a short TTL to reduce redundant API calls for repeated lookups.
- **Stricter address validation** — Use enum-based Zod schemas for country codes (ISO 3166-1) and state/province codes to catch invalid values before they reach the carrier API.

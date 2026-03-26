import { CarrierError, CarrierErrorCode } from "../../../errors/CarrierError";
import type { Address, Package, RateRequest, RateQuote } from "../../../types";

export const SERVICE_CODE_MAP: Record<string, string> = {
  "01": "UPS Next Day Air",
  "02": "UPS 2nd Day Air",
  "03": "UPS Ground",
  "07": "UPS Worldwide Express",
  "08": "UPS Worldwide Expedited",
  "11": "UPS Standard",
  "12": "UPS 3 Day Select",
  "14": "UPS Next Day Air Early",
};

function mapAddress(addr: Address) {
  const addressLines = [addr.line1];
  if (addr.line2) {
    addressLines.push(addr.line2);
  }
  return {
    AddressLine: addressLines,
    City: addr.city,
    StateProvinceCode: addr.stateCode,
    PostalCode: addr.postalCode,
    CountryCode: addr.countryCode,
  };
}

function mapPackage(pkg: Package) {
  return {
    PackagingType: {
      Code: "02",
    },
    PackageWeight: {
      UnitOfMeasurement: {
        Code: "LBS",
      },
      Weight: String(pkg.weightLbs),
    },
    Dimensions: {
      UnitOfMeasurement: {
        Code: "IN",
      },
      Length: String(pkg.lengthIn),
      Width: String(pkg.widthIn),
      Height: String(pkg.heightIn),
    },
  };
}

export interface UpsRateRequestBody {
  RateRequest: {
    Request: {
      RequestOption: "Rate" | "Shop";
    };
    Shipment: {
      Shipper: { ShipperNumber: string; Address: ReturnType<typeof mapAddress> };
      ShipTo: { Address: ReturnType<typeof mapAddress> };
      ShipFrom: { Address: ReturnType<typeof mapAddress> };
      Service?: { Code: string };
      Package: ReturnType<typeof mapPackage>[];
    };
  };
}

export function buildUpsRateRequestBody(req: RateRequest): UpsRateRequestBody {
  const requestOption = req.serviceCode ? "Rate" as const : "Shop" as const;

  const shipment: UpsRateRequestBody["RateRequest"]["Shipment"] = {
    Shipper: {
      ShipperNumber: "",
      Address: mapAddress(req.origin),
    },
    ShipTo: {
      Address: mapAddress(req.destination),
    },
    ShipFrom: {
      Address: mapAddress(req.origin),
    },
    Package: req.packages.map(mapPackage),
  };

  if (req.serviceCode) {
    shipment.Service = { Code: req.serviceCode };
  }

  return {
    RateRequest: {
      Request: {
        RequestOption: requestOption,
      },
      Shipment: shipment,
    },
  };
}

export function parseUpsRateResponse(raw: unknown): RateQuote[] {
  try {
    if (typeof raw !== "object" || raw === null) {
      throw new Error("Response is not an object");
    }

    const data = raw as Record<string, unknown>;
    const rateResponse = data.RateResponse as Record<string, unknown> | undefined;

    if (!rateResponse) {
      throw new Error("Missing RateResponse");
    }

    const ratedShipments = rateResponse.RatedShipment;

    if (!ratedShipments || !Array.isArray(ratedShipments)) {
      // Single result comes as an object, wrap it
      if (ratedShipments != null && typeof ratedShipments === "object") {
        return [mapRatedShipment(ratedShipments as RatedShipmentRaw)];
      }
      throw new Error("Missing or invalid RatedShipment");
    }

    return ratedShipments.map((s) => mapRatedShipment(s as RatedShipmentRaw));
  } catch (error) {
    if (error instanceof CarrierError) {
      throw error;
    }
    throw new CarrierError({
      code: CarrierErrorCode.MALFORMED_RESPONSE,
      carrier: "UPS",
      message: `UPS: malformed rate response: ${error instanceof Error ? error.message : error}`,
      retryable: false,
      originalError: error,
    });
  }
}

interface RatedShipmentRaw {
  Service?: { Code?: string };
  TotalCharges?: { MonetaryValue?: string; CurrencyCode?: string };
  GuaranteedDelivery?: {
    BusinessDaysInTransit?: string;
  };
  TimeInTransit?: {
    ServiceSummary?: {
      EstimatedArrival?: {
        BusinessDaysInTransit?: string;
      };
    };
  };
}

function mapRatedShipment(shipment: RatedShipmentRaw): RateQuote {
  const serviceCode = shipment.Service?.Code ?? "";
  const monetaryValue = shipment.TotalCharges?.MonetaryValue;
  const currencyCode = shipment.TotalCharges?.CurrencyCode ?? "USD";

  if (monetaryValue === undefined) {
    throw new CarrierError({
      code: CarrierErrorCode.MALFORMED_RESPONSE,
      carrier: "UPS",
      message: "UPS: missing TotalCharges.MonetaryValue in rated shipment",
      retryable: false,
    });
  }

  const hasGuaranteed = shipment.GuaranteedDelivery !== undefined;

  let estimatedDeliveryDays: number | undefined;
  const transitDays =
    shipment.GuaranteedDelivery?.BusinessDaysInTransit ??
    shipment.TimeInTransit?.ServiceSummary?.EstimatedArrival?.BusinessDaysInTransit;

  if (transitDays !== undefined) {
    const parsed = parseInt(transitDays, 10);
    if (!isNaN(parsed)) {
      estimatedDeliveryDays = parsed;
    }
  }

  return {
    carrier: "UPS",
    serviceCode,
    serviceName: SERVICE_CODE_MAP[serviceCode] ?? `UPS Service ${serviceCode}`,
    // NOTE: float, not cents
    totalChargeUsd: parseFloat(monetaryValue),
    currencyCode,
    estimatedDeliveryDays,
    guaranteedDelivery: hasGuaranteed,
  };
}

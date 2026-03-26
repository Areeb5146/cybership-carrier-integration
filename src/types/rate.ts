import { Address } from "./address";
import { Package } from "./package";

export interface RateRequest {
  origin: Address;
  destination: Address;
  packages: Package[];
  serviceCode?: string;
}

export interface RateQuote {
  carrier: string;
  serviceCode: string;
  serviceName: string;
  totalChargeUsd: number;
  currencyCode: string;
  estimatedDeliveryDays?: number;
  guaranteedDelivery: boolean;
}

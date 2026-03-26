import { AxiosError, AxiosInstance } from "axios";
import { CarrierError } from "../../../errors/CarrierError";
import type { RateRequest, RateQuote } from "../../../types";
import { validateRateRequest } from "../../../validation/schemas";
import { UpsTokenManager } from "../auth/TokenManager";
import {
  buildUpsRateRequestBody,
  parseUpsRateResponse,
} from "../mappers/rateMapper";

interface UpsConfig {
  baseUrl: string;
  timeoutMs: number;
}

export async function upsGetRates(
  req: RateRequest,
  tokenManager: UpsTokenManager,
  httpClient: AxiosInstance,
  config: UpsConfig
): Promise<RateQuote[]> {
  const validated = validateRateRequest(req);
  const token = await tokenManager.getToken();
  const body = buildUpsRateRequestBody(validated);

  try {
    const response = await httpClient.post(
      "/api/rating/v2205/rate",
      body,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        timeout: config.timeoutMs,
      }
    );

    return parseUpsRateResponse(response.data);
  } catch (error) {
    if (error instanceof CarrierError) {
      throw error;
    }
    if (error instanceof AxiosError) {
      throw CarrierError.fromAxiosError("UPS", error);
    }
    throw error;
  }
}

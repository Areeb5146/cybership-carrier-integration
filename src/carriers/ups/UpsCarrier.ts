import axios, { AxiosInstance } from "axios";
import { config as defaultConfig } from "../../config";
import type { RateRequest, RateQuote } from "../../types";
import type { ICarrier } from "../base/ICarrier";
import { UpsTokenManager } from "./auth/TokenManager";
import { upsGetRates } from "./operations/getRates";

interface UpsCarrierConfig {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  timeoutMs: number;
}

export class UpsCarrier implements ICarrier {
  public readonly name = "ups";

  private readonly httpClient: AxiosInstance;
  private readonly tokenManager: UpsTokenManager;
  private readonly config: UpsCarrierConfig;

  constructor(config?: UpsCarrierConfig) {
    this.config = config ?? defaultConfig.ups;

    this.httpClient = axios.create({
      baseURL: this.config.baseUrl,
      timeout: this.config.timeoutMs,
    });

    this.tokenManager = new UpsTokenManager({
      httpClient: this.httpClient,
      clientId: this.config.clientId,
      clientSecret: this.config.clientSecret,
    });
  }

  async getRates(req: RateRequest): Promise<RateQuote[]> {
    return upsGetRates(req, this.tokenManager, this.httpClient, this.config);
  }
}

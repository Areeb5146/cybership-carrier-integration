import { AxiosError, AxiosInstance } from "axios";
import { CarrierError, CarrierErrorCode } from "../../../errors/CarrierError";

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
}

interface CachedToken {
  token: string;
  expiresAt: Date;
}

const EXPIRY_BUFFER_MS = 60_000;

export class UpsTokenManager {
  private readonly httpClient: AxiosInstance;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private cachedToken: CachedToken | null = null;
  private pendingFetch: Promise<string> | null = null;

  constructor(params: {
    httpClient: AxiosInstance;
    clientId: string;
    clientSecret: string;
  }) {
    this.httpClient = params.httpClient;
    this.clientId = params.clientId;
    this.clientSecret = params.clientSecret;
  }

  async getToken(): Promise<string> {
    if (this.cachedToken && this.isTokenValid(this.cachedToken)) {
      return this.cachedToken.token;
    }

    if (!this.pendingFetch) {
      this.pendingFetch = this.fetchToken().finally(() => {
        this.pendingFetch = null;
      });
    }

    return this.pendingFetch;
  }

  private isTokenValid(cached: CachedToken): boolean {
    return cached.expiresAt.getTime() - Date.now() > EXPIRY_BUFFER_MS;
  }

  private async fetchToken(): Promise<string> {
    const credentials = Buffer.from(
      `${this.clientId}:${this.clientSecret}`
    ).toString("base64");

    try {
      const response = await this.httpClient.post<TokenResponse>(
        "/security/v1/oauth/token",
        "grant_type=client_credentials",
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Basic ${credentials}`,
          },
        }
      );

      const { access_token, expires_in } = response.data;

      this.cachedToken = {
        token: access_token,
        expiresAt: new Date(Date.now() + expires_in * 1000),
      };

      return access_token;
    } catch (error) {
      if (error instanceof AxiosError) {
        throw CarrierError.fromAxiosError("UPS", error);
      }
      throw new CarrierError({
        code: CarrierErrorCode.AUTH_FAILED,
        carrier: "UPS",
        message: `UPS: unexpected auth error: ${error}`,
        retryable: false,
        originalError: error,
      });
    }
  }
}

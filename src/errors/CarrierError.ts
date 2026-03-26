import { AxiosError } from "axios";

export enum CarrierErrorCode {
  AUTH_FAILED = "AUTH_FAILED",
  // e.g. requested service '01' but UPS didn't return it
  RATE_NOT_FOUND = "RATE_NOT_FOUND",
  VALIDATION_ERROR = "VALIDATION_ERROR",
  NETWORK_TIMEOUT = "NETWORK_TIMEOUT",
  HTTP_ERROR = "HTTP_ERROR",
  MALFORMED_RESPONSE = "MALFORMED_RESPONSE",
  RATE_LIMITED = "RATE_LIMITED",
}

export class CarrierError extends Error {
  public readonly code: CarrierErrorCode;
  public readonly carrier: string;
  public readonly statusCode?: number;
  public readonly retryable: boolean;
  public readonly originalError?: unknown;

  constructor(params: {
    code: CarrierErrorCode;
    carrier: string;
    message: string;
    statusCode?: number;
    retryable: boolean;
    originalError?: unknown;
  }) {
    super(params.message);
    this.name = "CarrierError";
    this.code = params.code;
    this.carrier = params.carrier;
    this.statusCode = params.statusCode;
    this.retryable = params.retryable;
    this.originalError = params.originalError;
  }

  static fromAxiosError(carrier: string, error: AxiosError): CarrierError {
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      return new CarrierError({
        code: CarrierErrorCode.NETWORK_TIMEOUT,
        carrier,
        message: `${carrier}: request timed out`,
        retryable: true,
        originalError: error,
      });
    }

    const status = error.response?.status;

    if (status === 401 || status === 403) {
      return new CarrierError({
        code: CarrierErrorCode.AUTH_FAILED,
        carrier,
        message: `${carrier}: authentication failed (${status})`,
        statusCode: status,
        retryable: false,
        originalError: error,
      });
    }

    if (status === 429) {
      return new CarrierError({
        code: CarrierErrorCode.RATE_LIMITED,
        carrier,
        message: `${carrier}: rate limited`,
        statusCode: status,
        retryable: true,
        originalError: error,
      });
    }

    if (status !== undefined && status >= 500) {
      return new CarrierError({
        code: CarrierErrorCode.HTTP_ERROR,
        carrier,
        message: `${carrier}: server error (${status})`,
        statusCode: status,
        retryable: true,
        originalError: error,
      });
    }

    return new CarrierError({
      code: CarrierErrorCode.HTTP_ERROR,
      carrier,
      message: `${carrier}: HTTP error${status ? ` (${status})` : ""}`,
      statusCode: status,
      retryable: false,
      originalError: error,
    });
  }
}

import { z } from "zod";
import { CarrierError, CarrierErrorCode } from "../errors/CarrierError";
import type { RateRequest } from "../types";

export const AddressSchema = z.object({
  name: z.string().min(1),
  line1: z.string().min(1),
  line2: z.string().optional(),
  city: z.string().min(1),
  stateCode: z.string().min(1),
  postalCode: z.string().min(1),
  countryCode: z.string().min(1),
});

export const PackageSchema = z.object({
  weightLbs: z.number().positive(),
  lengthIn: z.number().positive(),
  widthIn: z.number().positive(),
  heightIn: z.number().positive(),
});

export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(PackageSchema).min(1),
  serviceCode: z.string().optional(),
});

export function validateRateRequest(input: unknown): RateRequest {
  const result = RateRequestSchema.safeParse(input);
  if (!result.success) {
    throw new CarrierError({
      code: CarrierErrorCode.VALIDATION_ERROR,
      carrier: "system",
      message: `Validation failed: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
      retryable: false,
    });
  }
  return result.data;
}

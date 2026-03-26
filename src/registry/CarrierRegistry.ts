import type { ICarrier } from "../carriers/base/ICarrier";

export class CarrierRegistry {
  private readonly carriers = new Map<string, ICarrier>();

  register(carrier: ICarrier): void {
    this.carriers.set(carrier.name, carrier);
  }

  get(name: string): ICarrier {
    const carrier = this.carriers.get(name);
    if (!carrier) {
      throw new Error(`Carrier "${name}" is not registered`);
    }
    return carrier;
  }

  getAll(): ICarrier[] {
    return Array.from(this.carriers.values());
  }
}

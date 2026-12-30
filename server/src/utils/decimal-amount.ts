export function amountToMinorUnits(amount: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount);
  if (!match) {
    throw new TypeError("Calculation amounts must be nonnegative DECIMAL values.");
  }

  const wholePart = match[1].replace(/^0+(?=\d)/, "");
  if (wholePart.length > 12) {
    throw new RangeError("Calculation amount exceeds DECIMAL(14, 2).");
  }

  const fractionalPart = (match[2] ?? "").padEnd(2, "0");
  return BigInt(wholePart) * 100n + BigInt(fractionalPart);
}

export function minorUnitsToAmount(amount: bigint): string {
  if (amount < 0n || amount > 99_999_999_999_999n) {
    throw new RangeError("Calculation total exceeds DECIMAL(14, 2).");
  }

  const wholePart = (amount / 100n).toString();
  const fractionalPart = (amount % 100n).toString().padStart(2, "0");
  return `${wholePart}.${fractionalPart}`;
}

export function decimalToScaledInteger(
  value: string,
  scale: number,
  maximumIntegerDigits: number,
): bigint {
  if (!Number.isSafeInteger(scale) || scale < 0 || scale > 9) {
    throw new RangeError("Decimal scale must be an integer from 0 to 9.");
  }
  if (
    !Number.isSafeInteger(maximumIntegerDigits) ||
    maximumIntegerDigits < 1
  ) {
    throw new RangeError("Maximum integer digits must be a positive integer.");
  }
  const fraction = scale === 0 ? "" : `(?:\\.(\\d{1,${scale}}))?`;
  const pattern = new RegExp(
    `^(?:0|[1-9]\\d{0,${maximumIntegerDigits - 1}})${fraction}$`,
  );
  const match = pattern.exec(value);
  if (!match) {
    throw new TypeError("Value is not a valid nonnegative DECIMAL.");
  }
  const [wholePart, fractionalPart = ""] = value.split(".");
  return (
    BigInt(wholePart) * 10n ** BigInt(scale) +
    BigInt(fractionalPart.padEnd(scale, "0") || "0")
  );
}

export function scaledIntegerToDecimal(value: bigint, scale: number): string {
  if (value < 0n || !Number.isSafeInteger(scale) || scale < 0 || scale > 9) {
    throw new RangeError("Scaled DECIMAL value or scale is invalid.");
  }
  if (scale === 0) return value.toString();
  const factor = 10n ** BigInt(scale);
  const wholePart = (value / factor).toString();
  const fractionalPart = (value % factor).toString().padStart(scale, "0");
  return `${wholePart}.${fractionalPart}`;
}

function roundMicrosToCurrency(amountMicros: bigint): string {
  if (amountMicros < 0n) {
    throw new RangeError("Calculation amount must not be negative.");
  }
  // Round half up to cents; minorUnitsToAmount enforces DECIMAL(14, 2)'s range.
  const cents = (amountMicros + 5_000n) / 10_000n;
  return minorUnitsToAmount(cents);
}

export interface OperationalBufferComponents {
  readonly fuelCost: string;
  readonly tollCost: string;
  readonly parkingCost: string;
  readonly crewAllowanceCost: string;
}

const operationalBufferComponentKeys = [
  "fuelCost",
  "tollCost",
  "parkingCost",
  "crewAllowanceCost",
] as const;

export function calculateBufferAmounts(
  components: OperationalBufferComponents,
  percentage: string,
): { buffer: string; total: string } {
  const componentKeys = Object.keys(components);
  if (
    componentKeys.length !== operationalBufferComponentKeys.length ||
    operationalBufferComponentKeys.some(
      (key) => !Object.prototype.hasOwnProperty.call(components, key),
    )
  ) {
    throw new TypeError(
      "Operational buffer requires only fuel, toll, parking, and crew allowance costs.",
    );
  }
  const subtotalCents = operationalBufferComponentKeys.reduce(
    (subtotal, key) => subtotal + amountToMinorUnits(components[key]),
    0n,
  );
  const percentageHundredths = decimalToScaledInteger(percentage, 2, 3);
  if (percentageHundredths > 10_000n) {
    throw new RangeError("Operational buffer percentage must not exceed 100.");
  }
  const bufferMicros = subtotalCents * percentageHundredths;
  const totalMicros = subtotalCents * 10_000n + bufferMicros;
  return {
    buffer: roundMicrosToCurrency(bufferMicros),
    total: roundMicrosToCurrency(totalMicros),
  };
}

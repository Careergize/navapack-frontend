/** Calculate the difference only when all three quantities use the same unit. */
export function stageWaste(input: number | null, output: number | null, inputUnit: string, outputUnit: string, wasteUnit: string): number | null {
  if (input == null || output == null || !Number.isFinite(input) || !Number.isFinite(output) ||
      input < 0 || output < 0 || output > input || !inputUnit.trim() || inputUnit !== outputUnit || inputUnit !== wasteUnit) return null;
  return Math.round((input - output) * 1e6) / 1e6;
}

export function wastePercent(input: number | null, waste: number | null): number | null {
  return input != null && waste != null && input > 0 ? Math.round(waste / input * 10000) / 100 : null;
}

export function closingBalance(input: number | null, waste: number | null, inputUnit: string, outputUnit: string, wasteUnit: string): number | null {
  return stageWaste(input, waste, inputUnit, outputUnit, wasteUnit);
}

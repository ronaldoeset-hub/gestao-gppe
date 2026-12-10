export const FINANCIAL_BALANCE_BLOCKS = [
  {
    name: "PDDE",
    programs: ["PDDE Básico (Atual)", "PDDE Básico (Velho)"]
  },
  {
    name: "Qualidade",
    programs: [
      "Ed. Conectada",
      "Cantinho da Leitura",
      "Educação e Família",
      "Escola e Comunidade",
      "Tempo de Aprender"
    ]
  },
  {
    name: "PDDE Equidade",
    programs: ["Campo", "Sala de Recurso"]
  }
] as const;

export type FinancialResourceType = "custeio" | "capital";

export type FinancialBalanceValues = {
  previousBalance: number;
  creditedAmount: number;
  yieldAmount: number;
  spentAmount: number;
};

export type FinancialUnitBalanceRow = FinancialBalanceValues & {
  id?: string;
  schoolUnitId: string;
  exerciseYear: number;
  blockName: string;
  programName: string;
  resourceType: FinancialResourceType;
  finalBalance: number;
  responsibleName?: string | null;
  updatedAt?: string | null;
};

export type FinancialUnitOption = {
  id: string;
  name: string;
  inep: string;
  type: string;
  manager: string;
};

export function financialBalanceKey(blockName: string, programName: string, resourceType: FinancialResourceType) {
  return `${blockName}::${programName}::${resourceType}`;
}

export function emptyFinancialBalanceValues(): FinancialBalanceValues {
  return {
    previousBalance: 0,
    creditedAmount: 0,
    yieldAmount: 0,
    spentAmount: 0
  };
}

export function calculateFinalBalance(values: FinancialBalanceValues) {
  return values.previousBalance + values.creditedAmount + values.yieldAmount - values.spentAmount;
}

export function isKnownFinancialProgram(blockName: string, programName: string) {
  return FINANCIAL_BALANCE_BLOCKS.some(
    (block) => block.name === blockName && (block.programs as readonly string[]).includes(programName)
  );
}

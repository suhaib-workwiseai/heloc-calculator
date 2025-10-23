import { z } from "zod"

export const equityFormSchema = z.object({
  address: z.string().min(5, "Address must be at least 5 characters"),
  homeValue: z.number().min(50000, "Home value must be at least $50,000"),
  useEstimate: z.boolean().default(false),
  mortgageBalance: z.number().min(0, "Mortgage balance cannot be negative"),
  desiredDraw: z.number().min(1000, "Desired draw must be at least $1,000"),
  creditBand: z.enum(["excellent", "good", "fair", "poor"]),
  termYears: z.number().min(5).max(30),
})

export type EquityFormData = z.infer<typeof equityFormSchema>

export const simulationSchema = z.object({
  productId: z.string().min(1, "Please select a product"),
  mode: z.enum(["cashflow", "compound"]),
  loanAmount: z.number().min(1000),
  loanAPR: z.number().min(0).max(30),
  investmentReturn: z.number().min(0).max(50),
})

export type SimulationData = z.infer<typeof simulationSchema>

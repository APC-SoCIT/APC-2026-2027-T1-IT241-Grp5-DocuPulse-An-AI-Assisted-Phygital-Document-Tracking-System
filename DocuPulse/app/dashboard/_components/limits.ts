// One place for the limits on what people can type

export const LIMITS = {
  // Requisition Form items
  quantity: 100000,
  unitCost: 10000000,
  lineTotal: 50000000,
  // Library books
  copies: 1000,
  onHand: 100000,
  bookUnitCost: 1000000,
  // Food Allowance
  participants: 10000,
  // Free text
  longText: 1000,
};

// Turns a raw database message into something a person can act on
export function friendlyError(message: string) {
  if (/numeric field overflow/i.test(message)) {
    return "One of the amounts is too large. Please check the quantities and costs.";
  }
  if (/value too long/i.test(message)) {
    return "One of the entries is too long. Please shorten it.";
  }
  return message;
}
import type { Prisma } from '../../../generated/prisma/client';

/** refType of the stock movements of a store sale (refId = the invoice). */
export const SALE_STOCK_REF = 'Sale';

export interface SaleMovementSum {
  itemId: string;
  quantity: number;
}

export interface Restock {
  itemId: string;
  quantity: number;
}

/**
 * Per item, the quantity that puts a sale's net stock movement back to zero
 * (only items still net-issued). Re-running after a restock gives nothing.
 */
export function restockLines(sums: readonly SaleMovementSum[]): Restock[] {
  return sums
    .filter((s) => s.quantity < 0)
    .map((s) => ({ itemId: s.itemId, quantity: -s.quantity }));
}

/**
 * Returns the goods of a cancelled store-sale invoice to stock (audit F-10):
 * posts a positive ADJUST per item, tagged with the same Sale reference, so
 * the sale's movements net to zero. Runs in the caller's transaction; adding
 * stock needs no negative-stock lock.
 */
export async function restockCancelledSale(
  tx: Prisma.TransactionClient,
  invoice: {
    id: string;
    invoiceNo: string;
    schoolId: string;
    branchId: string;
  },
  actorId: string | null,
): Promise<Restock[]> {
  const rows = await tx.stockMovement.groupBy({
    by: ['itemId'],
    where: {
      branchId: invoice.branchId,
      refType: SALE_STOCK_REF,
      refId: invoice.id,
    },
    _sum: { quantity: true },
  });
  const restock = restockLines(
    rows.map((r) => ({ itemId: r.itemId, quantity: r._sum.quantity ?? 0 })),
  );
  if (restock.length === 0) return restock;
  // createdById is required: fall back to whoever recorded the sale.
  const sale = await tx.stockMovement.findFirst({
    where: { refType: SALE_STOCK_REF, refId: invoice.id },
    select: { createdById: true, studentId: true },
  });
  if (!sale) return [];
  for (const line of restock) {
    await tx.stockMovement.create({
      data: {
        schoolId: invoice.schoolId,
        branchId: invoice.branchId,
        itemId: line.itemId,
        type: 'ADJUST',
        quantity: line.quantity,
        studentId: sale.studentId,
        reason: `Sale cancelled (${invoice.invoiceNo})`,
        refType: SALE_STOCK_REF,
        refId: invoice.id,
        createdById: actorId ?? sale.createdById,
      },
    });
  }
  return restock;
}

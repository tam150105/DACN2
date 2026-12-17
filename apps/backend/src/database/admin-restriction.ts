export const publicSaleFilter = { status: 'ACTIVE' as const, adminRestricted: { $ne: true } };

export function isPubliclySellable(record: { status: string; adminRestricted?: boolean } | null | undefined) {
  return record?.status === 'ACTIVE' && record.adminRestricted !== true;
}

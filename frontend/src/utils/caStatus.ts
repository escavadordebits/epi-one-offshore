export type CaStatus = 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';

export function getCaStatus(caExpiry: string): {
  status: CaStatus;
  daysLeft: number;
  label: string;
  badgeClass: string;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(caExpiry);
  exp.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      status: 'EXPIRED',
      daysLeft: diffDays,
      label: `CA Vencido (${Math.abs(diffDays)}d)`,
      badgeClass: 'bg-red-100 text-red-800 border border-red-200'
    };
  }
  if (diffDays <= 30) {
    return {
      status: 'EXPIRING_SOON',
      daysLeft: diffDays,
      label: `Vence em ${diffDays}d`,
      badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200'
    };
  }
  return {
    status: 'VALID',
    daysLeft: diffDays,
    label: `Válido (${diffDays}d)`,
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200'
  };
}

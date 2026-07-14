export type AccountType = 'personal' | 'empresa';

export interface Feature {
  key: string;
  label: string;
  description: string;
  requiredType: AccountType;
}

export const PAID_FEATURES: Feature[] = [
  {
    key: 'export_report',
    label: 'Exportar reportes',
    description: 'Exportar inspecciones a PDF',
    requiredType: 'empresa',
  },
  {
    key: 'team_notes',
    label: 'Notas y reportes',
    description: 'Guardar y compartir resultados con tu equipo',
    requiredType: 'empresa',
  },
  {
    key: 'quality_stats',
    label: 'Estadísticas de calidad',
    description: 'Dashboard con métricas de control de calidad',
    requiredType: 'empresa',
  },
  {
    key: 'multi_user',
    label: 'Múltiples usuarios',
    description: 'Varios inspectores en la misma cuenta',
    requiredType: 'empresa',
  },
];

export function hasAccess(
  accountType: AccountType,
  requiredType: AccountType
): boolean {
  if (requiredType === 'personal') return true;
  return accountType === 'empresa';
}

export function getAccountTypeLabel(type: AccountType): string {
  return type === 'empresa' ? 'Empresa' : 'Personal';
}

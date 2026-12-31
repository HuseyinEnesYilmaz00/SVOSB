// Ortak UI stilleri — tüm sayfalar bu dosyayı kullanır

export const ui = {
  // Sayfalar
  page: 'min-h-screen bg-muted',
  
  // Kartlar
  card: 'workspace-card bg-card rounded-2xl border border-border shadow-sm',
  cardHeader: 'workspace-card-header px-4 sm:px-6 py-4 border-b border-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
  cardTitle: 'text-sm font-semibold text-foreground',
  cardBody: 'divide-y divide-border',
  cardEmpty: 'px-6 py-16 text-center text-sm text-muted-foreground',
  
  // Tablolar
  tableHead: 'px-6 py-3 text-left bg-muted/80',
  tableHeadCell: 'text-[11px] font-semibold text-muted-foreground uppercase tracking-wider',
  tableRow: 'border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted',
  tableCell: 'p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0',
  tableCellMuted: 'p-2 align-middle whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0',
  
  // Butonlar
  btnBase: 'inline-flex items-center justify-center gap-1.5 rounded-xl text-sm font-medium transition-all outline-none focus-visible:ring-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed',
  btnVariants: {
    variant: {
      primary: 'text-white shadow-sm',
      primaryEsma: 'bg-[#a53860] hover:bg-[#8f2f52] shadow-sm shadow-[#a53860]/20',
      primaryDefault: 'bg-emerald-700 hover:bg-emerald-800 shadow-sm shadow-emerald-200',
      secondary: 'text-muted-foreground bg-card border border-border hover:bg-muted',
      danger: 'text-xs text-red-400 hover:text-red-600',
      ghost: 'text-xs text-muted-foreground hover:text-muted-foreground',
    },
    size: {
      sm: 'px-3 py-1.5',
      md: 'px-4 py-2',
      lg: 'px-5 py-2.5',
    },
  },
  btnPrimary: (tema: string) => `inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-white transition-all active:scale-95 ${
    tema === 'esma' 
      ? 'bg-[#a53860] hover:bg-[#8f2f52] shadow-sm shadow-[#a53860]/20' 
      : 'bg-emerald-700 hover:bg-emerald-800 shadow-sm shadow-emerald-200'
  }`,
  btnSecondary: 'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-muted-foreground bg-card border border-border hover:bg-muted transition-all active:scale-95',
  btnDanger: 'min-h-11 inline-flex items-center text-xs text-red-400 hover:text-red-600 transition-colors',
  btnGhost: 'min-h-11 inline-flex items-center text-xs text-muted-foreground hover:text-muted-foreground transition-colors',
  
  // Input'lar
  input: 'w-full min-h-11 min-w-0 px-3 rounded-xl border border-border bg-muted text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/10 transition-all',
  inputEsma: 'w-full min-h-11 min-w-0 px-3 rounded-xl border border-border bg-muted text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-purple-400 focus:bg-card focus:ring-2 focus:ring-purple-400/10 transition-all',
  select: 'min-h-11 min-w-0 px-3 rounded-xl border border-border bg-muted text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all',
  
  // Badge'ler
  badgeGreen: 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-100',
  badgeRed: 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-600 border border-red-100',
  badgeYellow: 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-600 border border-amber-100',
  badgeBlue: 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-600 border border-blue-100',
  badgeGray: 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground',
  badgePurple: 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-600 border border-purple-100',
  
  // Modal
  modalOverlay: 'fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-overlay',
  modalCard: 'bg-card rounded-2xl w-full max-w-md shadow-2xl animate-modal',
  modalHeader: 'px-6 pt-6 pb-4 border-b border-border',
  modalTitle: 'text-base font-semibold text-foreground',
  modalBody: 'px-6 py-4 space-y-3',
  modalFooter: 'px-6 pb-6 pt-4 flex flex-col sm:flex-row gap-2',
  
  // Form label
  label: 'block text-xs font-medium text-muted-foreground mb-1.5',
  
  // Divider
  divider: 'h-px bg-muted',
}
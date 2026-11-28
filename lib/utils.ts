export const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };
  
  export const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };
  
  export const calcPercentage = (part: number, total: number) => {
    return total > 0 ? (part / total) * 100 : 0;
  };
  
  export const getValueColor = (value: number) => {
    return value >= 0 ? 'text-success-600' : 'text-danger-600';
  };
/** Short Indian format for cards: ₹1.25 Cr, ₹12.4 L, ₹45,000. */
export const formatCompactINR = (amount: number) => {
  const a = Math.abs(amount || 0);
  const sign = amount < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2).replace(/\.?0+$/, "")} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1).replace(/\.0$/, "")} L`;
  return `${sign}₹${Math.round(a).toLocaleString("en-IN")}`;
};

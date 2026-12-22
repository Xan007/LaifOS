export function calendar(now = new Date()) {
  const local = new Date(now.toLocaleDateString('sv-SE', { timeZone: 'America/Bogota' }) + 'T00:00:00Z');
  const rows: { title: string; categories: string[]; paymentMethod?: string; day: string }[] = [];
  for (let i = 0; i < 7; i++, local.setUTCDate(local.getUTCDate() + 1)) {
    const d = local.getUTCDay();
    const add = (title: string, categories: string[] = [], paymentMethod?: string) =>
      rows.push({
        title: title + ' (confirmar en tienda)',
        categories,
        paymentMethod,
        day: local.toISOString().slice(0, 10),
      });
    if (d === 2) add('Martes del Campo', ['frutas_verduras']);
    if (d === 3) add('Miércoles de carnes frescas', ['proteinas']);
    if (d === 5) {
      add('Viernes Mastercard', [], 'mastercard');
      add('Delicatessen', ['lacteos', 'proteinas']);
    }
    if ([1, 15, 16, 30, 31].includes(local.getUTCDate())) add('Quincena');
    if (d <= 1 || d >= 5) add('Canasta del ahorro', ['despensa']);
  }
  return rows;
}

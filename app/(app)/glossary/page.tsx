import { PageHeader } from "@/components/page-header";

// [English, Spanish, meaning in English, meaning in Spanish]
const TERMS = [
  ["Credit score", "Puntaje de crédito", "A number from 300 to 850 that says how reliably you pay back what you borrow.", "Un número de 300 a 850 que dice qué tan bien pagas lo que te prestan."],
  ["Credit limit", "Límite de crédito", "The most you can owe on a card at once.", "Lo máximo que puedes deber en la tarjeta a la vez."],
  ["Utilization", "Utilización", "The share of your limit you're using. $50 of a $500 limit is 10%.", "La parte del límite que estás usando. $50 de un límite de $500 es 10%."],
  ["Statement closing date", "Fecha de corte", "The day the month's bill is added up. The balance that day usually goes to the credit bureaus.", "El día en que se suma la cuenta del mes. El saldo de ese día normalmente se reporta a las agencias de crédito."],
  ["Due date", "Fecha límite de pago", "The last day to pay without a late fee.", "El último día para pagar sin recargo."],
  ["Statement balance", "Saldo del estado de cuenta", "What you owed on the closing date. Paying all of it by the due date avoids interest.", "Lo que debías el día del corte. Si lo pagas completo a tiempo, no pagas intereses."],
  ["Minimum payment", "Pago mínimo", "The smallest amount that avoids a late fee. Interest still grows on the rest.", "Lo menos que puedes pagar sin recargo. El resto sigue generando intereses."],
  ["APR", "Tasa de interés anual", "What borrowing costs per year. Higher is worse for you.", "Lo que cuesta pedir prestado al año. Más alta es peor para ti."],
  ["APY", "Rendimiento anual", "What savings earn per year, counting interest on interest. Higher is better for you.", "Lo que tus ahorros ganan al año, contando interés sobre interés. Más alto es mejor para ti."],
  ["Autopay", "Pago automático", "The bank pays a bill for you on a set date. Keep enough money in the account.", "El banco paga la cuenta por ti en una fecha fija. Deja suficiente dinero en la cuenta."],
  ["Overdraft", "Sobregiro", "Spending more than your account has. It can come with a fee.", "Gastar más de lo que hay en tu cuenta. Puede traer un cargo."],
  ["Checking account", "Cuenta de cheques o corriente", "The everyday account your debit card uses.", "La cuenta del día a día que usa tu tarjeta de débito."],
  ["Savings account", "Cuenta de ahorros", "An account for money you aren't spending soon.", "Una cuenta para dinero que no vas a gastar pronto."],
  ["Direct deposit", "Depósito directo", "Your pay goes straight into your bank account.", "Tu pago llega directo a tu cuenta."],
  ["Gross pay", "Sueldo bruto", "Pay before taxes.", "El pago antes de impuestos."],
  ["Net pay", "Sueldo neto", "What actually reaches you after taxes.", "Lo que de verdad te llega después de impuestos."],
  ["Withholding", "Retención", "Tax taken out of each paycheck ahead of time.", "Impuesto que te quitan de cada cheque por adelantado."],
  ["Tax refund", "Reembolso de impuestos", "Money back when more was withheld than you owed.", "Dinero que te devuelven si te retuvieron de más."],
  ["Net worth", "Patrimonio neto", "What you have minus what you owe.", "Lo que tienes menos lo que debes."],
  ["Emergency fund", "Fondo de emergencia", "Savings kept for surprises, like a broken phone.", "Ahorros guardados para imprevistos, como un teléfono roto."],
  ["Hard inquiry", "Consulta dura", "A lender checks your credit because you applied. It can lower your score a few points.", "Un banco revisa tu crédito porque aplicaste. Puede bajar tu puntaje unos puntos."],
  ["Annual fee", "Cuota anual", "What some cards charge once a year just for having them.", "Lo que algunas tarjetas cobran una vez al año solo por tenerlas."],
] as const;

export default function GlossaryPage() {
  return (
    <>
      <PageHeader title="Money words" back="/more" />
      <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-sm">
        {TERMS.map(([en, es, enText, esText]) => (
          <li key={en} className="grid grid-cols-2 gap-3 p-3">
            <div>
              <h2 className="text-sm font-semibold">{en}</h2>
              <p className="text-xs text-muted-foreground">{enText}</p>
            </div>
            <div lang="es">
              <h2 className="text-sm font-semibold">{es}</h2>
              <p className="text-xs text-muted-foreground">{esText}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { transactionsApi } from '../api/endpoints'
import type { Account, Category, PaymentMethod, Transaction, TransactionRequest, TransactionType } from '../api/types'
import { ErrorMessage, Field, FormActions } from '../components/ui'
import { paymentMethodLabels, today } from '../lib/format'
import { inputClass } from '../lib/styles'
import CategoryIcon from '../components/CategoryIcon'
import { categoryColor, tint } from '../lib/theme'

interface Props {
  transaction?: Transaction
  accounts: Account[]
  categories: Category[]
  onSaved: () => void
  onCancel: () => void
}

export default function TransactionForm({ transaction, accounts, categories, onSaved, onCancel }: Props) {
  const [type, setType] = useState<TransactionType>(transaction?.type ?? 'EXPENSE')
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : '')
  const [date, setDate] = useState(transaction?.transactionDate ?? today())
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [categoryId, setCategoryId] = useState<number | null>(transaction?.categoryId ?? null)
  const [accountId, setAccountId] = useState(transaction?.accountId ? String(transaction.accountId) : '')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(transaction?.paymentMethod ?? '')
  const [notes, setNotes] = useState(transaction?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>()

  const typeCategories = categories.filter((c) => c.type === type)
  const isIncome = type === 'INCOME'

  function changeType(next: TransactionType) {
    setType(next)
    // La categoria tiene que ser del mismo tipo que el movimiento
    if (!categories.some((c) => c.id === categoryId && c.type === next)) setCategoryId(null)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(undefined)
    const data: TransactionRequest = {
      type,
      amount: Number(amount.replace(',', '.')),
      transactionDate: date,
      description: description.trim(),
      categoryId,
      accountId: accountId ? Number(accountId) : null,
      paymentMethod: paymentMethod || null,
      notes: notes.trim() || null,
      // Campos que el formulario aun no edita: se conservan al actualizar
      currency: transaction?.currency,
      counterparty: transaction?.counterparty,
      reimbursedTransactionId: transaction?.reimbursedTransactionId,
    }
    try {
      if (transaction) await transactionsApi.update(transaction.id, data)
      else await transactionsApi.create(data)
      onSaved()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Tipo */}
      <div className="grid grid-cols-2 gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07]">
        {(['EXPENSE', 'INCOME'] as const).map((t) => {
          const active = type === t
          const Icon = t === 'INCOME' ? ArrowUpRight : ArrowDownRight
          return (
            <button
              key={t}
              type="button"
              onClick={() => changeType(t)}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold transition-all ${
                active ? (t === 'INCOME' ? 'bg-income/15 text-income-text ring-1 ring-income/30' : 'bg-expense/15 text-expense-text ring-1 ring-expense/30') : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="size-4" />
              {t === 'EXPENSE' ? 'Gasto' : 'Ingreso'}
            </button>
          )
        })}
      </div>

      {/* Importe grande */}
      <div className="text-center">
        <div className="inline-flex items-baseline gap-1">
          <span className={`text-2xl font-semibold ${isIncome ? 'text-income-text' : 'text-expense-text'}`}>{isIncome ? '+' : '−'}</span>
          <input
            aria-label="Importe"
            className="w-48 bg-transparent text-center text-5xl font-bold tracking-tight text-white tabular-nums placeholder:text-slate-700 focus:outline-none"
            inputMode="decimal"
            required
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
          />
          <span className="text-2xl font-semibold text-slate-500">€</span>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Descripción">
          <input className={inputClass} required maxLength={255} placeholder="Compra semanal" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Fecha">
          <input type="date" className={inputClass} required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      {/* Categoria como pastillas */}
      <div>
        <span className="mb-1.5 block text-xs font-medium tracking-wide text-slate-400 uppercase">Categoría</span>
        {typeCategories.length === 0 ? (
          <p className="text-sm text-slate-500">No hay categorías de {isIncome ? 'ingresos' : 'gastos'}. Puedes crearlas en «Categorías».</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {typeCategories.map((c) => {
              const selected = categoryId === c.id
              const color = categoryColor(c)
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryId(selected ? null : c.id)}
                  className={`inline-flex items-center gap-2 rounded-full py-1 pr-3.5 pl-1 text-sm transition-all ${
                    selected ? 'text-white ring-1' : 'text-slate-400 ring-1 ring-white/[0.08] hover:text-slate-200 hover:ring-white/20'
                  }`}
                  style={selected ? { backgroundColor: tint(color, 0.14), boxShadow: `inset 0 0 0 1px ${tint(color, 0.6)}` } : undefined}
                >
                  <span className="grid size-6 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.18), color }}>
                    <CategoryIcon name={c.name} className="size-3.5" />
                  </span>
                  {c.name}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Cuenta">
          <select className={inputClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Sin cuenta</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Medio de pago">
          <select className={inputClass} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}>
            <option value="">—</option>
            {Object.entries(paymentMethodLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Notas">
        <textarea className={inputClass} rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      <ErrorMessage error={error} />
      <FormActions onCancel={onCancel} saving={saving} />
    </form>
  )
}

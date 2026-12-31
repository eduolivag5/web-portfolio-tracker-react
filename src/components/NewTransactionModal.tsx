import { queries } from '../api/queries'
import { useApi } from '../hooks/useApi'
import TransactionForm from '../pages/TransactionForm'
import { ErrorMessage, Loading, Modal } from './ui'

/**
 * "Nuevo movimiento" desde cualquier pagina (boton "+" de la barra inferior o de la lateral).
 * Las cuentas y categorias comparten cache con el resto de pantallas, asi que casi siempre abre al instante.
 */
export default function NewTransactionModal({ onClose }: { onClose: () => void }) {
  const accounts = useApi(...queries.accounts(true))
  const categories = useApi(...queries.categories())
  const error = accounts.error ?? categories.error

  return (
    <Modal title="Nuevo movimiento" onClose={onClose}>
      {error ? (
        <ErrorMessage error={error} />
      ) : accounts.data && categories.data ? (
        <TransactionForm
          accounts={accounts.data}
          categories={categories.data}
          onCancel={onClose}
          onSaved={() => {
            onClose()
            accounts.reload()
          }}
        />
      ) : (
        <Loading className="h-64" />
      )}
    </Modal>
  )
}

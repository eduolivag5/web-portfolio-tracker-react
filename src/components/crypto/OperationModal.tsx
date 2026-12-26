import { closedOperation, type OperationState, type PageData } from '../../lib/crypto'
import { Modal } from '../ui'
import { CoinPicker } from './CoinPicker'
import { OperationForm } from './OperationForm'

/** Panel de nueva operacion (primero se elige la moneda) o de edicion de una existente. */
export function OperationModal({
  state,
  data,
  onChange,
  onSaved,
}: {
  state: OperationState
  data: PageData | undefined
  onChange: (state: OperationState) => void
  onSaved: () => void
}) {
  const { picking, operating } = state
  if (!picking && !operating) return null
  const holdingsById = new Map((data?.holdings ?? []).map((h) => [h.assetId, h]))
  const close = () => onChange(closedOperation)

  return (
    <Modal
      title={operating ? `${operating.transaction ? 'Editar operación' : 'Nueva operación'} · ${operating.target.symbol}` : 'Nueva operación'}
      onClose={close}
    >
      {operating ? (
        <OperationForm
          target={operating.target}
          transaction={operating.transaction}
          held={operating.target.assetId != null ? (holdingsById.get(operating.target.assetId)?.quantity ?? 0) : 0}
          usdRate={data?.usdRate?.rate ?? null}
          onBack={picking && !operating.transaction ? () => onChange({ picking: true, operating: null }) : undefined}
          onCancel={close}
          onSaved={() => {
            close()
            onSaved()
          }}
        />
      ) : (
        <CoinPicker assets={data?.assets ?? []} holdingsById={holdingsById} onPick={(target) => onChange({ picking: true, operating: { target } })} />
      )}
    </Modal>
  )
}

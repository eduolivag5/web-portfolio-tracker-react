import { closedInvestmentOperation, type InvestmentOperationState, type InvestmentsData } from '../../lib/investments'
import { Modal } from '../ui'
import { InvestmentOperationForm } from './InvestmentOperationForm'
import { InvestmentPicker } from './InvestmentPicker'

/** Panel de nueva operacion de acciones, ETF y fondos (primero se elige el valor) o de edicion de una existente. */
export function InvestmentOperationModal({
  state,
  data,
  onChange,
  onSaved,
  onPickCrypto,
}: {
  state: InvestmentOperationState
  data: InvestmentsData | undefined
  onChange: (state: InvestmentOperationState) => void
  onSaved: () => void
  /** Si se da, el selector ofrece tambien registrar una operacion de cripto. */
  onPickCrypto?: () => void
}) {
  const { picking, operating } = state
  if (!picking && !operating) return null
  const holdingsById = new Map((data?.holdings ?? []).map((h) => [h.assetId, h]))
  const close = () => onChange(closedInvestmentOperation)

  return (
    <Modal title={operating ? `${operating.transaction ? 'Editar operación' : 'Nueva operación'} · ${operating.asset.symbol}` : 'Nueva operación'} onClose={close}>
      {operating ? (
        <InvestmentOperationForm
          asset={operating.asset}
          transaction={operating.transaction}
          held={holdingsById.get(operating.asset.id)?.quantity ?? 0}
          onBack={picking && !operating.transaction ? () => onChange({ picking: true, operating: null }) : undefined}
          onCancel={close}
          onSaved={() => {
            close()
            onSaved()
          }}
        />
      ) : (
        <InvestmentPicker
          assets={data?.assets ?? []}
          holdingsById={holdingsById}
          onPick={(asset) => onChange({ picking: true, operating: { asset } })}
          onPickCrypto={
            onPickCrypto &&
            (() => {
              close()
              onPickCrypto()
            })
          }
        />
      )}
    </Modal>
  )
}

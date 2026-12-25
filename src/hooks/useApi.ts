import { useCallback, useEffect, useState } from 'react'

interface State<T> {
  data: T | undefined
  error: Error | undefined
  loading: boolean
}

/**
 * Carga datos de la API al montar y cada vez que cambian `deps`.
 * Devuelve `reload` para volver a pedirlos tras crear, editar o borrar.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<State<T>>({ data: undefined, error: undefined, loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetcher().then(
      (data) => !cancelled && setState({ data, error: undefined, loading: false }),
      (error: Error) => !cancelled && setState((s) => ({ data: s.data, error, loading: false })),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])

  return { ...state, reload }
}

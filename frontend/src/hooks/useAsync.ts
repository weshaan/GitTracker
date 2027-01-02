import { useEffect, useState } from "react"

export type AsyncState<T> = {
  status: "loading" | "success" | "error"
  data: T | null
  error: string | null
  reload: () => void
}

export function useAsync<T>(loader: () => Promise<T>, key: string): AsyncState<T> {
  const [status, setStatus] = useState<AsyncState<T>["status"]>("loading")
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [activeKey, setActiveKey] = useState(key)

  if (activeKey !== key) {
    setActiveKey(key)
    setStatus("loading")
    setError(null)
  }

  useEffect(() => {
    let cancelled = false

    loader()
      .then((result) => {
        if (!cancelled) {
          setData(result)
          setStatus("success")
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setData(null)
          setError(caught instanceof Error ? caught.message : "The request failed.")
          setStatus("error")
        }
      })

    return () => {
      cancelled = true
    }
    // The caller supplies a stable key for the current query inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reloadToken])

  return {
    status,
    data,
    error,
    reload: () => {
      setError(null)
      setStatus((current) => (current === "success" ? "success" : "loading"))
      setReloadToken((value) => value + 1)
    },
  }
}

type OkResult<T> = {
  result: 'ok'
  value: T
}
type ErrorResult = {
  result: 'error'
  /** 機器が返した 3 桁のエラーコード */
  code: string
  description: string
}
export type Result<T> = OkResult<T> | ErrorResult

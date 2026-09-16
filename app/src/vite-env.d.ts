/// <reference types="vite/client" />

/**
 * 抓取自 /lynchpin/api/meta 与 /lynchpin/api/detail 的响应快照。
 * 作为接口不可用时的离线数据源（见 src/lib/api.ts）。
 */
declare module '*.json' {
  const value: unknown;
  export default value;
}

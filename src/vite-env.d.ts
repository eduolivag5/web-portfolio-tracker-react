/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_CMC_LOGO_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Nombres de las imagenes de public/logos (ver publicLogos en vite.config.ts). */
declare module 'virtual:public-logos' {
  const files: string[]
  export default files
}

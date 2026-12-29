declare module '*.css'
declare module '*.svg' { const url: string; export default url }
interface ImportMeta { readonly env: { DEV: boolean; MODE: string } }

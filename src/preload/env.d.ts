import type { CadPilotApi } from './index'

declare global {
  interface Window {
    cadpilot: CadPilotApi
  }
}
export {}

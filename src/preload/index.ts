import { contextBridge, ipcRenderer } from 'electron'
import type { ActionFeedback, AppStatePayload, CycloidCurveParams, ThemeMode } from '../shared/types'

const api = {
  getState: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:getState'),
  onState: (listener: (state: AppStatePayload) => void): (() => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: AppStatePayload) => listener(payload)
    ipcRenderer.on('cadpilot:state', wrapped)
    return () => {
      ipcRenderer.removeListener('cadpilot:state', wrapped)
    }
  },
  selectPreset: (id: string): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:selectPreset', id),
  setStep: (index: number): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:setStep', index),
  nextStep: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:nextStep'),
  prevStep: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:prevStep'),
  setOperation: (index: number): Promise<AppStatePayload> =>
    ipcRenderer.invoke('cadpilot:setOperation', index),
  nextOperation: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:nextOperation'),
  prevOperation: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:prevOperation'),
  markStepDone: (done: boolean): Promise<AppStatePayload> =>
    ipcRenderer.invoke('cadpilot:markStepDone', done),
  resetProgress: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:resetProgress'),
  syncToDetectedStep: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:syncToDetectedStep'),
  setAutoAdvance: (enabled: boolean): Promise<AppStatePayload> =>
    ipcRenderer.invoke('cadpilot:setAutoAdvance', enabled),
  setHudVisible: (visible: boolean): Promise<AppStatePayload> =>
    ipcRenderer.invoke('cadpilot:setHudVisible', visible),
  setTheme: (theme: ThemeMode): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:setTheme', theme),
  toggleGhost: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:toggleGhost'),
  showMe: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:showMe'),
  undo: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:undo'),
  fitCamera: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:fitCamera'),
  refreshTelemetry: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:refreshTelemetry'),
  generateCycloidCurve: (params: CycloidCurveParams): Promise<AppStatePayload> =>
    ipcRenderer.invoke('cadpilot:generateCycloidCurve', params),
  copyCycloidScript: (params: CycloidCurveParams): Promise<ActionFeedback> =>
    ipcRenderer.invoke('cadpilot:copyCycloidScript', params),
  clearHint: (): Promise<AppStatePayload> => ipcRenderer.invoke('cadpilot:clearHint'),
  copyAntigravityPrompt: (): Promise<AppStatePayload> =>
    ipcRenderer.invoke('cadpilot:copyAntigravityPrompt'),
  setCoachCollapsed: (collapsed: boolean): Promise<boolean> =>
    ipcRenderer.invoke('cadpilot:setCoachCollapsed', collapsed),
  resetWindowPositions: (): Promise<boolean> => ipcRenderer.invoke('cadpilot:resetWindowPositions'),
  minimizeCoach: (): Promise<void> => ipcRenderer.invoke('cadpilot:minimizeCoach'),
  quitApp: (): Promise<void> => ipcRenderer.invoke('cadpilot:quitApp')
}

contextBridge.exposeInMainWorld('cadpilot', api)
export type CadPilotApi = typeof api

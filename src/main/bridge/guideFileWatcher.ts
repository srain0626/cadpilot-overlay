import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import type { PartRecipe } from '../../shared/types'
import { normalizeRecipe } from './recipeValidator'

export class GuideFileWatcher {
  private readonly filePath: string
  private readonly onRecipeChanged: (recipe: PartRecipe, sourceLabel: string) => void
  private watcher: fs.FSWatcher | null = null
  private debounceTimer: NodeJS.Timeout | null = null
  private lastHash = ''

  constructor(workspaceRoot: string, onRecipeChanged: (recipe: PartRecipe, sourceLabel: string) => void) {
    this.filePath = path.join(workspaceRoot, 'guides', 'active-guide.json')
    this.onRecipeChanged = onRecipeChanged
  }

  public getFilePath(): string {
    return this.filePath
  }

  public ensureDir(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
  }

  public saveRecipe(recipe: PartRecipe): void {
    this.ensureDir()
    const content = JSON.stringify(recipe, null, 2)
    this.lastHash = createHash('sha256').update(content).digest('hex')
    fs.writeFileSync(this.filePath, content, 'utf8')
  }

  public listSavedGuides(): PartRecipe[] {
    const dir = path.dirname(this.filePath)
    const activeName = path.basename(this.filePath)
    if (!fs.existsSync(dir)) return []

    const recipes: PartRecipe[] = []
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json') || entry === activeName) continue
      const fullPath = path.join(dir, entry)
      try {
        const raw = fs.readFileSync(fullPath, 'utf8')
        if (!raw.trim()) continue
        recipes.push(normalizeRecipe(JSON.parse(raw), 'antigravity'))
      } catch (err) {
        console.error(`[GuideFileWatcher] failed reading saved guide "${entry}":`, err)
      }
    }
    return recipes.sort((a, b) => b.createdAt - a.createdAt)
  }

  public tryLoadExisting(): PartRecipe | null {
    try {
      if (!fs.existsSync(this.filePath)) return null
      const content = fs.readFileSync(this.filePath, 'utf8')
      if (!content.trim()) return null
      const hash = createHash('sha256').update(content).digest('hex')
      this.lastHash = hash
      return normalizeRecipe(JSON.parse(content), 'antigravity')
    } catch (err) {
      console.error('[GuideFileWatcher] failed reading initial guide:', err)
      return null
    }
  }

  public start(): void {
    this.ensureDir()
    const dir = path.dirname(this.filePath)
    const fileName = path.basename(this.filePath)
    try {
      this.watcher = fs.watch(dir, (_eventType, changedName) => {
        if (changedName && changedName !== fileName) return
        if (this.debounceTimer) clearTimeout(this.debounceTimer)
        this.debounceTimer = setTimeout(() => {
          this.handleFileUpdate()
        }, 250)
      })
    } catch (err) {
      console.error('[GuideFileWatcher] watch error:', err)
    }
  }

  public stop(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
      this.debounceTimer = null
    }
    if (this.watcher) {
      this.watcher.close()
      this.watcher = null
    }
  }

  private handleFileUpdate(): void {
    try {
      if (!fs.existsSync(this.filePath)) return
      const content = fs.readFileSync(this.filePath, 'utf8')
      if (!content.trim()) return
      const hash = createHash('sha256').update(content).digest('hex')
      if (hash === this.lastHash) return
      this.lastHash = hash
      const recipe = normalizeRecipe(JSON.parse(content), 'antigravity')
      this.onRecipeChanged(recipe, 'guides/active-guide.json')
    } catch (err) {
      console.error('[GuideFileWatcher] reload ignored (invalid JSON):', err)
    }
  }
}

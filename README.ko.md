# CadPilot Overlay

[English](README.md) | 한국어

**라이선스:** ISC · **지원 OS:** Windows 10 / 11 x64

CadPilot Overlay는 Autodesk Fusion 360 화면 위에 투명 HUD 오버레이와 단계별 코치 창을 띄워주는 Electron 데스크톱 앱입니다. AI 에이전트에게 만들고 싶은 부품을 요청하면 `PartRecipe` JSON을 생성해 오버레이로 전송하고, 3D 공간 타겟 마커·툴바 하이라이트·자동 단계 검증을 실시간으로 표시합니다.

로컬 Streamable HTTP MCP 서버, REST/SSE 엔드포인트, Node.js CLI 스크립트, 파일 감시기를 모두 제공하므로 Claude Code, Cursor, Codex CLI, Antigravity, Windsurf, Gemini CLI 등 어떤 AI 하네스에서도 바로 연동할 수 있습니다.

---

## 요구 사항 및 동작 범위

- **OS:** Windows 10 / 11 x64
- **런타임:** Node.js 20+
- **CAD 프로그램:** Autodesk Fusion 360

환경별 동작 범위:
- **Fusion 360 MCP 미연결 시:** 코치 창, 기본 내장 프리셋(`phone-stand`), `guides/` 샘플 레시피 열람 및 수동 단계 이동은 즉시 동작합니다.
- **Fusion 360 MCP 연결 시 (`http://127.0.0.1:27182/mcp`):** 실시간 텔레메트리(`activeCommand`, 스케치, 본체, 타임라인), 자동 단계 완료 판정, 3D 좌표 화면 투영 마커, 고스트/시범 스크립트 실행이 활성화됩니다.
- **`CadPilotBridge` 애드인 설치 시 (`http://127.0.0.1:27184`):** MCP 스크립트 누적 한도 없이 영구적인 0-누수 텔레메트리를 사용합니다(장시간 모델링 시 권장).

---

## 빠른 시작

```powershell
# 1. 의존성 설치
npm install

# 2. 개발 모드 실행 (HUD 오버레이 + Step Coach 동시 실행)
npm run dev

# 3. (선택) 타입 체크 및 프로덕션 번들 빌드 (out/ 디렉터리 생성)
npm run typecheck
npm run build
```

> **참고:** `npm run build`로 프로덕션 번들을 만들어 두면, 이후 `scripts/push-guide.mjs`를 호출할 때 `:27183` 브릿지가 꺼져 있어도 `npm run dev` 대신 빌드된 Electron 앱(`out/main/index.js`)을 자동으로 실행합니다.

---

## 여러 AI 하네스에서 연동하기

저장소 루트에 [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md)와 함께 전체 CAD 코칭 스킬([.agents/skills/fusion-cad-guide/SKILL.md](.agents/skills/fusion-cad-guide/SKILL.md)) 및 실전 하드웨어 공차 표([production-hardware-specs.md](.agents/skills/fusion-cad-guide/references/production-hardware-specs.md))가 포함되어 있습니다.

먼저 앱(`npm run dev` 또는 `npm run build`)을 준비한 뒤, 사용 중인 하네스에 맞게 연결하세요.

### Claude Code
루트의 `CLAUDE.md`를 자동으로 읽습니다. 아래 명령으로 로컬 MCP 서버를 등록하세요:

```bash
claude mcp add --transport http cadpilot-overlay http://127.0.0.1:27183/mcp
```

### Cursor
`AGENTS.md`와 `.agents/skills/fusion-cad-guide/SKILL.md`를 참조합니다. 워크스페이스(또는 전역 설정)의 `.cursor/mcp.json`에 아래 내용을 추가하세요:

```json
{
  "mcpServers": {
    "cadpilot-overlay": {
      "url": "http://127.0.0.1:27183/mcp"
    }
  }
}
```

### Codex CLI
`AGENTS.md`와 `.agents/skills/`를 자동으로 인식합니다. `~/.codex/config.toml`에 아래 설정을 추가하세요:

```toml
[mcp_servers.cadpilot_overlay]
url = "http://127.0.0.1:27183/mcp"
```

### Antigravity / Windsurf / Gemini CLI
워크스페이스 내 `.agents/skills/fusion-cad-guide/SKILL.md`가 자동 등록됩니다. `mcp_config.json`에 로컬 브릿지를 추가하세요:

```json
{
  "mcpServers": {
    "cadpilot-overlay": {
      "serverUrl": "http://127.0.0.1:27183/mcp"
    }
  }
}
```

다른 폴더에서 Antigravity를 쓸 때도 스킬을 사용하려면 전역 설치 스크립트를 실행하세요:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-global-skill.ps1
```

### MCP 없는 CLI / 스크립트 기반 하네스
MCP 설정 없이 셸 실행이나 파일 쓰기만 가능한 에이전트도 제공된 Node.js 스크립트로 전체 기능을 사용할 수 있습니다:

```powershell
# 레시피 JSON 로드 (guides/active-guide.json 저장 + 앱 미실행 시 자동 실행)
node scripts/push-guide.mjs guides/nema17-robot-arm-42mm.json

# 현재 진행 상태, Fusion 360 텔레메트리 조회 및 뷰포트 스크린샷 저장
node scripts/get-state.mjs --screenshot guides/latest-fusion.png

# 3D 타겟 좌표(mm)와 툴바 강조가 포함된 실시간 힌트 띄우기
node scripts/push-hint.mjs --message "원점과 선 끝점을 이어 닫힌 프로파일을 만드세요." --severity warning --point 0,0,0 --toolbar sketch_line

# 현재 힌트 지우기
node scripts/push-hint.mjs --clear
```

---

## 로컬 브릿지 API 및 MCP 명세 (`127.0.0.1:27183`)

### MCP 도구 (`POST http://127.0.0.1:27183/mcp`, 프로토콜 `2025-03-26`)
| 도구 이름 | 설명 |
| :--- | :--- |
| `cadpilot_load_guide` | `PartRecipe` JSON 커리큘럼을 오버레이에 로드합니다. |
| `cadpilot_push_hint` | 코칭 배너(`message`, `severity`: `info` \| `tip` \| `warning`), `point3dMm`, `toolbarHint`를 HUD에 표시합니다 (`clear: true`로 해제). |
| `cadpilot_navigate_step` | 특정 `stepIndex` 이동, 완료 처리(`markCompleted`), 현재 스텝 치수/문구 `patch`를 수행합니다. |
| `cadpilot_get_state` | 학습 진행률, `stepEval`, Fusion 360 텔레메트리, 선택적 base64 PNG `screenshot`을 반환합니다. |

### HTTP REST / SSE 엔드포인트
| 엔드포인트 | 설명 |
| :--- | :--- |
| `GET /health` | 브릿지 상태, Fusion 연결 여부, 현재 레시피 및 스텝 인덱스 조회 |
| `GET /api/state[?screenshot=true]` | 전체 상태 JSON 및 선택적 base64 뷰포트 스크린샷 반환 |
| `GET /api/events` | 실시간 상태 변경 SSE 스트림 |
| `POST /api/curriculum` | `PartRecipe` JSON 업로드 및 즉시 적용 |
| `POST /api/hint` | 실시간 힌트 표시 (`DELETE /api/hint`로 해제) |
| `POST /api/step` | 스텝 이동 또는 현재 스텝 패치 |

앱 실행 중 `guides/active-guide.json` 파일에 유효한 `PartRecipe` JSON을 직접 저장해도 파일 감시기를 통해 즉시 반영됩니다.

---

## 텔레메트리 모드 (`MCP Smart` vs `CadPilotBridge` 애드인)

Fusion 360의 기본 MCP `script` 실행 도구는 호출할 때마다 내부 Python `stdout` 래퍼가 누적되어 약 370회 이후 빈 문자열(`""`)을 반환하는 한계가 있습니다. CadPilot Overlay는 두 가지 모드로 이를 처리합니다.

1. **`MCP Smart` 모드 (기본값, 별도 설치 불필요):** 누수가 없는 `activeCommand`만 상시 폴링하고, 형상·좌표 스크립트는 명령이 전환될 때만 호출합니다. 한도에 도달하면 안전하게 형상 폴링을 중지하며, Fusion 360 재시작 또는 `Alt + R`로 복구합니다.
2. **`CadPilotBridge` 애드인 모드 (권장, 0-누수):** Fusion 360 내부에 경량 Python HTTP 서버(`127.0.0.1:27184`)를 띄워 호출 횟수 제한 없이 고주사율 3D 마커 추적을 유지합니다.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-fusion-addin.ps1
```

설치 후 Fusion 360 상단 **[유틸리티] > [애드인] > [스크립트 및 애드인]** (`Shift+S`)을 열고 **[애드인]** 탭에서 `CadPilotBridge`를 선택한 뒤 **시작 시 실행** 체크 후 **[실행]**을 누르세요.

### 선택 사항: 사이클로이드 디스크 생성 스크립트
Fusion 360용 `CycloidDiscGenerator` 스크립트를 설치하려면 아래 명령을 실행하세요:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-cycloid-script.ps1
```

---

## 단축키

| 단축키 | 동작 |
| :--- | :--- |
| `Alt + ←` / `Alt + →` | 이전 / 다음 스텝 이동 |
| `Alt + ↑` / `Alt + ↓` | 이전 / 다음 세부 작업(Operation) 이동 |
| `Alt + G` | Fusion 360 내 반투명 목표 실루엣(Ghost Guide) 토글 |
| `Alt + O` | 공간 HUD 오버레이 표시 토글 |
| `Alt + R` | Fusion 360 형상/좌표 상태 수동 새로고침 |
| `Alt + H` | 현재 스텝 + Fusion 360 상태 질문 프롬프트 클립보드 복사 |

---

## 저장소 구조

```text
.
├── AGENTS.md                        # 모든 AI 하네스 공용 진입 문서 및 단위 규칙
├── CLAUDE.md                        # Claude Code 전용 지침 및 MCP 등록 안내
├── .agents/skills/fusion-cad-guide/ # PartRecipe 스키마, 모델링 가드레일, 하드웨어 규격집
├── src/
│   ├── main/                        # Electron 메인 프로세스, 로컬 브릿지(:27183), MCP 클라이언트(:27182), 프리셋
│   ├── preload/                     # Electron preload IPC 브릿지
│   ├── renderer/                    # 코치 창 및 투명 HUD 오버레이 (React + Tailwind v4)
│   └── shared/                      # 공용 TypeScript 타입 (PartRecipe, TelemetrySnapshot 등)
├── scripts/                         # CLI 헬퍼 (push-guide, get-state, push-hint) 및 PS1 설치 스크립트
├── fusion-addin/CadPilotBridge/     # 선택 설치 0-누수 Fusion 360 Python 애드인 (:27184)
├── fusion-scripts/CycloidDiscGenerator/ # 선택 설치 사이클로이드 스플라인 생성 스크립트
└── guides/                          # 활성 가이드 파일 및 샘플 PartRecipe JSON 모음
```

`guides/`에 포함된 샘플 레시피:
- `nema17-robot-arm-42mm.json`, `nema17-cycloidal-complete.json`
- `mks42d-j1-base-clamp.json`, `mks42d-j2-shoulder-pod.json`
- `noah-1b1-coupon-motor.json`, `noah-1b2-herringbone-gears.json`, `noah-1b3-carrier-hub.json`, `noah-1b4-pcb-cover-assembly.json`

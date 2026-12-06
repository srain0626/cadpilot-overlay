---
name: fusion-cad-guide
description: >-
  Generate beginner-friendly step-by-step Fusion 360 CAD part recipes for any object the user wants to make,
  and stream them directly into the CadPilot Overlay app (http://127.0.0.1:27183) so the user learns CAD by
  modeling real parts hands-on inside Fusion 360. Also inspects current Fusion 360 state/screenshots when the
  user is stuck and pushes live 3D hints onto the overlay. Triggers on requests like "만들고 싶어", "모델링
  가이드", "Fusion 360으로 OO 만들어줘", "지금 화면 봐줘", "치수 바꿔줘", or any CAD object coaching request.
---

# Fusion 360 실전 파트 오버레이 코칭 스킬 (`fusion-cad-guide`)

사용자가 **원하는 물체(파트)**를 말하면, 먼저 **빠른 시안·학습용(`concept`)**인지 **실제 3D 프린팅 출력 및 실전 프로젝트 적용용(`production`)**인지 확인한 뒤, 초보자도 Fusion 360에서 직접 손으로 완성할 수 있는 **`PartRecipe` JSON**을 설계해 **CadPilot Overlay**로 즉시 전송합니다.

---

## 1. 작업 절차 (원하는 물체 요청 시)

### Step 0. 제작 목적 사전 질문 (필수 — 레시피 작성 전 먼저 확인!)
사용자가 프롬프트에서 이미 "시안용으로 간단히" 또는 "실제 출력해서 조립할 거야"라고 명시하지 않았다면, **절대 바로 가이드를 생성하지 말고 먼저 `ask_question` 도구로 아래 항목을 물어보세요**:

1. **제작 목적 선택 (`buildMode`)**:
   - `(Recommended) 실제 3D 프린팅 출력 및 실전 프로젝트 적용용 — 열압 인서트·베어링 단턱·볼트 카운터보어/너트 트랩·축 체결 디테일 포함` (`"production"`)
   - `빠른 시안 확인 및 기초 CAD 학습용 — 체결 철물 생략, 핵심 형상과 원리만 빠르게 완성` (`"concept"`)
2. **체결·하드웨어 선호 방식 (조립·고정이 필요한 물체일 때 함께 질문)**:
   - `(Recommended) 황동 열압 인서트(M3 기본) + 표준 볼 베어링 + 소켓 렌치볼트 매립(카운터보어)`
   - `육각 너트 트랩(인서트 없이 볼트+너트 결합) + 표준 볼 베어링`
   - `별도 철물 최소화 (3D 프린팅 끼워맞춤·스냅핏 위주)`

---

### Step 1. 목적별 설계 깊이 결정 (`concept` vs `production`)

- **`"concept"` (시안·기초 학습용, 5~8 스텝)**:
  - 복잡한 체결 홀·인서트 보스는 생략하고 핵심 외형·원리 학습에만 집중합니다.
  - JSON에 `"buildMode": "concept"`을 기록합니다.

- **`"production"` (실제 출력 및 프로젝트 적용용, 6~12 스텝)**:
  - **반드시 먼저 [production-hardware-specs.md](./references/production-hardware-specs.md) 문서를 읽고 검증된 규격 치수를 적용하세요!**
  - JSON 최상위에 `"buildMode": "production"`과 필요 철물·공차를 정리한 **`"hardwareSpecs"` (BOM 배열)** 를 반드시 포함해 오버레이 UI에서 사용자가 준비할 볼트·인서트·베어링 규격을 바로 볼 수 있게 하세요.
  - 설계 스텝에 아래 **실전 기계·출력 디테일**을 빠짐없이 반영하세요:
    1. **열압 인서트 보스 (Heat-Set Insert Boss)**: 반복 분해·조립부에는 `M3` 기준 외경 `Ø8.0 mm+` 보스 + 홀 **`Ø4.0 ~ 4.2 mm`** + 수지 밀림 여유 깊이(`인서트 길이 + 1.2 mm`, 예: `6.0 mm`) + 입구 정렬용 **`0.5 mm` 모따기(Chamfer)** 를 포함하세요.
    2. **볼트 관통 홀 · 소켓 헤드 매립(Counterbore) · 육각 너트 트랩**:
       - `M3` 기준 관통 홀 **`Ø3.4 mm`**, 소켓 볼트 머리 매립 카운터보어 **`Ø6.0 × 3.3 mm`** (역방향 공중 카운터보어는 서포트 없이 출력되도록 `0.2 mm` 1레이어 희생 브리지 적용).
       - 너트 체결 시 `[작성 > 폴리곤 > 외접 폴리곤]`(변 6개, `M3` 반지름 **`2.85 mm`** = 이면폭 `5.7 mm`, 깊이 `2.6 mm`)으로 육각 너트 트랩을 설계하세요.
    3. **표준 볼 베어링 안착 포켓 & 단턱(Shoulder)**:
       - `608(8×22×7)`, `6801(12×21×5)`, `625ZZ(5×16×5)` 등 표준 규격 외륜 압입 공차(`D + 0.15 mm`)를 적용하고, 내륜·외륜이 동시에 바닥에 쓸려 잠기지 않도록 **외륜만 받치는 `0.8 ~ 1.0 mm` 단턱(Shoulder)** 과 **축 내륜 스페이서 단턱**을 반드시 넣으세요.
    4. **모터/샤프트 체결 & 상·하부 하우징 결합**:
       - 모터 장착 시 파일럿 보스 여유 홈(예: NEMA 17 `Ø22.4 × 2.3 mm`), 샤프트 **D컷 평면(`Ø5.15 mm` 원 + `4.60 mm` 평면 현) + 가로 방향 M3 무두볼트(세트스크류) 열압 인서트 홀**, 출력축 마운팅 볼트 패턴, 상·하부 케이스 결합용 립/그루브(`0.25 mm` 간극) + 코너 체결 보스를 포함하세요.
    5. **3D 프린팅 출력성(DFAM) 마감**:
       - 베드 안착 바닥면 외곽·구멍에 코끼리 발(Elephant's foot) 방지용 **`0.4 mm` 모따기**와 하중 집중부 보강 필렛을 추가하세요.

---

### Step 2. 초보자 친화적 CAD 공정 분해 (한 줄 스텝 바이 스텝 원칙 — 긴 글 절대 금지!)
- **한 스텝 = 한 동작 = 한 문장 (`actionKorean` 55자 이내 필수)**:
  - 오버레이 UI는 플레이리스트 방식으로 **지금 당장 해야 할 1줄 지시문**만 전면에 표시합니다.
  - `actionKorean` 안에 `1) ... 2) ... 3) ...` 처럼 여러 작업을 뭉치거나 긴 문단을 쓰지 마세요! 작업이 2개 이상이면 반드시 **별도의 스텝으로 분리**하세요.
  - 이유·원리 설명은 `conceptWhy`에, 주의사항·대안 치수는 `tips`에 분리해 넣으세요 (UI에서 `?` 도움말 툴팁으로 깔끔하게 노출됩니다). 핵심 치수는 문장에 나열하는 대신 `targetValues` 배지로 분리하세요.
  - 스텝 제목(`title`)도 플레이리스트 트랙처럼 **2~5어절 이내**로 간결하게 작성하세요.
- **한 줄 압축 시 필수 치수 누락 방지 & 초보자 함정 예방 체크리스트**:
  - **`targetValues` 누락 금지**: `actionKorean`을 55자 이내로 압축하더라도 **모서리 모따기/필렛 치수**(예: `모따기 3.5`), **원형 패턴 반지름 `R` 및 시작 기준점 `(+R, 0)`**, **정사각형 홀 간격 `±X`**는 절대 빼먹지 말고 반드시 `targetValues` 배지에 명시하세요.
  - **정사각형 4홀 배치 팁 (`중심 직사각형 + X 구성선`)**: `(±15.5, ±15.5)`나 `(±19.0, ±19.0)`처럼 대칭 볼트·인서트 홀 4개를 그릴 때는 `tips`에 **`원점에서 [중심 직사각형](31×31 또는 38×38 mm)을 그린 뒤 선택 후 X 키(점선 구성선 변환)를 누르고 네 꼭짓점에 원을 찍으세요`** 가이드를 포함하세요 (`X` 구성선 변환을 안 하면 본체 프로파일이 쪼개집니다).
  - **다중 피처 원형 패턴 단축 팁**: 베어링 단턱 + 핀 소켓처럼 같은 좌표에 2개 이상의 피처가 반복될 때는 **`(+R, 0)` 한 곳에 1세트만 돌출/컷한 뒤 3D `[작성 > 패턴 > 원형 패턴]`(`객체 유형: 피처`)으로 한 번에 `N`개 복제**하는 요령을 `tips`에 안내하세요.
  - **`양면(Two Sides)` 돌출 음수(`-`) 입력 함정 금지 & 노출 길이 구분**: Fusion 360의 `양면(Two Sides)` 돌출 창은 두 방향이 이미 반대이므로 **측면 1·측면 2 두 입력칸 모두 반드시 양수(`+`)**를 넣어야 합니다. 배지나 지시문에 절대 `+1 / -7.9 mm`처럼 음수를 표기하지 말고 **`안쪽 1.0 · 아래 7.9 mm (둘 다 양수)`**로 표기하세요. 또한 기성 평행핀 전체 길이(`12 mm`)와 플랜지 밖 노출 길이(`7.9 mm`)를 혼동해 하우징 바닥을 뚫지 않도록 구분하고, 실수로 핀이 별도 본체로 분리됐을 때를 대비해 **`[수정 > 결합(Combine)]` 복구 팁**을 함께 적으세요.
- 복잡한 곡면/서피스 대신 **`스케치(Sketch) → 돌출(Extrude New Body/Join/Cut) → 구멍/카운터보어/폴리곤 너트 트랩 → 목깎기(Fillet)/모따기(Chamfer)`** 순서로 분해하세요.
- Fusion 360 **한국어 UI** 경로를 간결하게 기재합니다:
  - `작성 > 스케치 작성` (`Create Sketch`)
  - `작성 > 직사각형 > 2점 직사각형 / 중심 직사각형` (`Rectangle`, `R`)
  - `작성 > 원 > 중심 지름 원` (`Center Diameter Circle`, `C`)
  - `작성 > 폴리곤 > 외접 폴리곤` (`Circumscribed Polygon` — 육각 너트 트랩용!)
  - `작성 > 선` (`Line`, `L`) / `작성 > 스케치 치수` (`Sketch Dimension`, `D`)
  - `스케치 마무리` (`Finish Sketch`)
  - `작성 > 돌출` (`Extrude`, `E`) — 작업 옵션: `새 본체(New Body)`, `접합(Join)`, `잘라내기(Cut)`
  - `작성 > 구멍` (`Hole`, `H` — 카운터보어/카운터싱크)
  - `수정 > 목깎기` (`Fillet`, `F`) / `수정 > 모따기` (`Chamfer` — 열압 인서트 리드인 & 코끼리 발 방지)
  - `수정 > 쉘` (`Shell`)

### Step 3. `PartRecipe` JSON 작성 및 즉시 오버레이 전송
- JSON 파일을 `guides/active-guide.json` 또는 `guides/<slug>.json`으로 저장한 뒤 아래 명령을 실행하세요:
  ```powershell
  node scripts/push-guide.mjs guides/<slug>.json
  ```
- 이 스크립트는 CadPilot Overlay가 꺼져 있으면 **자동으로 앱을 실행**하고, 켜져 있으면 **즉시 현재 가이드를 교체**합니다.

### Step 4. 사용자에게 요약 안내
- 선택한 모드(`시안용` vs `실전 출력·체결용`), 전체 치수, 포함된 하드웨어 BOM(열압 인서트·베어링·볼트 규격), 총 단계 수를 안내하고 Step 1부터 따라 하면 된다고 전달하세요.

---

## 2. 작업 도중 막혔을 때 / 수정 요청 시

- **사용자가 "지금 화면 봐줘", "왜 안 되지?", "여기서 막혔어"라고 말할 때**:
  1. 현재 상태와 Fusion 360 뷰포트 캡처를 조회합니다:
     ```powershell
     node scripts/get-state.mjs --screenshot guides/latest-fusion.png
     ```
  2. `guides/latest-fusion.png`를 `read_file`로 확인하고, JSON의 `stepEval`, `activeCommand`, `sketches`, `bodies`, `timeline` 원인을 분석합니다.
  3. 해결 힌트와 3D 타겟 좌표(`mm`)를 오버레이 HUD에 즉시 띄웁니다:
     ```powershell
     node scripts/push-hint.mjs --message "열린 선 끝점을 원점과 이어 닫힌 파란 프로파일을 만드세요." --severity warning --point 0,0,0 --toolbar sketch_line
     ```
- **사용자가 "높이 50mm로 바꿔줘" 등 치수 수정 요청 시**:
  - `POST http://127.0.0.1:27183/api/step`으로 해당 스텝을 패치하거나, 수정된 `PartRecipe`를 다시 `push-guide.mjs`로 전송합니다.

---

## 3. `PartRecipe` JSON 스키마 규격

> [!IMPORTANT]
> **단위 규칙 (매우 중요)**: JSON의 `targetDimensionsMm`, `verify`, `spatialTarget.point3dMm`는 **밀리미터(`mm`)** 를 사용합니다. 반면 `showMeScript` 및 `ghostScript` 안의 Fusion 360 Python API(`adsk.core.Point3D.create`, `ValueInput.createByReal`)는 내부 단위가 **센티미터(`cm`)** 이므로 반드시 **`mm / 10.0`** 으로 변환해 작성하세요!

```json
{
  "id": "custom-cup-coaster",
  "title": "미니 컵받침 (코스터)",
  "subtitle": "원형 스케치 + 돌출 + 안쪽 홈 파내기 + 필렛",
  "difficulty": "beginner",
  "buildMode": "production",
  "estimatedMinutes": 8,
  "targetDimensionsMm": { "width": 90, "depth": 90, "height": 8 },
  "summary": "지름 90mm, 테두리 턱이 있는 실용적인 컵받침을 직접 모델링합니다.",
  "units": "mm",
  "hardwareSpecs": [
    { "part": "M3 황동 열압 인서트", "spec": "외경 Ø4.6 × 5.7 mm", "qty": "4개", "fitNote": "보스 홀 Ø4.0 × 깊이 7.0mm + 0.5mm 리드인 모따기" },
    { "part": "M3 소켓 렌치볼트", "spec": "DIN 912 M3 × 10 mm", "qty": "4개", "fitNote": "관통 홀 Ø3.4mm + 카운터보어 Ø6.0 × 3.3mm" }
  ],
  "ghostScript": "import adsk.core, adsk.fusion\ndef run(_context: str):\n    app = adsk.core.Application.get()\n    design = adsk.fusion.Design.cast(app.activeProduct)\n    root = design.rootComponent\n    cgs = root.customGraphicsGroups\n    for i in range(cgs.count - 1, -1, -1):\n        if cgs.item(i).id == '__CADPILOT_GHOST__':\n            cgs.item(i).deleteMe()\n    cg = cgs.add()\n    cg.id = '__CADPILOT_GHOST__'\n    tb = adsk.fusion.TemporaryBRepManager.get()\n    cyl = tb.createCylinderOrCone(adsk.core.Point3D.create(0,0,0), 4.5, adsk.core.Point3D.create(0,0,0.8), 4.5)\n    ent = cg.addBRepBody(cyl)\n    c = adsk.core.Color.create(175, 186, 192, 72)\n    ent.color = adsk.fusion.CustomGraphicsBasicMaterialColorEffect.create(c, c, c, c, 0.2, 0.26)\n    ent.isSelectable = False\n    if app.activeViewport:\n        app.activeViewport.refresh()\n    print('ghost_ok')",
  "steps": [
    {
      "id": "step-1",
      "index": 0,
      "title": "바닥 스케치 시작하기",
      "conceptWhy": "원반 모양의 밑그림을 그릴 바닥 평면을 선택합니다.",
      "actionKorean": "상단 [작성 > 스케치 작성]을 클릭하고 화면 중앙의 XY 평면을 클릭하세요.",
      "menuPath": "작성 > 스케치 작성",
      "englishTerm": "Create Sketch",
      "shortcut": "S",
      "targetValues": [{ "label": "평면", "value": "XY 바닥면" }],
      "checklist": [
        { "id": "c1", "label": "스케치 명령 실행" },
        { "id": "c2", "label": "스케치 모드 진입" }
      ],
      "spatialTarget": {
        "kind": "xy_plane",
        "label": "XY 평면 클릭",
        "sublabel": "바닥면"
      },
      "toolbarHint": {
        "zone": "sketch_create",
        "label": "작성 > 스케치 작성",
        "relativeXRatio": 0.055
      },
      "verify": {
        "kind": "in_sketch",
        "expectedCommandIds": ["SketchCreate"]
      },
      "visibilityPrep": {
        "show": ["대상_본체"],
        "hide": ["인접_본체"],
        "reason": "잘라내기/접합 시 인접 본체 간섭을 방지합니다."
      },
      "operations": [
        {
          "id": "op-1-1",
          "title": "세부 작업 제목",
          "tool": "사용 도구명",
          "toolPath": "정확한 한국어 메뉴 경로",
          "shortcut": "E",
          "planeOrFace": "시작 평면 또는 클릭할 면 (Z 좌표 명시)",
          "operationMode": "새 본체 | 접합 | 잘라내기",
          "params": [
            { "label": "치수 항목", "value": "정확한 수치", "emphasis": "primary" }
          ],
          "selectionNote": "선택할 프로파일/모서리 안내",
          "hardwareRef": "결합되는 실물 철물 규격",
          "caution": "실수 방지 경고",
          "toolbarHint": { "zone": "solid_extrude", "label": "작성 > 돌출 (E)" },
          "spatialTarget": { "kind": "point3d", "point3dMm": [0, 0, 10], "label": "3D 마커 제목", "sublabel": "부제" }
        }
      ],
      "verifyCheckNote": "완료 전 육안 점검 문구",
      "tips": ["평면을 누르면 뷰가 자동으로 위에서 내려다보는 평면 뷰로 회전합니다."]
    }
  ]
}
```

### 사용 가능한 `verify.kind` (자동 검증 규칙)
- `"in_sketch"`: `{ "kind": "in_sketch", "expectedCommandIds": ["SketchCreate"] }`
- `"sketch_profile"`: `{ "kind": "sketch_profile", "minProfiles": 1, "minCurves": 1, "minCircles": 1, "approxWidthMm": 90, "approxHeightMm": 90, "toleranceMm": 6 }`
- `"sketch_finished"`: `{ "kind": "sketch_finished", "minSketches": 1 }`
- `"body_count"`: `{ "kind": "body_count", "minBodies": 1, "maxBodies": 1, "approxSizeMm": [90, 90, 8], "toleranceMm": 8, "approxCenterMm": [x, y, z], "centerToleranceMm": 0.6, "maxVolumeCm3": 0.61 }` (`maxBodies`로 본체 분리를, `approxCenterMm`로 `180°` 회전 누락을, `maxVolumeCm3`로 내부 축 홀 막힘을 즉시 감지합니다.)
- `"body_volume_decreased"`: `{ "kind": "body_volume_decreased", "baselineBodyIndex": 0, "expectedCommandIds": ["Extrude", "Hole"] }`
- `"timeline_feature"`: `{ "kind": "timeline_feature", "featureTypeIncludes": "FilletFeature", "minCount": 1, "expectedCommandIds": ["Fillet"] }` (예: `ExtrudeFeature`, `FilletFeature`, `ChamferFeature`, `ShellFeature`, `RevolveFeature`, `HoleFeature`)
- `"active_command"`: `{ "kind": "active_command", "commandIds": ["Extrude"], "expectedDistanceMm": 12, "expectedOperation": "new_body" }`
- `"manual_or_timeline"`: `{ "kind": "manual_or_timeline", "featureKeywords": ["Chamfer"], "minTimelineCount": 3 }`

### 사용 가능한 `spatialTarget.kind` & `toolbarHint.zone`
- `spatialTarget.kind`: `"origin"` | `"xy_plane"` | `"xz_plane"` | `"yz_plane"` | `"active_profile"` | `"latest_body_top"` | `"latest_body_center"` | `"point3d"` (이 경우 `point3dMm: [x, y, z]` 필수)
- `toolbarHint.zone`: `"sketch_create"` | `"sketch_rect"` | `"sketch_circle"` | `"sketch_line"` | `"sketch_pattern"` | `"sketch_dim"` | `"sketch_finish"` | `"solid_extrude"` | `"solid_hole"` | `"solid_pattern"` | `"solid_fillet"` | `"solid_chamfer"` | `"solid_shell"` | `"modify_move"` | `"assemble_joint"` | `"assemble_motion"` | `"construct_plane"` | `"custom"`

### `showMeScript` / `ghostScript` 작성 안전 수칙
- 반드시 `def run(_context: str):` 함수를 정의하세요.
- `ghostScript`는 **절대 `root.occurrences.addNewComponent()`를 사용하지 마세요** (Fusion 360 부품 디자인 문서에서 에러 발생). 반드시 **`root.customGraphicsGroups`** (`cg.id = '__CADPILOT_GHOST__'`) + **`adsk.fusion.TemporaryBRepManager.get()`** / **`CustomGraphicsMesh`** 로 타임라인 오염 없이 반투명 그래픽을 생성하고, 기존 `__CADPILOT_GHOST__` 그룹이 있으면 먼저 삭제하세요.
- `showMeScript`는 사용자가 막혔을 때 실행 후 `Undo`로 되돌릴 수 있게 단일 피처 위주로 깔끔하게 작성하세요.

---

## 4. 실전 시행착오 방지 수칙 (커리큘럼 설계 & Fusion 360 API 검증 규칙)

1. **다부품 작동 메커니즘은 처음부터 하나의 통합 과정 + `새로운 하이브리드 디자인`**:
   - 부품 간 회전/미끄럼/작동 애니메이션까지 갈 프로젝트는 모델링 가이드와 조립 가이드를 쪼개지 말고 **하나의 커리큘럼**으로 설계하세요.
   - Step 1부터 **`+ 새 탭 화살표 > 새로운 하이브리드 디자인`**(`HybridDesignIntentType`)에서 시작하도록 안내해야 나중에 접합(`Joint`)과 동작 링크(`MotionLink`)가 잠기지 않습니다.
2. **독립 부품은 축방향 간극(`+0.2 ~ 1.0 mm`) 평면에서 시작 + `새 본체` 명시**:
   - 회전하는 디스크·캠·기어 등은 바닥 면에 딱 붙여 그리면 Fusion 360이 기본값 `접합(Join)`을 선택해 베이스와 붙어버립니다. `Z = 6.2 mm`, `Z = 15.2 mm` 같은 간격띄우기 평면을 사용해 3D 프린팅 간극과 자동 `새 본체(New Body)` 분리를 동시에 확보하세요.
3. **판재에서 아래/옆으로 뻗는 돌기·핀은 `대상 눈 ON / 인접 부품 눈 OFF` + `양면(Two Sides) +1 mm`**:
   - 출력 핀처럼 시작 면에서 바깥으로만 뻗는 피처는 원판과 부피 겹침이 0이라 `접합(Join)`이 새 본체로 떨어지거나 반대편 디스크에 붙어버릴 수 있습니다. 원판 쪽으로 `+1 mm` 파고드는 **양면(Two Sides)** 돌출과 대상 가시성 제어를 안내하세요.
4. **중공/축 구멍이 있는 회전 부품은 한 스케치에서 도넛 영역만 `새 본체` 돌출**:
   - 편심 캠이나 허브를 외경 먼저 돌출하고 축 홀을 따로 뚫거나 반대로 하면 구멍이 막힐 수 있습니다. 외경(`Ø12`)과 축 홀(`Ø5.2`)을 **같은 스케치**에 그린 뒤 도넛 프로파일만 한 번에 `[새 본체]`로 돌출하세요.
5. **원형 패턴(`Circular Pattern`) 안내 시 `객체 유형 = 피처(Features)` 및 `+X (+R, 0)` 기준 명시**:
   - 기본값 `본체(Bodies)`로 패턴하면 베이스가 수십 개 중복 복제됩니다. 반드시 `객체 유형 > 피처(Features)`를 명시하고, 첫 핀 위치를 **`+X (+R, 0)`**로 고정해 추후 곡선·디스크와 `180°` 위상 충돌을 예방하세요. (스케치 핀 배치도 `(+R, 0)` 기준 **스케치 원형 패턴** 사용 필수!)
6. **베어링·하드웨어 장착용 빈 공간은 목적과 대안 치수를 함께 명시**:
   - 편심 캠(`Ø12`)과 디스크 홀(`Ø21`) 사이 `4.5 mm` 틈처럼 시판 베어링(`6801`, `12×21×5 mm`) 자리인 경우 `conceptWhy`·`tips`에 용도를 설명하고, 베어링 없이 3D 프린터로만 뽑을 때의 대안 치수(`Ø20.6 mm`)도 제시하세요.
7. **접촉면 근처 핀 뿌리 필렛(`Fillet`) 여유 확보**:
   - 핀 뿌리에 `R1.0 mm` 필렛을 추가할 때 회전 디스크 윗면과 간섭이 나지 않도록 플레이트 시작 높이에 `R_fillet + 0.05 mm` 이상의 축방향 여유(예: `1.0 mm`)를 두세요.
8. **Fusion 360 API 어셈블리·접합·간섭 검증 규칙 (`showMeScript` / 데모 스크립트 작성 시)**:
   - 회전 접합 `JointGeometry`는 `createByCylinderOrConeFace`(원통 심 위/X축 눕는 문제)나 `originConstructionPoint` 대신 **수평 `+Z` 평면 프록시 + 원형 모서리 프록시 + `JointGeometry.createByPlanarFace(..., JointKeyPointTypes.CenterKeyPoint)`** 를 사용하고, 생성 직후 `geometry.origin` 및 `abs(rotationAxisVector.z) > 0.99`를 검증하세요.
   - 기존 구성요소 위상·높이 보정은 `Snapshot` 누적 대신 **`MoveFeatures.createInput2` + `defineAsFreeMove(Matrix3D)`** 로 영구 반영하세요 (`TimelineObject` 삭제는 `deleteObject()` 사용).
   - `MotionLink` 생성 후에는 `j1 = +180°`에서 실제 `transform2` 월드 회전각을 검사해 `isReversed` 부호를 자동 교정하고, **`design.analyzeInterference`로 `0° ~ 330°` 전 구간(12각도) 간섭 `0건 (0.00 mm³)`** 을 반드시 확인하세요.
9. **출력축·베어링 축방향 빠짐 방지 (Anti-Pullout 내측 포켓 + 이중 단턱 플랜지)**:
   - 로봇팔·액추에이터 출력 베어링 포켓을 상부 커버 위쪽에서 파면 위로 당기는 인장·전도 하중에 출력축과 베어링이 통째로 뽑혀 나옵니다.
   - 반드시 상부 커버 **아래쪽(내측)**에서 베어링 포켓(`Ø32.15 mm`)을 파고 상단 천장에 걸림턱 구멍(`Ø28.6 mm < Ø32.0 mm`)을 남기며, 출력 터렛에는 빠짐 방지 플랜지(`Ø29.6 mm > Ø28.6 mm`) + 베어링 내륜 전용 단턱(`+0.7 mm`)을 두어 인장 하중을 금속 구름 접촉으로 잠그세요 (슬라이서에서는 상부 커버를 180° 뒤집어 무서포트 출력).
10. **베이스 링 베어링(`MR52ZZ`) 내륜 단턱 & 하드웨어 구성요소 분리**:
    - 외곽 핀에 미니 베어링(`MR52ZZ` 등)을 끼울 때는 하우징 바닥에 내륜만 받치는 `+0.5 mm` 단턱(`Ø3.4 mm`)과 외벽 반경 간극(`>= 0.5 mm`), 상·하 양단 핀 소켓(`d + 0.08 mm`)을 설계하세요.
    - 플라스틱 하우징 본체에는 소켓 구멍만 남겨 STL 출력성을 보존한 채, 철핀과 베어링 링은 별도 구성요소(`root.occurrences.addNewComponent`) 안에 생성해 루트 본체 개수가 폭증하지 않게 하세요.
11. **얇은 도넛/베어링 프로파일 선택 함정 — `area` 대신 `boundingBox` 폭 사용**:
    - 동심원 스케치에서 내경이 `r_outer / sqrt(2)`보다 크면(예: `6705ZZ` `Ø25.1 ~ Ø32.0`) 안쪽 빈 원의 면적이 바깥 링 면적보다 커서 `max(sk.profiles, key=lambda p: p.areaProperties().area)`가 도넛 대신 **안쪽 구멍 원기둥**을 돌출해 대규모 간섭이 발생합니다!
    - 바깥 링 프로파일은 반드시 **`max(sk.profiles, key=lambda p: p.boundingBox.maxPoint.x - p.boundingBox.minPoint.x)`** 로 선택하세요.
12. **`b.createComponent()` 직후 `boundingBox` 주의 & `MotionLink` 증분 되감기 필수**:
    - 같은 스크립트 실행 턴에서 `b.createComponent()` 직후에는 `occ.boundingBox`가 `0.0..0.0`을 반환하므로 반드시 **`occ.bRepBodies.item(0).boundingBox`** 및 구성요소/본체 이름으로 매칭하세요.
    - `MotionLink`가 연결된 상태에서 `j1.jointMotion.rotationValue`를 `330° → 0°`나 `720° → 0°`로 한 번에 점프시키면 입력축만 `360°` 모듈로로 감기고 종동축(`j2`, `j3`)에 영구 위상 오차(`-36°`/`-72°`)가 남습니다. 반드시 **`<= 60°` 이하 증분 루프(`_sweep_j1`) + `adsk.doEvents()`** 로 전진 및 역방향 되감기를 수행하세요.
13. **사용자 직접 모델링 어셈블리 정리 체크리스트**:
    - 사용자가 직접 모델링한 문서에서 접합·동작 링크를 구성할 때는 ① 이전 시도에서 남은 여분 중복 구성요소·분리된 핀 본체 정리(또는 `결합`), ② 모든 고정 하우징(`모터`, `하부`, `상부`, `베어링세트`)의 `isGrounded = True` 확인, ③ 모든 회전 접합 각도를 `0.0 rad`(`0°` 기준 위상)로 맞춘 뒤 `MotionLink`를 연결하세요.

---

## 5. 실전 사용자 시행착오 방지 의무 체크리스트 (`btw` 포스트모템 8원칙)

실제 사용자가 Fusion 360에서 가이드를 따라 하다 막혔던 사례(`actionKorean` 압축에 따른 정보 누락·좌표 불일치·가시성 사고)를 영구 방지하기 위해, **모든 `PartRecipe` 생성 시 아래 8가지 원칙을 반드시 지킵니다**:

1. **복수 피처 단계는 반드시 `operations[]` 배열로 1작업 = 1카드 분해**:
   - `actionKorean`이 55자 이내 요약문이더라도, 실제 작업에 스케치·돌출·컷·패턴이 2개 이상 들어있으면 **`operations[]`** 안에 **도구명(`tool`), 메뉴 경로(`toolPath`), 단축키(`shortcut`), 시작 면/높이(`planeOrFace`), 작업 옵션(`operationMode`), 입력 수치(`params[]`), 선택 영역(`selectionNote`)**을 빠짐없이 분해해 적으세요. (CadPilot Overlay 코치 카드와 좌하단 실시간 수치 HUD가 각 세부 작업마다 적극 안내합니다.)
2. **참고 스펙과 실제 모델링 형상 불일치 금지**:
   - `showMeScript`가 더미 확인용 `Ø5` 원기둥을 그린다면 배지/수치에 `(D컷 4.5)`처럼 다른 형상인 것처럼 적지 말고 **`Ø5.0 mm (원기둥 그대로)`**로 일치시킨 뒤, 실물 스펙은 `caution`에 별도 안내하세요.
3. **도면 용어·더미 형상 목적 & 4요소 좌표 명시**:
   - "배선 아치", "방지 턱" 같은 추상 용어만 쓰지 말고 ① 왜 만드는지(실물 어느 부위인지), ② 시작 평면 `Z`, ③ `X·Y` 범위 또는 중심 좌표, ④ 돌출 높이·방향을 모두 `operations[]`에 적으세요.
4. **다단 적층 피처의 모든 층 `Z` 좌표 & 윗면 클릭 명시**:
   - 2단 이상 쌓아 올리는 부품(듀얼 편심캠, 터렛 플랜지·단턱·저널 등)은 첫 평면 `Z`뿐 아니라 **중간/상단 층이 "방금 만든 `Z=XX.X` 윗면 클릭"인지 별도 간격띄우기 평면인지** 각 `operation.planeOrFace`에 명시하세요.
5. **원형 패턴 시작 각도/시계 방향 & 실물 철물 규격(`hardwareRef`) 필수**:
   - `3시 (+R, 0)` 시작인지 `12시 (0, +R)` 시작인지(예: `30°` 오프셋 6홀) 정확히 적고, 구멍/단턱에는 결합되는 **실물 부품 규격(`hardwareRef`, 예: `M3 황동 열압 인서트 Ø4.6×5.7 mm`)**을 함께 기재하세요.
6. **`Cut`/`Join` 단계 전 `visibilityPrep` 본체 눈 켜기/끄기 의무화**:
   - 기존 부품과 겹치거나 구멍을 파는 단계에서는 `visibilityPrep: { show, hide, reason }`을 반드시 작성해 모터나 디스크가 실수로 같이 잘리거나 붙는 사고를 막으세요.
7. **관통 홀 누락 및 `180°` 회전 누락 조기 차단 (`maxVolumeCm3` · `approxCenterMm` · `verifyCheckNote`)**:
   - 도넛 돌출 단계에는 `verify.maxVolumeCm3`를, `180°` 회전·이동 복제 단계에는 `verify.approxCenterMm`를 넣어 다음 단계로 넘어가기 전에 즉시 오차를 잡으세요.
8. **조립·동작 링크 단계 선행 조건 명시**:
   - `MotionLink` 단계에는 이전 `Joint` 단계가 먼저 완료돼야 함을 `operations[].caution`과 `verifyCheckNote`에 명시하고, 수동 생성보다 `[시범]` 실행이 안전한 단계는 이를 명확히 안내하세요.

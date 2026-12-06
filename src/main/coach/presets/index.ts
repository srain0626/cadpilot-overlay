import type { PartRecipe } from '../../../shared/types'

export const PRESET_RECIPES: PartRecipe[] = [
  {
    id: 'phone-stand',
    title: '스마트폰 데스크 거치대',
    subtitle: '밑판 스케치 + 돌출 + 등받이 + 필렛',
    difficulty: 'beginner',
    buildMode: 'concept',
    estimatedMinutes: 12,
    source: 'preset',
    targetDimensionsMm: { width: 70, depth: 75, height: 95 },
    summary: '75×70×92 mm 스마트폰 거치대를 만들며 스케치·돌출·목깎기를 익힙니다.',
    units: 'mm',
    createdAt: 1764400000000,
    ghostScript: `import adsk.core, adsk.fusion

def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent
    cgs = root.customGraphicsGroups
    for i in range(cgs.count - 1, -1, -1):
        cg = cgs.item(i)
        if cg.id == '__CADPILOT_GHOST__':
            cg.deleteMe()
    cg = cgs.add()
    cg.id = '__CADPILOT_GHOST__'
    tb = adsk.fusion.TemporaryBRepManager.get()
    base = tb.createBox(
        adsk.core.OrientedBoundingBox3D.create(
            adsk.core.Point3D.create(3.75, 3.5, 0.6),
            adsk.core.Vector3D.create(1, 0, 0),
            adsk.core.Vector3D.create(0, 1, 0),
            7.5, 7.0, 1.2
        )
    )
    back = tb.createBox(
        adsk.core.OrientedBoundingBox3D.create(
            adsk.core.Point3D.create(0.7, 3.5, 5.2),
            adsk.core.Vector3D.create(1, 0, 0),
            adsk.core.Vector3D.create(0, 1, 0),
            1.4, 7.0, 8.0
        )
    )
    c = adsk.core.Color.create(175, 186, 192, 72)
    eff = adsk.fusion.CustomGraphicsBasicMaterialColorEffect.create(c, c, c, c, 0.2, 0.26)
    for body in (base, back):
        ent = cg.addBRepBody(body)
        ent.color = eff
        ent.isSelectable = False
    if app.activeViewport:
        app.activeViewport.refresh()
    print('ghost_phone_stand_cg_ok')
`,
    steps: [
      {
        id: 'ps-1-sketch-enter',
        index: 0,
        title: '바닥 기준 스케치 열기',
        conceptWhy: '모든 3D 모델링은 평면 위에 2D 스케치를 여는 것부터 시작합니다.',
        actionKorean: '[작성 > 스케치 작성]을 누르고 화면 중앙의 XY 바닥 평면을 클릭하세요.',
        menuPath: '작성 > 스케치 작성',
        englishTerm: 'Create Sketch',
        shortcut: 'S',
        checklist: [
          { id: 'c1', label: '스케치 명령 선택' },
          { id: 'c2', label: '스케치 모드 진입' }
        ],
        spatialTarget: {
          kind: 'xy_plane',
          label: 'XY 평면 클릭',
          sublabel: '바닥 기준 평면'
        },
        toolbarHint: {
          zone: 'sketch_create',
          label: '작성 > 스케치 작성',
          relativeXRatio: 0.055
        },
        verify: {
          kind: 'in_sketch',
          expectedCommandIds: ['SketchCreate']
        },
        showMeScript: `import adsk.core, adsk.fusion
def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    sk = design.rootComponent.sketches.add(design.rootComponent.xYConstructionPlane)
    print('sketch_created:' + sk.name)
`,
        tips: ['스케치 모드에 들어가면 우측 상단에 [스케치 마무리] 버튼이 나타납니다.']
      },
      {
        id: 'ps-2-base-rect',
        index: 1,
        title: '밑판 사각형 그리기 (75 × 70)',
        conceptWhy: '치수가 정의된 닫힌 사각형이 있어야 3D 입체로 돌출할 수 있습니다.',
        actionKorean: '원점(0, 0)에서 가로 75 mm · 세로 70 mm 직사각형을 그리세요.',
        menuPath: '작성 > 직사각형 > 2점 직사각형',
        englishTerm: '2-Point Rectangle',
        shortcut: 'R',
        targetValues: [
          { label: '가로', value: '75 mm' },
          { label: '세로', value: '70 mm' }
        ],
        checklist: [
          { id: 'c1', label: '사각형 그리기' },
          { id: 'c2', label: '닫힌 프로파일 형성' },
          { id: 'c3', label: '75 × 70 mm 확인' }
        ],
        spatialTarget: {
          kind: 'origin',
          label: '원점 (0, 0)에서 시작',
          sublabel: '75 [Tab] 70 [Enter]'
        },
        toolbarHint: {
          zone: 'sketch_rect',
          label: '2점 직사각형 (R)',
          relativeXRatio: 0.095
        },
        verify: {
          kind: 'sketch_profile',
          minProfiles: 1,
          minCurves: 4,
          approxWidthMm: 75,
          approxHeightMm: 70,
          toleranceMm: 6
        },
        showMeScript: `import adsk.core, adsk.fusion
def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent
    sk = root.sketches.item(0) if root.sketches.count > 0 else root.sketches.add(root.xYConstructionPlane)
    sk.sketchCurves.sketchLines.addTwoPointRectangle(
        adsk.core.Point3D.create(0, 0, 0),
        adsk.core.Point3D.create(7.5, 7.0, 0)
    )
    app.activeViewport.fit()
    print('rect_added')
`,
        tips: ['숫자 입력 중 Tab 키로 가로·세로 입력 칸을 전환합니다.']
      },
      {
        id: 'ps-3-finish-sketch',
        index: 2,
        title: '스케치 마무리',
        conceptWhy: '2D 스케치를 종료해야 3D 솔리드 돌출 메뉴가 활성화됩니다.',
        actionKorean: '우측 상단 툴바의 [스케치 마무리] 버튼을 클릭하세요.',
        menuPath: '스케치 마무리',
        englishTerm: 'Finish Sketch',
        checklist: [
          { id: 'c1', label: '스케치 생성 확인' },
          { id: 'c2', label: '스케치 편집 종료' }
        ],
        toolbarHint: {
          zone: 'sketch_finish',
          label: '스케치 마무리',
          relativeXRatio: 0.72
        },
        verify: {
          kind: 'sketch_finished',
          minSketches: 1
        },
        tips: ['Shift + 마우스 휠 드래그로 3D 각도를 기울여 볼 수 있습니다.']
      },
      {
        id: 'ps-4-extrude-base',
        index: 3,
        title: '밑판 돌출 (12 mm)',
        conceptWhy: '2D 사각형 면에 두께를 주어 첫 번째 솔리드 본체를 만듭니다.',
        actionKorean: '사각형 면을 선택해 위로 12 mm [새 본체] 돌출하세요.',
        menuPath: '작성 > 돌출',
        englishTerm: 'Extrude',
        shortcut: 'E',
        targetValues: [
          { label: '거리', value: '12 mm' },
          { label: '작업', value: '새 본체' }
        ],
        checklist: [
          { id: 'c1', label: '돌출 실행' },
          { id: 'c2', label: '솔리드 본체 생성' }
        ],
        spatialTarget: {
          kind: 'active_profile',
          label: '사각형 면 선택',
          sublabel: '12 mm 돌출'
        },
        toolbarHint: {
          zone: 'solid_extrude',
          label: '작성 > 돌출 (E)',
          relativeXRatio: 0.085
        },
        verify: {
          kind: 'body_count',
          minBodies: 1,
          minHeightMm: 10,
          footprintMm: [75, 70],
          toleranceMm: 8
        },
        showMeScript: `import adsk.core, adsk.fusion
def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent
    if root.sketches.count == 0:
        sk = root.sketches.add(root.xYConstructionPlane)
        sk.sketchCurves.sketchLines.addTwoPointRectangle(
            adsk.core.Point3D.create(0, 0, 0),
            adsk.core.Point3D.create(7.5, 7.0, 0)
        )
    else:
        sk = root.sketches.item(0)
    if sk.profiles.count > 0:
        root.features.extrudeFeatures.addSimple(
            sk.profiles.item(0),
            adsk.core.ValueInput.createByReal(1.2),
            adsk.fusion.FeatureOperations.NewBodyFeatureOperation
        )
        app.activeViewport.fit()
    print('extruded_base')
`
      },
      {
        id: 'ps-5-backrest-cut-or-add',
        index: 4,
        title: '등받이 기둥 돌출 (80 mm)',
        conceptWhy: '기존 본체의 윗면을 새 스케치 평면으로 삼아 형상을 이어 붙입니다.',
        actionKorean: '밑판 윗면에 14 × 70 mm 사각형을 그려 위로 80 mm [접합] 돌출하세요.',
        menuPath: '윗면 스케치 → 작성 > 돌출(접합)',
        englishTerm: 'Extrude Join',
        shortcut: 'R → E',
        targetValues: [
          { label: '등받이 단면', value: '14 × 70 mm' },
          { label: '높이 · 작업', value: '80 mm · 접합' }
        ],
        checklist: [
          { id: 'c1', label: '추가 스케치 및 돌출' },
          { id: 'c2', label: '돌출 피처 2개 완료' }
        ],
        spatialTarget: {
          kind: 'latest_body_top',
          label: '밑판 윗면 선택',
          sublabel: '14 × 70 사각형 후 80 mm 접합'
        },
        toolbarHint: {
          zone: 'solid_extrude',
          label: '돌출 (E) · 접합',
          relativeXRatio: 0.085
        },
        verify: {
          kind: 'timeline_feature',
          featureTypeIncludes: 'ExtrudeFeature',
          minCount: 2,
          expectedCommandIds: ['Extrude', 'Sketch']
        },
        showMeScript: `import adsk.core, adsk.fusion
def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent
    body = root.bRepBodies.item(0)
    top_face = max(body.faces, key=lambda f: f.boundingBox.maxPoint.z)
    sk = root.sketches.add(top_face)
    bb = body.boundingBox
    sk.sketchCurves.sketchLines.addTwoPointRectangle(
        adsk.core.Point3D.create(0, 0, 0),
        adsk.core.Point3D.create(1.4, bb.maxPoint.y - bb.minPoint.y, 0)
    )
    root.features.extrudeFeatures.addSimple(
        sk.profiles.item(0),
        adsk.core.ValueInput.createByReal(8.0),
        adsk.fusion.FeatureOperations.JoinFeatureOperation
    )
    app.activeViewport.fit()
    print('backrest_added')
`
      },
      {
        id: 'ps-6-fillet',
        index: 5,
        title: '외곽 모서리 목깎기 (R3)',
        conceptWhy: '날카로운 모서리를 둥글려 손이 닿아도 안전하고 튼튼하게 마감합니다.',
        actionKorean: '바깥 모서리 2~4개를 선택해 반지름 3 mm 목깎기를 적용하세요.',
        menuPath: '수정 > 목깎기',
        englishTerm: 'Fillet',
        shortcut: 'F',
        targetValues: [{ label: '반지름', value: '3 mm' }],
        checklist: [
          { id: 'c1', label: '목깎기 실행' },
          { id: 'c2', label: '필렛 피처 완료' }
        ],
        spatialTarget: {
          kind: 'latest_body_center',
          label: '모서리 선택',
          sublabel: 'R3 라운딩'
        },
        toolbarHint: {
          zone: 'solid_fillet',
          label: '수정 > 목깎기 (F)',
          relativeXRatio: 0.24
        },
        verify: {
          kind: 'timeline_feature',
          featureTypeIncludes: 'FilletFeature',
          minCount: 1,
          expectedCommandIds: ['Fillet']
        },
        showMeScript: `import adsk.core, adsk.fusion
def run(_context: str):
    app = adsk.core.Application.get()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent
    body = root.bRepBodies.item(0)
    edges = adsk.core.ObjectCollection.create()
    for e in body.edges:
        if e.length >= 5.0:
            edges.add(e)
            if edges.count >= 2:
                break
    if edges.count > 0:
        fi = root.features.filletFeatures.createInput()
        fi.addConstantRadiusEdgeSet(edges, adsk.core.ValueInput.createByReal(0.3), True)
        root.features.filletFeatures.add(fi)
    print('fillet_added')
`
      }
    ]
  },
  {
    id: 'cable-clip',
    title: '책상 모서리 케이블 클립',
    subtitle: '블록 돌출 + 끼움 홈 잘라내기 + 필렛',
    difficulty: 'beginner',
    buildMode: 'concept',
    estimatedMinutes: 10,
    source: 'preset',
    targetDimensionsMm: { width: 45, depth: 20, height: 35 },
    summary: '책상 상판에 끼우는 케이블 클립을 만들며 잘라내기(Cut)를 연습합니다.',
    units: 'mm',
    createdAt: 1764400001000,
    steps: [
      {
        id: 'cc-1-sketch',
        index: 0,
        title: '바닥 스케치 열기',
        conceptWhy: '클립 외형 블록을 그릴 기준 평면을 선택합니다.',
        actionKorean: '[작성 > 스케치 작성]을 누르고 XY 평면을 클릭하세요.',
        menuPath: '작성 > 스케치 작성',
        englishTerm: 'Create Sketch',
        shortcut: 'S',
        checklist: [
          { id: 'c1', label: '스케치 명령 활성화' },
          { id: 'c2', label: '스케치 모드 진입' }
        ],
        spatialTarget: { kind: 'xy_plane', label: 'XY 평면 클릭' },
        toolbarHint: { zone: 'sketch_create', label: '스케치 작성', relativeXRatio: 0.055 },
        verify: { kind: 'in_sketch', expectedCommandIds: ['SketchCreate'] }
      },
      {
        id: 'cc-2-rect',
        index: 1,
        title: '외형 사각형 그리기 (45 × 35)',
        conceptWhy: '전체 외형 블록을 먼저 만든 뒤 끼움 홈을 파내면 초보자도 쉽게 완성할 수 있습니다.',
        actionKorean: '원점에서 45 × 35 mm 직사각형을 그린 뒤 [스케치 마무리]를 누르세요.',
        menuPath: '작성 > 직사각형',
        englishTerm: '2-Point Rectangle',
        shortcut: 'R',
        targetValues: [
          { label: '가로', value: '45 mm' },
          { label: '세로', value: '35 mm' }
        ],
        checklist: [
          { id: 'c1', label: '직사각형 생성' },
          { id: 'c2', label: '45 × 35 mm 프로파일 확인' }
        ],
        spatialTarget: { kind: 'origin', label: '원점 (0,0)에서 시작' },
        toolbarHint: { zone: 'sketch_rect', label: '직사각형 (R)', relativeXRatio: 0.095 },
        verify: {
          kind: 'sketch_profile',
          minProfiles: 1,
          minCurves: 4,
          approxWidthMm: 45,
          approxHeightMm: 35,
          toleranceMm: 6
        }
      },
      {
        id: 'cc-3-extrude',
        index: 2,
        title: '클립 폭 돌출 (20 mm)',
        conceptWhy: '2D 단면을 폭 방향으로 밀어 기본 솔리드 블록을 만듭니다.',
        actionKorean: '사각형 면을 선택해 위로 20 mm 돌출하세요.',
        menuPath: '작성 > 돌출',
        englishTerm: 'Extrude',
        shortcut: 'E',
        targetValues: [{ label: '거리', value: '20 mm' }],
        checklist: [
          { id: 'c1', label: '돌출 실행' },
          { id: 'c2', label: '폭 20 mm 솔리드 생성' }
        ],
        spatialTarget: { kind: 'active_profile', label: '사각형 프로파일 선택' },
        toolbarHint: { zone: 'solid_extrude', label: '돌출 (E)', relativeXRatio: 0.085 },
        verify: {
          kind: 'body_count',
          minBodies: 1,
          minHeightMm: 16,
          footprintMm: [45, 35],
          toleranceMm: 8
        }
      },
      {
        id: 'cc-4-cut-slot',
        index: 3,
        title: '책상 끼움 홈 잘라내기',
        conceptWhy: '돌출의 [잘라내기] 옵션으로 책상 상판이 들어갈 홈을 파냅니다.',
        actionKorean: '윗면에 30 × 25 mm 사각형을 그려 아래로 -20 mm [잘라내기] 돌출하세요.',
        menuPath: '윗면 스케치 → 돌출(잘라내기)',
        englishTerm: 'Extrude Cut',
        shortcut: 'R → E',
        targetValues: [
          { label: '홈 크기', value: '30 × 25 mm' },
          { label: '작업', value: '잘라내기 (-20 mm)' }
        ],
        checklist: [
          { id: 'c1', label: '잘라내기 실행' },
          { id: 'c2', label: '부피 감소 확인' }
        ],
        spatialTarget: { kind: 'latest_body_top', label: '윗면에 스케치 생성' },
        toolbarHint: { zone: 'solid_extrude', label: '돌출 > 잘라내기', relativeXRatio: 0.085 },
        verify: { kind: 'body_volume_decreased', baselineBodyIndex: 0, expectedCommandIds: ['Extrude'] }
      },
      {
        id: 'cc-5-fillet',
        index: 4,
        title: '모서리 필렛 (R2)',
        conceptWhy: '전선 피복이 손상되지 않도록 입구와 외곽 모서리를 둥글립니다.',
        actionKorean: '바깥 모서리를 선택해 반지름 2 mm 목깎기를 적용하세요.',
        menuPath: '수정 > 목깎기',
        englishTerm: 'Fillet',
        shortcut: 'F',
        targetValues: [{ label: '반지름', value: '2 mm' }],
        checklist: [
          { id: 'c1', label: '목깎기 실행' },
          { id: 'c2', label: '필렛 피처 완료' }
        ],
        spatialTarget: { kind: 'latest_body_center', label: '모서리 선택' },
        toolbarHint: { zone: 'solid_fillet', label: '목깎기 (F)', relativeXRatio: 0.24 },
        verify: { kind: 'timeline_feature', featureTypeIncludes: 'FilletFeature', minCount: 1, expectedCommandIds: ['Fillet'] }
      }
    ]
  },
  {
    id: 'desk-tray',
    title: '모듈형 데스크 트레이',
    subtitle: '정사각 블록 + 쉘(Shell) + 모서리 필렛',
    difficulty: 'beginner',
    buildMode: 'concept',
    estimatedMinutes: 8,
    source: 'preset',
    targetDimensionsMm: { width: 80, depth: 80, height: 45 },
    summary: '균일한 벽 두께로 속을 비워내는 쉘(Shell) 명령을 익힙니다.',
    units: 'mm',
    createdAt: 1764400002000,
    steps: [
      {
        id: 'dt-1-sketch',
        index: 0,
        title: '바닥 스케치 열기',
        conceptWhy: '트레이 바닥 면적을 그릴 기준 평면을 선택합니다.',
        actionKorean: '[작성 > 스케치 작성]을 누르고 XY 평면을 클릭하세요.',
        menuPath: '작성 > 스케치 작성',
        englishTerm: 'Create Sketch',
        shortcut: 'S',
        checklist: [
          { id: 'c1', label: '스케치 명령 선택' },
          { id: 'c2', label: '스케치 모드 진입' }
        ],
        spatialTarget: { kind: 'xy_plane', label: 'XY 바닥 평면 클릭' },
        toolbarHint: { zone: 'sketch_create', label: '스케치 작성', relativeXRatio: 0.055 },
        verify: { kind: 'in_sketch', expectedCommandIds: ['SketchCreate'] }
      },
      {
        id: 'dt-2-square',
        index: 1,
        title: '정사각형 그리기 (80 × 80)',
        conceptWhy: '바닥 외곽 크기 80 × 80 mm 프로파일을 만듭니다.',
        actionKorean: '원점에서 80 × 80 mm 정사각형을 그리고 [스케치 마무리]를 누르세요.',
        menuPath: '작성 > 직사각형',
        englishTerm: '2-Point Rectangle',
        shortcut: 'R',
        targetValues: [
          { label: '가로', value: '80 mm' },
          { label: '세로', value: '80 mm' }
        ],
        checklist: [
          { id: 'c1', label: '사각형 그리기' },
          { id: 'c2', label: '80 × 80 mm 확인' }
        ],
        spatialTarget: { kind: 'origin', label: '원점 (0, 0)에서 시작' },
        toolbarHint: { zone: 'sketch_rect', label: '직사각형 (R)', relativeXRatio: 0.095 },
        verify: {
          kind: 'sketch_profile',
          minProfiles: 1,
          minCurves: 4,
          approxWidthMm: 80,
          approxHeightMm: 80,
          toleranceMm: 6
        }
      },
      {
        id: 'dt-3-extrude',
        index: 2,
        title: '상자 블록 돌출 (45 mm)',
        conceptWhy: '쉘 명령으로 속을 비우기 전에 꽉 찬 직육면체를 먼저 만듭니다.',
        actionKorean: '정사각형 면을 선택해 위로 45 mm 돌출하세요.',
        menuPath: '작성 > 돌출',
        englishTerm: 'Extrude',
        shortcut: 'E',
        targetValues: [{ label: '높이', value: '45 mm' }],
        checklist: [
          { id: 'c1', label: '돌출 실행' },
          { id: 'c2', label: '높이 45 mm 솔리드 확인' }
        ],
        spatialTarget: { kind: 'active_profile', label: '프로파일 선택 후 45 mm' },
        toolbarHint: { zone: 'solid_extrude', label: '돌출 (E)', relativeXRatio: 0.085 },
        verify: {
          kind: 'body_count',
          minBodies: 1,
          approxSizeMm: [80, 80, 45],
          toleranceMm: 8
        }
      },
      {
        id: 'dt-4-shell',
        index: 3,
        title: '쉘로 속 비우기 (벽 3 mm)',
        conceptWhy: '안쪽 스케치 없이도 쉘 명령 한 번으로 균일한 두께의 용기를 만듭니다.',
        actionKorean: '[수정 > 쉘]을 실행하고 상자 윗면을 클릭해 내부 두께 3 mm를 입력하세요.',
        menuPath: '수정 > 쉘',
        englishTerm: 'Shell',
        targetValues: [{ label: '내부 두께', value: '3 mm' }],
        checklist: [
          { id: 'c1', label: '쉘 명령 실행' },
          { id: 'c2', label: '쉘 피처 완료' }
        ],
        spatialTarget: { kind: 'latest_body_top', label: '상자 윗면 클릭' },
        toolbarHint: { zone: 'solid_shell', label: '수정 > 쉘', relativeXRatio: 0.30 },
        verify: { kind: 'timeline_feature', featureTypeIncludes: 'ShellFeature', minCount: 1, expectedCommandIds: ['Shell'] }
      },
      {
        id: 'dt-5-fillet',
        index: 4,
        title: '세로 모서리 필렛 (R4)',
        conceptWhy: '외곽 세로 모서리 4곳을 둥글려 깔끔한 트레이 형태로 마무리합니다.',
        actionKorean: '바깥 세로 모서리 4개를 선택해 반지름 4 mm 목깎기를 적용하세요.',
        menuPath: '수정 > 목깎기',
        englishTerm: 'Fillet',
        shortcut: 'F',
        targetValues: [{ label: '반지름', value: '4 mm' }],
        checklist: [
          { id: 'c1', label: '목깎기 실행' },
          { id: 'c2', label: '필렛 피처 완료' }
        ],
        spatialTarget: { kind: 'latest_body_center', label: '세로 모서리 4개 선택' },
        toolbarHint: { zone: 'solid_fillet', label: '목깎기 (F)', relativeXRatio: 0.24 },
        verify: { kind: 'timeline_feature', featureTypeIncludes: 'FilletFeature', minCount: 1, expectedCommandIds: ['Fillet'] }
      }
    ]
  },
  {
    id: 'm4-l-bracket',
    title: 'M4 마운팅 L-브라켓',
    subtitle: 'L자 단면 스케치 + 돌출 + 볼트 홀 + 보강 필렛',
    difficulty: 'intermediate',
    buildMode: 'concept',
    estimatedMinutes: 14,
    source: 'preset',
    targetDimensionsMm: { width: 40, depth: 30, height: 40 },
    summary: 'M4 볼트용 L자 브라켓을 단면 스케치와 잘라내기로 설계합니다.',
    units: 'mm',
    createdAt: 1764400003000,
    steps: [
      {
        id: 'lb-1-sketch',
        index: 0,
        title: '정면 스케치 열기',
        conceptWhy: 'L자 단면을 옆에서 한 번에 그리면 돌출 한 번으로 몸체가 완성됩니다.',
        actionKorean: '[작성 > 스케치 작성]을 누르고 세로 평면(XZ)을 클릭하세요.',
        menuPath: '작성 > 스케치 작성',
        englishTerm: 'Create Sketch',
        shortcut: 'S',
        checklist: [
          { id: 'c1', label: '스케치 작성 실행' },
          { id: 'c2', label: '스케치 모드 진입' }
        ],
        spatialTarget: { kind: 'xz_plane', label: 'XZ 정면 평면 클릭' },
        toolbarHint: { zone: 'sketch_create', label: '스케치 작성', relativeXRatio: 0.055 },
        verify: { kind: 'in_sketch', expectedCommandIds: ['SketchCreate'] }
      },
      {
        id: 'lb-2-lshape',
        index: 1,
        title: 'L자 단면 그리기 (40 × 40)',
        conceptWhy: '선 도구로 닫힌 L자 윤곽을 그려 브라켓 두께(5 mm)를 정의합니다.',
        actionKorean: '선(L)으로 가로 40 · 높이 40 · 두께 5 mm의 닫힌 L자를 그리세요.',
        menuPath: '작성 > 선',
        englishTerm: 'Line',
        shortcut: 'L',
        targetValues: [
          { label: '가로 · 높이', value: '40 × 40 mm' },
          { label: '두께', value: '5 mm' }
        ],
        checklist: [
          { id: 'c1', label: '선 6개 연결' },
          { id: 'c2', label: '닫힌 L자 프로파일 확인' }
        ],
        spatialTarget: { kind: 'origin', label: '원점 (0,0)에서 시작' },
        toolbarHint: { zone: 'sketch_line', label: '선 (L)', relativeXRatio: 0.075 },
        verify: {
          kind: 'sketch_profile',
          minProfiles: 1,
          minCurves: 6,
          approxWidthMm: 40,
          approxHeightMm: 40,
          toleranceMm: 6
        }
      },
      {
        id: 'lb-3-extrude',
        index: 2,
        title: '브라켓 폭 돌출 (30 mm)',
        conceptWhy: 'L자 단면을 폭 방향으로 밀어 솔리드 브라켓을 만듭니다.',
        actionKorean: '[스케치 마무리] 후 L자 면을 30 mm 돌출하세요.',
        menuPath: '작성 > 돌출',
        englishTerm: 'Extrude',
        shortcut: 'E',
        targetValues: [{ label: '폭', value: '30 mm' }],
        checklist: [
          { id: 'c1', label: '돌출 실행' },
          { id: 'c2', label: 'L-브라켓 본체 생성' }
        ],
        spatialTarget: { kind: 'active_profile', label: 'L자 프로파일 선택' },
        toolbarHint: { zone: 'solid_extrude', label: '돌출 (E)', relativeXRatio: 0.085 },
        verify: {
          kind: 'body_count',
          minBodies: 1,
          approxSizeMm: [40, 40, 30],
          toleranceMm: 8
        }
      },
      {
        id: 'lb-4-hole',
        index: 3,
        title: 'M4 관통 구멍 뚫기 (Ø4.4)',
        conceptWhy: 'M4 볼트가 걸리지 않고 통과하도록 여유 공차(+0.4 mm)를 줍니다.',
        actionKorean: '바닥 윗면에 Ø4.4 mm 원을 그려 아래로 [잘라내기] 돌출하세요.',
        menuPath: '면 스케치 → 원(C) → 돌출(잘라내기)',
        englishTerm: 'Extrude Cut',
        shortcut: 'C → E',
        targetValues: [{ label: '홀 지름', value: 'Ø4.4 mm' }],
        checklist: [
          { id: 'c1', label: '잘라내기 실행' },
          { id: 'c2', label: '관통 홀 확인' }
        ],
        spatialTarget: { kind: 'latest_body_top', label: '윗면에 Ø4.4 원 스케치' },
        toolbarHint: { zone: 'sketch_circle', label: '원 (C) + 돌출 Cut', relativeXRatio: 0.12 },
        verify: { kind: 'body_volume_decreased', baselineBodyIndex: 0, expectedCommandIds: ['Extrude', 'Hole'] }
      },
      {
        id: 'lb-5-fillet',
        index: 4,
        title: '안쪽 꺾임 보강 필렛 (R4)',
        conceptWhy: '직각 내측 모서리에 라운드를 주면 하중 집중으로 인한 파손을 막습니다.',
        actionKorean: 'L자 안쪽 꺾임 모서리를 선택해 반지름 4 mm 목깎기를 적용하세요.',
        menuPath: '수정 > 목깎기',
        englishTerm: 'Fillet',
        shortcut: 'F',
        targetValues: [{ label: '반지름', value: '4 mm' }],
        checklist: [
          { id: 'c1', label: '목깎기 실행' },
          { id: 'c2', label: '보강 필렛 완료' }
        ],
        spatialTarget: { kind: 'latest_body_center', label: '안쪽 모서리 선택' },
        toolbarHint: { zone: 'solid_fillet', label: '목깎기 (F)', relativeXRatio: 0.24 },
        verify: { kind: 'timeline_feature', featureTypeIncludes: 'FilletFeature', minCount: 1, expectedCommandIds: ['Fillet'] }
      }
    ]
  }
]

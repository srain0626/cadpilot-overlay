import math
import traceback

import adsk.core
import adsk.fusion

CMD_ID = "CadPilotCycloidDiscCmd"
_app = None
_ui = None
_handlers = []


def _create_cycloid_sketch(
    lobes: int,
    pitch_r_cm: float,
    pin_d_cm: float,
    ecc_cm: float,
    clearance_cm: float,
    z_offset_cm: float,
    apply_shift: bool,
    include_holes: bool,
    center_hole_d_cm: float,
    out_pin_count: int,
    out_pcd_r_cm: float,
    out_pin_d_cm: float,
    sample_points: int = 110,
):
    design = adsk.fusion.Design.cast(_app.activeProduct)
    if not design:
        raise RuntimeError("활성화된 Fusion 디자인 문서가 없습니다.")
    root = design.rootComponent

    if abs(z_offset_cm) > 0.0001:
        planes = root.constructionPlanes
        pi = planes.createInput()
        pi.setByOffset(root.xYConstructionPlane, adsk.core.ValueInput.createByReal(z_offset_cm))
        target_plane = planes.add(pi)
    else:
        target_plane = root.xYConstructionPlane

    sk = root.sketches.add(target_plane)
    sk.name = f"Cycloid_{lobes}T_R{pitch_r_cm * 10:g}_E{ecc_cm * 10:g}"

    pins = lobes + 1
    rr = (pin_d_cm / 2.0) + clearance_cm
    shift_x = ecc_cm if apply_shift else 0.0

    pts = adsk.core.ObjectCollection.create()
    for i in range(sample_points):
        t = 2.0 * math.pi * i / sample_points
        psi = math.atan2(math.sin((1 - pins) * t), (pitch_r_cm / (ecc_cm * pins)) - math.cos((1 - pins) * t))
        x = pitch_r_cm * math.cos(t) - rr * math.cos(t + psi) - ecc_cm * math.cos(pins * t) + shift_x
        y = -pitch_r_cm * math.sin(t) + rr * math.sin(t + psi) + ecc_cm * math.sin(pins * t)
        pts.add(adsk.core.Point3D.create(x, y, 0.0))

    sp = sk.sketchCurves.sketchFittedSplines.add(pts)
    sp.isClosed = True

    if include_holes:
        sk.sketchCurves.sketchCircles.addByCenterRadius(
            adsk.core.Point3D.create(shift_x, 0.0, 0.0), center_hole_d_cm / 2.0
        )
        out_hole_r = (out_pin_d_cm + 2.0 * ecc_cm + 0.02) / 2.0
        for k in range(out_pin_count):
            ang = 2.0 * math.pi * k / out_pin_count
            sk.sketchCurves.sketchCircles.addByCenterRadius(
                adsk.core.Point3D.create(shift_x + out_pcd_r_cm * math.cos(ang), out_pcd_r_cm * math.sin(ang), 0.0),
                out_hole_r,
            )

    if _app.activeViewport:
        _app.activeViewport.fit()


class _ValidateHandler(adsk.core.ValidateInputsEventHandler):
    def __init__(self):
        super().__init__()

    def notify(self, args: adsk.core.ValidateInputsEventArgs):
        try:
            inputs = args.inputs
            lobes = adsk.core.IntegerSpinnerCommandInput.cast(inputs.itemById("lobes")).value
            r_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("pitchRadius")).value
            e_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("eccentricity")).value
            pins = lobes + 1
            if e_cm <= 0 or (r_cm / (e_cm * pins)) <= 1.02:
                args.areInputsValid = False
                return
            args.areInputsValid = True
        except Exception:
            args.areInputsValid = False


class _ExecuteHandler(adsk.core.CommandEventHandler):
    def __init__(self):
        super().__init__()

    def notify(self, args: adsk.core.CommandEventArgs):
        try:
            inputs = args.command.commandInputs
            lobes = adsk.core.IntegerSpinnerCommandInput.cast(inputs.itemById("lobes")).value
            r_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("pitchRadius")).value
            pin_d_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("pinDiameter")).value
            e_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("eccentricity")).value
            clr_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("clearance")).value
            z_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("zOffset")).value
            apply_shift = adsk.core.BoolValueCommandInput.cast(inputs.itemById("applyShift")).value
            include_holes = adsk.core.BoolValueCommandInput.cast(inputs.itemById("includeHoles")).value
            center_d_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("centerHoleDia")).value
            out_cnt = adsk.core.IntegerSpinnerCommandInput.cast(inputs.itemById("outPinCount")).value
            out_pcd_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("outPitchRadius")).value
            out_pin_d_cm = adsk.core.ValueCommandInput.cast(inputs.itemById("outPinDia")).value

            _create_cycloid_sketch(
                lobes=lobes,
                pitch_r_cm=r_cm,
                pin_d_cm=pin_d_cm,
                ecc_cm=e_cm,
                clearance_cm=clr_cm,
                z_offset_cm=z_cm,
                apply_shift=apply_shift,
                include_holes=include_holes,
                center_hole_d_cm=center_d_cm,
                out_pin_count=out_cnt,
                out_pcd_r_cm=out_pcd_cm,
                out_pin_d_cm=out_pin_d_cm,
            )
        except Exception:
            if _ui:
                _ui.messageBox(f"사이클로이드 곡선 생성 실패:\n{traceback.format_exc()}")


class _DestroyHandler(adsk.core.CommandEventHandler):
    def __init__(self):
        super().__init__()

    def notify(self, args: adsk.core.CommandEventArgs):
        adsk.terminate()


class _CommandCreatedHandler(adsk.core.CommandCreatedEventHandler):
    def __init__(self):
        super().__init__()

    def notify(self, args: adsk.core.CommandCreatedEventArgs):
        try:
            cmd = args.command
            inputs = cmd.commandInputs

            inputs.addIntegerSpinnerCommandInput("lobes", "로브 수 (감속비 N)", 4, 30, 1, 10)
            inputs.addValueInput("pitchRadius", "링 핀 피치 반지름 (R)", "mm", adsk.core.ValueInput.createByReal(2.8))
            inputs.addValueInput("pinDiameter", "링 핀 직경 (Dr)", "mm", adsk.core.ValueInput.createByReal(0.5))
            inputs.addValueInput("eccentricity", "편심량 (E)", "mm", adsk.core.ValueInput.createByReal(0.15))
            inputs.addValueInput("clearance", "3D 프린팅 공차", "mm", adsk.core.ValueInput.createByReal(0.015))
            inputs.addValueInput("zOffset", "스케치 평면 높이 (Z)", "mm", adsk.core.ValueInput.createByReal(0.62))
            inputs.addBoolValueInput("applyShift", "편심(+E) 위치 자동 배치", True, "", True)
            inputs.addBoolValueInput("includeHoles", "베어링·출력 홀 함께 생성", True, "", True)
            inputs.addValueInput("centerHoleDia", "중앙 베어링 홀 직경", "mm", adsk.core.ValueInput.createByReal(2.1))
            inputs.addIntegerSpinnerCommandInput("outPinCount", "출력 핀 개수", 3, 12, 1, 5)
            inputs.addValueInput("outPitchRadius", "출력 핀 피치 반지름", "mm", adsk.core.ValueInput.createByReal(1.7))
            inputs.addValueInput("outPinDia", "출력 핀 직경", "mm", adsk.core.ValueInput.createByReal(0.4))

            on_validate = _ValidateHandler()
            cmd.validateInputs.add(on_validate)
            _handlers.append(on_validate)

            on_exec = _ExecuteHandler()
            cmd.execute.add(on_exec)
            _handlers.append(on_exec)

            on_destroy = _DestroyHandler()
            cmd.destroy.add(on_destroy)
            _handlers.append(on_destroy)
        except Exception:
            if _ui:
                _ui.messageBox(f"명령 UI 초기화 실패:\n{traceback.format_exc()}")


def run(context):
    global _app, _ui
    try:
        _app = adsk.core.Application.get()
        _ui = _app.userInterface

        existing = _ui.commandDefinitions.itemById(CMD_ID)
        if existing:
            existing.deleteMe()

        cmd_def = _ui.commandDefinitions.addButtonDefinition(
            CMD_ID,
            "사이클로이드 디스크 곡선 생성기",
            "에피트로코이드 기반 사이클로이드 디스크 스케치를 생성합니다.",
        )
        on_created = _CommandCreatedHandler()
        cmd_def.commandCreated.add(on_created)
        _handlers.append(on_created)

        cmd_def.execute()
        adsk.autoTerminate(False)
    except Exception:
        if _ui:
            _ui.messageBox(f"스크립트 시작 오류:\n{traceback.format_exc()}")

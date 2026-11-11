#!/usr/bin/env python3
"""契约自检：确认 examples/ 里的示例符合 detection_result.schema.json。

只用标准库，不需要装任何东西。本地提交前跑一次：

    python contracts/check_examples.py

退出码 0 = 通过，1 = 有错误。将来接 CI 时直接调它。
"""

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCHEMA_PATH = HERE / "detection_result.schema.json"
CODES_PATH = HERE / "evidence_codes.json"
EXAMPLES_DIR = HERE / "examples"
STAGE_ORDER = ["UPLOAD", "DEMUX", "INFER", "FUSION", "SIGN"]


def load_json(path):
    # utf-8-sig：Windows 上编辑器（记事本、VS Code 的部分设置）会写 BOM，
    # 用 utf-8 读会直接报 "Unexpected UTF-8 BOM"。契约文件允许带 BOM。
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"FAIL {path.name}: JSON 语法错误 -> {exc}")


def check_object(obj, spec, defs, path, errors):
    """按 schema 里用到的子集做结构校验（够用，不追求完整 JSON Schema）。"""
    if not isinstance(obj, dict):
        errors.append(f"{path}: 应为对象，实际是 {type(obj).__name__}")
        return

    for key in spec.get("required", []):
        if key not in obj:
            errors.append(f"{path}: 缺少必填字段 {key}")

    props = spec.get("properties", {})
    if spec.get("additionalProperties") is False:
        for key in obj:
            if key not in props:
                errors.append(f"{path}: 多出契约外字段 {key}")

    for key, value in obj.items():
        prop = props.get(key)
        if prop is None:
            continue
        child = f"{path}.{key}"

        if "$ref" in prop:
            prop = defs[prop["$ref"].split("/")[-1]]

        expected = prop.get("type")
        if "enum" in prop:
            if value not in prop["enum"]:
                errors.append(f"{child}: {value!r} 不在允许值 {prop['enum']}")
            continue

        if isinstance(expected, list):
            ok = any(
                (t == "integer" and isinstance(value, int) and not isinstance(value, bool))
                or (t == "number" and isinstance(value, (int, float)))
                or (t == "string" and isinstance(value, str))
                or (t == "null" and value is None)
                for t in expected
            )
            if not ok:
                errors.append(f"{child}: 类型不符合 {expected}")
            continue

        if expected == "object":
            check_object(value, prop, defs, child, errors)
        elif expected == "array":
            if "minItems" in prop and len(value) < prop["minItems"]:
                errors.append(f"{child}: 至少需要 {prop['minItems']} 项")
            if "maxItems" in prop and len(value) > prop["maxItems"]:
                errors.append(f"{child}: 最多 {prop['maxItems']} 项")
            items = prop.get("items", {})
            if "$ref" in items:
                items = defs[items["$ref"].split("/")[-1]]
            for index, item in enumerate(value):
                check_object(item, items, defs, f"{child}[{index}]", errors)

        if "minimum" in prop and isinstance(value, (int, float)) and value < prop["minimum"]:
            errors.append(f"{child}: 小于最小值 {prop['minimum']}")
        if "maximum" in prop and isinstance(value, (int, float)) and value > prop["maximum"]:
            errors.append(f"{child}: 大于最大值 {prop['maximum']}")
        if "pattern" in prop and isinstance(value, str):
            import re

            if not re.match(prop["pattern"], value):
                errors.append(f"{child}: 不匹配 {prop['pattern']}")


def check_example(doc, schema, known_codes, errors):
    check_object(doc, schema, schema["definitions"], "$", errors)

    codes = [stage.get("code") for stage in doc.get("stages", [])]
    if codes and codes != STAGE_ORDER:
        errors.append(f"$.stages: 阶段顺序应为 {STAGE_ORDER}，实际是 {codes}")

    result = doc.get("result")

    # 失败必须有 error，成功必须有 result —— schema 里的条件分支，这里显式兜一遍
    if doc.get("status") == "failed" and "error" not in doc:
        errors.append("$.status=failed 时必须给 error")
    if doc.get("status") != "failed" and "error" in doc:
        errors.append("$.error 只能出现在 failed 状态")

    if result:
        for item in result.get("evidence", []):
            code = item.get("code")
            if code not in known_codes:
                errors.append(f"evidence 代码 {code!r} 不在 evidence_codes.json 里，前端渲染不出来")
            start, end = item.get("start_ms"), item.get("end_ms")
            if start is not None and end is not None and end < start:
                errors.append(f"evidence {code}: end_ms 小于 start_ms")

        # label 必须由 score 和 threshold 推出来，不能各写各的
        score, threshold, label = result.get("score"), result.get("threshold"), result.get("label")
        if None not in (score, threshold, label) and label != "unknown":
            expected = "fake" if score >= threshold else "real"
            if label != expected:
                errors.append(
                    f"$.result.label={label} 与 score={score}/threshold={threshold} 矛盾（应为 {expected}）"
                )


def main(argv):
    schema = load_json(SCHEMA_PATH)
    known_codes = {item["code"] for item in load_json(CODES_PATH)["codes"]}

    targets = [Path(a) for a in argv[1:]] or sorted(EXAMPLES_DIR.glob("*.json"))
    if not targets:
        print("FAIL 没有找到任何示例文件")
        return 1

    failed = 0
    for target in targets:
        errors = []
        check_example(load_json(target), schema, known_codes, errors)
        if errors:
            failed += 1
            print(f"FAIL {target.name}")
            for err in errors:
                print(f"   - {err}")
        else:
            print(f"PASS {target.name}")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

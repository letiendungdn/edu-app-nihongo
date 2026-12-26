#!/usr/bin/env python3
"""Sinh SQL điền âm ON, âm KUN, số nét và cấp học cho KanjiEntry từ KANJIDIC2.

    python3 -I kanjidic_details.py <kanjidic2.xml> <chars.txt> <out.sql>

- kanjidic2.xml: http://www.edrdg.org/kanjidic/kanjidic2.xml.gz (giải nén). Giấy phép CC BY-SA 4.0,
  © Electronic Dictionary Research and Development Group: app phải ghi nguồn (xem README cùng thư mục).
- chars.txt: mỗi dòng một chữ kanji (xuất từ DB, xem README).
- out.sql: chạy idempotent, chỉ điền các cột đang trống, không ghi đè dữ liệu người soạn.

Quy ước hiển thị của bảng:
- onyomi / kunyomi để hiragana, nhiều âm nối bằng ", ".
- KANJIDIC ghi okurigana bằng dấu chấm (た.べる), app dùng dấu gạch nối (た-べる).
- Số nét lấy giá trị đầu tiên (KANJIDIC: giá trị chuẩn, các giá trị sau là cách đếm biến thể).
- Grade: 1–6 (tiểu học), 8 (trung học cơ sở), 9–10 (Jinmeiyou). Chữ không có grade trong
  KANJIDIC thì để NULL vì không thuộc Jōyō/Jinmeiyou (hoặc là dấu lặp 々).
"""
import re
import sys
import xml.etree.ElementTree as ET


def to_hiragana(text):
    return "".join(
        chr(ord(ch) - 0x60) if "\u30a1" <= ch <= "\u30f6" else ch
        for ch in text
    )


def format_reading(readings):
    cleaned = []
    for reading in readings:
        reading = to_hiragana(reading).replace(".", "-")
        if reading and reading not in cleaned:
            cleaned.append(reading)
    return ", ".join(cleaned) if cleaned else None


def sql_value(value):
    if value is None:
        return "NULL"
    if isinstance(value, int):
        return str(value)
    return "'" + value.replace("'", "''") + "'"


def main(xml_path, chars_path, out_path):
    wanted = {line.strip() for line in open(chars_path, encoding="utf-8") if line.strip()}
    found = {}
    # KANJIDIC2 có DTD nội bộ nhưng không dùng entity tự định nghĩa trong phần dữ liệu: iterparse đọc được thẳng
    for _, el in ET.iterparse(xml_path, events=("end",)):
        if el.tag != "character":
            continue
        literal = el.findtext("literal")
        if literal not in wanted:
            el.clear()
            continue

        onyomi = []
        kunyomi = []
        reading_meaning = el.find("reading_meaning")
        if reading_meaning is not None:
            for reading in reading_meaning.iter("reading"):
                r_type = reading.attrib.get("r_type")
                if r_type == "ja_on":
                    onyomi.append(reading.text)
                elif r_type == "ja_kun":
                    kunyomi.append(reading.text)

        misc = el.find("misc")
        strokes = misc.findall("stroke_count") if misc is not None else []
        grade_text = misc.findtext("grade") if misc is not None else None
        found[literal] = {
            "onyomi": format_reading(onyomi),
            "kunyomi": format_reading(kunyomi),
            "stroke_count": int(strokes[0].text) if strokes and strokes[0].text else None,
            "grade": int(grade_text) if grade_text else None,
        }
        el.clear()

    lines = [
        "-- Điền ON/KUN, số nét, cấp học cho KanjiEntry từ KANJIDIC2 (© EDRDG, CC BY-SA 4.0)",
        "-- Sinh bởi packages/prisma-nihongo/scripts/vocab-enrich/kanjidic_details.py",
        "-- Chỉ điền cột đang trống; chạy lại nhiều lần vẫn an toàn:",
        "--   docker exec -i edu-postgres-nihongo psql -U nihongo -d nihongo < packages/prisma-nihongo/scripts/vocab-enrich/kanji-details.sql",
        "BEGIN;",
        "CREATE TEMP TABLE kanjidic_details (",
        "  character text PRIMARY KEY,",
        "  onyomi text,",
        "  kunyomi text,",
        "  stroke_count int,",
        "  grade int",
        ") ON COMMIT DROP;",
        "",
        'INSERT INTO kanjidic_details (character, onyomi, kunyomi, stroke_count, grade) VALUES',
    ]

    ordered = sorted(found)
    for index, ch in enumerate(ordered):
        d = found[ch]
        values = ", ".join(
            [
                sql_value(ch),
                sql_value(d["onyomi"]),
                sql_value(d["kunyomi"]),
                sql_value(d["stroke_count"]),
                sql_value(d["grade"]),
            ]
        )
        lines.append(f"({values}){',' if index + 1 < len(ordered) else ';'}")

    lines += [
        "",
        'UPDATE "KanjiEntry" k SET',
        '  "onyomi" = CASE WHEN coalesce(k."onyomi", \'\') = \'\' THEN d.onyomi ELSE k."onyomi" END,',
        '  "kunyomi" = CASE WHEN coalesce(k."kunyomi", \'\') = \'\' THEN d.kunyomi ELSE k."kunyomi" END,',
        '  "strokeCount" = COALESCE(k."strokeCount", d.stroke_count),',
        '  "grade" = COALESCE(k."grade", d.grade)',
        "FROM kanjidic_details d",
        "WHERE k.character = d.character",
        "  AND (",
        '    (coalesce(k."onyomi", \'\') = \'\' AND d.onyomi IS NOT NULL)',
        '    OR (coalesce(k."kunyomi", \'\') = \'\' AND d.kunyomi IS NOT NULL)',
        '    OR (k."strokeCount" IS NULL AND d.stroke_count IS NOT NULL)',
        '    OR (k."grade" IS NULL AND d.grade IS NOT NULL)',
        "  );",
        "COMMIT;",
        "",
    ]
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))

    missing = sorted(wanted - set(found))
    print(
        f"cần {len(wanted)}; có dữ liệu: {len(found)}; không có: {len(missing)} {''.join(missing[:40])}"
    )


if __name__ == "__main__":
    main(*sys.argv[1:4])
